/* 오드 디펜스 — 게임 상태 / 저장 / 턴 처리 */
const SAVE_KEY = 'od-defense-save-v1';

const State = {
  s: null,
  newGame(nationId) {
    const bonus = START_BONUS[nationId];
    const castles = {};
    for (const c of CASTLES) {
      castles[c.id] = {
        owner: c.nation,
        facilities: {aude_mine: c.capital?1:0, market: c.capital?1:0, workshop:0, barracks:0, wall: c.capital?1:0, pub:0},
        garrison: this._startingGarrison(c),
        supply: 100,
      };
    }
    this.s = {
      v: 1, nation: nationId, day: 1, ap: 3, apMax: 3,
      gold: bonus.gold, aude: bonus.aude, shards: bonus.shards,
      castles,
      roster: {'lm-mw3':3, 'lm-hu2':2, 'lm-wz':1, 'lm-fw':1, 'lm-hk':1},  // 시작 유닛
      heroes: [],  // 고용한 영웅 id (술집)
      formation: ['lm-mw3','lm-hu2','lm-wz','lm-fw','lm-hk','lm-mw3','lm-hu2','lm-mw3'],  // 최대 12
      research: {1:false,2:false,3:false},
      macro: [
        {cond:'nearest', action:'attack'},
        {cond:'wall', action:'attack'},
      ],
      log: [],
      armyAt: CASTLES.find(c=>c.nation===nationId && c.capital).id,
      stats: {win:0, lose:0, retreat:0, repel:0},
      over: false, won: false,
    };
    this.addLog(`${NATIONS[nationId].ko}의 여정이 시작됩니다.`);
    this.save();
  },
  _startingGarrison(c) {
    if (c.nation === 'monster') return MONSTER_SETS[c.monsters].map(id=>({unitId:id, count:2}));
    const base = c.capital ? ['lm-hk','lm-mw3','lm-hu2','lm-mw3'] : ['lm-mw3','lm-hu2'];
    return base.map(id=>({unitId:id, count: c.capital?3:2}));
  },
  addLog(msg) { this.s.log.unshift({day:this.s.day, msg}); if (this.s.log.length>50) this.s.log.pop(); },
  save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.s)); } catch(e){} },
  load() {
    try { const raw = localStorage.getItem(SAVE_KEY); if (raw) { this.s = JSON.parse(raw); return true; } } catch(e){}
    return false;
  },
  hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch(e){ return false; } },
  wipe() { try { localStorage.removeItem(SAVE_KEY); } catch(e){} },
  playerCastles() { return CASTLES.filter(c=>this.s.castles[c.id].owner===this.s.nation); },
  /* 하루 수입 */
  dailyIncome() {
    let gold=0, aude=0;
    for (const c of this.playerCastles()) {
      const f = this.s.castles[c.id].facilities;
      gold += 30 + f.market*60;
      aude += 20 + f.aude_mine*40;
    }
    return {gold, aude};
  },
  wallMax(castleId) { return 300 + this.s.castles[castleId].facilities.wall*200; },
  neighbors(castleId) {
    return EDGES.filter(e=>e[0]===castleId||e[1]===castleId).map(e=>e[0]===castleId?e[1]:e[0]);
  },
  /* 하루 종료: 수입, 보급, 적 반격 */
  endDay() {
    const s = this.s;
    const inc = this.dailyIncome();
    s.gold += inc.gold; s.aude += inc.aude;
    s.day++; s.ap = s.apMax;
    // 보급: 주둔 유닛 유지비 (유닛 1기당 골드 2)
    let upkeep = 0;
    for (const c of this.playerCastles()) {
      const cs = s.castles[c.id];
      for (const g of cs.garrison) upkeep += g.count*2;
      cs.supply = Math.min(100, cs.supply+20);
    }
    s.gold -= upkeep;
    if (s.gold < 0) { s.gold = 0; this.addLog('보급비가 부족합니다! 시장을 늘리세요.'); }
    // 적 반격 (몬스터 + 적 국가)
    this._enemyRaids();
    // 승리 조건: 모든 성 점령
    if (CASTLES.every(c=>s.castles[c.id].owner===s.nation)) { s.won = true; s.over = true; this.addLog('대륙을 통일했습니다!'); }
    this.save();
  },
  _enemyRaids() {
    const s = this.s;
    for (const c of this.playerCastles()) {
      if (Math.random() > 0.15) continue;  // 성당 15% 반격 확률
      const enemyNeighbors = this.neighbors(c.id).filter(n=>s.castles[n].owner!==s.nation);
      if (!enemyNeighbors.length) continue;
      const from = CASTLE_BY_ID[enemyNeighbors[Math.floor(Math.random()*enemyNeighbors.length)]];
      const attackers = from.nation==='monster' ? MONSTER_SETS[from.monsters] : ['lm-mw3','lm-hu2','lm-hk'];
      const atkPower = attackers.length * (20 + s.day*2);
      const cs = s.castles[c.id];
      const defPower = cs.garrison.reduce((a,g)=>a+g.count*(UNIT_BY_ID[g.unitId]?UNIT_BY_ID[g.unitId].hp*0.3:30), 0) + this.wallMax(c.id)*0.2;
      if (defPower >= atkPower) {
        if (this.s.stats) this.s.stats.repel++;
        this.addLog(`${c.name}: ${from.name}의 침공을 격퇴했습니다.`);
      } else {
        cs.owner = from.nation;
        cs.garrison = this._startingGarrison(from);
        this.addLog(`${c.name}이(가) ${NATIONS[from.nation].ko}에게 함락되었습니다!`);
        if (!this.playerCastles().length) { s.over = true; this.addLog('모든 성을 잃었습니다.'); }
      }
    }
  },
  canResearch(tier) {
    if (this.s.research[tier]) return false;
    const ws = this.playerCastles().some(c=>this.s.castles[c.id].facilities.workshop>=tier);
    return ws && this.s.gold>=RESEARCH_COST[tier].gold && this.s.shards>=RESEARCH_COST[tier].shards;
  },
  doResearch(tier) {
    if (!this.canResearch(tier)) return false;
    this.s.gold -= RESEARCH_COST[tier].gold; this.s.shards -= RESEARCH_COST[tier].shards;
    this.s.research[tier] = true;
    this.addLog(`연구 완료: ${tier}단계 유닛 해금`);
    this.save(); return true;
  },
  unlockedUnits() {
    const maxTier = this.s.research[3]?3 : this.s.research[2]?2 : this.s.research[1]?1 : 0;
    return UNITS.filter(u=>!u.enemy && u.tier<=maxTier);
  },
  /* 유닛 고용 (오드 소모) */
  hireUnit(unitId) {
    const u = UNIT_BY_ID[unitId];
    if (!u || this.s.aude < u.cost) return false;
    this.s.aude -= u.cost;
    this.s.roster[unitId] = (this.s.roster[unitId]||0)+1;
    this.save(); return true;
  },
  /* 편성에 필요한 수량이 로스터에 있는가 */
  formationValid() {
    const need = {};
    for (const id of this.s.formation) need[id]=(need[id]||0)+1;
    return Object.entries(need).every(([id,n])=>(this.s.roster[id]||0)>=n);
  },
  autoForm() {
    const avail = [];
    for (const [id,n] of Object.entries(this.s.roster)) for (let i=0;i<n;i++) avail.push(id);
    avail.sort((a,b)=>UNIT_BY_ID[b].cost-UNIT_BY_ID[a].cost);
    this.s.formation = avail.slice(0,12);
    this.save();
  },
};
