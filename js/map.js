/* 오드 디펜스 — 세계맵 화면 (원작 DoF2 필드맵 스타일)
 * 픽셀 대륙 배경 + 성 아이콘(국가색 깃발) + 점선 길 + 내구도 표기 + 우측 성 메뉴 */
const MapScreen = {
  castlePos: {},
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
      <div id="map-bottombar">
        <button id="btn-army" class="pill">부대 편성</button>
        <button id="btn-log" class="pill">기록</button>
        <button id="btn-endday" class="pill primary">다음 날로</button>
      </div>
      <div id="castle-panel" class="panel hidden"></div>`;
    this.cv = document.getElementById('map-canvas');
    this.resize();
    window.addEventListener('resize', ()=>this.resize());
    document.getElementById('btn-endday').onclick = ()=>{ State.endDay(); App.refresh(); };
    document.getElementById('btn-army').onclick = ()=>App.show('formation');
    document.getElementById('btn-log').onclick = ()=>this.showLog();
    this.cv.addEventListener('click', e=>this.onTap(e));
    if (!this.bg) { this.bg = new Image(); this.bg.src = 'assets/bg/world.jpg'; this.bg.onload = ()=>{ this.computePositions(); this.draw(); }; }
    this.draw();
  },
  resize() {
    this.cv.width = window.innerWidth;
    this.cv.height = window.innerHeight - 44;
    this.computePositions(); this.draw();
  },
  computePositions() {
    const W=this.cv.width, H=this.cv.height;
    // contain-fit rect와 같은 기준으로 좌표 매핑 (모바일 세로 화면에서도 성이 잘리지 않게)
    let r = {dx:0, dy:0, dw:W, dh:H};
    if (this.bg && this.bg.naturalWidth) {
      const ir = this.bg.naturalWidth/this.bg.naturalHeight;
      if (W/H > ir) { r.dh=H; r.dw=H*ir; r.dx=(W-r.dw)/2; }
      else { r.dw=W; r.dh=W/ir; r.dy=(H-r.dh)/2; }
    }
    this.bgRect = r;
    for (const c of CASTLES) this.castlePos[c.id] = {x: r.dx + c.x/100*r.dw, y: r.dy + c.y/100*r.dh};
  },
  /* 원작 스타일 미니 성 아이콘 */
  drawCastle(ctx, x, y, color, capital, mine) {
    const s = capital?1.3:1.05;
    ctx.save(); ctx.translate(x,y); ctx.scale(s,s);
    ctx.fillStyle='rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(0,12,22,8,0,0,7); ctx.fill();
    if (mine) {
      ctx.strokeStyle='rgba(126,200,232,0.85)'; ctx.lineWidth=2.5;
      ctx.beginPath(); ctx.ellipse(0,4,26,18,0,0,7); ctx.stroke();
    }
    // 본체
    ctx.fillStyle='#5f6066'; ctx.fillRect(-16,-6,32,18);
    ctx.fillStyle='#78797f'; ctx.fillRect(-16,-6,32,5);
    // 탑 2개
    for (const tx of [-20,12]) {
      ctx.fillStyle='#54555b'; ctx.fillRect(tx,-16,8,28);
      ctx.fillStyle='#6e6f75'; ctx.fillRect(tx,-16,8,6);
      ctx.fillStyle='#45464b';
      ctx.fillRect(tx,-20,2,4); ctx.fillRect(tx+3,-20,2,4); ctx.fillRect(tx+6,-20,2,4);
    }
    // 중앙 성루
    ctx.fillStyle='#67686e'; ctx.fillRect(-8,-22,16,16);
    ctx.fillStyle='#7d7e84'; ctx.fillRect(-8,-22,16,4);
    // 문
    ctx.fillStyle='#232326'; ctx.beginPath(); ctx.arc(0,12,5,Math.PI,0); ctx.fill(); ctx.fillRect(-5,12,10,4);
    // 창
    ctx.fillStyle='#2c2c30'; ctx.fillRect(-3,-16,2,3); ctx.fillRect(2,-16,2,3);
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
    const ctx = this.cv.getContext('2d');
    const W=this.cv.width, H=this.cv.height;
    // 배경: 대륙 이미지 cover
    ctx.fillStyle='#14100b'; ctx.fillRect(0,0,W,H);
    if (this.bg && this.bg.complete && this.bg.naturalWidth) {
      const r = this.bgRect || {dx:0,dy:0,dw:W,dh:H};
      ctx.drawImage(this.bg, r.dx, r.dy, r.dw, r.dh);
      // 살짝 어둡게 (UI 가독성)
      ctx.fillStyle='rgba(20,14,8,0.18)'; ctx.fillRect(0,0,W,H);
    } else { ctx.fillStyle='#241b12'; ctx.fillRect(0,0,W,H); }
    // 지역 라벨
    ctx.font='italic 14px "Noto Serif KR",serif'; ctx.textAlign='center';
    ctx.lineWidth=3; ctx.strokeStyle='rgba(20,14,8,0.8)';
    for (const [txt,fx,fy] of [['서풍 평원',0.14,0.72],['파편 산맥',0.50,0.47],['북부 설원',0.47,0.10],['동부 황야',0.84,0.52]]) {
      const r2 = this.bgRect || {dx:0,dy:0,dw:W,dh:H};
      const lx=r2.dx+fx*r2.dw, ly=r2.dy+fy*r2.dh;
      ctx.strokeText(txt, lx, ly);
      ctx.fillStyle='rgba(240,225,190,0.9)';
      ctx.fillText(txt, lx, ly);
    }
    // 길 (점선)
    ctx.strokeStyle='rgba(150,50,35,0.9)'; ctx.lineWidth=2.5; ctx.setLineDash([7,5]);
    for (const [a,b] of EDGES) {
      const pa=this.castlePos[a], pb=this.castlePos[b];
      if (!pa||!pb) continue;
      ctx.beginPath(); ctx.moveTo(pa.x,pa.y+8); ctx.lineTo(pb.x,pb.y+8); ctx.stroke();
    }
    ctx.setLineDash([]);
    // 성
    for (const c of CASTLES) {
      const p=this.castlePos[c.id]; if(!p) continue;
      const st=State.s.castles[c.id];
      const mine = st.owner===State.s.nation;
      this.drawCastle(ctx, p.x, p.y, NATIONS[st.owner].color, !!c.capital, mine);
      // 이름 + 내구도
      ctx.font='11px "Noto Serif KR",serif'; ctx.textAlign='center';
      const label = c.name;
      const lw = ctx.measureText(label).width+10;
      ctx.fillStyle='rgba(20,16,11,0.75)';
      ctx.beginPath(); ctx.roundRect(p.x-lw/2, p.y+20, lw, 15, 4); ctx.fill();
      ctx.fillStyle = mine?'#9adcff':'#e8dcc0';
      ctx.fillText(label, p.x, p.y+31);
      ctx.fillStyle='rgba(232,220,192,0.85)'; ctx.font='10px serif';
      ctx.fillText('내구 '+State.wallMax(c.id), p.x, p.y+44);
      // 부대 위치 깃발
      if (State.s.armyAt===c.id) {
        ctx.font='15px serif'; ctx.fillText('⚑', p.x+24, p.y-18);
      }
    }
  },
  onTap(e) {
    const r=this.cv.getBoundingClientRect();
    const x=e.clientX-r.left, y=e.clientY-r.top;
    for (const c of CASTLES) {
      const p=this.castlePos[c.id];
      if (Math.hypot(x-p.x,y-p.y)<30) { this.openCastle(c); return; }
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
    const mv=document.getElementById('p-move'); if(mv) mv.onclick=()=>{ State.s.armyAt=c.id; State.save(); panel.classList.add('hidden'); this.draw(); };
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
