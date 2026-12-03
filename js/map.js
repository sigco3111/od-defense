/* 오드 디펜스 — 세계맵 화면 */
const MapScreen = {
  castlePos: {},   // id -> {x,y} (canvas px)
  mount(el) {
    el.innerHTML = `
      <div class="topbar">
        <span class="res gold">◈ ${State.s.gold}</span>
        <span class="res aude">◆ ${State.s.aude}</span>
        <span class="res shard">✦ ${State.s.shards}</span>
        <span class="res day">${State.s.day}일차</span>
        <span class="res ap">행동력 ${State.s.ap}/${State.s.apMax}</span>
        <button id="btn-endday" class="btn small">하루 종료</button>
        <button id="btn-army" class="btn small">부대</button>
        <button id="btn-log" class="btn small">기록</button>
      </div>
      <canvas id="map-canvas"></canvas>
      <div id="castle-panel" class="panel hidden"></div>`;
    const cv = document.getElementById('map-canvas');
    this.cv = cv;
    this.resize();
    window.addEventListener('resize', ()=>this.resize());
    document.getElementById('btn-endday').onclick = ()=>{ State.endDay(); App.refresh(); };
    document.getElementById('btn-army').onclick = ()=>App.show('formation');
    document.getElementById('btn-log').onclick = ()=>this.showLog();
    cv.addEventListener('click', e=>this.onTap(e));
    this.bg = new Image(); this.bg.src = 'assets/bg/world.jpg';
    this.bg.onload = ()=>this.draw();
  },
  resize() {
    const cv = this.cv;
    cv.width = window.innerWidth; cv.height = window.innerHeight - 44;
    this.computePositions(); this.draw();
  },
  computePositions() {
    const W=this.cv.width, H=this.cv.height;
    for (const c of CASTLES) this.castlePos[c.id] = {x: c.x/100*W, y: c.y/100*H};
  },
  draw() {
    const ctx = this.cv.getContext('2d');
    const W=this.cv.width, H=this.cv.height;
    if (this.bg && this.bg.complete && this.bg.naturalWidth) ctx.drawImage(this.bg,0,0,W,H);
    else { ctx.fillStyle='#1a1410'; ctx.fillRect(0,0,W,H); }
    // 이동로
    ctx.strokeStyle='rgba(201,162,39,0.35)'; ctx.lineWidth=2;
    for (const [a,b] of EDGES) {
      const pa=this.castlePos[a], pb=this.castlePos[b];
      if (!pa||!pb) continue;
      ctx.beginPath(); ctx.moveTo(pa.x,pa.y); ctx.lineTo(pb.x,pb.y); ctx.stroke();
    }
    // 성 노드
    for (const c of CASTLES) {
      const p=this.castlePos[c.id]; if(!p) continue;
      const st=State.s.castles[c.id];
      const color=NATIONS[st.owner].color;
      const r = c.capital?16:12;
      ctx.beginPath(); ctx.arc(p.x,p.y,r,0,7);
      ctx.fillStyle=color; ctx.fill();
      ctx.lineWidth = st.owner===State.s.nation?3:2;
      ctx.strokeStyle = st.owner===State.s.nation?'#ffe9a8':'#000';
      ctx.stroke();
      if (c.capital) { ctx.fillStyle='#fff'; ctx.font='bold 10px serif'; ctx.textAlign='center'; ctx.fillText('★',p.x,p.y+4); }
      if (State.s.armyAt===c.id) { ctx.font='14px serif'; ctx.fillText('⚑',p.x,p.y-r-4); }
      ctx.fillStyle='rgba(255,244,214,0.92)'; ctx.font='11px "Noto Serif KR",serif';
      ctx.textAlign='center';
      ctx.fillText(c.name,p.x,p.y+r+13);
    }
  },
  onTap(e) {
    const r=this.cv.getBoundingClientRect();
    const x=e.clientX-r.left, y=e.clientY-r.top;
    for (const c of CASTLES) {
      const p=this.castlePos[c.id];
      if (Math.hypot(x-p.x,y-p.y)<22) { this.openCastle(c); return; }
    }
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
    if (mine) {
      html += `<div>성벽: ${State.wallMax(c.id)} / 보급: ${st.supply}</div>`;
      html += `<div class="btnrow">
        <button class="btn" id="p-manage">관리</button>
        ${State.s.armyAt!==c.id && adj?'<button class="btn" id="p-move">부대 이동</button>':''}
      </div>`;
    } else {
      const canAttack = adj && State.s.ap>0 && State.s.formation.length>0;
      html += `<div>예상 전력: ${'▮'.repeat(Math.min(5,Math.max(1,Math.ceil(st.garrison.reduce((a,g)=>a+g.count,0)/3))))}</div>`;
      html += `<div class="btnrow">${canAttack?'<button class="btn danger" id="p-attack">공격 (행동력 1)</button>':'<span class="dim">'+(State.s.ap<=0?'행동력 부족':State.s.armyAt===c.id?'':'부대가 인접 성에 있어야 합니다')+'</span>'}</div>`;
    }
    html += `<button class="btn ghost" id="p-close">닫기</button></div>`;
    panel.innerHTML = html;
    document.getElementById('p-close').onclick = ()=>panel.classList.add('hidden');
    const manage=document.getElementById('p-manage'); if(manage) manage.onclick=()=>App.show('castle',{castleId:c.id});
    const mv=document.getElementById('p-move'); if(mv) mv.onclick=()=>{ State.s.armyAt=c.id; State.save(); panel.classList.add('hidden'); this.draw(); };
    const atk=document.getElementById('p-attack'); if(atk) atk.onclick=()=>{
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
