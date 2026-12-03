/* 컨퀘스트 오브 오드 — AI 국가 운영 (플레이어와 같은 구조: 수입·시설·연구·영웅·병력 편성·전선 이동)
 * 일수에 따른 인위적 스탯 배율은 없고, 자원이 쌓이는 만큼만 성장한다. */
Object.assign(State, {
  _aiState(nid) {
    const s = this.s; s.ai = s.ai || {};
    if (!s.ai[nid]) {
      const b = START_BONUS[nid] || {gold:400, aude:200, shards:4};
      s.ai[nid] = {gold:b.gold, aude:b.aude, shards:b.shards, research:{1:false,2:false,3:false}, heroes:[]};
    }
    return s.ai[nid];
  },
  _unitStat(id) { const h = (typeof HERO_BY_ID!=='undefined') && HERO_BY_ID[id]; return h ? {hp:h.hp, atk:h.atk, tier:3, role:h.role, cost:0, hero:true} : UNIT_BY_ID[id]; },
  _gList(g) { const l=[]; for (const x of g) for (let i=0;i<x.count;i++) l.push(x.unitId); return l; },
  _gPack(list) { const m={}; for (const id of list) m[id]=(m[id]||0)+1; return Object.keys(m).map(k=>({unitId:k,count:m[k]})); },
  _uPow(id) { const u=this._unitStat(id); return u ? u.hp*0.3 : 30; },
  /* 성에서 병력 frac 만큼(강한 순) 떼어냄. {sent:[ids], left:[ids]} */
  _splitGarrison(g, frac, minLeft) {
    const l = this._gList(g).filter(id=>!(this._unitStat(id)||{}).hero).sort((a,b)=>this._uPow(b)-this._uPow(a));   // 영웅은 출격하지 않고 성에 남음
    let n = Math.max(1, Math.round(l.length*frac)); n = Math.min(n, Math.max(0, l.length-(minLeft||0)));
    return {sent:l.slice(0,n), left:l.slice(n)};
  },
  _aiOwned(nid) { return CASTLES.filter(c=>this.s.castles[c.id].owner===nid); },
  _aiBorder(c, nid) { return this.neighbors(c.id).some(n=>this.s.castles[n].owner!==nid); },
  _aiCap(c, nid) { return c.capital ? 24 : (this._aiBorder(c,nid) ? 22 : 10); },
  /* 하루 운영: 수입 → 유지비 → 시설 → 연구 → 영웅 → 병력 보충 */
  _aiEconomy(nid) {
    const s = this.s, A = this._aiState(nid), owned = this._aiOwned(nid);
    if (!owned.length) return;
    const dm = ((typeof DIFF_MOD!=='undefined' && DIFF_MOD[s.nation]) || {ai:1}).ai;   // 선택한 국가 난이도(수입 효율)
    let g=0, a=0;
    for (const c of owned) { const f = s.castles[c.id].facilities; g += 30+(f.market||0)*60; a += 20+(f.aude_mine||0)*40; }
    A.gold += g*dm; A.aude += a*dm; A.shards += Math.min(owned.length,10)*0.035;   // 파편은 점령·전투로만 얻는 희소 자원 (성 10개 이상은 증가 없음)
    let up = 0; for (const c of owned) up += this._gList(s.castles[c.id].garrison).length*2;
    A.gold = Math.max(0, A.gold-up);
    // 시설: 하루 최대 2건
    const cap = owned.find(c=>c.capital) || owned[0];
    const hasW = owned.some(c=>(s.castles[c.id].facilities.workshop||0)>0), maxW = Math.max(...owned.map(c=>s.castles[c.id].facilities.workshop||0));
    const hasPub = owned.some(c=>(s.castles[c.id].facilities.pub||0)>0);
    for (let k=0;k<3;k++) {
      let best=null;
      for (const c of owned) {
        const f = s.castles[c.id].facilities;
        for (const fid of ['market','aude_mine','workshop','pub','wall']) {
          const lv = f[fid]||0, F = FACILITIES[fid]; if (lv >= F.max) continue;
          if (fid==='workshop' && (c.id!==cap.id || A.research[3])) continue;
          if (fid==='pub' && (c.id!==cap.id || A.heroes.length >= Math.min(4, Math.floor(owned.length/4)+1))) continue;
          const cost = F.cost(lv+1).gold; if (A.gold - cost < 80) continue;
          let sc = {market:3, aude_mine:3, workshop:2.6, pub:2.3, wall:0}[fid];
          if (fid==='market'||fid==='aude_mine') sc -= lv*0.45;
          if (fid==='workshop') sc -= lv*0.3;
          if (fid==='workshop') sc = !hasW ? 5 : (!A.research[maxW] || maxW<3 ? 3.4 : -1);   // 연구 라인을 일찍 연다
          if (fid==='pub') sc = (!hasPub ? 4.6 : -1);
          if (fid==='wall') sc = this._aiBorder(c,nid) ? 2.0 - lv*0.3 : -1;
          if (sc>0 && (!best || sc>best.sc)) best = {c, fid, lv, cost, sc};
        }
      }
      if (!best) break;
      A.gold -= best.cost; s.castles[best.c.id].facilities[best.fid] = best.lv+1;
    }
    // 연구
    for (const t of [1,2,3]) {
      if (A.research[t]) continue;
      if (!owned.some(c=>(s.castles[c.id].facilities.workshop||0) >= t)) break;
      const rc = RESEARCH_COST[t];
      if (A.gold >= rc.gold+100 && A.shards >= rc.shards) { A.gold -= rc.gold; A.shards -= rc.shards; A.research[t] = true; }
      break;
    }
    // 영웅 고용 (술집이 있는 성이 있고 상한 이내일 때). 가장 위협받는 국경 성에 배치
    if (owned.some(c=>(s.castles[c.id].facilities.pub||0)>0) && A.heroes.length < Math.min(4, Math.floor(owned.length/4)+1)) {
      const cand = HEROES.filter(h=>!A.heroes.includes(h.id) && A.gold-h.cost.gold>=150 && A.shards>=h.cost.shards)
        .sort((x,y)=>((x.role==='healer'&&!A.heroes.some(i=>HERO_BY_ID[i].role==='healer'))?-1:0)-((y.role==='healer'&&!A.heroes.some(i=>HERO_BY_ID[i].role==='healer'))?-1:0) || y.atk-x.atk);
      if (cand.length) {
        const h = cand[0]; A.gold -= h.cost.gold; A.shards -= h.cost.shards; A.heroes.push(h.id);
        const hc = c=>s.castles[c.id].garrison.filter(x=>(this._unitStat(x.unitId)||{}).hero).length;
        const spot = this._aiThreatOrder(nid, owned).slice(0,4).sort((x,y)=>hc(x)-hc(y))[0] || cap;   // 위협받는 성들에 분산 배치
        s.castles[spot.id].garrison.push({unitId:h.id, count:1});
      }
    }
    // 병력 보충: 하루 최대 10기, 해금된 유닛 중 역할 비율(근접6:원거리4:치유2)에 맞춰
    const maxTier = A.research[3]?3 : A.research[2]?2 : A.research[1]?1 : 0;
    const pool = UNITS.filter(u=>!u.enemy && u.tier<=maxTier);
    const grp = u=>u.role==='healer'?'H':(u.role==='ranged'||u.role==='mage')?'R':'M';
    const value = u=>(u.hp*0.3+u.atk*4)/u.cost;
    const order = this._aiThreatOrder(nid, owned);
    for (let n=0; n<10; n++) {
      let did=false;
      for (const c of order) {
        const cs = s.castles[c.id], list = this._gList(cs.garrison).filter(id=>!(this._unitStat(id)||{}).hero);
        const total = this._gList(cs.garrison).length, capN = this._aiCap(c, nid);
        const cnt = {M:0,R:0,H:0}; for (const id of list) if (UNIT_BY_ID[id]) cnt[grp(UNIT_BY_ID[id])]++;
        const tgt = {M:0.5, R:0.33, H:0.17};
        const kind = ['M','R','H'].map(k=>({k, d:tgt[k]*Math.max(list.length,6)-cnt[k]})).sort((x,y)=>y.d-x.d)[0].k;
        const have = {}; for (const id of list) have[id]=(have[id]||0)+1;
        // 해금된 상위 2개 단계 중 이미 많이 가진 종류를 피해 다양하게 편성
        const best = pool.filter(u=>grp(u)===kind && u.tier>=Math.max(0,maxTier-1)).sort((x,y)=>(have[x.id]||0)-(have[y.id]||0) || y.tier-x.tier || value(y)-value(x))[0]
          || pool.filter(u=>grp(u)===kind).sort((x,y)=>y.tier-x.tier || value(y)-value(x))[0];
        if (!best || A.aude < best.cost+40) continue;
        if (total < capN) { A.aude -= best.cost; list.push(best.id); did=true; }
        else {
          const weak = list.map(id=>UNIT_BY_ID[id]).filter(Boolean).sort((x,y)=>x.tier-y.tier || x.cost-y.cost)[0];
          if (weak && weak.tier < best.tier && A.aude >= best.cost+120) { A.aude -= best.cost; list.splice(list.indexOf(weak.id),1,best.id); did=true; }
        }
        if (did) { const heroes = cs.garrison.filter(x=>(this._unitStat(x.unitId)||{}).hero); cs.garrison = this._gPack(list).concat(heroes); break; }
      }
      if (!did) break;
    }
  },
  /* 위협도 순 (인접에 플레이어 성 > 다른 적 > 내부) */
  _aiThreatOrder(nid, owned) {
    const s = this.s;
    const th = c => { let t=0; for (const n of this.neighbors(c.id)) { const o=s.castles[n].owner; if (o===s.nation) t+=3; else if (o!==nid) t+=1; } return t + (c.capital?0.5:0); };
    return owned.slice().sort((a,b)=>th(b)-th(a));
  },
  /* 국가 간 전쟁: 병력 일부를 보내 인접 성 공격. 성공 시 생존 병력이 새 성을 수비 */
  _aiNationTurns() {
    const s = this.s;
    for (const nid of ['arendel','valheim','seyr']) {
      if (nid === s.nation) continue;
      this._aiEconomy(nid);
    }
    if (s.over || s.day <= 3) return;   // 개전 유예
    for (const nid of ['arendel','valheim','seyr']) {
      if (nid === s.nation) continue;
      const owned = this._aiOwned(nid); if (!owned.length) continue;
      const aiDiff = (typeof DIFF_MOD!=='undefined' && DIFF_MOD[s.nation]) || {ai:1};
      if (Math.random() > 0.8 * aiDiff.ai) continue;
      let best=null;
      for (const c of owned) {
        const gc = s.castles[c.id].garrison; if (this._gList(gc).length < 4) continue;
        for (const n of this.neighbors(c.id)) {
          const o = s.castles[n].owner; if (o===nid || o===s.nation) continue;
          const sp = this._splitGarrison(gc, 0.6, 2);
          const atk = sp.sent.reduce((a,id)=>a+this._uPow(id),0) * 2 * (0.85+Math.random()*0.3);
          const def = this._garrisonPower(s.castles[n].garrison) + this.wallMax(n)*0.06;
          const ratio = atk/Math.max(1,def);
          if (!best || ratio > best.ratio) best = {from:c, tgt:n, sp, ratio};
        }
      }
      if (!best || best.ratio < 1.15) continue;
      const tc = CASTLE_BY_ID[best.tgt], tcs = s.castles[best.tgt], fcs = s.castles[best.from.id];
      const heroes = fcs.garrison.filter(x=>(this._unitStat(x.unitId)||{}).hero);   // 영웅은 본성에 남김
      fcs.garrison = this._gPack(best.sp.left).concat(heroes);
      const surv = best.sp.sent.filter((id,i)=>i%10 < 7);   // 70% 생존
      const prev = tcs.owner;
      tcs.owner = nid; tcs.garrison = this._gPack(surv.length?surv:best.sp.sent.slice(0,2));
      tcs.facilities = {aude_mine:0, market:0, workshop:0, barracks:0, wall:0, pub:0};
      this.addLog(`${NATIONS[nid].ko}이(가) ${tc.name}을(를) 점령했습니다.`);
      if (prev!=='monster' && !CASTLES.some(c=>s.castles[c.id].owner===prev)) this.addLog(`${NATIONS[prev].ko}이(가) 멸망했습니다!`);
    }
  },
});
