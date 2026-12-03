/* 컨퀘스트 오브 오드 — 부대 편성 화면 (원작 방식: 분대 단위, 분대당 3슬롯) */
const FormationScreen = {
  mount(el) {
    el.innerHTML = `
      <div class="topbar"><button class="btn small" id="back">← 세계맵</button>
      <span class="title">부대 편성</span>
      <button class="btn small" id="auto">자동 편성</button>
      <button class="btn small" id="macro">배틀 매크로</button></div>
      <div class="screen">
        <section><h3>출전 분대 (${State.s.formation.length}/12)</h3>
        <div class="dim small-note">전투에서 Entry 카드로 분대 단위 출전합니다. 슬롯을 탭하면 제외됩니다.</div>
        <div id="squads"></div></section>
        <section><h3>보유 유닛 (로스터)</h3><div id="roster" class="grid"></div></section>
      </div>`;
    document.getElementById('back').onclick=()=>App.show('map');
    document.getElementById('auto').onclick=()=>{ State.autoForm(); App.refresh(); };
    document.getElementById('macro').onclick=()=>App.show('macro');
    this.render();
  },
  render() {
    const box=document.getElementById('squads');
    const inFormation={};
    for (const id of State.s.formation) inFormation[id]=(inFormation[id]||0)+1;
    let html='';
    for (let s=0;s<4;s++) {
      html+=`<div class="squad-row"><div class="squad-num">${String(s+1).padStart(2,'0')}</div>`;
      for (let j=0;j<3;j++) {
        const i=s*3+j; const id=State.s.formation[i];
        if (id) {
          const u=UNIT_BY_ID[id];
          html+=`<div class="sq-slot filled" data-slot="${i}"><div class="sq-name">${u.ko}</div>
            <div class="sq-stat">HP ${u.hp} / 공 ${u.atk}</div></div>`;
        } else html+=`<div class="sq-slot empty"><span class="dim">빈 슬롯</span></div>`;
      }
      html+=`</div>`;
    }
    box.innerHTML=html;
    box.querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>{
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
