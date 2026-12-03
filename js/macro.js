/* 컨퀘스트 오브 오드 — 배틀 매크로 화면 (원작 방식: 조건+행동 우선순위 규칙) */
const MACRO_CONDS = {
  nearest:  '가장 가까운 적',
  farthest: '가장 먼 적',
  lowest:   '체력이 낮은 적',
  wall:     '성벽',
  ally_low: '체력 50% 이하 아군',
};
const MACRO_ACTIONS = {
  attack: '기본 공격',
  skill:  '스킬 사용',
  wait:   '대기',
};
const MacroScreen = {
  mount(el) {
    el.innerHTML = `
      <div class="topbar"><button class="btn small" id="back">← 부대</button>
      <span class="title">배틀 매크로</span>
      <button class="btn small" id="auto">자동 설정</button></div>
      <div class="screen">
        <section><h3>우선순위 규칙 (최대 6개, 위부터 적용)</h3>
        <div class="dim small-note">모든 유닛이 이 규칙을 따릅니다. 규칙이 없으면 가장 가까운 적을 기본 공격합니다.</div>
        <div id="rules"></div></section>
        <section><h3>규칙 추가</h3><div class="btnrow">
          <select id="cond">${Object.entries(MACRO_CONDS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>
          <select id="action">${Object.entries(MACRO_ACTIONS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>
          <button class="btn small" id="add">추가</button></div></section>
      </div>`;
    document.getElementById('back').onclick=()=>App.show('formation');
    document.getElementById('auto').onclick=()=>{
      State.s.macro=[{cond:'ally_low',action:'skill'},{cond:'nearest',action:'attack'},{cond:'wall',action:'attack'}];
      State.save(); this.renderRules();
    };
    document.getElementById('add').onclick=()=>{
      if (State.s.macro.length>=6) return;
      State.s.macro.push({cond:document.getElementById('cond').value, action:document.getElementById('action').value});
      State.save(); this.renderRules();
    };
    this.renderRules();
  },
  renderRules() {
    const box=document.getElementById('rules');
    box.innerHTML = State.s.macro.map((r,i)=>`<div class="row"><span>${i+1}. ${MACRO_CONDS[r.cond]} → ${MACRO_ACTIONS[r.action]}</span>
      <span><button class="btn small" data-up="${i}" ${i===0?'disabled':''}>▲</button>
      <button class="btn small" data-del="${i}">삭제</button></span></div>`).join('') || '<div class="dim">규칙 없음 (기본: 가장 가까운 적 공격)</div>';
    box.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{ State.s.macro.splice(+b.dataset.del,1); State.save(); this.renderRules(); });
    box.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{
      const i=+b.dataset.up; if (i<=0) return;
      [State.s.macro[i-1],State.s.macro[i]]=[State.s.macro[i],State.s.macro[i-1]];
      State.save(); this.renderRules();
    });
  },
};
