/* 컨퀘스트 오브 오드 — 전투 화면 (원작 DoF2 방식)
 * - 아이소메트릭 전장: 아군은 좌하단 Entry에서 분대 단위 출전, 적 성은 우상단
 * - 상단 HUD: 공격/수비 양쪽 오드, 성 내구도(Durability), 타이머, 배속
 * - 하단 Entry: 분대 카드 (분대당 오드 비용, 탭하여 출전)
 * - 승리: 내구도 0 + 수비군 전멸 / 패배: 전력 소진
 * 유닛 AI는 배틀 매크로 규칙을 우선순위대로 따른다. */
const BattleScreen = {
  W: 960, H: 540, SQUAD_SIZE: 3,
  mount(el, opts) {
    this.castleId = opts.castleId;
    this.def = !!opts.defense && !!State.s.pendingDefense;   // 방어전 관전 모드 (침공군=ally 쪽, 우리 성=foe 쪽)
    const defPr = this.def ? State.s.pendingDefense.pr : null;
    const castle = CASTLE_BY_ID[opts.castleId];
    const cs = State.s.castles[opts.castleId];
    el.innerHTML = `
      <div id="battle-hud">
        <div class="hud-side"><div class="hud-label">공격</div><div class="hud-name">${defPr?defPr.fromName:NATIONS[State.s.nation].ko}</div>
          <div class="hud-ether">◆ <span id="atk-ether">${State.s.aude}</span></div></div>
        <div class="hud-mid"><div id="hud-time">00:00</div>
          <button class="hud-btn" id="btn-speed">×1</button>
          <button class="hud-btn" id="btn-auto">위임 OFF</button>
          <button class="hud-btn" id="retreat">후퇴</button></div>
        <div id="hero-ability-bar"></div>
        <div class="hud-side right"><div class="hud-label">수비</div><div class="hud-name">${castle.name}</div>
          <div class="hud-ether">◆ <span id="def-ether">0</span></div>
          <div class="hud-dur"><div id="dur-fill"></div><span id="dur-text"></span></div></div>
      </div>
      <div id="battle-wrap"><div id="battle3d-host"></div><canvas id="battle-canvas"></canvas></div>
      <div id="entry-bar"><span class="entry-label">▼ Entry</span><span id="entry-cards"></span></div>`;
    document.getElementById('retreat').onclick = ()=>this.finish(false, true);
    this.speed = (localStorage.getItem('od-speed')==='2') ? 2 : 1;
    document.getElementById('btn-speed').textContent = '×'+this.speed;
    document.getElementById('btn-speed').onclick = (e)=>{
      this.speed = this.speed===1?2:1;
      try { localStorage.setItem('od-speed', String(this.speed)); } catch(_){}
      e.target.textContent = '×'+this.speed;
    };
    this.autoForced = !!this.forceAuto; this.forceAuto = false;
    this.auto = this.autoForced || localStorage.getItem('od-autobattle')==='1'; this.autoT = 0;
    const ab = document.getElementById('btn-auto');
    const syncAuto = ()=>{ ab.textContent = this.auto?'위임 ON':'위임 OFF'; ab.classList.toggle('on', this.auto); };
    ab.onclick = ()=>{ this.auto=!this.auto; if (!this.autoForced) localStorage.setItem('od-autobattle', this.auto?'1':'0'); syncAuto(); };
    syncAuto();
    this.cv = document.getElementById('battle-canvas');
    this.cv.width = this.W; this.cv.height = this.H;
    // 보드 기하: 원작처럼 우상단으로 올라가는 경사 평면. O=좌하단, V=진행축, L=레인축
    this.B = {O:{x:92,y:452}, V:{x:392,y:-232}, L:{x:412,y:64}};
    // 지형 테마 (수비 성 국가별): 원작처럼 사막/설원/용암/초원 보드
    const themeByNation = {seyr:'snow', valheim:'lava', monster:'desert', arendel:'grass'};
    this.theme = themeByNation[castle.nation] || 'grass';
    // 몬스터 거점 전용 테마 + 입장 배너
    const M_THEMES = {m1:'goblin', m2:'orc', m3:'wraith', m4:'abyss', m5:'altar', m6:'cave', m7:'swamp', m8:'colony'};
    const M_BANNERS = {
      m1:['몬스터 거점', '잡동사니와 욕심이 쌓인 소굴', '#c8a04a'],
      m2:['몬스터 거점', '전쟁의 뿔피리가 울린다', '#ff8a4a'],
      m3:['몬스터 거점', '망자의 속삭임이 스민다', '#8ab8e8'],
      m4:['심연 몬스터 거점', '심연의 주인이 모습을 드러낸다', '#8a4aff'],
      m5:['몬스터 거점', '꺼지지 않는 제불이 타오른다', '#d08a4a'],
      m6:['몬스터 거점', '울음소리가 메아리친다', '#6a8ac8'],
      m7:['몬스터 거점', '가시가 발목을 잡는다', '#7ac86a'],
      m8:['몬스터 거점', '파편이 대지를 잠식한다', '#8a4aff'],
    };
    this.mBanner = M_BANNERS[this.castleId] || null;
    this.boss = !!this.mBanner;   // 몬스터 거점: 전용 테마 + 보스급 성 스케일
    if (M_THEMES[this.castleId]) this.theme = M_THEMES[this.castleId];
    // 뷰포트 맞춤: 세로 모바일에서는 필드를 더 크게(높은 호스트), 가로/데스크톱은 16:9
    const wrapEl = document.getElementById('battle-wrap');
    const hostEl = document.getElementById('battle3d-host');
    this._fitView = () => {
      const w = wrapEl.clientWidth;
      const portrait = window.innerWidth < window.innerHeight;
      const h = portrait ? Math.min(Math.round(window.innerHeight * 0.60), Math.round(w * 1.25)) : Math.max(260, Math.min(Math.round(w * 9 / 16), window.innerHeight - 70 - 190));   // 데스크톱: 하단 Entry 바가 잘리지 않게 필드 높이 제한
      hostEl.style.height = h + 'px';
      if (this.use3d && window.Battle3D) Battle3D.resize(w, h);
    };
    this._fitView();
    // 3D 뷰 초기화 (실패 시 2D 폴백)
    this.use3d = false;
    if (window.Battle3D) {
      try { this.use3d = Battle3D.init(hostEl, {theme:this.theme, castleId:this.castleId, capital:!!castle.capital, boss:this.boss, zoom:(window.innerWidth < window.innerHeight ? 1.62 : 1.52)}); }
      catch(e) { console.warn('battle3d fallback', e); this.use3d = false; }
    }
    document.getElementById('battle-wrap').classList.toggle('has3d', this.use3d);
    if (this.use3d) { this._fitView(); window.addEventListener('resize', this._fitView); }
    else hostEl.style.height = '0px';   // 2D 폴백: 빈 호스트가 캔버스를 밀어내지 않게
    // 데코용 결정적 난수 (성 id 시드)
    let seed = 0; for (const ch of this.castleId) seed = (seed*31 + ch.charCodeAt(0))>>>0;
    this.rand = ()=>{ seed = (seed*1103515245 + 12345)>>>0; return seed/4294967296; };
    this.decor = [];
    for (let i=0;i<90;i++) this.decor.push({p:this.rand(), l:this.rand(), k:this.rand(), s:1+this.rand()*2.5});
    // 분대 편성: 편성 유닛을 SQUAD_SIZE명씩 묶음
    this.squads = [];
    for (let i=0;i<State.s.formation.length;i+=this.SQUAD_SIZE)
      this.squads.push(State.s.formation.slice(i,i+this.SQUAD_SIZE));
    this.renderEntry();
    // 수비군: 원작처럼 성 앞에 대형을 갖춰 배치 (근접 전열 4열 종대)
    this.units = [];
    this.defEther = 0;
    const roleOrder = {melee:0, ranged:1, mage:2, healer:3};
    const expanded = [];
    for (const g of cs.garrison) for (let i=0;i<g.count;i++) expanded.push(g.unitId);
    expanded.sort((a,b)=>{
      const ra = (UNIT_BY_ID[a]||{role:'melee'}).role, rb = (UNIT_BY_ID[b]||{role:'melee'}).role;
      return (roleOrder[ra]??0) - (roleOrder[rb]??0);
    });
    const rankLanes = [-0.55,-0.18,0.19,0.56];
    expanded.forEach((id,i)=>{
      const row = Math.floor(i/4), col = i%4;
      const eh = (typeof HERO_BY_ID!=='undefined') && HERO_BY_ID[id];   // 적 국가가 고용한 영웅
      const stats = eh ? {hp:eh.hp, atk:eh.atk, range:eh.range, spd:eh.spd, cd:eh.cd, role:eh.role, skill:null, ko:eh.ko, cost:150}
        : (UNIT_BY_ID[id] || {hp:60, atk:10, range:34, spd:1.0, cd:1.2, role:'melee', skill:null, ko:id, cost:50});
      this.defEther += stats.cost||50;
      this.units.push(this.mkUnit('foe', eh ? eh.sprite : id, 0.68+row*0.05, stats, rankLanes[col]));
    });
    this.durMax = State.wallMax(this.castleId);
    this.dur = this.durMax;
    // 고용된 영웅: 자동 출전 (비용 없음) + 어빌리티 버튼
    this.heroUnits = [];
    (State.s.heroes||[]).forEach((hid,i)=>{
      const h = HERO_BY_ID[hid]; if (!h) return;
      const stats = {hp:h.hp, atk:h.atk, range:h.range, spd:h.spd, cd:h.cd, role:h.role, skill:null, ko:h.ko, cost:0};
      const u = this.mkUnit('ally', h.sprite, 0.05, stats, -0.5 + i*0.35);
      u.hero = h; u.abilityCd = 0;
      this.units.push(u); this.heroUnits.push(u);
    });
    if (this.def) this.setupDefense(defPr, castle);
    this.renderHeroButtons();
    this.heroCard = null;
    this.buffAtkUntil = 0; this.buffAtkMul = 1;
    this.dmgNums = [];   // {x,y,text,t,color}
    this.bubbles = [];   // {unit, text, t}
    this.t = 0; this.last = performance.now(); this.over = false;
    this.loop = this.loop.bind(this);
    this.alive = true;
    requestAnimationFrame(this.loop);
    // 몬스터 거점 인트로 배너
    if (this.mBanner) {
      const bi = document.createElement('div');
      bi.id = 'boss-intro';
      bi.innerHTML = `<div class="boss-intro-box"><div class="boss-intro-label">${this.mBanner[0]}</div><div class="boss-intro-name" style="text-shadow:0 0 26px ${this.mBanner[2]}, 0 0 60px ${this.mBanner[2]}">${castle.name}</div><div class="boss-intro-sub">${this.mBanner[1]}</div></div>`;
      document.getElementById('battle-wrap').appendChild(bi);
      setTimeout(() => bi.remove(), 3000);
    }
  },
  renderHeroButtons() {
    const bar = document.getElementById('hero-ability-bar');
    if (!bar) return;
    bar.innerHTML = this.heroUnits.map((u,i)=>
      `<button class="hud-btn hero-btn" data-hero-i="${i}" title="${u.hero.ability.desc}">♞ ${u.hero.ability.ko}</button>`).join('');
    bar.querySelectorAll('[data-hero-i]').forEach(b=>b.onclick=()=>this.castAbility(this.heroUnits[+b.dataset.heroI]));
  },
  /* 방어전: 침공군(ally쪽, 자동 전개) vs 우리 수비군+영웅+증원(foe쪽) */
  setupDefense(pr, castle) {
    const cs = State.s.castles[this.castleId], pd = State.s.pendingDefense;
    this.units = []; this.heroUnits = []; this.squads = []; this.defEther = 0;
    const statsOf = (id)=>{
      const eh = (typeof HERO_BY_ID!=='undefined') && HERO_BY_ID[id];
      const st = eh ? {hp:eh.hp, atk:eh.atk, range:eh.range, spd:eh.spd, cd:eh.cd, role:eh.role, skill:null, ko:eh.ko, cost:150}
        : (UNIT_BY_ID[id] || {hp:60, atk:10, range:34, spd:1.0, cd:1.2, role:'melee', skill:null, ko:id, cost:50});
      return {st, sprite: eh ? eh.sprite : id};
    };
    const roleOrder = {melee:0, ranged:1, mage:2, healer:3}, lanes = [-0.55,-0.18,0.19,0.56];
    const sortRole = (arr)=>arr.slice().sort((a,b)=>(roleOrder[statsOf(a).st.role]??0)-(roleOrder[statsOf(b).st.role]??0));
    // 침공군
    sortRole(pr.atk).forEach((id,i)=>{ const {st,sprite}=statsOf(id), row=Math.floor(i/4), col=i%4;
      this.units.push(this.mkUnit('ally', sprite, 0.04+row*0.05, st, lanes[col])); });
    // 수비군: 주둔군 + 우리 영웅 + 증원
    const def = []; for (const g of cs.garrison) for (let i=0;i<g.count;i++) def.push(g.unitId);
    for (const hid of (State.s.heroes||[])) def.push(hid);
    if (pd.reinf>0) { const pool = State.unlockedUnits().slice().sort((a,b)=>a.cost-b.cost); if (pool.length) { const n = Math.max(2, Math.min(12, Math.round(pd.reinf/30))); for (let i=0;i<n;i++) def.push(pool[Math.min(pool.length-1, i%2)].id); } }
    sortRole(def).forEach((id,i)=>{ const {st,sprite}=statsOf(id), row=Math.floor(i/4), col=i%4; this.defEther += st.cost||50;
      this.units.push(this.mkUnit('foe', sprite, 0.68+row*0.05, st, lanes[col])); });
    this.durMax = State.wallMax(this.castleId); this.dur = this.durMax;
    const eb = document.getElementById('entry-bar'); if (eb) eb.style.display = 'none';
    const rt = document.getElementById('retreat'); if (rt) rt.style.display = 'none';
    const ab = document.getElementById('btn-auto'); if (ab) ab.style.display = 'none';
    const lab = document.querySelector('#battle-hud .hud-side:not(.right) .hud-label'); if (lab) lab.textContent = '침공';
    const lab2 = document.querySelector('#battle-hud .hud-side.right .hud-label'); if (lab2) lab2.textContent = '방어';
    const ea = document.querySelector('#battle-hud .hud-side:not(.right) .hud-ether'); if (ea) ea.style.display = 'none';
  },
  castAbility(u) {
    if (this.over || !u || u.hp<=0 || u.abilityCd>0) return;
    const h = u.hero, ab = h.ability;
    u.abilityCd = ab.cd;
    this.heroCard = {hero:h, unit:u, t:1.6};
    this.bubbles.push({unit:u, text:ab.ko, t:2});
    if (ab.type==='atk_buff') {
      this.buffAtkUntil = this.t + ab.dur; this.buffAtkMul = ab.power;
      for (const a of this.units.filter(x=>x.side==='ally'&&x.hp>0)) this.addDmg(a, 'ATK UP', '#e8c96a');
    } else if (ab.type==='heal_all') {
      for (const a of this.units.filter(x=>x.side==='ally'&&x.hp>0)) {
        const heal = Math.round(a.maxHp*ab.power);
        a.hp = Math.min(a.maxHp, a.hp+heal);
        this.addDmg(a, '+'+heal, '#4a9e4a');
      }
    } else if (ab.type==='nuke') {
      for (const f of this.units.filter(x=>x.side==='foe'&&x.hp>0)) this.hit(u, f, ab.power);
      if (this.dur>0) this.hit(u, 'castle', 120);
    } else if (ab.type==='slow_all') {
      this.foeSlowUntil = this.t + ab.dur;
      for (const f of this.units.filter(x=>x.side==='foe'&&x.hp>0)) this.addDmg(f, '둔화', '#8fe0ff');
    } else if (ab.type==='siege') {
      if (this.dur>0) this.hit(u, 'castle', ab.wall);
      for (const f of this.units.filter(x=>x.side==='foe'&&x.hp>0)) this.hit(u, f, ab.power);
    } else if (ab.type==='volley') {
      for (let i=0;i<ab.hits;i++) {
        const foes = this.units.filter(x=>x.side==='foe'&&x.hp>0);
        if (!foes.length) break;
        this.hit(u, foes[Math.floor(Math.random()*foes.length)], ab.power);
      }
    } else if (ab.type==='summon') {
      for (let i=0;i<ab.count;i++) {
        const lane = -0.55 + Math.random()*1.1;
        const su = this.mkUnit('ally', ab.unit, 0.03, UNIT_BY_ID[ab.unit], lane);
        this.units.push(su);
        this.addDmg(su, '소환', '#b06cff');
      }
    } else if (ab.type==='invuln_all') {
      for (const a of this.units.filter(x=>x.side==='ally'&&x.hp>0)) { a.invulnT = ab.dur; this.addDmg(a, '무적', '#e8c96a'); }
    }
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
    if (typeof Sfx!=='undefined') Sfx.play('deploy');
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
  /* 진행축 p(0=좌하단 Entry, 1=우상단 성) + 레인 → 보드 좌표 (경사 평면) */
  toXY(p, lane) {
    if (this.use3d) return Battle3D.project(p, lane);
    const {O,V,L} = this.B;
    const l = ((lane||0)+0.9)/1.8;
    return { x: O.x + V.x*p + L.x*l, y: O.y + V.y*p + L.y*l };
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
    if (!this.alive || !document.getElementById('hud-time')) return;   // 화면 전환 후 남은 프레임 방지
    const dt = Math.min(0.05, Math.max(0,(now-this.last)/1000)) * this.speed;
    this.last = now; this.t += dt;
    if (!this.over) this.update(dt);
    this.draw();
    if (this.alive) requestAnimationFrame(this.loop);
  },
  rangeP(unit) { return unit.stats.range / 460; },  // px 사거리 → p 축 거리
  update(dt) {
    for (const u of this.units) {
      if (u.hp<=0) continue;
      const slowed = u.side==='foe' && this.t < (this.foeSlowUntil||0);
      const dtu = slowed ? dt*0.5 : dt;
      u.animT += dt;
      u.atkCd = Math.max(0, u.atkCd-dtu);
      u.skillCd = Math.max(0, u.skillCd-dtu);
      u.stunT = Math.max(0, u.stunT-dt);
      u.invulnT = Math.max(0, u.invulnT-dt);
      if (u.hero) u.abilityCd = Math.max(0, u.abilityCd-dt);
      if (u.stunT>0) { u.anim='hit'; continue; }
      const dir = u.side==='ally' ? 1 : -1;
      const {target, action, isHeal} = this.applyMacro(u);
      if (action==='wait' || !target) { u.anim='idle'; u._tgt=null; continue; }
      u._tgt = (!isHeal && typeof target==='object') ? target : null;
      if (target==='castle') u.face = 1; else if (Math.abs(target.p - u.p) > 0.012) u.face = target.p > u.p ? 1 : -1;   // 대상 방향을 바라봄 (+p = 화면 오른쪽)
      let dist;
      if (target==='castle') dist = 1 - u.p;
      else dist = Math.abs(target.p - u.p);
      if (dist > this.rangeP(u)) {
        u.anim = 'run';
        u.p += dir * (u.stats.spd*60/460) * dtu * u.spdMul;
        u.p = Math.max(0.02, Math.min(u.side==='ally'?1:0.98, u.p));
      } else {
        const wantSkill = action==='skill' && u.stats.skill && u.skillCd<=0;
        if (u.atkCd<=0) {
          if (isHeal && u.stats.role==='healer') {
            const power = (wantSkill? u.stats.skill.power : 1) * 18;
            target.hp = Math.min(target.maxHp, target.hp + power);
            if (typeof Sfx!=='undefined') Sfx.play('heal');
            this.addDmg(target, '+'+Math.round(power), '#4a9e4a');
            u.atkCd = u.stats.cd; if (wantSkill) u.skillCd = u.stats.skill.cd;
            u.anim='attack'; u.animStart=u.animT;
          } else if (u.stats.skill && wantSkill) {
            if (typeof Sfx!=='undefined') Sfx.play('magic');
            this.useSkill(u, target);
            u.skillCd = u.stats.skill.cd; u.atkCd = u.stats.cd;
            u.anim='attack'; u.animStart=u.animT;
          } else if (action!=='skill') {
            const mul = (u.side==='ally' && this.t<this.buffAtkUntil) ? this.buffAtkMul : 1;
            this.hit(u, target, u.stats.atk*mul);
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
    if (this.heroCard && (this.heroCard.t-=dt)<=0) this.heroCard = null;
    // 전투 위임: 중간 수준 정책 (아군이 열세일 때 한 부대씩 투입, 영웅 기술은 적이 모였을 때)
    if (this.auto && !this.over && (this.autoT-=dt)<=0) {
      this.autoT = 1.5;
      const fl = this.units.filter(u=>u.side==='foe'&&u.hp>0).length;
      const al = this.units.filter(u=>u.side==='ally'&&u.hp>0&&!u.hero).length;
      const idx = this.squads.findIndex(sq=>!sq.deployed && State.s.aude>=sq.reduce((a,id)=>a+UNIT_BY_ID[id].cost,0));   // 출전 가능한(오드가 충분한) 첫 부대
      if (idx>=0 && (al===0 || al < fl*0.8)) {
        const btn = document.querySelector('[data-squad="'+idx+'"]');
        if (btn) this.deploy(idx, btn);
      }
      if (fl>=3 && this.t>6) for (const hu of this.heroUnits) if (hu.hp>0 && !(hu.abilityCd>0)) { this.castAbility(hu); break; }
    }
    // 종료 판정
    const foesAlive = this.units.some(u=>u.side==='foe'&&u.hp>0);
    const alliesAlive = this.units.some(u=>u.side==='ally'&&u.hp>0);
    const canDeploy = this.squads.some(sq=>!sq.deployed && State.s.aude>=sq.reduce((a,id)=>a+UNIT_BY_ID[id].cost,0));
    if (this.t > 480 && !this.over) { State.addLog('전투가 너무 길어져 철수 처리되었습니다.'); this.finish(false, true); return; }   // 교착 방지 워치독
    if (this.dur<=0 && !foesAlive) this.finish(true);
    else if (!alliesAlive && !canDeploy) this.finish(false);
  },
  addDmg(target, text, color) {
    const pos = target==='castle' ? (this.use3d ? Battle3D.project(0.99, 0, 2.6) : {x:this.castleXY.x, y:this.castleXY.y+40}) : this.toXY(target.p, target.lane);
    this.dmgNums.push({x:pos.x+(Math.random()-0.5)*30*(target==='castle'?1:0.5), y:pos.y, up:(this.use3d?(target==='castle'?20:30):70), text, color:color||'#e84a3a', t:0.9});
  },
  /* 전투 템포: 전체 피해를 낮춰 교전 시간을 늘림 (2026-12-03 사용자 피드백) */
  DMG_SCALE: 0.45,
  hit(attacker, target, dmg) {
    dmg = Math.max(1, Math.round(dmg*(0.9+Math.random()*0.2) * this.DMG_SCALE));
    if (target==='castle') {
      // 수비군 전멸 후 남은 성벽: 무방비 상태로 피해 2.5배 (마무리 구간 단축)
      if (!this.units.some(x=>x.side==='foe'&&x.hp>0)) dmg = Math.max(1, Math.round(dmg*2.5));
      this.dur = Math.max(0, this.dur - dmg);
      this.addDmg('castle', '-'+dmg, '#e8a03a');
      return;
    }
    if (target.invulnT>0) return;
    target.hp -= dmg;
    this.addDmg(target, '-'+dmg);
    if (typeof Sfx!=='undefined') Sfx.play(attacker && attacker.stats && attacker.stats.role==='ranged' ? 'arrow' : 'sword');
    if (target.hp<=0) {
      if (typeof Sfx!=='undefined') Sfx.play('die');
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
    const W=this.W, H=this.H;
    if (this.use3d) {
      ctx.clearRect(0,0,W,H);
      Battle3D.sync(this);
    } else {
    const T = BattleScreen.THEMES[this.theme] || BattleScreen.THEMES.grass;
    const {O,V,L} = this.B;
    const pt=(p,l)=>({x:O.x+V.x*p+L.x*l, y:O.y+V.y*p+L.y*l});
    const c00=pt(0,0), c01=pt(0,1), c11=pt(1,1), c10=pt(1,0);
    // 밤하늘 배경 (원작의 어두운 남색 백드롭)
    const bg = ctx.createLinearGradient(0,0,0,H);
    bg.addColorStop(0,'#151b32'); bg.addColorStop(0.55,'#242c50'); bg.addColorStop(1,'#101426');
    ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
    // 보드 두께 (스커트)
    ctx.fillStyle=T.skirt;
    ctx.beginPath(); ctx.moveTo(c00.x,c00.y); ctx.lineTo(c01.x,c01.y); ctx.lineTo(c01.x,c01.y+15); ctx.lineTo(c00.x,c00.y+15); ctx.closePath(); ctx.fill();
    ctx.fillStyle=T.skirtDark;
    ctx.beginPath(); ctx.moveTo(c01.x,c01.y); ctx.lineTo(c11.x,c11.y); ctx.lineTo(c11.x,c11.y+15); ctx.lineTo(c01.x,c01.y+15); ctx.closePath(); ctx.fill();
    // 보드 면
    const gg = ctx.createLinearGradient(c00.x,c00.y,c11.x,c11.y);
    gg.addColorStop(0,T.g0); gg.addColorStop(1,T.g1);
    ctx.beginPath(); ctx.moveTo(c00.x,c00.y); ctx.lineTo(c01.x,c01.y); ctx.lineTo(c11.x,c11.y); ctx.lineTo(c10.x,c10.y); ctx.closePath();
    ctx.fillStyle=gg; ctx.fill();
    ctx.save(); ctx.clip();
    // 지형 디테일 (결정적)
    for (const d of this.decor) {
      const q = pt(d.p, d.l);
      if (this.theme==='lava') {
        if (d.k<0.22) {
          ctx.strokeStyle='rgba(232,100,32,0.8)'; ctx.lineWidth=1.6;
          ctx.beginPath(); ctx.moveTo(q.x,q.y);
          ctx.lineTo(q.x+8+d.s*6, q.y-4); ctx.lineTo(q.x+15+d.s*8, q.y+3); ctx.stroke();
        } else { ctx.fillStyle='rgba(18,12,10,0.5)'; ctx.fillRect(q.x,q.y,d.s*3,d.s*2); }
      } else if (this.theme==='desert') {
        if (d.k<0.10) {
          ctx.strokeStyle='rgba(240,235,215,0.8)'; ctx.lineWidth=2;
          ctx.beginPath(); ctx.moveTo(q.x-5,q.y); ctx.lineTo(q.x+5,q.y+3); ctx.stroke();
        } else { ctx.fillStyle = d.k<0.5?'rgba(160,120,70,0.35)':'rgba(235,210,150,0.35)'; ctx.fillRect(q.x,q.y,d.s*2.5,d.s*1.6); }
      } else if (this.theme==='snow') {
        ctx.fillStyle = d.k<0.5?'rgba(255,255,255,0.55)':'rgba(170,185,205,0.4)';
        ctx.beginPath(); ctx.arc(q.x,q.y,d.s,0,7); ctx.fill();
      } else {
        ctx.fillStyle = d.k<0.5?'rgba(90,120,55,0.5)':'rgba(140,170,90,0.4)';
        ctx.beginPath(); ctx.ellipse(q.x,q.y,d.s*2,d.s,0,0,7); ctx.fill();
      }
    }
    // 격자
    ctx.strokeStyle=T.grid; ctx.lineWidth=1;
    for (let i=1;i<10;i++) { const a=pt(i/10,0), b=pt(i/10,1); ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); }
    for (let i=1;i<5;i++) { const a=pt(0,i/5), b=pt(1,i/5); ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); }
    ctx.restore();
    // 트림 (두톤 테두리)
    ctx.beginPath(); ctx.moveTo(c00.x,c00.y); ctx.lineTo(c01.x,c01.y); ctx.lineTo(c11.x,c11.y); ctx.lineTo(c10.x,c10.y); ctx.closePath();
    ctx.strokeStyle=T.trim; ctx.lineWidth=7; ctx.stroke();
    ctx.strokeStyle=T.trimLight; ctx.lineWidth=2; ctx.stroke();
    // 성 플랫폼 (우상단, 높이 있음)
    const RISE = 26;
    const cp = pt(1.13, 0.5);
    this.castleXY = {x:cp.x, y:cp.y-RISE};
    const pc = [pt(1.03,0.12), pt(1.03,0.88), pt(1.25,0.88), pt(1.25,0.12)];
    ctx.fillStyle='#4a3a2a';
    ctx.beginPath(); ctx.moveTo(pc[0].x,pc[0].y-RISE); ctx.lineTo(pc[1].x,pc[1].y-RISE); ctx.lineTo(pc[1].x,pc[1].y); ctx.lineTo(pc[0].x,pc[0].y); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#38291c';
    ctx.beginPath(); ctx.moveTo(pc[1].x,pc[1].y-RISE); ctx.lineTo(pc[2].x,pc[2].y-RISE); ctx.lineTo(pc[2].x,pc[2].y); ctx.lineTo(pc[1].x,pc[1].y); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#6b5a44';
    ctx.beginPath(); ctx.moveTo(pc[0].x,pc[0].y-RISE); ctx.lineTo(pc[1].x,pc[1].y-RISE); ctx.lineTo(pc[2].x,pc[2].y-RISE); ctx.lineTo(pc[3].x,pc[3].y-RISE); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#3a2f22'; ctx.lineWidth=2; ctx.stroke();
    // +Build 타일 (수비측 시설 슬롯, 원작 전투의 성 플랫폼 타일)
    for (let i=0;i<3;i++) {
      const b = pt(1.0, 0.25+i*0.25);
      ctx.fillStyle='rgba(30,24,16,0.55)';
      ctx.beginPath(); ctx.moveTo(b.x,b.y-24); ctx.lineTo(b.x+15,b.y-16); ctx.lineTo(b.x,b.y-8); ctx.lineTo(b.x-15,b.y-16); ctx.closePath(); ctx.fill();
      ctx.fillStyle='rgba(232,220,192,0.65)'; ctx.font='9px serif'; ctx.textAlign='center';
      ctx.fillText('+Build', b.x, b.y-13);
    }
    // 성 본체 (내구도 0이면 폐허)
    ctx.save();
    const by = cp.y - RISE;
    if (this.dur>0) {
      ctx.fillStyle='#7a6248'; ctx.fillRect(cp.x-30, by-110, 70, 110);
      ctx.fillStyle='#8a7258'; ctx.fillRect(cp.x-38, by-122, 86, 14);
      ctx.fillStyle='#5a4a38';
      for (let i=0;i<3;i++) ctx.fillRect(cp.x-22+i*24, by-100, 16, 24);
      // 망루
      ctx.fillStyle='#7a6248'; ctx.fillRect(cp.x-52, by-70, 18, 70);
      ctx.fillStyle='#8a7258'; ctx.fillRect(cp.x-56, by-80, 26, 12);
      ctx.fillStyle='#c9a227'; ctx.beginPath(); ctx.arc(cp.x+5, by-130, 6, 0, 7); ctx.fill();
      ctx.strokeStyle='#3a2f22'; ctx.lineWidth=2; ctx.strokeRect(cp.x-30, by-110, 70, 110);
    } else {
      ctx.fillStyle='#4a3a2c';
      ctx.beginPath(); ctx.moveTo(cp.x-34,by); ctx.lineTo(cp.x-20,by-38); ctx.lineTo(cp.x-6,by-18); ctx.lineTo(cp.x+8,by-46); ctx.lineTo(cp.x+22,by-14); ctx.lineTo(cp.x+36,by-30); ctx.lineTo(cp.x+38,by); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // 유닛 (y 기준 정렬로 앞뒤 표현)
    const sorted = this.units.map(u=>({u, pos:this.toXY(u.p,u.lane)})).sort((a,b)=>a.pos.y-b.pos.y);
    for (const {u,pos} of sorted) {
      const flip = ((u.face!=null) ? u.face<0 : u.side==='foe') !== (['vx-dk','e-dark_knight','e-eye','uf-gunner','lm-mh'].indexOf(u.id)>=0) !== (u.anim==='attack' && (u.id==='lm-mw3'||u.id==='lm-fw'));
      if (u.hp<=0) { Sprites.draw(ctx, u.id, 'death', u.animT-u.animStart, pos.x, pos.y, flip, 1.7); continue; }
      Sprites.draw(ctx, u.id, u.anim, u.anim==='attack'?u.animT-u.animStart:u.animT, pos.x, pos.y, flip, 1.7);
      // HP 바
      const w=30, pct=Math.max(0,u.hp/u.maxHp);
      ctx.fillStyle='rgba(0,0,0,0.7)'; ctx.fillRect(pos.x-w/2, pos.y-66, w, 3);
      ctx.fillStyle = u.side==='ally' ? (pct>0.5?'#4a9e4a':'#c9a227') : '#b04030';
      ctx.fillRect(pos.x-w/2, pos.y-66, w*pct, 3);
    }
    }  // end 2D fallback (use3d === false)
    // 데미지 숫자
    // 3D 모드의 오버레이 캔버스는 호스트 크기로 늘어나므로, 글자·말풍선은 y축을 역보정해 비율 유지
    const sxK = (this.cv.clientWidth||this.W)/this.W, syK = (this.cv.clientHeight||this.H)/this.H;
    const unst = (x,y)=>{ ctx.save(); ctx.translate(x,y); ctx.scale(1/sxK, 1/syK); ctx.translate(-x,-y); };
    for (const d of this.dmgNums) {
      unst(d.x, d.y);
      ctx.fillStyle=d.color; ctx.font='bold 15px serif'; ctx.textAlign='center';
      ctx.fillText(d.text, d.x, d.y - (d.up) - (0.9-d.t)*40);
      ctx.restore();
    }
    // 말풍선
    for (const b of this.bubbles) {
      const pos = this.toXY(b.unit.p, b.unit.lane);
      unst(pos.x, pos.y);
      ctx.font='12px "Noto Serif KR",serif';
      const tw = ctx.measureText(b.text).width+14;
      ctx.fillStyle='rgba(255,250,235,0.95)';
      ctx.beginPath(); ctx.roundRect(pos.x-tw/2, pos.y-105, tw, 22, 6); ctx.fill();
      ctx.beginPath(); ctx.moveTo(pos.x-5, pos.y-84); ctx.lineTo(pos.x+5, pos.y-84); ctx.lineTo(pos.x, pos.y-74); ctx.fill();
      ctx.fillStyle='#3a2f22'; ctx.textAlign='center'; ctx.fillText(b.text, pos.x, pos.y-89);
      ctx.restore();
    }
    // 영웅 어빌리티 카드 오버레이 (원작 Irawn 카드 방식)
    if (this.heroCard) {
      const h = this.heroCard.hero;
      const cw=240, ch=330, cx=this.W/2, cy=this.H/2-10;
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.heroCard.t*2);
      ctx.fillStyle='rgba(10,8,14,0.55)'; ctx.fillRect(0,0,this.W,this.H);
      ctx.translate(cx, cy); ctx.scale(1/sxK, 1/syK); ctx.translate(-cx, -cy);   // 늘어난 오버레이 캔버스 보정 (화면 픽셀 비율)
      // 카드 프레임
      ctx.fillStyle='#1d1826'; ctx.fillRect(cx-cw/2, cy-ch/2, cw, ch);
      ctx.strokeStyle='#c9a227'; ctx.lineWidth=3; ctx.strokeRect(cx-cw/2, cy-ch/2, cw, ch);
      ctx.strokeStyle='#8a6d2f'; ctx.lineWidth=1; ctx.strokeRect(cx-cw/2+6, cy-ch/2+6, cw-12, ch-12);
      // 초상 (스프라이트 확대)
      { const m = Sprites.manifests[h.sprite]; const top = cy-ch/2+14, bot = cy+ch/2-84, ah = bot-top;
        const sc = m ? Math.min(6.5, ah/m.ch*0.96) : 4.2;
        ctx.save(); ctx.beginPath(); ctx.rect(cx-cw/2+4, cy-ch/2+4, cw-8, ch-8-70); ctx.clip();
        const py = m ? (top+ah/2) - (m.ch/2 - m.ay)*sc : cy+30;
        Sprites.draw(ctx, h.sprite, 'idle', this.t, cx, py, false, sc); ctx.restore(); }
      // 이름 배너
      ctx.fillStyle='#7a1e1e'; ctx.fillRect(cx-cw/2+16, cy+ch/2-78, cw-32, 30);
      ctx.strokeStyle='#c9a227'; ctx.lineWidth=2; ctx.strokeRect(cx-cw/2+16, cy+ch/2-78, cw-32, 30);
      ctx.fillStyle='#f0e6c8'; ctx.font='bold 18px "Noto Serif KR",serif'; ctx.textAlign='center';
      ctx.fillText(h.ko, cx, cy+ch/2-56);
      ctx.fillStyle='#e8c96a'; ctx.font='13px "Noto Serif KR",serif';
      ctx.fillText(h.title+' — '+h.ability.ko, cx, cy+ch/2-30);
      ctx.restore();
    }
    // HUD 갱신
    document.getElementById('atk-ether').textContent = State.s.aude;
    const mm = String(Math.floor(this.t/60)).padStart(2,'0'), ss = String(Math.floor(this.t%60)).padStart(2,'0');
    document.getElementById('hud-time').textContent = mm+':'+ss;
    const pct = Math.max(0, this.dur/this.durMax);
    document.getElementById('dur-fill').style.width = (pct*100)+'%';
    document.getElementById('dur-text').textContent = Math.max(0,Math.round(this.dur))+'/'+this.durMax;
    // 영웅 버튼 상태
    const bar = document.getElementById('hero-ability-bar');
    if (bar) bar.querySelectorAll('[data-hero-i]').forEach(b=>{
      const u = this.heroUnits[+b.dataset.heroI];
      if (!u) return;
      b.disabled = u.hp<=0 || u.abilityCd>0;
      b.textContent = u.hp<=0 ? `♞ ${u.hero.ability.ko} (전사)` : u.abilityCd>0 ? `♞ ${u.hero.ability.ko} (${Math.ceil(u.abilityCd)})` : `♞ ${u.hero.ability.ko}`;
    });
  },
  flashEther() {
    const el = document.getElementById('atk-ether');
    el.style.color='#e84a3a'; setTimeout(()=>el.style.color='', 300);
  },
  finishDefense(attWon) {
    this.over = true; this.alive = false;
    const castle = CASTLE_BY_ID[this.castleId], pr = State.s.pendingDefense.pr;
    State.finishDefense(attWon);
    if (typeof Sfx!=='undefined') Sfx.play(attWon ? 'defeat' : 'fanfare');
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML = `<div class="overlay-box">
      <div class="overlay-title">${attWon?'함락':'방어 성공'}</div>
      <div class="overlay-sub">${attWon?castle.name+'이(가) '+pr.fromName+'에게 함락되었습니다':castle.name+' 방어에 성공했습니다'}</div>
      <button class="btn" id="ov-ok">세계맵으로</button></div>`;
    document.getElementById('ui').appendChild(overlay);
    document.getElementById('ov-ok').onclick=()=>App.show('map');
    if (this.autoForced) setTimeout(()=>{ if (App.currentName==='battle' && document.getElementById('ov-ok')) document.getElementById('ov-ok').click(); }, 4500);
  },
  finish(win, retreat=false) {
    if (this.over) return;
    if (this.def) return this.finishDefense(win && !retreat);
    this.over = true; this.alive = false;
    const castle = CASTLE_BY_ID[this.castleId];
    const cs = State.s.castles[this.castleId];
    if (win) {
      const spoilGold = 150 + State.s.day*10, spoilShards = castle.nation==='monster'?4:2;
      State.s.gold += spoilGold; State.s.shards += spoilShards;
      cs.owner = State.s.nation; cs.garrison = [];
      cs.facilities = {aude_mine: castle.capital?1:0, market:0, workshop:0, barracks:0, wall:0};
      State.s.armyAt = this.castleId;
      if (State.s.stats) State.s.stats.win++;
      State.addLog(`${castle.name} 점령! 전리품 ◈${spoilGold} ✦${spoilShards}`);
      // 마지막 성 점령 시 즉시 통일 판정
      if (CASTLES.every(c=>State.s.castles[c.id].owner===State.s.nation)) { State.s.won = true; State.s.over = true; State.addLog('대륙을 통일했습니다!'); }
    } else {
      if (State.s.stats) retreat ? State.s.stats.retreat++ : State.s.stats.lose++;
      State.addLog(`${castle.name} 공격 ${retreat?'후퇴':'실패'}.`);
    }
    if (typeof Sfx!=='undefined') Sfx.play(win ? 'fanfare' : 'defeat');
    State.save();
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML = `<div class="overlay-box">
      <div class="overlay-title">${win?'승리':retreat?'후퇴':'패배'}</div>
      <div class="overlay-sub">${win?castle.name+' 점령':retreat?'부대를 철수했습니다':win?'':'공격이 실패했습니다'}</div>
      <button class="btn" id="ov-ok">세계맵으로</button></div>`;
    document.getElementById('ui').appendChild(overlay);
    document.getElementById('ov-ok').onclick=()=>App.show('map');
    if (this.autoForced) setTimeout(()=>{ if (App.currentName==='battle' && document.getElementById('ov-ok')) document.getElementById('ov-ok').click(); }, 3500);
  },
  unmount() { this.alive = false; if (this._fitView) { window.removeEventListener('resize', this._fitView); this._fitView = null; } if (this.use3d && window.Battle3D) Battle3D.dispose(); },
};

/* 전장 지형 테마 (원작 보드 분위기: 사막/설원/용암/초원) */
BattleScreen.THEMES = {
  desert: {g0:'#d8b878', g1:'#c09a58', skirt:'#8a6a42', skirtDark:'#6e5333', trim:'#3a6a8a', trimLight:'#7ab0c8', grid:'rgba(120,90,50,0.30)'},
  snow:   {g0:'#eef1f6', g1:'#ccd6e4', skirt:'#8a94a8', skirtDark:'#6c7688', trim:'#4a5a7a', trimLight:'#9ab0d0', grid:'rgba(120,140,170,0.35)'},
  lava:   {g0:'#4a3e38', g1:'#332a26', skirt:'#2a201c', skirtDark:'#1d1613', trim:'#8a8a92', trimLight:'#c8c8d0', grid:'rgba(0,0,0,0.30)'},
  grass:  {g0:'#84a058', g1:'#688246', skirt:'#5a4a32', skirtDark:'#463a28', trim:'#8a6d2f', trimLight:'#d0b060', grid:'rgba(60,80,35,0.30)'},
};
