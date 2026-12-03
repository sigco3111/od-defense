/* 오드 디펜스 — 세계맵 화면 (원작 DoF2 필드맵 스타일)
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
      <canvas id="map-canvas"></canvas>
      <div id="map-hint">드래그 이동 · 핀치/휠 확대 · 더블탭 전체 보기</div>
      <div id="map-legend">⚑ 부대 위치 · ⚔ 공격 가능 · → 이동 가능 · 파란 숫자 = 주둔 병력</div>
      <div id="map-bottombar">
        <button id="btn-army" class="pill">부대 편성</button>
        <button id="btn-log" class="pill">기록</button>
        <button id="btn-help" class="pill">도움말</button>
        <button id="btn-endday" class="pill primary">다음 날로</button>
      </div>
      <div id="castle-panel" class="panel hidden"></div>`;
    this.cv = document.getElementById('map-canvas');
    this.resize();
    this._onResize = ()=>this.resize();
    window.addEventListener('resize', this._onResize);
    if (this._anim) clearInterval(this._anim);
    this._anim = setInterval(()=>{ if (App.currentName==='map' && !document.hidden) this.draw(); else if (App.currentName!=='map') { clearInterval(this._anim); this._anim=null; } }, 66);
    document.getElementById('btn-endday').onclick = ()=>{ if (typeof Sfx!=='undefined') Sfx.play('day'); State.endDay(); App.refresh(); };
    document.getElementById('btn-army').onclick = ()=>App.show('formation');
    document.getElementById('btn-log').onclick = ()=>this.showLog();
    document.getElementById('btn-help').onclick = ()=>Tutorial.show(0);
    setTimeout(()=>Tutorial.maybeShow(), 600);
    this.attachInput();
    if (!this.bg) { this.bg = new Image(); this.bg.src = 'assets/bg/world.jpg'; this.bg.onload = ()=>{ this.computePositions(); if (!this.view) this.resetView(); this.draw(); }; }
    this.computePositions();
    if (!this.view) this.resetView();
    this.draw();
    if (State.s.over) this.showEnding();
    else if (State.s.pendingRaid) this.showRaid();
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
      <div class="tut-body">${pr.fromName}의 군대가 ${c.name}을(를) 공격했습니다.<br>수비군만으로는 막을 수 없습니다.<br>아우데 ◆${pr.cost}로 증원하면 막아낼 수 있습니다.</div>
      <div class="btnrow">
        <button class="btn primary" id="raid-yes" ${can?'':'disabled'}>증원 (◆${pr.cost})</button>
        <button class="btn ghost" id="raid-no">포기</button>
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
    ov.className = 'overlay';
    ov.innerHTML = `<div class="overlay-box ending-box">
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
  draw() {
    if (!this.cv) return;
    const ctx = this.cv.getContext('2d');
    const W=this.cv.width, H=this.cv.height;
    const v = this.view;
    ctx.fillStyle='#14100b'; ctx.fillRect(0,0,W,H);
    const iw=this.iw(), ih=this.ih();
    if (this.bg && this.bg.complete && this.bg.naturalWidth && v) {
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
      ctx.strokeText(txt, p.x, p.y);
      ctx.fillStyle='rgba(240,225,190,0.9)';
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
        ctx.setLineDash([]); ctx.strokeStyle='rgba(16,10,6,0.85)'; ctx.lineWidth=w+3;
        ctx.beginPath(); ctx.moveTo(sa.x,sa.y); ctx.lineTo(sb.x,sb.y); ctx.stroke();
        // 점선(밝음)
        ctx.setLineDash(hot ? [10,7] : [8,6]); ctx.lineDashOffset = hot ? -off : 0;
        ctx.strokeStyle = hot ? '#ffd24a' : '#ff6a4a'; ctx.lineWidth=w;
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
      this.drawCastle(ctx, p.x, p.y, NATIONS[st.owner].color, !!c.capital, ring, s);
      if (showName) {
        ctx.font='11px "Noto Serif KR",serif'; ctx.textAlign='center';
        const label = c.name;
        const lw = ctx.measureText(label).width+10;
        ctx.fillStyle='rgba(20,16,11,0.75)';
        ctx.beginPath(); ctx.roundRect(p.x-lw/2, p.y+20*s, lw, 15, 4); ctx.fill();
        ctx.fillStyle = mine?'#9adcff':'#e8dcc0';
        ctx.fillText(label, p.x, p.y+20*s+11);
        if (showDur) {
          ctx.fillStyle='rgba(232,220,192,0.85)'; ctx.font='10px serif';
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
  showLog() {
    const panel=document.getElementById('castle-panel');
    panel.classList.remove('hidden');
    panel.innerHTML = `<div class="panel-title">기록</div><div class="panel-body log">` +
      (State.s.log.map(l=>`<div><b>${l.day}일</b> ${l.msg}</div>`).join('')||'<div class="dim">기록 없음</div>') +
      `</div><button class="btn ghost" id="p-close">닫기</button>`;
    document.getElementById('p-close').onclick=()=>panel.classList.add('hidden');
  },
};
