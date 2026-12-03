/* 컨퀘스트 오브 오드 — 성 관리 화면 (시설 건설, 연구, 유닛 고용, 주둔 배치) */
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
    // 생성 이미지 에셋: 성채 안뜰 배경 + 시설별 건물 (assets/village)
    const A = this._assets || (this._assets = {});
    const need = ['bg', ...FACILITY_IDS];
    for (const k of need) if (!A[k]) {
      const im = new Image(); im.src = 'assets/village/' + k + (k==='bg'?'.jpg':'.png') + '?v=84';
      im.onload = ()=>{ if (document.getElementById('castle-view')===cv) this.drawView(castleId); };
      A[k] = im;
    }
    const ready = (k)=>A[k] && A[k].complete && A[k].naturalWidth>0;
    if (ready('bg')) ctx.drawImage(A.bg, 0, 0, 960, 360);
    else { ctx.fillStyle='#2a2016'; ctx.fillRect(0,0,960,360); }
    // 시설별 고정 슬롯 (바닥 중심 좌표)
    const SLOT = {wall:[275,200], aude_mine:[405,176], workshop:[560,176], barracks:[690,200], market:[360,252], pub:[605,252]};
    const BH = 104;
    const order = FACILITY_IDS.slice().sort((x,y)=>SLOT[x][1]-SLOT[y][1]);
    for (const fid of order) {
      const lv = cs.facilities[fid]||0, [sx,sy] = SLOT[fid];
      if (!ready(fid)) continue;
      const mx = FACILITIES[fid].max||3; const lk = lv? (lv-1)/Math.max(1,mx-1):0;
      const im = A[fid]; const h = BH*(fid==='wall'?0.95:1)*(lv? 0.88+0.20*lk:1), w = h*im.naturalWidth/im.naturalHeight;
      // 바닥 그림자
      ctx.save(); ctx.fillStyle = lv? 'rgba(0,0,0,0.30)':'rgba(0,0,0,0.12)';
      ctx.beginPath(); ctx.ellipse(sx, sy-2, w*0.42, 9, 0, 0, 7); ctx.fill(); ctx.restore();
      ctx.save(); if (!lv) { ctx.globalAlpha = 0.28; ctx.filter = 'grayscale(0.9) brightness(0.9)'; }
      ctx.drawImage(im, sx-w/2, sy-h, w, h); ctx.restore();
      if (lv) {
        // 레벨별 외형: 높을수록 크고, 금빛 윤곽 + 깃발 + 횃불 불빛
        if (lk>0) { ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.10+0.12*lk; ctx.filter='sepia(1) saturate(2.5) brightness(1.1)'; ctx.drawImage(im, sx-w/2, sy-h, w, h); ctx.restore(); }
        const t = performance.now()/1000;
        for (let k=0;k<Math.min(lv,mx);k++) {
          const fx = sx - w*0.34 + k*13, fy = sy - h*0.92 + (k%2)*5;
          ctx.strokeStyle='#5a4326'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(fx,fy); ctx.lineTo(fx,fy-20); ctx.stroke();
          const wv = Math.sin(t*3+k)*2;
          ctx.fillStyle = lv>=mx ? '#e0b83a' : '#a83a2a';
          ctx.beginPath(); ctx.moveTo(fx,fy-20); ctx.lineTo(fx+11,fy-17+wv); ctx.lineTo(fx,fy-12); ctx.fill();
        }
        if (lv>=2) { for (const dx of [-w*0.40, w*0.40]) { const gx=sx+dx, gy=sy-8; const fl=0.6+0.4*Math.sin(t*9+dx);
          const gr=ctx.createRadialGradient(gx,gy-6,1,gx,gy-6,16*(0.7+0.3*lk)); gr.addColorStop(0,'rgba(255,200,90,'+(0.55*fl)+')'); gr.addColorStop(1,'rgba(255,160,40,0)');
          ctx.fillStyle=gr; ctx.fillRect(gx-18,gy-24,36,36); ctx.fillStyle='#ffd27a'; ctx.fillRect(gx-1,gy-8,2,5); } }
      }
      // 라벨
      const label = lv ? `${FACILITIES[fid].ko} Lv.${lv}` : `+ ${FACILITIES[fid].ko}`;
      ctx.font = 'bold 12px "Noto Serif KR",serif'; ctx.textAlign='center';
      const tw = ctx.measureText(label).width + 16;
      ctx.fillStyle = lv ? 'rgba(20,14,8,0.82)' : 'rgba(20,14,8,0.6)';
      ctx.beginPath(); ctx.roundRect(sx-tw/2, sy+2, tw, 19, 9); ctx.fill();
      ctx.strokeStyle = lv ? '#c9a227' : 'rgba(201,162,39,0.5)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = lv ? '#f0d88a' : '#b8a888'; ctx.fillText(label, sx, sy+16);
    }
    // 주둔 유닛 스프라이트: 안뜰 앞쪽에 가로로 배치
    const gar = cs.garrison.slice(0,8);
    gar.forEach((gr, gi)=>{
      const x = 480 + (gi-(gar.length-1)/2)*78, y = 322 + (gi%2)*6;
      Sprites.draw(ctx, gr.unitId, 'idle', performance.now()/1000+gi, x, y, false, 1.5);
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
