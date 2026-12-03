/* 오드 디펜스 — 성 관리 화면 (시설 건설, 연구, 유닛 고용, 주둔 배치) */
const CastleScreen = {
  mount(el, opts) {
    const c = CASTLE_BY_ID[opts.castleId];
    const cs = State.s.castles[opts.castleId];
    el.innerHTML = `
      <div class="topbar"><button class="btn small" id="back">← 세계맵</button>
      <span class="title">${c.name}</span>
      <span class="res gold">◈ ${State.s.gold}</span><span class="res aude">◆ ${State.s.aude}</span><span class="res shard">✦ ${State.s.shards}</span></div>
      <div class="screen">
        <canvas id="castle-view" width="960" height="360"></canvas>
        <section><h3>시설</h3><div id="fac-list"></div></section>
        <section><h3>연구</h3><div id="research"></div></section>
        <section><h3>유닛 고용 (오드 소모)</h3><div id="hire" class="grid"></div></section>
        <section><h3>영웅 (술집)</h3><div id="heroes"></div></section>
        <section><h3>주둔 편성</h3><div id="garrison"></div></section>
      </div>`;
    document.getElementById('back').onclick = ()=>App.show('map');
    this.renderFac(opts.castleId); this.renderResearch(); this.renderHire(); this.renderHeroes(opts.castleId); this.renderGarrison(opts.castleId);
    this.drawView(opts.castleId);
  },
  /* 아이소메트릭 성 개발 뷰 (원작 Development 화면 방식) */
  drawView(castleId) {
    const cv = document.getElementById('castle-view');
    // 고DPI 선명도: 백킹 스토어를 기기 픽셀비로 확대하고 논리 좌표는 960x360 유지
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(960 * dpr)) { cv.width = Math.round(960 * dpr); cv.height = Math.round(360 * dpr); }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cs = State.s.castles[castleId];
    const TW=110, TH=56, OX=480, OY=60;
    const tile=(i,j)=>({x:OX+(i-j)*TW/2, y:OY+(i+j)*TH/2});
    // 배경
    const g=ctx.createLinearGradient(0,0,0,360);
    g.addColorStop(0,'#241b12'); g.addColorStop(1,'#4a3a26');
    ctx.fillStyle=g; ctx.fillRect(0,0,960,360);
    const GW=5, GH=3;
    // 타일
    for (let i=0;i<GW;i++) for (let j=0;j<GH;j++) {
      const p=tile(i,j);
      ctx.beginPath();
      ctx.moveTo(p.x,p.y); ctx.lineTo(p.x+TW/2,p.y+TH/2); ctx.lineTo(p.x,p.y+TH); ctx.lineTo(p.x-TW/2,p.y+TH/2);
      ctx.closePath();
      ctx.fillStyle='rgba(201,176,131,0.16)'; ctx.fill();
      ctx.strokeStyle='rgba(138,109,47,0.5)'; ctx.lineWidth=1.5; ctx.stroke();
    }
    // 시설 배치: 활성 시설을 타일에 순서대로
    const active = FACILITY_IDS.filter(f=>(cs.facilities[f]||0)>0);
    const emptyCount = GW*GH - active.length;
    const drawBuilding = (fid, lv, p)=>{
      ctx.save(); ctx.translate(p.x, p.y+TH/2);
      if (fid==='aude_mine') {  // 오드 생산소: 자줏빛 수정 탑
        ctx.fillStyle='#5a4a38'; ctx.fillRect(-22,-16,44,16);
        ctx.fillStyle='#8a6ae8'; ctx.beginPath(); ctx.arc(0,-30,13,0,7); ctx.fill();
        ctx.fillStyle='rgba(200,170,255,0.6)'; ctx.beginPath(); ctx.arc(-4,-34,5,0,7); ctx.fill();
        ctx.strokeStyle='#3a2f22'; ctx.strokeRect(-22,-16,44,16);
      } else if (fid==='market') {  // 시장: 천막 집
        ctx.fillStyle='#7a5a3a'; ctx.fillRect(-24,-22,48,22);
        ctx.fillStyle='#c9a227'; ctx.beginPath(); ctx.moveTo(-28,-22); ctx.lineTo(0,-40); ctx.lineTo(28,-22); ctx.closePath(); ctx.fill();
        ctx.strokeStyle='#3a2f22'; ctx.strokeRect(-24,-22,48,22);
      } else if (fid==='workshop') {  // 공방 연구소
        ctx.fillStyle='#5a5a62'; ctx.fillRect(-22,-30,44,30);
        ctx.fillStyle='#3a3a42'; ctx.fillRect(-16,-44,12,14);
        ctx.fillStyle='#c96a2a'; ctx.beginPath(); ctx.arc(8,-36,7,0,7); ctx.fill();
        ctx.strokeStyle='#2a2a30'; ctx.strokeRect(-22,-30,44,30);
      } else if (fid==='barracks') {  // 훈련소: 탑
        ctx.fillStyle='#6b4a34'; ctx.fillRect(-18,-38,36,38);
        ctx.fillStyle='#8a6d2f'; ctx.fillRect(-22,-46,44,10);
        ctx.strokeStyle='#3a2f22'; ctx.strokeRect(-18,-38,36,38);
      } else if (fid==='wall') {  // 성벽 강화: 성벽 조각
        ctx.fillStyle='#6b5a44'; ctx.fillRect(-30,-20,60,20);
        ctx.fillStyle='#7a6850';
        for (let k=0;k<4;k++) ctx.fillRect(-30+k*16,-28,10,8);
        ctx.strokeStyle='#3a2f22'; ctx.strokeRect(-30,-20,60,20);
      } else if (fid==='pub') {  // 술집: 간판 달린 집
        ctx.fillStyle='#6a4a2e'; ctx.fillRect(-26,-22,52,22);
        ctx.fillStyle='#a8483a'; ctx.beginPath(); ctx.moveTo(-30,-22); ctx.lineTo(0,-40); ctx.lineTo(30,-22); ctx.closePath(); ctx.fill();
        ctx.fillStyle='#c9a227'; ctx.fillRect(16,-36,10,12);
        ctx.strokeStyle='#3a2f22'; ctx.strokeRect(-26,-22,52,22);
      }
      // 라벨
      ctx.fillStyle='rgba(20,16,11,0.8)'; ctx.fillRect(-34,4,68,16);
      ctx.fillStyle='#e8c96a'; ctx.font='10px "Noto Serif KR",serif'; ctx.textAlign='center';
      ctx.fillText(`${FACILITIES[fid].ko} Lv.${lv}`, 0, 16);
      ctx.restore();
    };
    // 배치 규칙: 시설은 뒤쪽 행부터 (0,0) 순서, +Build는 중간 행, 주둔 스프라이트는 앞쪽 행 전체에 펼침
    const frontRow = GH-1;
    let ti=0;
    for (const fid of active) {
      const i=ti%GW, j=Math.floor(ti/GW);
      drawBuilding(fid, cs.facilities[fid], tile(i,j));
      ti++;
    }
    // +Build 빈 타일 (앞 행 제외, 최대 5개)
    let shown=0;
    for (let idx=ti; idx<GW*GH && shown<5; idx++) {
      const i=idx%GW, j=Math.floor(idx/GW);
      if (j===frontRow) continue;
      const p=tile(i,j);
      ctx.fillStyle='rgba(232,220,192,0.5)'; ctx.font='11px serif'; ctx.textAlign='center';
      ctx.fillText('+Build', p.x, p.y+TH/2+4);
      shown++;
    }
    // 주둔 유닛 스프라이트: 앞 행에 간격을 두고 배치
    const gar = cs.garrison.slice(0,8);
    gar.forEach((gr, gi)=>{
      const col = gi % 5, row = frontRow - Math.floor(gi/5);
      const p = tile(col, Math.max(0,row));
      Sprites.draw(ctx, gr.unitId, 'idle', performance.now()/1000+gi, p.x, p.y+TH/2+8, false, 1.5);
    });
  },
  renderFac(castleId) {
    const cs = State.s.castles[castleId];
    const box = document.getElementById('fac-list');
    box.innerHTML = FACILITY_IDS.map(fid=>{
      const f = FACILITIES[fid]; const lv = cs.facilities[fid]||0;
      const cost = f.cost(lv+1);
      const can = lv<f.max && State.s.gold>=cost.gold;
      return `<div class="row"><span>${f.icon} ${f.ko} Lv.${lv} <span class="dim">${f.desc}</span></span>
        ${lv<f.max?`<button class="btn small" data-fac="${fid}" ${can?'':'disabled'}>건설 ◈${cost.gold}</button>`:'<span class="dim">MAX</span>'}</div>`;
    }).join('');
    box.querySelectorAll('[data-fac]').forEach(b=>b.onclick=()=>{
      const fid=b.dataset.fac; const lv=cs.facilities[fid]||0; const cost=FACILITIES[fid].cost(lv+1);
      if (State.s.gold<cost.gold) return;
      State.s.gold-=cost.gold; cs.facilities[fid]=lv+1; State.save(); App.refresh();
    });
  },
  renderResearch() {
    const box=document.getElementById('research');
    box.innerHTML = [1,2,3].map(t=>{
      if (State.s.research[t]) return `<div class="row"><span>${t}단계 유닛</span><span class="ok">연구 완료</span></div>`;
      const c=RESEARCH_COST[t];
      return `<div class="row"><span>${t}단계 유닛 해금</span>
        <button class="btn small" data-tier="${t}" ${State.canResearch(t)?'':'disabled'}>연구 ◈${c.gold} ✦${c.shards}</button></div>`;
    }).join('') + `<div class="dim small-note">공방 연구소 Lv.1/2/3 필요 (어느 성이든)</div>`;
    box.querySelectorAll('[data-tier]').forEach(b=>b.onclick=()=>{ State.doResearch(+b.dataset.tier); App.refresh(); });
  },
  renderHire() {
    const box=document.getElementById('hire');
    box.innerHTML = State.unlockedUnits().map(u=>{
      const n=State.s.roster[u.id]||0;
      return `<div class="card" data-hire="${u.id}">
        <div class="card-name">${u.ko}</div>
        <div class="card-role">${{melee:'근접',ranged:'원거리',healer:'치유',mage:'마법'}[u.role]}</div>
        <div class="card-stat">HP ${u.hp} / 공 ${u.atk}</div>
        <div class="card-cost">◆ ${u.cost}</div>
        <div class="card-own">보유 ${n}</div></div>`;
    }).join('');
    box.querySelectorAll('[data-hire]').forEach(b=>b.onclick=()=>{
      if (State.hireUnit(b.dataset.hire)) App.refresh();
    });
  },
  renderHeroes(castleId) {
    const cs = State.s.castles[castleId];
    const box = document.getElementById('heroes');
    if (!box) return;
    if (!(cs.facilities.pub||0)) {
      box.innerHTML = '<div class="dim small-note">술집을 건설하면 영웅을 고용할 수 있습니다. 고용한 영웅은 전투에 자동 출전하고 어빌리티 카드를 쓸 수 있습니다.</div>';
      return;
    }
    const hired = State.s.heroes||[];
    box.innerHTML = HEROES.map(h=>{
      const got = hired.includes(h.id);
      const can = State.s.gold>=h.cost.gold && State.s.shards>=h.cost.shards;
      return `<div class="row"><span>♞ ${h.ko} <span class="dim">${h.title} — ${h.ability.ko}: ${h.ability.desc}</span></span>
        ${got?'<span class="ok">고용됨</span>':`<button class="btn small" data-hero="${h.id}" ${can?'':'disabled'}>고용 ◈${h.cost.gold} ✦${h.cost.shards}</button>`}</div>`;
    }).join('');
    box.querySelectorAll('[data-hero]').forEach(b=>b.onclick=()=>{
      const h = HERO_BY_ID[b.dataset.hero]; if (!h) return;
      if (State.s.gold<h.cost.gold || State.s.shards<h.cost.shards) return;
      State.s.gold -= h.cost.gold; State.s.shards -= h.cost.shards;
      (State.s.heroes = State.s.heroes||[]).push(h.id);
      State.addLog(`영웅 ${h.ko} 고용!`); State.save(); App.refresh();
    });
  },
  renderGarrison(castleId) {
    const cs=State.s.castles[castleId];
    const box=document.getElementById('garrison');
    const rosterEntries = Object.entries(State.s.roster).filter(([,n])=>n>0);
    box.innerHTML = `<div class="dim small-note">로스터 유닛을 이 성에 주둔시킵니다 (로스터에서 이동).</div>` +
      cs.garrison.map((g,i)=>`<div class="row"><span>${UNIT_BY_ID[g.unitId]?UNIT_BY_ID[g.unitId].ko:g.unitId} ×${g.count}</span>
        <button class="btn small" data-out="${i}">회수</button></div>`).join('') +
      rosterEntries.map(([id,n])=>`<div class="row"><span>${UNIT_BY_ID[id].ko} (로스터 ${n})</span>
        <button class="btn small" data-in="${id}">주둔</button></div>`).join('');
    box.querySelectorAll('[data-in]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.in;
      if ((State.s.roster[id]||0)<=0) return;
      State.s.roster[id]--;
      const g=cs.garrison.find(g=>g.unitId===id);
      if (g) g.count++; else cs.garrison.push({unitId:id,count:1});
      State.save(); App.refresh();
    });
    box.querySelectorAll('[data-out]').forEach(b=>b.onclick=()=>{
      const i=+b.dataset.out; const g=cs.garrison[i];
      if (UNIT_BY_ID[g.unitId]) State.s.roster[g.unitId]=(State.s.roster[g.unitId]||0)+1;
      g.count--; if (g.count<=0) cs.garrison.splice(i,1);
      State.save(); App.refresh();
    });
  },
};
