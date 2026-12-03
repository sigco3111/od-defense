/* 오드 디펜스 — 전투 화면 (원작 DoF2 방식)
 * - 아이소메트릭 전장: 아군은 좌하단 Entry에서 분대 단위 출전, 적 성은 우상단
 * - 상단 HUD: 공격/수비 양쪽 오드, 성 내구도(Durability), 타이머, 배속
 * - 하단 Entry: 분대 카드 (분대당 오드 비용, 탭하여 출전)
 * - 승리: 내구도 0 + 수비군 전멸 / 패배: 전력 소진
 * 유닛 AI는 배틀 매크로 규칙을 우선순위대로 따른다. */
const BattleScreen = {
  W: 960, H: 540, SQUAD_SIZE: 3,
  mount(el, opts) {
    this.castleId = opts.castleId;
    const castle = CASTLE_BY_ID[opts.castleId];
    const cs = State.s.castles[opts.castleId];
    el.innerHTML = `
      <div id="battle-hud">
        <div class="hud-side"><div class="hud-label">공격</div><div class="hud-name">${NATIONS[State.s.nation].ko}</div>
          <div class="hud-ether">◆ <span id="atk-ether">${State.s.aude}</span></div></div>
        <div class="hud-mid"><div id="hud-time">00:00</div>
          <button class="hud-btn" id="btn-speed">×1</button>
          <button class="hud-btn" id="retreat">후퇴</button></div>
        <div class="hud-side right"><div class="hud-label">수비</div><div class="hud-name">${castle.name}</div>
          <div class="hud-ether">◆ <span id="def-ether">0</span></div>
          <div class="hud-dur"><div id="dur-fill"></div><span id="dur-text"></span></div></div>
      </div>
      <div id="battle-wrap"><canvas id="battle-canvas"></canvas></div>
      <div id="entry-bar"><span class="entry-label">▼ Entry</span><span id="entry-cards"></span></div>`;
    document.getElementById('retreat').onclick = ()=>this.finish(false, true);
    this.speed = 1;
    document.getElementById('btn-speed').onclick = (e)=>{
      this.speed = this.speed===1?2:1;
      e.target.textContent = '×'+this.speed;
    };
    this.cv = document.getElementById('battle-canvas');
    this.cv.width = this.W; this.cv.height = this.H;
    // 분대 편성: 편성 유닛을 SQUAD_SIZE명씩 묶음
    this.squads = [];
    for (let i=0;i<State.s.formation.length;i+=this.SQUAD_SIZE)
      this.squads.push(State.s.formation.slice(i,i+this.SQUAD_SIZE));
    this.renderEntry();
    // 수비군: 성 주변에 배치 (진행축 p 0.82~0.95)
    this.units = [];
    let p = 0.95, lane = 0;
    this.defEther = 0;
    for (const g of cs.garrison) {
      for (let i=0;i<g.count;i++) {
        const stats = UNIT_BY_ID[g.unitId] || {hp:60, atk:10, range:34, spd:1.0, cd:1.2, role:'melee', skill:null, ko:g.unitId, cost:50};
        this.defEther += stats.cost||50;
        this.units.push(this.mkUnit('foe', g.unitId, p, stats, (lane++%5-2)*0.35));
        p -= 0.03; if (p<0.82) p = 0.95;
      }
    }
    this.durMax = State.wallMax(this.castleId);
    this.dur = this.durMax;
    this.dmgNums = [];   // {x,y,text,t,color}
    this.bubbles = [];   // {unit, text, t}
    this.t = 0; this.last = performance.now(); this.over = false;
    this.loop = this.loop.bind(this);
    this.alive = true;
    requestAnimationFrame(this.loop);
  },
  renderEntry() {
    const box = document.getElementById('entry-cards');
    box.innerHTML = this.squads.map((sq,i)=>{
      const cost = sq.reduce((a,id)=>a+UNIT_BY_ID[id].cost,0);
      const dots = sq.map(id=>`<span class="sq-dot" style="background:${roleColor(UNIT_BY_ID[id].role)}" title="${UNIT_BY_ID[id].ko}"></span>`).join('');
      return `<button class="entry-card" data-squad="${i}">
        <span class="sq-num">${String(i+1).padStart(2,'0')}</span>
        <span class="sq-dots">${dots}</span>
        <span class="sq-ready">Ready for Battle</span>
        <span class="sq-cost">◆ ${cost}</span></button>`;
    }).join('');
    box.querySelectorAll('[data-squad]').forEach(b=>b.onclick=()=>this.deploy(+b.dataset.squad, b));
    function roleColor(r){ return {melee:'#c96a4a',ranged:'#4a9e4a',healer:'#e8c96a',mage:'#8a6ae8'}[r]||'#888'; }
  },
  deploy(i, btn) {
    if (this.over) return;
    const sq = this.squads[i];
    if (!sq || sq.deployed) return;
    const cost = sq.reduce((a,id)=>a+UNIT_BY_ID[id].cost,0);
    if (State.s.aude < cost) { this.flashEther(); return; }
    State.s.aude -= cost;
    sq.deployed = true;
    btn.classList.add('deployed');
    btn.querySelector('.sq-ready').textContent = '출전 완료';
    sq.forEach((id,j)=>{
      const lane = (j%3-1)*0.35;
      this.units.push(this.mkUnit('ally', id, 0.02, UNIT_BY_ID[id], lane));
    });
    document.getElementById('atk-ether').textContent = State.s.aude;
  },
  mkUnit(side, id, p, stats, lane) {
    return {side, id, p, lane, hp:stats.hp, maxHp:stats.hp, stats,
      atkCd:0, skillCd:2+Math.random()*2, animT:Math.random()*10, anim:'idle', animStart:0,
      spdMul:1, stunT:0, invulnT:0};
  },
  /* 진행축 p(0=좌하단, 1=우상단 성) + 레인 → 화면 좌표 */
  toXY(p, lane) {
    return { x: 130 + p*660 + (lane||0)*60, y: 430 - p*280 + (lane||0)*70 };
  },
  applyMacro(unit) {
    const foes = this.units.filter(u=>u.side!==unit.side && u.hp>0);
    const rules = State.s.macro.length ? State.s.macro : [{cond:'nearest',action:'attack'}];
    for (const r of rules) {
      if (r.cond==='ally_low') {
        const allies = this.units.filter(u=>u.side===unit.side && u.hp>0 && u!==unit && u.hp/u.maxHp<0.5);
        if (unit.stats.role==='healer' && allies.length)
          return {target: allies.reduce((a,b)=>b.hp/b.maxHp<a.hp/a.maxHp?b:a), isHeal:true, action:r.action};
        continue;
      }
      if (r.cond==='wall') {
        if (unit.side==='ally' && this.dur>0) return {target:'castle', action:r.action};
        continue;
      }
      if (!foes.length) continue;
      let target = null;
      if (r.cond==='nearest') target = foes.reduce((a,b)=>Math.abs(b.p-unit.p)<Math.abs(a.p-unit.p)?b:a);
      else if (r.cond==='farthest') target = foes.reduce((a,b)=>Math.abs(b.p-unit.p)>Math.abs(a.p-unit.p)?b:a);
      else if (r.cond==='lowest') target = foes.reduce((a,b)=>b.hp<a.hp?b:a);
      if (target) return {target, action:r.action};
    }
    return {target:null, action:'wait'};
  },
  loop(now) {
    const dt = Math.min(0.05, Math.max(0,(now-this.last)/1000)) * this.speed;
    this.last = now; this.t += dt;
    if (!this.over) this.update(dt);
    this.draw();
    if (this.alive) requestAnimationFrame(this.loop);
  },
  rangeP(unit) { return unit.stats.range / 660; },  // px 사거리 → p 축 거리
  update(dt) {
    for (const u of this.units) {
      if (u.hp<=0) continue;
      u.animT += dt;
      u.atkCd = Math.max(0, u.atkCd-dt);
      u.skillCd = Math.max(0, u.skillCd-dt);
      u.stunT = Math.max(0, u.stunT-dt);
      u.invulnT = Math.max(0, u.invulnT-dt);
      if (u.stunT>0) { u.anim='hit'; continue; }
      const dir = u.side==='ally' ? 1 : -1;
      const {target, action, isHeal} = this.applyMacro(u);
      if (action==='wait' || !target) { u.anim='idle'; continue; }
      let dist;
      if (target==='castle') dist = 1 - u.p;
      else dist = Math.abs(target.p - u.p);
      if (dist > this.rangeP(u)) {
        u.anim = 'run';
        u.p += dir * (u.stats.spd*60/660) * dt * u.spdMul;
        u.p = Math.max(0.02, Math.min(u.side==='ally'?1:0.98, u.p));
      } else {
        const wantSkill = action==='skill' && u.stats.skill && u.skillCd<=0;
        if (u.atkCd<=0) {
          if (isHeal && u.stats.role==='healer') {
            const power = (wantSkill? u.stats.skill.power : 1) * 18;
            target.hp = Math.min(target.maxHp, target.hp + power);
            this.addDmg(target, '+'+Math.round(power), '#4a9e4a');
            u.atkCd = u.stats.cd; if (wantSkill) u.skillCd = u.stats.skill.cd;
            u.anim='attack'; u.animStart=u.animT;
          } else if (u.stats.skill && wantSkill) {
            this.useSkill(u, target);
            u.skillCd = u.stats.skill.cd; u.atkCd = u.stats.cd;
            u.anim='attack'; u.animStart=u.animT;
          } else if (action!=='skill') {
            this.hit(u, target, u.stats.atk);
            u.atkCd = u.stats.cd;
            u.anim='attack'; u.animStart=u.animT;
          } else u.anim='idle';
        } else if (u.anim!=='attack' || u.animT-u.animStart > Sprites.animDuration(u.id,'attack')) u.anim='idle';
      }
    }
    // 말풍선 (아군 랜덤)
    if (Math.random()<dt*0.15) {
      const allies = this.units.filter(u=>u.side==='ally'&&u.hp>0);
      if (allies.length) this.bubbles.push({unit:allies[Math.floor(Math.random()*allies.length)],
        text:['화이팅!!','돌격!!','오드를 위해!'][Math.floor(Math.random()*3)], t:2});
    }
    this.bubbles = this.bubbles.filter(b=>(b.t-=dt)>0 && b.unit.hp>0);
    this.dmgNums = this.dmgNums.filter(d=>(d.t-=dt)>0);
    // 종료 판정
    const foesAlive = this.units.some(u=>u.side==='foe'&&u.hp>0);
    const alliesAlive = this.units.some(u=>u.side==='ally'&&u.hp>0);
    const canDeploy = this.squads.some(sq=>!sq.deployed && State.s.aude>=sq.reduce((a,id)=>a+UNIT_BY_ID[id].cost,0));
    if (this.dur<=0 && !foesAlive) this.finish(true);
    else if (!alliesAlive && !canDeploy) this.finish(false);
  },
  addDmg(target, text, color) {
    const pos = target==='castle' ? this.toXY(1,0) : this.toXY(target.p, target.lane);
    this.dmgNums.push({x:pos.x+(Math.random()-0.5)*30, y:pos.y-70, text, color:color||'#e84a3a', t:0.9});
  },
  hit(attacker, target, dmg) {
    dmg = Math.round(dmg*(0.9+Math.random()*0.2));
    if (target==='castle') {
      this.dur = Math.max(0, this.dur - dmg);
      this.addDmg('castle', '-'+dmg, '#e8a03a');
      return;
    }
    if (target.invulnT>0) return;
    target.hp -= dmg;
    this.addDmg(target, '-'+dmg);
    if (target.hp<=0) {
      target.anim='death'; target.animStart=target.animT;
      if (target.side==='foe') {
        this.defEther = Math.max(0, this.defEther - (target.stats.cost||50));
        document.getElementById('def-ether').textContent = this.defEther;
      }
    }
  },
  useSkill(u, target) {
    const sk = u.stats.skill;
    if (sk.heal) {
      for (const a of this.units.filter(x=>x.side===u.side&&x.hp>0)) { a.hp=Math.min(a.maxHp, a.hp + 20*sk.power); this.addDmg(a,'+'+Math.round(20*sk.power),'#4a9e4a'); }
      return;
    }
    if (sk.buff) { u.spdMul = sk.power||2; setTimeout(()=>u.spdMul=1, 4000); if (sk.power===0) for (const a of this.units.filter(x=>x.side===u.side&&x.hp>0)) a.invulnT=4; return; }
    if (sk.cc) { for (const f of this.units.filter(x=>x.side!==u.side&&x.hp>0&&Math.abs(x.p-u.p)<0.24)) f.stunT=3; return; }
    const dmg = u.stats.atk * sk.power;
    if (sk.aoe) {
      const cp = target==='castle' ? 1 : target.p;
      for (const f of this.units.filter(x=>x.side!==u.side&&x.hp>0&&Math.abs(x.p-cp)<0.17)) this.hit(u,f,dmg);
      if (u.side==='ally' && this.dur>0 && Math.abs(1-cp)<0.17) this.hit(u,'castle',dmg);
    } else this.hit(u, target, dmg);
  },
  draw() {
    const ctx = this.cv.getContext('2d');
    // 아이소메트릭 전장 배경
    const g = ctx.createLinearGradient(0,0,this.W,this.H);
    g.addColorStop(0,'#3a2c1c'); g.addColorStop(0.5,'#c9b083'); g.addColorStop(1,'#8a724f');
    ctx.fillStyle=g; ctx.fillRect(0,0,this.W,this.H);
    // 대각선 타일 라인
    ctx.strokeStyle='rgba(90,70,45,0.35)'; ctx.lineWidth=1;
    for (let i=-10;i<20;i++) {
      ctx.beginPath(); ctx.moveTo(i*80,0); ctx.lineTo(i*80+300,this.H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i*80,this.H); ctx.lineTo(i*80+300,0); ctx.stroke();
    }
    // 필드 경계 (파란 타일 테두리 느낌)
    ctx.strokeStyle='rgba(90,140,170,0.5)'; ctx.lineWidth=10;
    ctx.beginPath(); ctx.moveTo(this.toXY(0,-0.6).x-30, this.toXY(0,-0.6).y+60);
    ctx.lineTo(this.toXY(1,-0.6).x+40, this.toXY(1,-0.6).y+40); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(this.toXY(0,0.8).x-30, this.toXY(0,0.8).y+60);
    ctx.lineTo(this.toXY(1,0.8).x+40, this.toXY(1,0.8).y+40); ctx.stroke();
    // 성 플랫폼 (우상단)
    const cp = this.toXY(1,0);
    ctx.save();
    ctx.fillStyle = this.dur>0 ? '#6b5a44' : '#4a3e30';
    ctx.beginPath();
    ctx.moveTo(cp.x-70, cp.y-10); ctx.lineTo(cp.x+10, cp.y-70);
    ctx.lineTo(cp.x+120, cp.y-30); ctx.lineTo(cp.x+40, cp.y+40);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#3a2f22'; ctx.lineWidth=3; ctx.stroke();
    // 성 건물 (본진)
    if (this.dur>0) {
      ctx.fillStyle='#7a6248'; ctx.fillRect(cp.x-30, cp.y-110, 70, 80);
      ctx.fillStyle='#8a7258'; ctx.fillRect(cp.x-38, cp.y-122, 86, 14);
      ctx.fillStyle='#5a4a38';
      for (let i=0;i<3;i++) ctx.fillRect(cp.x-22+i*24, cp.y-100, 16, 24);
      ctx.fillStyle='#c9a227'; ctx.beginPath(); ctx.arc(cp.x+5, cp.y-130, 6, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle='#4a3a2c'; ctx.fillRect(cp.x-20, cp.y-50, 50, 30);
    }
    ctx.restore();
    // 유닛 (y 기준 정렬로 앞뒤 표현)
    const sorted = this.units.map(u=>({u, pos:this.toXY(u.p,u.lane)})).sort((a,b)=>a.pos.y-b.pos.y);
    for (const {u,pos} of sorted) {
      const flip = u.side==='foe';
      if (u.hp<=0) { Sprites.draw(ctx, u.id, 'death', u.animT-u.animStart, pos.x, pos.y, flip, 1.7); continue; }
      Sprites.draw(ctx, u.id, u.anim, u.anim==='attack'?u.animT-u.animStart:u.animT, pos.x, pos.y, flip, 1.7);
      // HP 바
      const w=30, pct=Math.max(0,u.hp/u.maxHp);
      ctx.fillStyle='rgba(0,0,0,0.7)'; ctx.fillRect(pos.x-w/2, pos.y-66, w, 3);
      ctx.fillStyle = u.side==='ally' ? (pct>0.5?'#4a9e4a':'#c9a227') : '#b04030';
      ctx.fillRect(pos.x-w/2, pos.y-66, w*pct, 3);
    }
    // 데미지 숫자
    for (const d of this.dmgNums) {
      ctx.fillStyle=d.color; ctx.font='bold 15px serif'; ctx.textAlign='center';
      ctx.fillText(d.text, d.x, d.y - (0.9-d.t)*40);
    }
    // 말풍선
    for (const b of this.bubbles) {
      const pos = this.toXY(b.unit.p, b.unit.lane);
      ctx.font='12px "Noto Serif KR",serif';
      const tw = ctx.measureText(b.text).width+14;
      ctx.fillStyle='rgba(255,250,235,0.95)';
      ctx.beginPath(); ctx.roundRect(pos.x-tw/2, pos.y-105, tw, 22, 6); ctx.fill();
      ctx.beginPath(); ctx.moveTo(pos.x-5, pos.y-84); ctx.lineTo(pos.x+5, pos.y-84); ctx.lineTo(pos.x, pos.y-74); ctx.fill();
      ctx.fillStyle='#3a2f22'; ctx.textAlign='center'; ctx.fillText(b.text, pos.x, pos.y-89);
    }
    // HUD 갱신
    document.getElementById('atk-ether').textContent = State.s.aude;
    const mm = String(Math.floor(this.t/60)).padStart(2,'0'), ss = String(Math.floor(this.t%60)).padStart(2,'0');
    document.getElementById('hud-time').textContent = mm+':'+ss;
    const pct = Math.max(0, this.dur/this.durMax);
    document.getElementById('dur-fill').style.width = (pct*100)+'%';
    document.getElementById('dur-text').textContent = Math.max(0,Math.round(this.dur))+'/'+this.durMax;
  },
  flashEther() {
    const el = document.getElementById('atk-ether');
    el.style.color='#e84a3a'; setTimeout(()=>el.style.color='', 300);
  },
  finish(win, retreat=false) {
    if (this.over) return;
    this.over = true; this.alive = false;
    const castle = CASTLE_BY_ID[this.castleId];
    const cs = State.s.castles[this.castleId];
    if (win) {
      const spoilGold = 150 + State.s.day*10, spoilShards = castle.nation==='monster'?4:2;
      State.s.gold += spoilGold; State.s.shards += spoilShards;
      cs.owner = State.s.nation; cs.garrison = [];
      cs.facilities = {aude_mine: castle.capital?1:0, market:0, workshop:0, barracks:0, wall:0};
      State.s.armyAt = this.castleId;
      State.addLog(`${castle.name} 점령! 전리품 ◈${spoilGold} ✦${spoilShards}`);
    } else State.addLog(`${castle.name} 공격 ${retreat?'후퇴':'실패'}.`);
    State.save();
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML = `<div class="overlay-box">
      <div class="overlay-title">${win?'승리':retreat?'후퇴':'패배'}</div>
      <div class="overlay-sub">${win?castle.name+' 점령':retreat?'부대를 철수했습니다':win?'':'공격이 실패했습니다'}</div>
      <button class="btn" id="ov-ok">세계맵으로</button></div>`;
    document.getElementById('ui').appendChild(overlay);
    document.getElementById('ov-ok').onclick=()=>App.show('map');
  },
  unmount() { this.alive = false; },
};
