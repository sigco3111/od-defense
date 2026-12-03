/* 컨퀘스트 오브 오드 — 세계맵 화면 (원작 DoF2 필드맵 스타일)
 * 픽셀 대륙 배경 + 성 아이콘(국가색 깃발) + 점선 길 + 내구도 표기 + 우측 성 메뉴
 * 모바일: 월드 좌표계 팬/줌 (드래그 이동, 핀치·휠 확대, 더블탭 초기화) */
const MapScreen = {
  castlePos: {},
  view: null,      // {scale, cx, cy} — 월드(이미지) px 기준 카메라
  mount(el) {
    el.innerHTML = `
      <div class="topbar">
        <span class="map-title">파편 대륙</span>
        <span class="res gold">◈ ${State.s.gold}</span>
        <span class="res aude">◆ ${State.s.aude}</span>
        <span class="res shard">✦ ${State.s.shards}</span>
        <span class="res day">${State.s.day}일차</span>
        <span class="res ap">행동력 ${State.s.ap}/${State.s.apMax}</span>
      </div>
      <div id="map-factions"></div>
      <canvas id="map-canvas"></canvas>
      <div id="map-style-toggle"></div>
      <div id="strat-mode"></div>
      <div id="map-hint">드래그 이동 · 핀치/휠 확대 · 더블탭 전체 보기</div>
      <div id="map-legend">⚑ 부대 위치 · ⚔ 공격 가능 · → 이동 가능 · 파란 숫자 = 주둔 병력</div>
      <div id="map-bottombar">
        <button id="btn-army" class="pill">부대 편성</button>
        <button id="btn-strat" class="pill">위임 OFF</button>
        <button id="btn-dash" class="pill">현황</button>
        <button id="btn-log" class="pill">기록</button>
        <button id="btn-help" class="pill">도움말</button>
        <button id="btn-endday" class="pill primary">다음 날로</button>
      </div>
      <div id="castle-panel" class="panel hidden"></div>`;
    { // 세력별 성 개수
      const cnt = {}; for (const c of CASTLES) { const o = State.s.castles[c.id].owner; cnt[o] = (cnt[o]||0)+1; }
      document.getElementById('map-factions').innerHTML = ['arendel','valheim','seyr','monster'].map(n=>`<span class="${n===State.s.nation?'me':''}"><i style="background:${NATIONS[n].color}"></i>${NATIONS[n].ko.replace(' 공화국','').replace(' 제국','').replace(' 연합','')} <b>${cnt[n]||0}</b></span>`).join('');
    }
    this.cv = document.getElementById('map-canvas');
    this.resize();
    this._onResize = ()=>this.resize();
    window.addEventListener('resize', this._onResize);
    if (this._anim) clearInterval(this._anim);
    this._anim = setInterval(()=>{ if (App.currentName==='map' && !document.hidden) this.draw(); else if (App.currentName!=='map') { clearInterval(this._anim); this._anim=null; } }, 66);
    const sb = document.getElementById('btn-strat');
    const stratOn = ()=>{ try { return localStorage.getItem('od-strategy')==='1'; } catch (e) { return false; } };
    const syncStrat = ()=>{ sb.textContent = stratOn()?'위임 ON':'위임 OFF'; sb.classList.toggle('primary', stratOn()); };
    sb.onclick = ()=>{ try { localStorage.setItem('od-strategy', stratOn()?'0':'1'); } catch (e) {} syncStrat(); this.toast(stratOn()?'전략 위임 ON: 다음 날로 넘길 때마다 AI가 증원·건설·고용을 대신합니다. 공격과 점령은 직접 하세요.':'전략 위임 OFF'); };
    syncStrat();
    const sm = document.getElementById('strat-mode');
    const syncMode = ()=>{ const cur = State.stratMode(); sm.innerHTML = '<em>위임 신중도</em>' + Object.entries(State.STRAT_MODES).map(([k,v])=>`<span data-m="${k}" class="${k===cur?'on':''}">${v.ko}</span>`).join(''); sm.querySelectorAll('span').forEach(el=>el.onclick=()=>{ try { localStorage.setItem('od-strat-mode', el.dataset.m); } catch (e) {} syncMode(); const m=State.STRAT_MODES[el.dataset.m]; this.toast(`위임 신중도 ${m.ko}: 전력이 수비의 ${m.margin}배 이상일 때 하루 ${m.per}회까지 공격`); }); };
    syncMode();
    { const gear = document.createElement('button'); gear.id='deleg-cfg'; gear.className='pill'; gear.textContent='위임 설정'; sm.after(gear); gear.onclick = ()=>this.showDelegCfg(); }
    document.getElementById('btn-endday').onclick = ()=>{
      if (typeof Sfx!=='undefined') Sfx.play('day');
      let acts = null; if (stratOn()) acts = State.delegate();
      if (State.s.pendingDefense) { State.s.pendingEndDay = true; State.save(); BattleScreen.forceAuto = true; App.show('battle',{castleId:State.s.pendingDefense.pr.castleId, defense:true}); return; }
      if (stratOn() && !State.s.over) {
        const tgt = State.delegateAttack();
        if (tgt) { State.s.pendingEndDay = true; State.save(); BattleScreen.forceAuto = true; App.show('battle',{castleId:tgt}); return; }
      }
      const mark = State.s.log[0];
      State.endDay();
      const fresh = []; for (const l of State.s.log) { if (l===mark) break; if (/침공|함락|증원/.test(l.msg)) fresh.push(l.msg); }
      App.refresh();
      if (fresh.length && !acts) setTimeout(()=>MapScreen.toast('적 동향: '+fresh.slice(0,3).join(' / ')), 80);
      if (acts && App.currentName==='map') setTimeout(()=>MapScreen.toast('위임: '+acts.join(' / ')+(fresh.length?' | 적 동향: '+fresh.slice(0,2).join(' / '):'')), 80);
    };
    document.getElementById('btn-army').onclick = ()=>App.show('formation');
    document.getElementById('btn-dash').onclick = ()=>App.show('dash');
    document.getElementById('btn-log').onclick = ()=>this.showLog();
    document.getElementById('btn-help').onclick = ()=>Tutorial.show(0);
    setTimeout(()=>Tutorial.maybeShow(), 600);
    try { this.style = this.style || localStorage.getItem('od-map-style') || 'pixel'; } catch (e) { this.style = this.style || 'pixel'; }
    const tg = document.getElementById('map-style-toggle'); this.updateToggle(tg);
    tg.onclick = ()=>this.setStyle(this.style==='parchment' ? 'pixel' : 'parchment');
    this.attachInput();
    if (!this.bg) { this.bg = new Image(); this.bg.src = 'assets/bg/world.jpg'; this.bg.onload = ()=>{ this.computePositions(); if (!this.view) this.resetView(); this.draw(); }; }
    this.computePositions();
    if (!this.view) this.resetView();
    this.draw();
    if (State.s.pendingDefense) { BattleScreen.forceAuto = true; setTimeout(()=>App.show('battle',{castleId:State.s.pendingDefense.pr.castleId, defense:true}),0); return; }
    if (State.s.pendingEndDay) { State.s.pendingEndDay = false; if (!State.s.over) { const more = State.delegateAttack(); if (more) { State.s.pendingEndDay = true; State.save(); BattleScreen.forceAuto = true; setTimeout(()=>App.show('battle',{castleId:more}),0); return; } State.endDay(); } setTimeout(()=>{ App.refresh(); },0); }
    if (State.s.over) this.showEnding();
    else if (State.s.pendingRaid) { if (localStorage.getItem('od-strategy')==='1') { const a = State.delegate(); App.refresh(); setTimeout(()=>this.toast('위임: '+a.join(' / ')), 80); } else this.showRaid(); }
  },
  /* 캠페인 종료 연출: 통일 엔딩 / 멸망 */
  showRaid() {
    const pr = State.s.pendingRaid, c = CASTLE_BY_ID[pr.castleId];
    if (!pr || document.getElementById('raid-overlay')) return;
    const can = State.s.aude >= pr.cost;
    const ov = document.createElement('div');
    ov.className = 'overlay'; ov.id = 'raid-overlay';
    ov.innerHTML = `<div class="overlay-box tut-box">
      <div class="overlay-title" style="font-size:22px">침공 경보</div>
      <div class="tut-body">${pr.fromName}의 군대가 '${c.name}' 성을 공격했습니다.<br>수비군만으로는 막을 수 없습니다.<br>아우데 ◆${pr.cost}로 증원하면 막아낼 수 있습니다.</div>
      <div class="btnrow">
        <button class="btn primary" id="raid-yes" ${can?'':'disabled'}>증원 (◆${pr.cost})</button>
        <button class="btn ghost" id="raid-no">${State.delegSettings().viewDef?'증원 없이 방어':'포기'}</button>
      </div></div>`;
    document.getElementById('ui').appendChild(ov);
    const done = s=>{ State.resolveRaid(s); App.refresh(); };
    document.getElementById('raid-yes').onclick = ()=>done(true);
    document.getElementById('raid-no').onclick = ()=>done(false);
  },
  showEnding() {
    const s = State.s, st = s.stats || {};
    const won = s.won;
    const ov = document.createElement('div');
    ov.className = 'overlay ending-ov ' + (won?'win':'lose');
    ov.innerHTML = `<div class="ending-art" style="background-image:url(assets/ending/${won?'win':'lose'}.jpg?v=107)"></div><div class="ending-shade"></div><div class="overlay-box ending-box">
      <div class="overlay-title">${won?'대륙 통일':'멸망'}</div>
      <div class="overlay-sub">${won
        ? `${NATIONS[s.nation].ko}의 깃발이 41개 성 모두에 펼쳐졌습니다`
        : `모든 성을 잃고 ${NATIONS[s.nation].ko}의 깃발이 꺾였습니다`}</div>
      <div class="ending-stats">
        <div><span>소요 일수</span><b>${s.day}일</b></div>
        <div><span>전투 승리</span><b>${st.win||0}</b></div>
        <div><span>공격 실패</span><b>${st.lose||0}</b></div>
        <div><span>후퇴</span><b>${st.retreat||0}</b></div>
        <div><span>침공 격퇴</span><b>${st.repel||0}</b></div>
      </div>
      <div class="btnrow">
        ${won?'<button class="btn primary" id="end-challenge">계속 플레이 (챌린지)</button>':''}
        <button class="btn ${won?'':'primary'}" id="end-new">새 게임</button>
        <button class="btn" id="end-title">타이틀로</button>
      </div>${won?'<div class="overlay-sub" style="margin-top:8px;font-size:12px">챌린지: 파편 괴물 봉기가 계속 일어나고 침공이 강해집니다</div>':''}</div>`;
    document.getElementById('ui').appendChild(ov);
    document.getElementById('end-new').onclick = ()=>{ State.wipe(); App.nationSelect(); };
    document.getElementById('end-title').onclick = ()=>App.title();
    const ch = document.getElementById('end-challenge');
    if (ch) ch.onclick = ()=>{ State.s.over = false; State.s.challenge = true; State.addLog('챌린지 모드: 파편 괴물이 다시 일어납니다!'); State.save(); App.refresh(); };
  },
  unmount() {
    if (this._anim) { clearInterval(this._anim); this._anim = null; }
    if (this._onResize) { window.removeEventListener('resize', this._onResize); this._onResize = null; }
    this.detachInput();
  },
  iw() { return (this.bg && this.bg.naturalWidth) || 1600; },
  ih() { return (this.bg && this.bg.naturalHeight) || 1200; },
  coverScale() { return Math.max(this.cv.width / this.iw(), this.cv.height / this.ih()); },
  computePositions() {
    for (const c of CASTLES) this.castlePos[c.id] = { x: c.x / 100 * this.iw(), y: c.y / 100 * this.ih() };
  },
  fitAll() {
    this.view = { scale: this.coverScale(), cx: this.iw() / 2, cy: this.ih() / 2 };
    this.clampView();
  },
  resetView() {
    const cover = this.coverScale();
    const focus = CASTLE_BY_ID[State.s.armyAt] || CASTLES.find(c => c.nation === State.s.nation && c.capital) || CASTLES[0];
    const p = this.castlePos[focus.id] || { x: this.iw() / 2, y: this.ih() / 2 };
    this.view = { scale: cover * 1.9, cx: p.x, cy: p.y };
    this.clampView();
  },
  clampView() {
    const v = this.view, cover = this.coverScale(), iw = this.iw(), ih = this.ih();
    v.scale = Math.max(cover, Math.min(cover * 4.5, v.scale));
    const vw = this.cv.width / v.scale, vh = this.cv.height / v.scale;
    v.cx = vw >= iw ? iw / 2 : Math.max(vw / 2, Math.min(iw - vw / 2, v.cx));
    v.cy = vh >= ih ? ih / 2 : Math.max(vh / 2, Math.min(ih - vh / 2, v.cy));
  },
  toScreen(wx, wy) { const v = this.view; return { x: (wx - v.cx) * v.scale + this.cv.width / 2, y: (wy - v.cy) * v.scale + this.cv.height / 2 }; },
  toWorld(sx, sy) { const v = this.view; return { x: (sx - this.cv.width / 2) / v.scale + v.cx, y: (sy - this.cv.height / 2) / v.scale + v.cy }; },
  resize() {
    const bar = this.cv && this.cv.parentElement.querySelector('.topbar');
    this.cv.width = window.innerWidth;
    this.cv.height = window.innerHeight - (bar ? bar.offsetHeight : 44);
    this.cv.style.height = this.cv.height + 'px';
    if (this.view) this.clampView();
    this.computePositions(); this.draw();
  },
  /* 팬/줌 입력: 1손가락 드래그=이동, 2손가락 핀치=확대, 휠=확대, 더블탭=초기화 */
  attachInput() {
    this.detachInput();
    const el = this.cv, st = this._input = { pts: new Map(), pinchD: 0, moved: 0, downT: 0, lastTap: 0 };
    el.style.touchAction = 'none';
    st.down = (e) => {
      st.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture && el.setPointerCapture(e.pointerId);
      st.moved = 0; st.downT = performance.now();
    };
    st.move = (e) => {
      const p = st.pts.get(e.pointerId);
      if (!p || !this.view) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (st.pts.size === 1) {
        st.moved += Math.abs(dx) + Math.abs(dy);
        if (st.moved > 10) this.hideHint();
        this.view.cx -= dx / this.view.scale;
        this.view.cy -= dy / this.view.scale;
        this.clampView(); this.draw();
      } else if (st.pts.size === 2) {
        const [a, b] = [...st.pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (st.pinchD > 0) this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / st.pinchD);
        st.pinchD = d;
      }
    };
    st.up = (e) => {
      const wasTap = st.pts.size === 1 && st.moved < 10 && performance.now() - st.downT < 500;
      st.pts.delete(e.pointerId); st.pinchD = 0;
      if (wasTap) {
        const now = performance.now();
        const r = this.cv.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        if (now - st.lastTap < 350) { st.lastTap = 0; this.fitAll(); this.draw(); return; }
        st.lastTap = now;
        this.onTap(x, y);
      }
    };
    st.wheel = (e) => {
      e.preventDefault();
      const r = this.cv.getBoundingClientRect();
      this.zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY > 0 ? 0.9 : 1.11);
    };
    el.addEventListener('pointerdown', st.down);
    el.addEventListener('pointermove', st.move);
    el.addEventListener('pointerup', st.up);
    el.addEventListener('pointercancel', st.up);
    el.addEventListener('wheel', st.wheel, { passive: false });
  },
  detachInput() {
    const st = this._input;
    if (!st) return;
    const el = this.cv;
    el.removeEventListener('pointerdown', st.down);
    el.removeEventListener('pointermove', st.move);
    el.removeEventListener('pointerup', st.up);
    el.removeEventListener('pointercancel', st.up);
    el.removeEventListener('wheel', st.wheel);
    this._input = null;
  },
  hideHint() {
    const h = document.getElementById('map-hint');
    if (h) h.style.display = 'none';
  },
  zoomAt(sx, sy, f) {
    if (!this.view) return;
    this.hideHint();
    const w = this.toWorld(sx, sy);
    this.view.scale *= f;
    this.clampView();
    // 줌 기준점이 화면상 같은 자리에 머물도록
    this.view.cx = w.x - (sx - this.cv.width / 2) / this.view.scale;
    this.view.cy = w.y - (sy - this.cv.height / 2) / this.view.scale;
    this.clampView(); this.draw();
  },
  /* 원작 스타일 미니 성 아이콘 */
  drawCastle(ctx, x, y, color, capital, ring, s) {
    ctx.save(); ctx.translate(x,y); ctx.scale(s,s);
    ctx.fillStyle='rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(0,12,22,8,0,0,7); ctx.fill();
    // 상태 링: 내 성=하늘, 몬스터=보라, 적국=적갈
    if (ring) {
      ctx.strokeStyle=ring; ctx.lineWidth=2.5;
      ctx.beginPath(); ctx.ellipse(0,4,26,18,0,0,7); ctx.stroke();
    }
    ctx.shadowColor='rgba(8,6,4,0.85)'; ctx.shadowBlur=3; ctx.shadowOffsetY=1;
    // 본체
    ctx.fillStyle='#9a9ba2'; ctx.fillRect(-16,-6,32,18);
    ctx.fillStyle='#b8b9c0'; ctx.fillRect(-16,-6,32,5);
    // 탑 2개
    for (const tx of [-20,12]) {
      ctx.fillStyle='#82838b'; ctx.fillRect(tx,-16,8,28);
      ctx.fillStyle='#a4a5ad'; ctx.fillRect(tx,-16,8,6);
      ctx.fillStyle='#63646c';
      ctx.fillRect(tx,-20,2,4); ctx.fillRect(tx+3,-20,2,4); ctx.fillRect(tx+6,-20,2,4);
    }
    // 중앙 성루
    ctx.fillStyle='#a2a3ab'; ctx.fillRect(-8,-22,16,16);
    ctx.fillStyle='#bdbec5'; ctx.fillRect(-8,-22,16,4);
    ctx.shadowColor='transparent'; ctx.shadowBlur=0; ctx.shadowOffsetY=0;
    // 문
    ctx.fillStyle='#1e1e22'; ctx.beginPath(); ctx.arc(0,12,5,Math.PI,0); ctx.fill(); ctx.fillRect(-5,12,10,4);
    // 창
    ctx.fillStyle='#3a3a41'; ctx.fillRect(-3,-16,2,3); ctx.fillRect(2,-16,2,3);
    // 깃발
    ctx.strokeStyle='#2e2518'; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.moveTo(0,-22); ctx.lineTo(0,-34); ctx.stroke();
    ctx.fillStyle=color;
    ctx.beginPath(); ctx.moveTo(0,-34); ctx.lineTo(13,-31); ctx.lineTo(0,-28); ctx.closePath(); ctx.fill();
    if (capital) {
      ctx.fillStyle='#e8c96a'; ctx.font='bold 9px serif'; ctx.textAlign='center';
      ctx.fillText('★', 0, -37);
    }
    ctx.restore();
  },
  /* 양피지 지도 배경: 종이 질감 + 세피아 수묵 지형 + 얼룩/접힘선/탄 가장자리 + 이중 테두리·나침반 (1회 생성 후 캐시) */
  getParchment() {
    if (this._par && this._parW === this.iw()) return this._par;
    if (!(this.bg && this.bg.complete && this.bg.naturalWidth)) return null;
    const iw = this.iw(), ih = this.ih();
    const sc = Math.min(1, 1800 / iw), pw = Math.round(iw*sc), ph = Math.round(ih*sc);
    const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
    const c = cv.getContext('2d');
    let seed = 20261204; const rnd = ()=>{ seed = (seed*1664525 + 1013904223) >>> 0; return seed/4294967296; };
    // 바탕색
    const g = c.createLinearGradient(0,0,pw,ph); g.addColorStop(0,'#e6cf9a'); g.addColorStop(0.5,'#dcc287'); g.addColorStop(1,'#d2b676');
    c.fillStyle = g; c.fillRect(0,0,pw,ph);
    // 얼룩(오래된 물자국)
    for (let i=0;i<26;i++) {
      const x=rnd()*pw, y=rnd()*ph, r=40+rnd()*160;
      const rg=c.createRadialGradient(x,y,r*0.2,x,y,r);
      const dark = rnd()<0.6;
      rg.addColorStop(0, dark?'rgba(120,80,30,0.10)':'rgba(255,240,200,0.12)'); rg.addColorStop(0.8, dark?'rgba(120,80,30,0.04)':'rgba(255,240,200,0.04)'); rg.addColorStop(1,'rgba(0,0,0,0)');
      c.fillStyle=rg; c.fillRect(x-r,y-r,r*2,r*2);
    }
    // 섬유질/결
    for (let i=0;i<9000;i++) {
      const x=rnd()*pw, y=rnd()*ph, l=4+rnd()*16, a=rnd()*Math.PI;
      c.strokeStyle = rnd()<0.5 ? 'rgba(110,75,35,0.07)' : 'rgba(255,245,215,0.09)'; c.lineWidth=0.6+rnd()*0.8;
      c.beginPath(); c.moveTo(x,y); c.lineTo(x+Math.cos(a)*l, y+Math.sin(a)*l); c.stroke();
    }
    // 점 얼룩(곰팡이 반점)
    for (let i=0;i<1400;i++) {
      c.fillStyle = rnd()<0.7 ? 'rgba(90,55,20,'+(0.05+rnd()*0.12)+')' : 'rgba(255,248,225,'+(0.05+rnd()*0.1)+')';
      c.beginPath(); c.arc(rnd()*pw, rnd()*ph, 0.5+rnd()*1.6, 0, 7); c.fill();
    }
    // 세피아 수묵 지형 (월드 이미지를 명도 기반 갈색 잉크로 변환해 곱하기 합성)
    const tc = document.createElement('canvas'); tc.width = pw; tc.height = ph;
    const tx = tc.getContext('2d'); tx.drawImage(this.bg, 0, 0, pw, ph);
    try {
      const im = tx.getImageData(0,0,pw,ph), d = im.data;
      for (let i=0;i<d.length;i+=4) {
        let l = (0.3*d[i] + 0.59*d[i+1] + 0.11*d[i+2]) / 255;
        l = Math.min(1, Math.max(0, (l-0.12)*1.25));        // 대비
        const k = 0.60 + 0.40*l;                              // 0.5(짙은 잉크)~1(종이)
        d[i]   = 255*(0.93*k + 0.07*(1-l)*0.6);
        d[i+1] = 255*(0.80*k);
        d[i+2] = 255*(0.58*k);
        d[i+3] = 255;
      }
      tx.putImageData(im,0,0);
      c.globalCompositeOperation='multiply'; c.globalAlpha=0.62; c.drawImage(tc,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over';
    } catch (e) {}
    // 접힘선(가로·세로 한 줄씩)
    for (const [x0,y0,x1,y1] of [[pw*0.5,0,pw*0.5,ph],[0,ph*0.5,pw,ph*0.5]]) {
      c.strokeStyle='rgba(70,45,18,0.13)'; c.lineWidth=2; c.beginPath(); c.moveTo(x0,y0); c.lineTo(x1,y1); c.stroke();
      c.strokeStyle='rgba(255,246,220,0.16)'; c.lineWidth=2; c.beginPath(); c.moveTo(x0+1.5,y0+1.5); c.lineTo(x1+1.5,y1+1.5); c.stroke();
    }
    // 탄 가장자리(비네트)
    const vg=c.createRadialGradient(pw/2,ph/2,Math.min(pw,ph)*0.35,pw/2,ph/2,Math.hypot(pw,ph)*0.55);
    vg.addColorStop(0,'rgba(60,30,8,0)'); vg.addColorStop(0.7,'rgba(70,36,10,0.22)'); vg.addColorStop(1,'rgba(40,18,4,0.62)');
    c.fillStyle=vg; c.fillRect(0,0,pw,ph);
    for (const [a0,b0,a1,b1] of [[0,0,pw,0],[0,ph,pw,ph],[0,0,0,ph],[pw,0,pw,ph]]) {
      const eg=c.createLinearGradient(a0,b0,a0===a1?(a0===0?36:pw-36):a0,b0===b1?(b0===0?36:ph-36):b0);
      eg.addColorStop(0,'rgba(45,20,4,0.55)'); eg.addColorStop(1,'rgba(45,20,4,0)');
      c.fillStyle=eg;
      if (b0===b1) c.fillRect(0, b0===0?0:ph-36, pw, 36); else c.fillRect(a0===0?0:pw-36, 0, 36, ph);
    }
    // 이중 잉크 테두리 + 모서리 장식
    const m = Math.round(pw*0.012)+8;
    c.strokeStyle='rgba(60,36,14,0.85)'; c.lineWidth=3; c.strokeRect(m,m,pw-2*m,ph-2*m);
    c.lineWidth=1.2; c.strokeRect(m+8,m+8,pw-2*m-16,ph-2*m-16);
    for (const [cx,cy] of [[m,m],[pw-m,m],[m,ph-m],[pw-m,ph-m]]) {
      c.save(); c.translate(cx,cy); c.fillStyle='rgba(70,40,14,0.9)'; c.rotate(Math.PI/4); c.fillRect(-7,-7,14,14);
      c.fillStyle='rgba(222,196,138,1)'; c.fillRect(-3.5,-3.5,7,7); c.restore();
    }
    // 나침반 장미 (우하단)
    const rx=pw-m-70, ry=ph-m-70, R=46;
    c.save(); c.translate(rx,ry);
    c.strokeStyle='rgba(60,36,14,0.85)'; c.lineWidth=1.5; c.beginPath(); c.arc(0,0,R,0,7); c.stroke(); c.beginPath(); c.arc(0,0,R*0.72,0,7); c.stroke();
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4 - Math.PI/2, long=i%2===0, L=long?R*1.25:R*0.8;
      c.fillStyle = long ? 'rgba(70,32,12,0.92)' : 'rgba(110,70,32,0.85)';
      c.beginPath(); c.moveTo(Math.cos(a)*L, Math.sin(a)*L); c.lineTo(Math.cos(a+0.28)*R*0.22, Math.sin(a+0.28)*R*0.22); c.lineTo(Math.cos(a-0.28)*R*0.22, Math.sin(a-0.28)*R*0.22); c.closePath(); c.fill();
    }
    c.fillStyle='rgba(60,30,10,0.95)'; c.font='bold 15px "Noto Serif KR",serif'; c.textAlign='center'; c.textBaseline='middle';
    c.fillText('N',0,-R*1.25-11); c.restore();
    this._par = cv; this._parW = iw;
    return cv;
  },
  /* 고지도풍 성: 잉크 윤곽 + 연갈색 채색 + 국가색 밀랍 인장 */
  drawInkCastle(ctx, x, y, color, capital, mine, s) {
    ctx.save(); ctx.translate(x,y); ctx.scale(s,s);
    // 바닥 그림자 (번진 잉크)
    ctx.fillStyle='rgba(60,34,12,0.28)'; ctx.beginPath(); ctx.ellipse(0,13,24,7,0,0,7); ctx.fill();
    const ink='#34210f', fill='#d4bb86', fill2='#bda36c';
    ctx.lineJoin='round'; ctx.lineWidth=1.8; ctx.strokeStyle=ink;
    const box=(bx,by,bw,bh,f)=>{ ctx.fillStyle=f; ctx.fillRect(bx,by,bw,bh); ctx.strokeRect(bx,by,bw,bh); };
    box(-16,-6,32,18,fill);
    for (const tx of [-21,13]) {
      box(tx,-16,8,28,fill2);
      for (const k of [0,3,6]) { ctx.fillStyle=ink; ctx.fillRect(tx+k,-20,2,4); }
    }
    box(-8,-23,16,17,fill);
    for (const k of [-8,-3,2,6]) { ctx.fillStyle=ink; ctx.fillRect(k,-26,3,3); }
    // 문·창
    ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(0,12,5,Math.PI,0); ctx.fill(); ctx.fillRect(-5,12,10,4);
    ctx.fillRect(-3,-17,2,4); ctx.fillRect(2,-17,2,4);
    // 음영 해칭
    ctx.strokeStyle='rgba(52,33,15,0.55)'; ctx.lineWidth=0.9;
    for (let i=0;i<5;i++){ ctx.beginPath(); ctx.moveTo(-14+i*3,-4); ctx.lineTo(-16+i*3,4); ctx.stroke(); }
    // 밀랍 인장(국가색)
    const sx=17, sy=-22;
    ctx.fillStyle=color; ctx.strokeStyle='rgba(30,16,6,0.9)'; ctx.lineWidth=1.4;
    ctx.beginPath(); for(let i=0;i<10;i++){ const a=i*Math.PI/5, r=i%2?7.5:9; ctx.lineTo(sx+Math.cos(a)*r, sy+Math.sin(a)*r);} ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.arc(sx-2,sy-2,2.6,0,7); ctx.fill();
    if (capital) { ctx.fillStyle='#8a1a0e'; ctx.font='bold 11px serif'; ctx.textAlign='center'; ctx.fillText('✦', 0, -29); }
    if (mine) { ctx.strokeStyle='rgba(20,70,120,0.85)'; ctx.lineWidth=2; ctx.setLineDash([4,3]); ctx.beginPath(); ctx.ellipse(0,4,27,19,0,0,7); ctx.stroke(); ctx.setLineDash([]); }
    ctx.restore();
  },
  setStyle(st) {
    this.style = st; try { localStorage.setItem('od-map-style', st); } catch (e) {}
    const b = document.getElementById('map-style-toggle'); if (b) this.updateToggle(b);
    this.draw();
  },
  updateToggle(b) {
    b.innerHTML = `<span class="${this.style==='pixel'?'on':''}">현재 맵</span><span class="${this.style==='parchment'?'on':''}">양피지</span>`;
  },
  draw() {
    if (!this.cv) return;
    const ctx = this.cv.getContext('2d');
    const W=this.cv.width, H=this.cv.height;
    const v = this.view;
    ctx.fillStyle='#14100b'; ctx.fillRect(0,0,W,H);
    const iw=this.iw(), ih=this.ih();
    const par = this.style==='parchment';
    if (par && this.bg && this.bg.complete && this.bg.naturalWidth && v) {
      ctx.fillStyle='#2a1c10'; ctx.fillRect(0,0,W,H);
      const o = this.toScreen(0,0), pc = this.getParchment();
      if (pc) ctx.drawImage(pc, o.x, o.y, iw*v.scale, ih*v.scale);
    } else if (this.bg && this.bg.complete && this.bg.naturalWidth && v) {
      const o = this.toScreen(0,0);
      ctx.drawImage(this.bg, o.x, o.y, iw*v.scale, ih*v.scale);
      ctx.fillStyle='rgba(20,14,8,0.12)'; ctx.fillRect(o.x, o.y, iw*v.scale, ih*v.scale);
    } else { ctx.fillStyle='#241b12'; ctx.fillRect(0,0,W,H); }
    if (!v) return;
    const z = v.scale / this.coverScale();   // 1 = 전체 보기
    // 지역 라벨
    const regionFs = Math.max(11, Math.min(19, 30*v.scale));
    ctx.font=`italic ${regionFs}px "Noto Serif KR",serif`; ctx.textAlign='center';
    ctx.lineWidth=3; ctx.strokeStyle='rgba(20,14,8,0.8)';
    for (const [txt,fx,fy] of [['서풍 평원',0.14,0.72],['파편 산맥',0.50,0.47],['북부 설원',0.47,0.10],['동부 황야',0.84,0.52]]) {
      const p = this.toScreen(fx*iw, fy*ih);
      if (par) { ctx.strokeStyle='rgba(235,216,170,0.85)'; }
      ctx.strokeText(txt, p.x, p.y);
      ctx.fillStyle = par ? 'rgba(74,44,18,0.88)' : 'rgba(240,225,190,0.9)';
      ctx.fillText(txt, p.x, p.y);
    }
    // 길: 어두운 외곽선 + 밝은 주황 점선. 부대가 있는 성에서 나가는 길은 금색 굵은 선 + 흐르는 점선
    const army = State.s.armyAt, off = (performance.now()/45) % 24, lw = Math.max(3, 2.2 + 0.9*Math.min(z,2.2));
    const drawEdges = (hot)=>{
      for (const [a,b] of EDGES) {
        const isHot = a===army || b===army;
        if (isHot !== hot) continue;
        const pa=this.castlePos[a], pb=this.castlePos[b];
        if (!pa||!pb) continue;
        const sa=this.toScreen(pa.x,pa.y+8), sb=this.toScreen(pb.x,pb.y+8);
        if ((sa.x<-60&&sb.x<-60)||(sa.x>W+60&&sb.x>W+60)||(sa.y<-60&&sb.y<-60)||(sa.y>H+60&&sb.y>H+60)) continue;
        const w = hot ? lw*1.5 : lw;
        // 외곽선(어두움)
        ctx.setLineDash([]); ctx.strokeStyle = par ? 'rgba(238,222,178,0.8)' : 'rgba(16,10,6,0.85)'; ctx.lineWidth=w+3;
        ctx.beginPath(); ctx.moveTo(sa.x,sa.y); ctx.lineTo(sb.x,sb.y); ctx.stroke();
        // 점선(밝음)
        ctx.setLineDash(hot ? [10,7] : [8,6]); ctx.lineDashOffset = hot ? -off : 0;
        ctx.strokeStyle = par ? (hot ? '#9c1c10' : '#5a3a1c') : (hot ? '#ffd24a' : '#ff6a4a'); ctx.lineWidth=w;
        ctx.beginPath(); ctx.moveTo(sa.x,sa.y); ctx.lineTo(sb.x,sb.y); ctx.stroke();
      }
    };
    drawEdges(false); drawEdges(true);
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    // 성
    const showName = z > 1.12, showDur = z > 1.7;
    for (const c of CASTLES) {
      const wp=this.castlePos[c.id]; if(!wp) continue;
      const p=this.toScreen(wp.x, wp.y);
      if (p.x<-60||p.x>W+60||p.y<-70||p.y>H+60) continue;
      const st=State.s.castles[c.id];
      const mine = st.owner===State.s.nation;
      const ring = mine ? 'rgba(126,200,232,0.9)' : (st.owner==='monster' ? 'rgba(176,122,232,0.85)' : 'rgba(224,120,90,0.85)');
      const s = (c.capital?1.25:1.0) * (0.62 + 0.20*Math.min(z,2.6));
      if (par) this.drawInkCastle(ctx, p.x, p.y, NATIONS[st.owner].color, !!c.capital, mine, s);
      else this.drawCastle(ctx, p.x, p.y, NATIONS[st.owner].color, !!c.capital, ring, s);
      if (showName) {
        ctx.font='11px "Noto Serif KR",serif'; ctx.textAlign='center';
        const label = c.name;
        const lw = ctx.measureText(label).width+10;
        ctx.fillStyle = par ? 'rgba(240,226,184,0.82)' : 'rgba(20,16,11,0.75)';
        ctx.beginPath(); ctx.roundRect(p.x-lw/2, p.y+20*s, lw, 15, 4); ctx.fill();
        if (par) { ctx.strokeStyle='rgba(90,58,28,0.6)'; ctx.lineWidth=1; ctx.stroke(); }
        ctx.fillStyle = par ? (mine?'#0f3a5c':'#3a2410') : (mine?'#9adcff':'#e8dcc0');
        ctx.fillText(label, p.x, p.y+20*s+11);
        if (showDur) {
          ctx.fillStyle = par ? '#4a3017' : 'rgba(232,220,192,0.85)'; ctx.font='10px serif';
          ctx.fillText('내구 '+State.wallMax(c.id), p.x, p.y+20*s+24);
        }
      }
      // 주둔 병력 배지 (내 성): 성 좌상단 원형 숫자
      const br = Math.max(8, 8.5*s);
      if (mine) {
        const n = st.garrison.reduce((a,g)=>a+g.count,0);
        const bx = p.x-20*s, by = p.y-18*s;
        ctx.fillStyle='rgba(20,16,11,0.88)'; ctx.strokeStyle='#7ec8e8'; ctx.lineWidth=1.5;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        ctx.fillStyle='#bfe6f7'; ctx.font='bold '+Math.round(br*1.2)+'px serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText(String(n), bx, by+1); ctx.textBaseline='alphabetic';
      }
      // 부대 위치 표시: 금색 큰 배지 (현재 부대가 있는 성)
      if (State.s.armyAt===c.id) {
        const fx = p.x+22*s, fy = p.y-18*s, fr = br*1.25;
        ctx.fillStyle='rgba(60,44,12,0.95)'; ctx.strokeStyle='#e8c96a'; ctx.lineWidth=2;
        ctx.beginPath(); ctx.arc(fx, fy, fr, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        ctx.fillStyle='#ffe08a'; ctx.font='bold '+Math.round(fr*1.35)+'px serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText('⚑', fx, fy+1); ctx.textBaseline='alphabetic';
      } else if (!mine && State.neighbors(State.s.armyAt).includes(c.id)) {
        // 부대에서 바로 공격 가능한 인접 적 성
        const fx = p.x+22*s, fy = p.y-18*s, fr = br;
        ctx.fillStyle='rgba(70,18,12,0.92)'; ctx.strokeStyle='#e8785a'; ctx.lineWidth=1.5;
        ctx.beginPath(); ctx.arc(fx, fy, fr, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        ctx.fillStyle='#ffb09a'; ctx.font='bold '+Math.round(fr*1.2)+'px serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText('⚔', fx, fy+1); ctx.textBaseline='alphabetic';
      } else if (mine && State.neighbors(State.s.armyAt).includes(c.id)) {
        // 부대 이동 가능한 인접 내 성
        const fx = p.x+22*s, fy = p.y-18*s, fr = br*0.9;
        ctx.strokeStyle='#e8c96a'; ctx.lineWidth=1.5; ctx.setLineDash([3,2]);
        ctx.beginPath(); ctx.arc(fx, fy, fr, 0, Math.PI*2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle='#e8c96a'; ctx.font=Math.round(fr*1.2)+'px serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText('→', fx, fy+1); ctx.textBaseline='alphabetic';
      }
    }
  },
  onTap(x, y) {
    const w = this.toWorld(x, y);
    let best=null, bestD=1e9;
    for (const c of CASTLES) {
      const p=this.castlePos[c.id]; if(!p) continue;
      const d=Math.hypot(w.x-p.x, w.y-p.y);
      if (d<bestD) { bestD=d; best=c; }
    }
    if (best && bestD < 130) { this.openCastle(best); return; }
    document.getElementById('castle-panel').classList.add('hidden');
  },
  openCastle(c) {
    const st = State.s.castles[c.id];
    const panel = document.getElementById('castle-panel');
    panel.classList.remove('hidden');
    const mine = st.owner===State.s.nation;
    const adj = State.neighbors(State.s.armyAt).includes(c.id) || State.s.armyAt===c.id;
    let html = `<div class="panel-title" style="border-color:${NATIONS[st.owner].color}">${c.name} <span class="sub">${NATIONS[st.owner].ko}</span></div>`;
    html += `<div class="panel-body">`;
    html += `<div>주둔: ${st.garrison.map(g=>`${UNIT_BY_ID[g.unitId]?UNIT_BY_ID[g.unitId].ko:g.unitId}×${g.count}`).join(', ')||'없음'}</div>`;
    html += `<div>내구도: ${State.wallMax(c.id)} / 보급: ${st.supply}</div>`;
    if (mine) {
      html += `<div class="btnrow col">
        <button class="btn" id="p-manage">개발</button>
        ${State.s.armyAt!==c.id && adj?'<button class="btn" id="p-move">부대 이동</button>':''}
      </div>`;
    } else {
      const canAttack = adj && State.s.ap>0 && State.s.formation.length>0;
      html += `<div>예상 전력: ${'▮'.repeat(Math.min(5,Math.max(1,Math.ceil(st.garrison.reduce((a,g)=>a+g.count,0)/3))))}</div>`;
      html += `<div class="btnrow col">${canAttack?'<button class="btn danger" id="p-attack">전쟁 (행동력 1)</button>':'<span class="dim">'+(State.s.ap<=0?'행동력 부족':State.s.armyAt===c.id?'':'부대가 인접 성에 있어야 합니다')+'</span>'}</div>`;
    }
    html += `<button class="btn ghost" id="p-close">닫기</button></div>`;
    panel.innerHTML = html;
    document.getElementById('p-close').onclick = ()=>panel.classList.add('hidden');
    const manage=document.getElementById('p-manage'); if(manage) manage.onclick=()=>App.show('castle',{castleId:c.id});
    const mv=document.getElementById('p-move'); if(mv) mv.onclick=()=>{ State.s.armyAt=c.id; State.save(); panel.classList.add('hidden'); this.resetView(); this.draw(); };
    const atk=document.getElementById('p-attack'); if(atk) atk.onclick=()=>{
      // 출전 비용 경고: 가장 싼 분대도 못 내면 즉시 패배가 되므로 입장 전 차단
      const SQUAD=3;
      let minCost=Infinity;
      for (let i=0;i<State.s.formation.length;i+=SQUAD) {
        const cost = State.s.formation.slice(i,i+SQUAD).reduce((a,id)=>a+(UNIT_BY_ID[id]?UNIT_BY_ID[id].cost:50),0);
        if (cost<minCost) minCost=cost;
      }
      if (State.s.aude < minCost) {
        const warn = document.createElement('div');
        warn.className='warn';
        warn.textContent = `오드가 부족합니다. 출전에 최소 ◆${minCost} 필요 (보유 ◆${State.s.aude}). 오드 생산소를 짓거나 하루를 넘겨 오드를 모으세요.`;
        const body = panel.querySelector('.panel-body');
        panel.querySelectorAll('.warn').forEach(w=>w.remove());
        body.insertBefore(warn, body.lastChild);
        return;
      }
      State.s.ap--; State.save();
      App.show('battle',{castleId:c.id});
    };
  },
  toast(msg) {
    let t = document.getElementById('map-toast');
    if (!t) { t = document.createElement('div'); t.id='map-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(this._tt); this._tt = setTimeout(()=>t.classList.remove('show'), 6000);
  },
  showDelegCfg() {
    const old = document.getElementById('deleg-ov'); if (old) old.remove();
    const ov = document.createElement('div'); ov.id='deleg-ov'; ov.className='overlay';
    const ITEMS = [['raid','침공 증원'],['build','시설 건설'],['research','연구'],['hero','영웅 고용'],['hire','유닛 고용'],['attack','공격·점령']];
    const FOCUS = [['balanced','균형'],['build','시설 우선'],['research','연구 우선'],['hire','고용 우선']];
    const draw = ()=>{
      const c = State.delegSettings();
      ov.innerHTML = `<div class="overlay-box deleg"><h3>전략 위임 설정</h3>
        <div class="dg-label">우선순위</div><div class="dg-row">${FOCUS.map(([k,v])=>`<span data-f="${k}" class="chip ${c.focus===k?'on':''}">${v}</span>`).join('')}</div>
        <div class="dg-label">위임할 항목 (끄면 직접 관리)</div><div class="dg-row">${ITEMS.map(([k,v])=>`<span data-k="${k}" class="chip ${c[k]?'on':''}">${v}</span>`).join('')}</div>
        <div class="dg-label">방어전 보기 (침공 시 전투 화면으로 관전)</div><div class="dg-row"><span data-vd="1" class="chip ${c.viewDef?'on':''}">ON</span><span data-vd="0" class="chip ${c.viewDef?'':'on'}">OFF</span></div>
        <div class="dg-note">시설 우선: 예비비를 줄이고 건설을 늘림 · 연구 우선: 공방·연구를 먼저, 파편을 영웅 몫으로 남기지 않음 · 고용 우선: 하루 고용 수 +2</div>
        <div class="dg-actions"><button class="btn primary" id="dg-all">모두 위임</button><button class="btn ghost" id="dg-close">닫기</button></div></div>`;
      ov.querySelectorAll('[data-f]').forEach(e=>e.onclick=()=>{ State.setDelegSettings({focus:e.dataset.f}); draw(); });
      ov.querySelectorAll('[data-vd]').forEach(e=>e.onclick=()=>{ State.setDelegSettings({viewDef:+e.dataset.vd}); draw(); });
      ov.querySelectorAll('[data-k]').forEach(e=>e.onclick=()=>{ const k=e.dataset.k; State.setDelegSettings({[k]: State.delegSettings()[k]?0:1}); draw(); });
      ov.querySelector('#dg-all').onclick = ()=>{ State.setDelegSettings({raid:1,build:1,research:1,hero:1,hire:1,attack:1,focus:'balanced'}); try { localStorage.setItem('od-strategy','1'); } catch (e) {} ov.remove(); App.refresh(); setTimeout(()=>MapScreen.toast('모두 위임: 침공·시설·연구·영웅·고용·공격을 AI가 맡습니다'),80); };
      ov.querySelector('#dg-close').onclick = ()=>ov.remove();
    };
    draw(); document.getElementById('ui').appendChild(ov);
  },
  showLog() {
    const panel=document.getElementById('castle-panel');
    panel.classList.remove('hidden');
    panel.innerHTML = `<div class="panel-title">기록</div><div class="panel-body log">` +
      (State.s.log.map(l=>`<div><b>${l.day}일</b> ${l.msg}</div>`).join('')||'<div class="dim">기록 없음</div>') +
      `</div><button class="btn ghost" id="p-close">닫기</button>`;
    document.getElementById('p-close').onclick=()=>panel.classList.add('hidden');
  },
};
