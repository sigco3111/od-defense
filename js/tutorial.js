/* 첫 플레이 가이드 (1회 표시, 도움말 버튼으로 재열람) */
const Tutorial = {
  slides: [
    { t: '파편 대륙에 오신 것을', b: '41개의 성을 모두 점령하면 대륙 통일입니다.\n내 성을 탭하면 관리, 인접한 적 성을 탭하면 공격할 수 있습니다.' },
    { t: '성 관리', b: '성 화면에서 수비군을 고용하고 성벽을 수리하세요.\n수비군이 약한 성은 적의 침공에 함락됩니다.' },
    { t: '전투', b: '출전할 부대를 고르고 전투가 시작되면,\n유닛 카드를 탭해 배치하고 적진을 향해 드래그하면 포물선 공격을 던집니다.\n영웅은 강력한 어빌리티를 씁니다.' },
    { t: '자원과 하루', b: '◈골드는 매일 수입, ◆아우데는 상급 유닛·영웅 고용, ✦파편은 유닛 연구와 영웅 고용에 씁니다 (성을 점령하면 +2, 몬스터 성은 +4).\n"다음 날로"를 누르면 수입이 들어오고 적들도 움직입니다.' },
  ],
  seen() { try { return !!localStorage.getItem('od-tut'); } catch(e){ return true; } },
  markSeen() { try { localStorage.setItem('od-tut','1'); } catch(e){} },
  maybeShow() { if (!this.seen()) this.show(0); },
  show(i) {
    this.hide();
    const s = this.slides[i];
    const last = i === this.slides.length - 1;
    const ov = document.createElement('div');
    ov.className = 'overlay'; ov.id = 'tut-overlay';
    ov.innerHTML = `
      <div class="overlay-box tut-box">
        <div class="overlay-title" style="font-size:22px">${s.t}</div>
        <div class="tut-body">${s.b.replace(/\n/g,'<br>')}</div>
        <div class="tut-dots">${this.slides.map((_,k)=>`<span class="tut-dot${k===i?' on':''}"></span>`).join('')}</div>
        <div class="btnrow">
          <button class="btn primary" id="tut-next">${last?'시작':'다음'}</button>
          ${last?'':'<button class="btn ghost" id="tut-skip">건너뛰기</button>'}
        </div>
      </div>`;
    document.getElementById('ui').appendChild(ov);
    const close = ()=>{ this.markSeen(); this.hide(); };
    document.getElementById('tut-next').onclick = ()=>{ if (last) close(); else this.show(i+1); };
    const skip = document.getElementById('tut-skip');
    if (skip) skip.onclick = close;
  },
  hide() { const o = document.getElementById('tut-overlay'); if (o) o.remove(); },
};
