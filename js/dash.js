/* 컨퀘스트 오브 오드 — 현황 대시보드: 세력 비교 · 내 경제 · 전투 기록 · 최근 동향 */
const DashScreen = {
  nationStats(nid) {
    const s = State.s, owned = CASTLES.filter(c=>s.castles[c.id].owner===nid);
    let gold=0, aude=0, units=0, pw=0, heroes=0;
    for (const c of owned) {
      const cs = s.castles[c.id], f = cs.facilities;
      gold += 30+(f.market||0)*60; aude += 20+(f.aude_mine||0)*40;
      for (const g of cs.garrison) { const hero = (typeof HERO_BY_ID!=='undefined') && HERO_BY_ID[g.unitId]; if (hero) heroes += g.count; else units += g.count; }
      pw += State._garrisonPower(cs.garrison);
    }
    const mine = nid === s.nation, A = (s.ai||{})[nid];
    const res = mine ? s.research : (A ? A.research : {});
    const rlv = [1,2,3].filter(t=>res[t]).length;
    const hcount = mine ? (s.heroes||[]).length : (A ? A.heroes.length : 0);
    const pool = mine ? {gold:s.gold, aude:s.aude, shards:s.shards} : (A ? {gold:Math.floor(A.gold), aude:Math.floor(A.aude), shards:Math.floor(A.shards)} : null);
    const fac = owned.reduce((a,c)=>a+Object.values(s.castles[c.id].facilities).reduce((x,y)=>x+(y||0),0),0);
    if (mine) pw += formationPower();
    return {nid, n:owned.length, gold, aude, units, pw:Math.round(pw), heroes: mine?hcount:heroes, rlv, pool, fac};
    function formationPower(){ return (s.formation||[]).reduce((a,id)=>a+(UNIT_BY_ID[id]?UNIT_BY_ID[id].hp*0.3:0),0); }
  },
  mount(el) {
    const s = State.s;
    const order = [s.nation].concat(['arendel','valheim','seyr'].filter(n=>n!==s.nation));
    const rows = order.map(n=>this.nationStats(n));
    const mon = this.nationStats('monster');
    const total = CASTLES.length;
    const maxPw = Math.max(1, ...rows.map(r=>r.pw)), maxN = Math.max(1, ...rows.map(r=>r.n));
    const me = rows[0];
    let upkeep = 0; for (const c of State.playerCastles()) for (const g of s.castles[c.id].garrison) upkeep += g.count*2;
    const st = s.stats || {win:0,lose:0,retreat:0,repel:0};
    const bar = (v,max,col)=>`<div class="d-bar"><i style="width:${Math.max(2,Math.round(v/max*100))}%;background:${col}"></i></div>`;
    const card = (r)=>{
      const N = NATIONS[r.nid], mineTag = r.nid===s.nation ? '<em>내 세력</em>' : '';
      return `<div class="d-card" style="--nc:${N.color}">
        <div class="d-head"><b>${N.ko}</b>${mineTag}</div>
        <div class="d-line"><span>성</span><b>${r.n}<small>/${total}</small></b></div>${bar(r.n,maxN,N.color)}
        <div class="d-line"><span>병력</span><b>${r.pw}</b></div>${bar(r.pw,maxPw,N.color)}
        <div class="d-grid">
          <span>유닛</span><b>${r.units}</b><span>영웅</span><b>${r.heroes}</b>
          <span>연구</span><b>${r.rlv}/3</b><span>시설</span><b>${r.fac}</b>
          <span>일 수입</span><b style="grid-column:span 3">◈${r.gold} ◆${r.aude}</b>
          <span>보유</span><b style="grid-column:span 3">${r.pool?`◈${r.pool.gold} ◆${r.pool.aude} ✦${r.pool.shards}`:'-'}</b>
        </div></div>`;
    };
    const log = s.log.slice(0,6).map(l=>`<div><b>${l.day}일</b> ${l.msg}</div>`).join('') || '<div class="dim">기록 없음</div>';
    const share = [...rows, mon].map(r=>`<i title="${NATIONS[r.nid].ko} ${r.n}" style="flex:${r.n};background:${NATIONS[r.nid].color}"></i>`).join('');
    el.innerHTML = `
      <div id="dash">
        <div class="topbar"><span class="map-title">현황</span><span class="res day">${s.day}일차</span><span class="res">성 ${me.n}/${total}</span><button class="pill" id="dash-back">지도로</button></div>
        <div class="d-body">
          <div class="d-share" title="세력별 성 점유">${share}</div>
          <div class="d-legend">${[...rows, mon].map(r=>`<span><i style="background:${NATIONS[r.nid].color}"></i>${NATIONS[r.nid].ko} ${r.n}</span>`).join('')}</div>
          <div class="d-cards">${rows.map(card).join('')}</div>
          <div class="d-cols">
            <div class="d-box"><h4>내 경제</h4>
              <div class="d-grid">
                <span>일 수입 골드</span><b>+${me.gold}</b><span>일 수입 오드</span><b>+${me.aude}</b>
                <span>유지비</span><b>-${upkeep}</b><span>순 골드</span><b>${me.gold-upkeep>=0?'+':''}${me.gold-upkeep}</b>
                <span>파편</span><b>✦${s.shards}</b><span>행동력</span><b>${s.ap}/${s.apMax}</b>
              </div></div>
            <div class="d-box"><h4>전투 기록</h4>
              <div class="d-grid">
                <span>승리</span><b>${st.win}</b><span>패배</span><b>${st.lose}</b>
                <span>후퇴</span><b>${st.retreat}</b><span>침공 격퇴</span><b>${st.repel}</b>
              </div>
              <div class="d-line" style="margin-top:6px"><span>승률</span><b>${(st.win+st.lose)?Math.round(st.win/(st.win+st.lose)*100):0}%</b></div>
              ${bar(st.win,Math.max(1,st.win+st.lose),'#6ab06a')}
            </div>
            <div class="d-box wide"><h4>최근 동향</h4><div class="d-log">${log}</div></div>
          </div>
        </div>
      </div>`;
    document.getElementById('dash-back').onclick = ()=>App.show('map');
  },
};
