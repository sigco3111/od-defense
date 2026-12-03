/* 오드 디펜스 — 부대 편성 화면 (최대 12기) */
const FormationScreen = {
  mount(el) {
    el.innerHTML = `
      <div class="topbar"><button class="btn small" id="back">← 세계맵</button>
      <span class="title">부대 편성</span>
      <button class="btn small" id="auto">자동 편성</button>
      <button class="btn small" id="macro">배틀 매크로</button></div>
      <div class="screen">
        <section><h3>출전 부대 (${State.s.formation.length}/12)</h3><div id="slots" class="grid"></div></section>
        <section><h3>보유 유닛 (로스터)</h3><div id="roster" class="grid"></div></section>
      </div>`;
    document.getElementById('back').onclick=()=>App.show('map');
    document.getElementById('auto').onclick=()=>{ State.autoForm(); App.refresh(); };
    document.getElementById('macro').onclick=()=>App.show('macro');
    this.render();
  },
  render() {
    const slots=document.getElementById('slots');
    const inFormation={};
    for (const id of State.s.formation) inFormation[id]=(inFormation[id]||0)+1;
    slots.innerHTML = State.s.formation.map((id,i)=>{
      const u=UNIT_BY_ID[id];
      return `<div class="card filled" data-slot="${i}"><div class="card-name">${u.ko}</div>
        <div class="card-stat">HP ${u.hp} / 공 ${u.atk}</div><div class="card-role">탭하여 제외</div></div>`;
    }).join('') || '<div class="dim">비어 있음 — 로스터에서 추가하세요</div>';
    slots.querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>{
      State.s.formation.splice(+b.dataset.slot,1); State.save(); this.render();
    });
    const roster=document.getElementById('roster');
    const entries=Object.entries(State.s.roster).filter(([id,n])=>n>(inFormation[id]||0));
    roster.innerHTML = entries.map(([id,n])=>{
      const u=UNIT_BY_ID[id]; const left=n-(inFormation[id]||0);
      return `<div class="card" data-add="${id}"><div class="card-name">${u.ko}</div>
        <div class="card-stat">HP ${u.hp} / 공 ${u.atk}</div><div class="card-own">추가 가능 ${left}</div></div>`;
    }).join('') || '<div class="dim">모든 유닛이 편성되었습니다</div>';
    roster.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{
      if (State.s.formation.length>=12) return;
      State.s.formation.push(b.dataset.add); State.save(); this.render();
    });
  },
};
