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
        <section><h3>시설</h3><div id="fac-list"></div></section>
        <section><h3>연구</h3><div id="research"></div></section>
        <section><h3>유닛 고용 (오드 소모)</h3><div id="hire" class="grid"></div></section>
        <section><h3>주둔 편성</h3><div id="garrison"></div></section>
      </div>`;
    document.getElementById('back').onclick = ()=>App.show('map');
    this.renderFac(opts.castleId); this.renderResearch(); this.renderHire(); this.renderGarrison(opts.castleId);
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
