/* 오드 디펜스 — 전투 화면 (횡스크롤 공성전)
 * 아군은 왼쪽에서 오드를 소모해 소환. 성벽 HP 0 + 수비 전멸 시 점령.
 * 유닛은 배틀 매크로 규칙을 우선순위대로 따른다. */
const BattleScreen = {
  W: 960, H: 540, GROUND: 460, WALL_X: 840,
  mount(el, opts) {
    this.castleId = opts.castleId;
    const castle = CASTLE_BY_ID[opts.castleId];
    const cs = State.s.castles[opts.castleId];
    el.innerHTML = `
      <div class="topbar"><button class="btn small" id="retreat">후퇴</button>
      <span class="title">${castle.name} 공성전</span>
      <span class="res aude">◆ ${State.s.aude}</span>
      <span class="res" id="wall-hp"></span></div>
      <div id="battle-wrap"><canvas id="battle-canvas"></canvas></div>
      <div id="summon-bar"></div>`;
    document.getElementById('retreat').onclick = ()=>this.finish(false, true);
    this.cv = document.getElementById('battle-canvas');
    this.cv.width = this.W; this.cv.height = this.H;
    // 소환바: 편성 유닛 (고유 종류별)
    const uniq = [...new Set(State.s.formation)];
    const counts = {};
    for (const id of State.s.formation) counts[id]=(counts[id]||0)+1;
    this.remaining = {...counts};
    const bar = document.getElementById('summon-bar');
    bar.innerHTML = uniq.map(id=>{
      const u = UNIT_BY_ID[id];
      return `<button class="summon" data-sum="${id}">${u.ko}<br><span class="cost">◆${u.cost}</span> <span class="cnt" id="cnt-${id}">×${counts[id]}</span></button>`;
    }).join('');
    bar.querySelectorAll('[data-sum]').forEach(b=>b.onclick=()=>this.summon(b.dataset.sum));
    // 수비군 펼치기
    this.units = [];   // {side:'ally'|'foe', id, x, hp, maxHp, atkCd, skillCd, state, stateT, animT, target}
    let x = this.WALL_X - 40;
    for (const g of cs.garrison) {
      for (let i=0;i<g.count;i++) {
        x -= 34;
        const stats = UNIT_BY_ID[g.unitId] || {hp:60, atk:10, range:34, spd:1.0, cd:1.2, role:'melee', skill:null, ko:g.unitId};
        this.units.push(this.mkUnit('foe', g.unitId, x, stats));
      }
    }
    this.wallHp = State.wallMax(this.castleId);
    this.wallMax = this.wallHp;
    this.t = 0; this.last = performance.now(); this.over = false;
    this.shake = 0;
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  },
  mkUnit(side, id, x, stats) {
    return {side, id, x, hp:stats.hp, maxHp:stats.hp, stats,
      atkCd:0, skillCd:2+Math.random()*2, animT:Math.random()*10, anim:'idle', animStart:0,
      spdMul:1, stunT:0, invulnT:0};
  },
  summon(id) {
    if (this.over) return;
    const u = UNIT_BY_ID[id];
    if (!this.remaining[id] || this.remaining[id]<=0 || State.s.aude < u.cost) return;
    State.s.aude -= u.cost;
    this.remaining[id]--;
    document.getElementById('cnt-'+id).textContent = '×'+this.remaining[id];
    document.querySelector('.topbar .aude').textContent = '◆ '+State.s.aude;
    const jitter = Math.random()*30;
    this.units.push(this.mkUnit('ally', id, 60+jitter, u));
  },
  /* 매크로 규칙 적용: 유닛의 목표와 행동 결정 */
  applyMacro(unit) {
    const foes = this.units.filter(u=>u.side!==unit.side && u.hp>0);
    const rules = State.s.macro.length ? State.s.macro : [{cond:'nearest',action:'attack'}];
    for (const r of rules) {
      let target = null;
      if (r.cond==='nearest' && foes.length) target = foes.reduce((a,b)=>Math.abs(b.x-unit.x)<Math.abs(a.x-unit.x)?b:a);
      else if (r.cond==='farthest' && foes.length) target = foes.reduce((a,b)=>Math.abs(b.x-unit.x)>Math.abs(a.x-unit.x)?b:a);
      else if (r.cond==='lowest' && foes.length) target = foes.reduce((a,b)=>b.hp<a.hp?b:a);
      else if (r.cond==='ally_low') {
        const allies = this.units.filter(u=>u.side===unit.side && u.hp>0 && u!==unit && u.hp/u.maxHp<0.5);
        if (unit.stats.role==='healer' && allies.length) {
          target = allies.reduce((a,b)=>b.hp/a!==undefined && b.hp<b.maxHp ? b : a);
          return {target, isHeal:true, action:r.action};
        }
        continue;
      }
      else if (r.cond==='wall') {
        if (unit.side==='ally' && this.wallHp>0) return {target:'wall', action:r.action};
        continue;
      }
      if (target) return {target, action:r.action};
    }
    return {target:null, action:'wait'};
  },
  loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now-this.last)/1000)); this.last = now; this.t += dt;
    if (!this.over) this.update(dt);
    this.draw();
    if (this.alive) requestAnimationFrame(this.loop);
  },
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
      let dist, tx;
      if (target==='wall') { tx = this.WALL_X - 20; dist = tx - u.x; }
      else { tx = target.x; dist = Math.abs(target.x - u.x); }
      const range = u.stats.range;
      if (dist > range) {
        u.anim = 'run';
        u.x += dir * u.stats.spd * 60 * dt * u.spdMul;
        if (u.side==='ally') u.x = Math.min(u.x, this.WALL_X-16); else u.x = Math.max(u.x, 40);
      } else {
        // 공격/스킬/치유
        const wantSkill = action==='skill' && u.stats.skill && u.skillCd<=0;
        if (u.atkCd<=0) {
          if (isHeal && u.stats.role==='healer') {
            const power = (wantSkill? u.stats.skill.power : 1) * 18;
            target.hp = Math.min(target.maxHp, target.hp + power);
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
          } else { u.anim='idle'; }
        } else if (u.anim!=='attack' || u.animT-u.animStart > Sprites.animDuration(u.id,'attack')) u.anim='idle';
      }
    }
    // 성벽 붕괴 처리
    if (this.wallHp<=0 && !this.wallDown) { this.wallDown = true; this.shake = 0.5; }
    // 종료 판정
    const foesAlive = this.units.some(u=>u.side==='foe'&&u.hp>0);
    const alliesAlive = this.units.some(u=>u.side==='ally'&&u.hp>0);
    const canSummon = Object.entries(this.remaining).some(([id,n])=>n>0 && State.s.aude>=UNIT_BY_ID[id].cost);
    if (this.wallHp<=0 && !foesAlive) this.finish(true);
    else if (!alliesAlive && !canSummon) this.finish(false);
  },
  hit(attacker, target, dmg) {
    if (target==='wall') { this.wallHp = Math.max(0, this.wallHp - dmg); this.shake=0.08; return; }
    if (target.invulnT>0) return;
    target.hp -= dmg;
    if (target.hp<=0) { target.anim='death'; target.animStart=target.animT; }
  },
  useSkill(u, target) {
    const sk = u.stats.skill;
    if (sk.heal) {
      for (const a of this.units.filter(x=>x.side===u.side&&x.hp>0)) a.hp=Math.min(a.maxHp, a.hp + 20*sk.power);
      return;
    }
    if (sk.buff) { u.spdMul = sk.power; setTimeout(()=>u.spdMul=1, 4000); if (sk.power===0) { for (const a of this.units.filter(x=>x.side===u.side&&x.hp>0)) a.invulnT=4; } return; }
    if (sk.cc) { for (const f of this.units.filter(x=>x.side!==u.side&&x.hp>0&&Math.abs(x.x-u.x)<160)) f.stunT=3; return; }
    const dmg = u.stats.atk * sk.power;
    if (sk.aoe) {
      const cx = target==='wall' ? this.WALL_X-20 : target.x;
      for (const f of this.units.filter(x=>x.side!==u.side&&x.hp>0&&Math.abs(x.x-cx)<110)) this.hit(u,f,dmg);
      if (u.side==='ally' && this.wallHp>0 && Math.abs(this.WALL_X-20-cx)<110) this.hit(u,'wall',dmg);
    } else this.hit(u, target, dmg);
  },
  draw() {
    const ctx = this.cv.getContext('2d');
    ctx.save();
    if (this.shake>0) { this.shake-=0.016; ctx.translate((Math.random()-0.5)*6*this.shake,(Math.random()-0.5)*6*this.shake); }
    // 배경
    const g = ctx.createLinearGradient(0,0,0,this.H);
    g.addColorStop(0,'#2a1f16'); g.addColorStop(0.7,'#4a3524'); g.addColorStop(1,'#2a1f16');
    ctx.fillStyle=g; ctx.fillRect(-20,-20,this.W+40,this.H+40);
    ctx.fillStyle='#1d140d'; ctx.fillRect(-20,this.GROUND,this.W+40,this.H-this.GROUND+20);
    // 성벽
    if (this.wallHp>0) {
      ctx.fillStyle='#5a4a38'; ctx.fillRect(this.WALL_X, this.GROUND-160, 70, 160);
      ctx.fillStyle='#6b5844';
      for (let i=0;i<4;i++) ctx.fillRect(this.WALL_X+6, this.GROUND-150+i*40, 58, 26);
      ctx.fillStyle='#8a7258'; ctx.fillRect(this.WALL_X-8, this.GROUND-172, 86, 14);
    } else {
      ctx.fillStyle='#4a3a2c';
      ctx.fillRect(this.WALL_X, this.GROUND-40, 70, 40);
      ctx.fillRect(this.WALL_X+10, this.GROUND-70, 30, 30);
    }
    // 유닛
    const sorted = [...this.units].sort((a,b)=>a.x-b.x);
    for (const u of sorted) {
      if (u.hp<=0) {
        Sprites.draw(ctx, u.id, 'death', (u.animT-u.animStart), u.x, this.GROUND, u.side==='foe', 2);
        continue;
      }
      const flip = u.side==='foe';
      Sprites.draw(ctx, u.id, u.anim, u.anim==='attack'?u.animT-u.animStart:u.animT, u.x, this.GROUND, flip, 2);
      // HP 바
      const w=36, pct=u.hp/u.maxHp;
      ctx.fillStyle='#000'; ctx.fillRect(u.x-w/2, this.GROUND-(u.stats.hp>150?100:78), w, 4);
      ctx.fillStyle= u.side==='ally' ? (pct>0.5?'#4a9e4a':'#c9a227') : '#b04030';
      ctx.fillRect(u.x-w/2, this.GROUND-(u.stats.hp>150?100:78), w*Math.max(0,pct), 4);
      if (u.stunT>0) { ctx.fillStyle='#ffe9a8'; ctx.font='12px serif'; ctx.textAlign='center'; ctx.fillText('✦', u.x, this.GROUND-95); }
    }
    ctx.restore();
    document.getElementById('wall-hp').textContent = '성벽 '+Math.max(0,this.wallHp)+'/'+this.wallMax;
  },
  finish(win, retreat=false) {
    if (this.over) return;
    this.over = true; this.alive = false;
    const castle = CASTLE_BY_ID[this.castleId];
    const cs = State.s.castles[this.castleId];
    if (win) {
      const spoilGold = 150 + State.s.day*10, spoilShards = castle.nation==='monster'?4:2;
      State.s.gold += spoilGold; State.s.shards += spoilShards;
      cs.owner = State.s.nation;
      cs.garrison = [];
      cs.facilities = {aude_mine: castle.capital?1:0, market:0, workshop:0, barracks:0, wall:0};
      State.s.armyAt = this.castleId;
      State.addLog(`${castle.name} 점령! 전리품 ◈${spoilGold} ✦${spoilShards}`);
    } else State.addLog(`${castle.name} 공격 ${retreat?'후퇴':'실패'}.`);
    State.save();
    const el = document.getElementById('ui');
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML = `<div class="overlay-box">
      <div class="overlay-title">${win?'승리':retreat?'후퇴':'패배'}</div>
      <div class="overlay-sub">${win?castle.name+' 점령':retreat?'부대를 철수했습니다':'공격이 실패했습니다'}</div>
      <button class="btn" id="ov-ok">세계맵으로</button></div>`;
    el.appendChild(overlay);
    document.getElementById('ov-ok').onclick=()=>App.show('map');
  },
  unmount() { this.alive = false; },
};
