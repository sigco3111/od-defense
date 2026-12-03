/* 컨퀘스트 오브 오드 — 메인 / 화면 라우터 / 타이틀 */
const App = {
  current: null, currentName: null, currentOpts: null,
  screens: { map: MapScreen, castle: CastleScreen, formation: FormationScreen, macro: MacroScreen, battle: BattleScreen, dash: DashScreen },
  show(name, opts={}) {
    if (this.current && this.current.unmount) this.current.unmount();
    this.currentName = name; this.currentOpts = opts;
    this.current = this.screens[name];
    if (typeof Bgm!=='undefined') Bgm.play(name==='battle' ? 'battle' : 'map');
    this.current.mount(document.getElementById('ui'), opts);
  },
  /* 같은 화면 다시 그리기: 스크롤 위치(본문·내부 스크롤 영역)를 유지 */
  refresh() {
    const el = document.getElementById('ui');
    const sc = el ? [...el.querySelectorAll('.screen, .panel-body, #hire, #fac-list')].map(n=>[n.className||n.id, n.scrollTop, n.scrollLeft]) : [];
    this.show(this.currentName, this.currentOpts);
    const restore = ()=>{ const nodes = [...el.querySelectorAll('.screen, .panel-body, #hire, #fac-list')]; nodes.forEach((n,i)=>{ const o = sc[i]; if (o && o[0]===(n.className||n.id)) { n.scrollTop = o[1]; n.scrollLeft = o[2]; } }); };
    restore(); requestAnimationFrame(restore);
  },
  title() {
    const el = document.getElementById('ui');
    el.innerHTML = `
      <div id="title-screen">
        <div id="title-inner">
          <div id="game-logo">${GAME_TITLE.ko}${GAME_TITLE.koSub?`<span>${GAME_TITLE.koSub}</span>`:''}</div>
          <div id="title-menu"></div>
        </div>
      </div>`;
    const menu = document.getElementById('title-menu');
    let html = '';
    if (State.hasSave()) html += `<button class="btn big" id="t-continue">이어하기</button>`;
    html += `<button class="btn big" id="t-new">새 게임</button>`;
    html += `<div class="credits">클래식 전략 디펜스 오마주 · 스프라이트: 운명의 파편 에셋(CC0 계열) · pixelfx(MIT)</div>`;
    menu.innerHTML = html;
    const cont = document.getElementById('t-continue');
    if (cont) cont.onclick = ()=>{ State.load(); this.show('map'); };
    document.getElementById('t-new').onclick = ()=>this.nationSelect();
  },
  nationSelect() {
    const el = document.getElementById('ui');
    el.innerHTML = `
      <div id="title-screen"><div id="title-inner">
        <div class="sel-title">국가를 선택하세요</div>
        <div id="nations">
          ${['arendel','valheim','seyr'].map(id=>`
            <div class="nation-card" data-n="${id}" style="border-color:${NATIONS[id].color}">
              <div class="n-name" style="color:${NATIONS[id].color}">${NATIONS[id].ko}</div>
              <div class="n-diff">난이도: ${NATIONS[id].diff}</div>
              <div class="n-bonus">◈${START_BONUS[id].gold} ◆${START_BONUS[id].aude} ✦${START_BONUS[id].shards}</div>
            </div>`).join('')}
        </div>
        <button class="btn ghost" id="n-back">돌아가기</button>
      </div></div>`;
    document.getElementById('n-back').onclick=()=>this.title();
    document.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{
      if (State.hasSave()) State.wipe();
      State.newGame(b.dataset.n);
      this.show('map');
    });
  },
  async boot() {
    // 오래된 index.html 캐시 자동 갱신: 서버의 최신 버전과 다르면 1회 새로고침
    try {
      const cur = (document.querySelector('script[src*="main.js"]')?.src.match(/[?&]v=(\d+)/)||[])[1];
      const html = await (await fetch(location.pathname + '?ts=' + Date.now(), {cache:'no-store'})).text();
      const latest = (html.match(/main\.js\?v=(\d+)/)||[])[1];
      if (cur && latest && cur !== latest && !sessionStorage.getItem('od-reloaded')) {
        sessionStorage.setItem('od-reloaded','1');
        location.href = location.pathname + '?b=' + latest;
        return;
      }
      sessionStorage.removeItem('od-reloaded');
    } catch(e) {}
    await Sprites.load();
    if (!this.current) this.title();   // 로드 대기 중 화면 전환이 있었으면 덮지 않음
  },
};
window.addEventListener('DOMContentLoaded', ()=>App.boot());
