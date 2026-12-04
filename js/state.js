/* 컨퀘스트 오브 오드 — 게임 상태 / 저장 / 턴 처리 */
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
  /* 자국 수도로부터의 그래프 거리 → 수비 강도 티어 (난이도 곡선) */
  _castleTier(c) {
    if (c.nation==='monster' || c.capital) return 0;
    if (!this._distCache) {
      this._distCache = {};
      const adj = {};
      for (const e of EDGES) { (adj[e[0]]=adj[e[0]]||[]).push(e[1]); (adj[e[1]]=adj[e[1]]||[]).push(e[0]); }
      for (const cap of CASTLES.filter(x=>x.capital)) {
        const dist = {[cap.id]:0}; const q=[cap.id];
        while (q.length) { const cur=q.shift(); for (const nb of (adj[cur]||[])) if (!(nb in dist)) { dist[nb]=dist[cur]+1; q.push(nb); } }
        this._distCache[cap.nation]=dist;
      }
    }
    const d = (this._distCache[c.nation]||{})[c.id] ?? 3;
    return d>=3 ? 1 : d===2 ? 2 : 3;   // 변경외곽=약, 수도 근위=강
  },
  _startingGarrison(c) {
    if (c.nation === 'monster') return MONSTER_SETS[c.monsters].map(id=>({unitId:id, count:2}));
    if (c.capital) return ['lm-hk','lm-mw3','lm-hu2','lm-mw3'].map(id=>({unitId:id, count:3}));
    const t = this._castleTier(c);
    if (t===1) return [{unitId:'lm-mw3',count:2},{unitId:'lm-hu2',count:2}];                    // 국경 4기
    if (t===2) return [{unitId:'lm-mw3',count:2},{unitId:'lm-hu2',count:2},{unitId:'lm-fw',count:2}];  // 중간 6기
    return [{unitId:'lm-mw3',count:2},{unitId:'lm-hu2',count:2},{unitId:'lm-fw',count:2},{unitId:'lm-hk',count:2}]; // 심부 8기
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
  /* 전략 위임: 중간 수준 정책. 침공 증원 · 시설 1건 · 유닛 1기 고용. 공격/점령은 하지 않음. 반환: 이번 판단 목록 */
  delegateBasic() {
    const s = this.s, acts = [];
    const say = (m)=>{ acts.push(m); this.addLog('[위임] '+m); };
    if (s.pendingRaid) {
      const pr = s.pendingRaid, c = CASTLE_BY_ID[pr.castleId];
      if (pr.cost <= s.aude*0.6) { this.resolveRaid(true); say(`${c.name} 침공에 아우데 ${pr.cost}로 증원`); }
      else { this.resolveRaid(false); say(`${c.name} 침공 증원비 ${pr.cost}가 과해 포기`); }
    }
    const mine = this.playerCastles();
    let upkeep = 0; for (const c of mine) for (const g of s.castles[c.id].garrison) upkeep += g.count*2;
    const reserve = upkeep*2 + 60;
    const border = (c)=>this.neighbors(c.id).some(n=>s.castles[n].owner!==s.nation);
    const plan = [];
    for (const [fid,lim] of [['aude_mine',2],['market',2],['wall',2],['barracks',2],['aude_mine',3],['market',3]])
      for (const c of mine) {
        if (fid==='wall' && !border(c)) continue;
        const lv = s.castles[c.id].facilities[fid]||0;
        if (lv < lim) plan.push({c,fid,lv});
      }
    for (const p of plan) {
      const cost = FACILITIES[p.fid].cost(p.lv+1).gold;
      if (s.gold - cost >= reserve) {
        s.gold -= cost; s.castles[p.c.id].facilities[p.fid] = p.lv+1;
        say(`${p.c.name} ${FACILITIES[p.fid].ko} Lv.${p.lv+1} 건설 (◈${cost})`); break;
      }
    }
    const pool = this.unlockedUnits().sort((a,b)=>a.cost-b.cost);
    if (pool.length && s.formation.length < 12 && s.aude > 250 + pool[0].cost) {
      const u = pool[0];
      if (this.hireUnit(u.id)) { s.formation.push(u.id); say(`${u.ko} 1기 고용 후 편성 (◆${u.cost})`); }
    }
    if (!acts.length) say('이번엔 조치 없음 (자원 보존)');
    this.save();
    return acts;
  },
  /* 전략 위임 (확장판): 침공 증원 · 시설 다건 건설 · 연구 · 영웅 고용 · 균형 유닛 고용/편성. 신중도에 따라 투자 성향이 달라짐.
     신중=수입/방어 우선·예비비 많음, 보통=균형, 공격=군사(훈련소·공방·영웅) 우선·예비비 적음. 공격·점령은 delegateAttack이 담당. */
  /* 위임 세부 설정: 항목별 포함/제외 + 우선순위 프리셋 (localStorage od-deleg) */
  DELEG_DEFAULT: {raid:1, build:1, research:1, hero:1, hire:1, attack:1, focus:'balanced', viewDef:0},
  delegSettings() {
    let o = {}; try { o = JSON.parse(localStorage.getItem('od-deleg')||'{}')||{}; } catch (e) {}
    const r = {...this.DELEG_DEFAULT, ...o};
    if (!['balanced','build','research','hire'].includes(r.focus)) r.focus = 'balanced';
    return r;
  },
  setDelegSettings(patch) { const r = {...this.delegSettings(), ...patch}; try { localStorage.setItem('od-deleg', JSON.stringify(r)); } catch (e) {} return r; },
  delegate() {
    const s = this.s, acts = [], mode = this.stratMode(), st = this.delegSettings(), fx = st.focus;
    const say = (m)=>{ acts.push(m); this.addLog('[위임] '+m); };
    if (s.pendingRaid && st.raid) {
      const pr = s.pendingRaid, c = CASTLE_BY_ID[pr.castleId];
      if (pr.cost <= s.aude*0.6) { this.resolveRaid(true); say(`${c.name} 침공에 아우데 ${pr.cost}로 증원`); }
      else { this.resolveRaid(false); say(`${c.name} 침공 증원비 ${pr.cost}가 과해 포기`); }
    }
    const P = {
      cautious:{gRes:1.8, aRes:1.4, hire:2, order:['market','aude_mine','wall','barracks','workshop','pub']},
      normal:  {gRes:1.0, aRes:1.0, hire:3, order:['aude_mine','market','wall','workshop','barracks','pub']},
      bold:    {gRes:0.6, aRes:0.7, hire:4, order:['barracks','aude_mine','workshop','pub','market','wall']},
    }[mode];
    if (fx==='build') P.gRes *= 0.6;
    if (fx==='hire') { P.hire += 2; P.aRes *= 0.6; }
    if (fx==='research') { P.gRes *= 0.7; P.order = ['workshop'].concat(P.order); }
    const mine = this.playerCastles();
    let upkeep = 0; for (const c of mine) for (const g of s.castles[c.id].garrison) upkeep += g.count*2;
    const reserve = (upkeep*2 + 60) * P.gRes;
    const border = (c)=>this.neighbors(c.id).some(n=>s.castles[n].owner!==s.nation);
    // 1) 시설: 자원이 허락하는 만큼 (하루 최대 6건). 단계 상한은 일수에 따라 열림
    const stages = s.day < 12 ? [2] : s.day < 35 ? [2,3] : [2,3,4,5];
    const caps = {workshop:3, pub:1};
    let built = 0;
    for (let guard=0; guard<(st.build ? (fx==='build'?9:6) : 0); guard++) {
      let pick = null;
      // 핵심 시설 선행: 연구용 공방(수도) → 영웅용 술집(수도). 파편이 있을 때만 의미가 있음
      const cap = mine.find(c=>c.capital);
      if (cap) {
        const f = s.castles[cap.id].facilities, need = [1,2,3].find(t=>!s.research[t]);
        if (need && (f.workshop||0) < need && s.shards >= RESEARCH_COST[need].shards) { const cost = FACILITIES.workshop.cost((f.workshop||0)+1).gold; if (s.gold-cost >= reserve) pick = {c:cap, fid:'workshop', lv:f.workshop||0, cost}; }
        const pubDay = mode==='cautious' ? 25 : 10;
        if (!pick && !f.pub && s.day >= pubDay && (s.heroes||[]).length<3 && s.shards >= 4) { const cost = FACILITIES.pub.cost(1).gold; if (s.gold-cost >= reserve*1.5) pick = {c:cap, fid:'pub', lv:0, cost}; }
      }
      if (!pick)
      outer: for (const lim of stages) for (const fid of P.order) {
        let max = Math.min(lim, caps[fid]||5);
        if (fid==='workshop') max = 3;
        if (fid==='pub' && !mine.some(c=>c.capital)) continue;
        for (const c of mine) {
          if (fid==='wall' && !border(c)) continue;
          if (fid==='pub' && !c.capital) continue;
          if (fid==='workshop') { const need = [1,2,3].find(t=>!s.research[t]); if (!need) continue; if (mine.some(x=>(s.castles[x.id].facilities.workshop||0)>=need)) continue; if (!c.capital) continue; }
          const lv = s.castles[c.id].facilities[fid]||0;
          if (lv >= max) continue;
          const cost = FACILITIES[fid].cost(lv+1).gold;
          if (s.gold - cost >= reserve) { pick = {c,fid,lv,cost}; break outer; }
        }
      }
      if (!pick) break;
      s.gold -= pick.cost; s.castles[pick.c.id].facilities[pick.fid] = pick.lv+1; built++;
      say(`${pick.c.name} ${FACILITIES[pick.fid].ko} Lv.${pick.lv+1} 건설 (◈${pick.cost})`);
    }
    // 2) 연구: 공방 보유 시 낮은 단계부터, 골드 예비비 유지. 파편은 영웅 몫을 남겨 둠(술집 있고 영웅 미고용이면 최소 4)
    const heroes = s.heroes||[];
    const hasPub = mine.some(c=>(s.castles[c.id].facilities.pub||0)>0);
    const heroNext = HEROES.filter(h=>!heroes.includes(h.id)).sort((a,b)=>a.cost.shards-b.cost.shards)[0];
    for (const t of (st.research ? [1,2,3] : [])) {
      if (s.research[t]) continue;
      if (!this.canResearch(t)) break;
      const rc = RESEARCH_COST[t];
      const keep = fx==='research' ? 0 : ((hasPub && heroNext && heroes.length<3 && mode!=='cautious') ? heroNext.cost.shards : 0);
      if (s.gold - rc.gold < reserve || s.shards - rc.shards < keep) break;
      this.doResearch(t); say(`${t}단계 유닛 연구 (◈${rc.gold} ✦${rc.shards})`);
    }
    // 3) 영웅: 술집이 있고 여유가 있으면 최대 3명 (힐러 역할 영웅 우선)
    if (st.hero && hasPub && heroNext && heroes.length < 3) {
      const cand = HEROES.filter(h=>!heroes.includes(h.id)).sort((a,b)=>(a.role==='healer' && !heroes.some(x=>HERO_BY_ID[x].role==='healer')?-1:0)-(b.role==='healer' && !heroes.some(x=>HERO_BY_ID[x].role==='healer')?-1:0) || a.cost.shards-b.cost.shards);
      const h = cand.find(x=>s.gold - x.cost.gold >= reserve*1.5 && s.shards >= x.cost.shards);
      if (h) { s.gold -= h.cost.gold; s.shards -= h.cost.shards; (s.heroes = s.heroes||[]).push(h.id); say(`영웅 ${h.ko} 고용 (◈${h.cost.gold} ✦${h.cost.shards})`); }
    }
    // 4) 유닛: 12기 편성을 근접 6 / 원거리·마법 4 / 치유 2로 맞추고, 상위 단계가 열리면 약한 유닛을 교체
    const pool = this.unlockedUnits();
    const grp = (u)=>u.role==='healer'?'H':(u.role==='ranged'||u.role==='mage')?'R':'M';
    const target = {M:6, R:4, H:2};
    const value = (u)=>(u.hp*0.3+u.atk*4)/u.cost;
    const bestOf = (g)=>pool.filter(u=>grp(u)===g).sort((a,b)=>b.tier-a.tier || value(b)-value(a))[0];
    const hasN = {M:0,R:0,H:0}; for (const id of s.formation) if (UNIT_BY_ID[id]) hasN[grp(UNIT_BY_ID[id])]++;
    let hired = 0;
    for (let g=0; g<(st.hire ? P.hire : 0); g++) {
      const deficit = ['M','R','H'].map(k=>({k, d:target[k]-hasN[k]})).sort((a,b)=>b.d-a.d)[0];
      if (deficit.d <= 0) break;
      const u = bestOf(deficit.k) || pool[0]; if (!u) break;
      const room = s.formation.length < 12;
      if (!room) break;
      if (s.aude < 250*P.aRes + u.cost) break;
      if (this.hireUnit(u.id)) { s.formation.push(u.id); hasN[grp(u)]++; hired++; say(`${u.ko} 고용 후 편성 (◆${u.cost})`); }
    }
    // 교체: 편성이 가득 찼고 더 높은 단계가 있으면 가장 싼 유닛 1기를 교체
    if (st.hire && hired===0 && s.formation.length>=12 && s.aude > 400*P.aRes) {
      const cheapest = s.formation.map((id,i)=>({id,i,u:UNIT_BY_ID[id]})).filter(x=>x.u).sort((a,b)=>a.u.tier-b.u.tier || a.u.cost-b.u.cost)[0];
      const up = bestOf(grp(cheapest.u));
      if (up && up.tier > cheapest.u.tier && this.hireUnit(up.id)) { s.formation[cheapest.i] = up.id; say(`${cheapest.u.ko} → ${up.ko} 교체 편성 (◆${up.cost})`); }
    }
    // 부대 3기씩 섞어서 재배열: [근접,원거리,근접] [근접,치유,원거리] ...
    {
      const arr = s.formation.filter(id=>UNIT_BY_ID[id]);
      const L = {M:[],R:[],H:[]}; for (const id of arr) L[grp(UNIT_BY_ID[id])].push(id);
      for (const k in L) L[k].sort((a,b)=>UNIT_BY_ID[b].cost-UNIT_BY_ID[a].cost);
      const nf = []; const pat = [['M','R','M'],['M','H','R'],['M','R','M'],['M','H','R']];
      for (const sq of pat) for (const k of sq) { const id = L[k].shift() || L.M.shift() || L.R.shift() || L.H.shift(); if (id) nf.push(id); }
      for (const k in L) while (L[k].length) nf.push(L[k].shift());
      if (nf.length === arr.length) s.formation = nf.slice(0,12);
    }
    if (!acts.length) say('이번엔 조치 없음 (자원 보존)');
    this.save();
    return acts;
  },
  /* 전략 위임의 공격 판단: 하루 최대 1회, 우세할 때만. 부대를 인접 거점으로 옮기고 목표 성 id 반환 (없으면 null) */
  STRAT_MODES: {cautious:{ko:'신중', margin:2.0, per:1}, normal:{ko:'보통', margin:1.5, per:1}, bold:{ko:'공격', margin:1.15, per:2}},
  stratMode() { let m='normal'; try { m = localStorage.getItem('od-strat-mode')||'normal'; } catch (e) {} return this.STRAT_MODES[m]?m:'normal'; },
  delegateAttack() {
    const s = this.s, mode = this.STRAT_MODES[this.stratMode()];
    if (!this.delegSettings().attack) return null;
    if ((s.delAtk||0) >= mode.per) return null;
    if (s.ap<=0 || !s.formation.length || s.over) return null;
    const SQ=3; let minCost=Infinity, tot=0;
    for (let i=0;i<s.formation.length;i+=SQ) { const c=s.formation.slice(i,i+SQ).reduce((a,id)=>a+(UNIT_BY_ID[id]?UNIT_BY_ID[id].cost:50),0); minCost=Math.min(minCost,c); tot+=c; }
    if (s.aude < Math.max(minCost*2, tot*0.5)) return null;
    const pow = s.formation.reduce((a,id)=>a+(UNIT_BY_ID[id]?UNIT_BY_ID[id].hp*0.3:0),0) * 2;
    const def = (id)=>this._garrisonPower(s.castles[id].garrison) + this.wallMax(id)*0.06;
    const cand = [];
    for (const c of this.playerCastles()) for (const n of this.neighbors(c.id)) if (s.castles[n].owner!==s.nation) cand.push({tgt:n, from:c.id, d:def(n)});
    if (!cand.length) return null;
    cand.sort((a,b)=>a.d-b.d);
    const best = cand[0];
    if (pow < best.d*mode.margin) { this.addLog('[위임] 아직 전력이 부족해 공격을 미룸'); return null; }
    if (s.armyAt !== best.from && !this.neighbors(s.armyAt).includes(best.tgt)) { s.armyAt = best.from; }
    s.ap--; s.delAtk = (s.delAtk||0)+1;
    this.addLog('[위임] '+CASTLE_BY_ID[best.tgt].name+' 공격 개시 ('+mode.ko+')');
    this.save();
    return best.tgt;
  },
  /* 하루 종료: 수입, 보급, 적 반격 */
  endDay() {
    const s = this.s;
    if (s.pendingRaid) this.resolveRaid(false);   // 방치한 침공은 함락 처리
    const inc = this.dailyIncome();
    s.gold += inc.gold; s.aude += inc.aude;
    s.day++; s.ap = s.apMax; s.delAtk = 0;
    // 보급: 주둔 유닛 유지비 (유닛 1기당 골드 2)
    let upkeep = 0;
    for (const c of this.playerCastles()) {
      const cs = s.castles[c.id];
      for (const g of cs.garrison) upkeep += g.count*2;
      cs.supply = Math.min(100, cs.supply+20);
    }
    s.gold -= upkeep;
    if (s.gold < 0) { s.gold = 0; this.addLog('보급비가 부족합니다! 시장을 늘리세요.'); }
    // 적 성 수비 증강: 매일 일정 확률로 비플레이어 성 수비군이 늘어남 (국가 난이도 배율, 일수에 따라 상한 상승)
    {
      const gm = (typeof DIFF_MOD!=='undefined' && DIFF_MOD[s.nation] && DIFF_MOD[s.nation].grow) || 1;
      const gcap = 8;   // 파편 괴물 수비 상한 고정 (종류당 8기, 수도 +2)
      for (const c of CASTLES) {
        const cs = s.castles[c.id];
        if (cs.owner !== 'monster' || !cs.garrison.length) continue;   // 국가 성은 js/ai.js의 경제로 성장
        if (Math.random() > Math.min(1, 0.8 * gm)) continue;
        const g = cs.garrison[Math.floor(Math.random()*cs.garrison.length)];
        if (g.count < gcap + (c.capital?2:0)) g.count += 1;
      }
    }
    this._dailyEvent();
    // 적 반격 (몬스터 + 적 국가)
    this._enemyRaids();
    // 라이벌 국가 확장전 (AI vs AI/몬스터)
    this._aiNationTurns();
    // 승리 조건: 모든 성 점령
    if (!s.challenge && CASTLES.every(c=>s.castles[c.id].owner===s.nation)) { s.won = true; s.over = true; this.addLog('대륙을 통일했습니다!'); }
    this.save();
  },
  RAID_K: 0.15,   // 침공군 전력 반영 비율 (플레이어 야전군 지원·성벽이 있다고 보고 낮춤)
  _enemyRaids() {
    const s = this.s;
    const diff = (typeof DIFF_MOD!=='undefined' && DIFF_MOD[s.nation]) || {raid:1};
    const raidCh = 0.18 * diff.raid * (s.challenge ? 2.2 : 1);
    for (const c of this.playerCastles()) {
      if (Math.random() > raidCh) continue;  // 성당 반격 확률 (난이도 배율)
      const enemyNeighbors = this.neighbors(c.id).filter(n=>s.castles[n].owner!==s.nation);
      let from, attackers, sp=null, fromId=null, atkPower;
      if (enemyNeighbors.length) {
        // 인접 적 성 중 병력이 가장 센 곳에서 출격 (국가는 실제 병력의 60%, 몬스터는 고정 편성)
        const ns = enemyNeighbors.map(id=>({id, pw:this._garrisonPower(s.castles[id].garrison)})).sort((a,b)=>b.pw-a.pw);
        const pick = Math.random()<0.6 ? ns[0] : ns[Math.floor(Math.random()*ns.length)];
        from = CASTLE_BY_ID[pick.id];
        if (from.nation==='monster' || s.castles[pick.id].owner==='monster') {
          attackers = MONSTER_SETS[from.monsters||'m1'] || MONSTER_SETS.m1;
          atkPower = attackers.length * (20 + s.day*2);
        } else {
          fromId = pick.id; sp = this._splitGarrison(s.castles[pick.id].garrison, 0.6, 2);
          if (sp.sent.length < 3) continue;
          atkPower = sp.sent.reduce((a,id)=>a+this._uPow(id),0) * this.RAID_K;
          from = {name: CASTLE_BY_ID[pick.id].name, nation: s.castles[pick.id].owner};
        }
      } else {
        if (!s.challenge) continue;
        // 챌린지 모드: 통일 후에도 파편 괴물 봉기가 계속 발생
        const mk = Object.keys(MONSTER_SETS);
        const mkey = mk[Math.floor(Math.random()*mk.length)];
        from = {name:'파편 괴물', nation:'monster', monsters:mkey};
        attackers = MONSTER_SETS[mkey];
        atkPower = attackers.length * (20 + s.day*(s.challenge?4:2));
      }
      const cs = s.castles[c.id];
      const defPower = cs.garrison.reduce((a,g)=>a+g.count*(UNIT_BY_ID[g.unitId]?UNIT_BY_ID[g.unitId].hp*0.3:30), 0) + this.wallMax(c.id)*0.2;
      if (defPower >= atkPower) {
        if (this.s.stats) this.s.stats.repel++;
        this.addLog(`${c.name}: ${from.name}의 침공을 격퇴했습니다.`);
        if (sp) this._raidCasualty(fromId, sp, 0.25);
      } else {
        // 직접 방어 지원: 하루 1건, 아우데로 증원하면 함락을 막을 수 있음 (결정은 맵 화면에서)
        const cost = Math.max(20, Math.ceil((atkPower-defPower)*0.6));
        if (!s.pendingRaid && s.aude >= cost) {
          s.pendingRaid = {castleId:c.id, fromName:from.name, nation:from.nation, monsters:from.monsters||null, cost, fromId, sent:sp?sp.sent:null, atk:sp?sp.sent:attackers};
          continue;
        }
        this._raidFall(c, {...from, fromId, sent: sp?sp.sent:null});
      }
    }
  },
  /* 침공 실패 시 출격군의 손실 (frac 만큼 사라짐) */
  _raidCasualty(fromId, sp, frac) {
    const fcs = this.s.castles[fromId]; if (!fcs) return;
    const heroes = fcs.garrison.filter(x=>(this._unitStat(x.unitId)||{}).hero);
    const rest = this._gList(fcs.garrison).filter(id=>!(this._unitStat(id)||{}).hero);
    const lose = sp.sent.filter((id,i)=>i%4===0 && frac>=0.25 || (frac<0.25 && i%8===0));
    for (const id of lose) { const k = rest.indexOf(id); if (k>=0) rest.splice(k,1); }
    fcs.garrison = this._gPack(rest).concat(heroes);
  },
  _raidFall(c, from) {
    const s = this.s, cs = s.castles[c.id];
    cs.owner = from.nation;
    if (from.sent && from.fromId) {   // 국가 침공군: 출격한 병력이 그대로 성을 차지 (70% 생존)
      const surv = from.sent.filter((id,i)=>i%10<7);
      cs.garrison = this._gPack(surv.length?surv:from.sent.slice(0,2));
      const fcs = this.s.castles[from.fromId], heroes = fcs.garrison.filter(x=>(this._unitStat(x.unitId)||{}).hero);
      const rest = this._gList(fcs.garrison).filter(id=>!(this._unitStat(id)||{}).hero);
      for (const id of from.sent) { const k = rest.indexOf(id); if (k>=0) rest.splice(k,1); }
      fcs.garrison = this._gPack(rest).concat(heroes);
      cs.facilities = {aude_mine:0, market:0, workshop:0, barracks:0, wall:0, pub:0};
    } else cs.garrison = this._startingGarrison(from);
    if (this.s.stats) this.s.stats.fall = (this.s.stats.fall||0)+1;
    this.addLog(`${c.name}이(가) ${NATIONS[from.nation].ko}에게 함락되었습니다!`);
    if (!this.playerCastles().length) { s.over = true; this.addLog('모든 성을 잃었습니다.'); }
  },
  /* 대기 중인 침공 처리: support=true면 아우데로 증원해 방어 성공 */
  resolveRaid(support) {
    const s = this.s, pr = s.pendingRaid;
    if (!pr) return;
    s.pendingRaid = null;
    const c = CASTLE_BY_ID[pr.castleId];
    if (s.castles[c.id].owner !== s.nation) return;
    if (this.delegSettings().viewDef && pr.atk && pr.atk.length) {   // 방어전 보기: 실제 전투로 결판 (아우데 증원은 수비 병력 추가)
      let reinf = 0;
      if (support && s.aude >= pr.cost) { s.aude -= pr.cost; reinf = pr.cost; }
      s.pendingDefense = {pr, reinf};
      this.save();
      return 'view';
    }
    if (support && s.aude >= pr.cost) {
      s.aude -= pr.cost;
      if (s.stats) s.stats.repel++;
      this.addLog(`${c.name}: 아우데 ${pr.cost}로 증원해 ${pr.fromName}의 침공을 막아냈습니다.`);
      if (pr.sent && pr.fromId) this._raidCasualty(pr.fromId, {sent:pr.sent}, 0.25);
    } else {
      this._raidFall(c, {name:pr.fromName, nation:pr.nation, monsters:pr.monsters, fromId:pr.fromId, sent:pr.sent});
    }
    this.save();
  },
  /* 방어전(전투 화면) 종료 처리: attWon=true면 침공군이 성을 차지 */
  finishDefense(attWon) {
    const s = this.s, pd = s.pendingDefense; if (!pd) return;
    s.pendingDefense = null;
    const pr = pd.pr, c = CASTLE_BY_ID[pr.castleId];
    if (attWon) this._raidFall(c, {name:pr.fromName, nation:pr.nation, monsters:pr.monsters, fromId:pr.fromId, sent:pr.sent});
    else {
      if (s.stats) s.stats.repel++;
      this.addLog(`${c.name}: ${pr.fromName}의 침공을 방어전에서 막아냈습니다.`);
      if (pr.sent && pr.fromId) this._raidCasualty(pr.fromId, {sent:pr.sent}, 0.25);
    }
    this.save();
  },
  /* 일일 무작위 사건 (15%): 자원 변동 이벤트 */
  _dailyEvent() {
    const s = this.s;
    if (s.day <= 2 || Math.random() > 0.15) return;
    const n = this.playerCastles().length;
    const ev = [
      ()=>{ const g = 60 + n*10; s.gold += g; return `떠돌이 상인이 들렀습니다. 골드 +${g}`; },
      ()=>{ s.shards += 1; return '들판에서 파편 조각을 발견했습니다. 파편 +1'; },
      ()=>{ const a = 40 + n*5; s.aude += a; return `오드 광맥이 활발해졌습니다. 아우데 +${a}`; },
      ()=>{ const g = Math.min(s.gold, 40 + n*8); s.gold -= g; return `도적떼가 보급창고를 털었습니다. 골드 -${g}`; },
      ()=>{ const a = Math.min(s.aude, 30 + n*4); s.aude -= a; return `오드 누출 사고가 있었습니다. 아우데 -${a}`; },
      ()=>{ const g = 40 + n*6, a = 25 + n*3; s.gold += g; s.aude += a; return `사냥꾼들이 몬스터 전리품을 바쳤습니다. 골드 +${g}, 아우데 +${a}`; },
      ()=>{ const g = Math.min(s.gold, 30 + n*6); s.gold -= g; return `흉작으로 세금이 줄었습니다. 골드 -${g}`; },
      ()=>{ const c = this.playerCastles()[Math.floor(Math.random()*n)], cs = s.castles[c.id]; const g = cs.garrison[0]; if (!g) return '순례자 행렬이 지나갔습니다.'; g.count += 1; return `${c.name}에 지원병이 합류했습니다. 수비군 +1`; },
    ];
    this.addLog(ev[Math.floor(Math.random()*ev.length)]());
  },
  _garrisonPower(g) {
    return g.reduce((a,x)=>a+x.count*((typeof HERO_BY_ID!=='undefined'&&HERO_BY_ID[x.unitId])?HERO_BY_ID[x.unitId].hp*0.3:(UNIT_BY_ID[x.unitId]?UNIT_BY_ID[x.unitId].hp*0.3:30)), 0);
  },
  /* 라이벌 국가 AI: 하루 1회, 인접 타국/몬스터 성을 자동 공격 (플레이어 성은 레이드가 담당) */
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
