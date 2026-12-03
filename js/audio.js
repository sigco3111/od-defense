/* 오드 디펜스 — 프로시저럴 오디오 (WebAudio 합성, 외부 음원 없음)
 * Sfx: 효과음 / Bgm: 맵·전투 테마 루프 / 첫 터치 후 활성화, 음소거 상태 저장 */
const Sfx = {
  ctx: null, master: null,
  muted() { try { return localStorage.getItem('od-mute') === '1'; } catch (e) { return false; } },
  volume() { try { const v = parseFloat(localStorage.getItem('od-vol')); return isNaN(v) ? 0.7 : Math.min(1, Math.max(0, v)); } catch (e) { return 0.7; } },
  _gain() { return this.muted() ? 0 : this.volume() * 0.8; },
  setVolume(v) { try { localStorage.setItem('od-vol', String(v)); } catch (e) {} if (this.master) this.master.gain.value = this._gain(); },
  setMuted(m) { try { localStorage.setItem('od-mute', m ? '1' : '0'); } catch (e) {} if (this.master) this.master.gain.value = this._gain(); if (m) Bgm.stop(); else Bgm.resume(); },
  /* 모바일 잠금 해제: 터치/클릭 제스처 안에서 컨텍스트 생성·resume + 무음 버퍼 재생(iOS) + 무음 <audio>(iOS 무음 스위치 우회) */
  unlock() {
    try {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.master = this.ctx.createGain();
        this.master.gain.value = this._gain();
        this.master.connect(this.ctx.destination);
        this.ctx.onstatechange = () => { if (this.ctx.state === 'running') Bgm.resume(); else if (this.ctx.state === 'interrupted' || this.ctx.state === 'suspended') Bgm.stop(); };
      }
      if (this.ctx.state !== 'running') this.ctx.resume();
      // 무음 버퍼 한 번 재생 (iOS 활성화 트릭)
      const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource();
      s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      if (!this._silent) {
        const a = document.createElement('audio');
        a.setAttribute('playsinline', ''); a.loop = true; a.volume = 0.01;
        a.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
        this._silent = a;
      }
      this._silent.play().catch(() => {});
      if (this.ctx.state === 'running') { Bgm._start(); }
    } catch (e) {}
  },
  /* 기본 음색 헬퍼 */
  _osc(type, f0, f1, t0, dur, vol, curve = 0.001) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(curve, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },
  _noise(t0, dur, vol, freq = 1800, q = 0.8) {
    const c = this.ctx, len = Math.ceil(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  },
  play(name) {
    if (!this.ctx || this.muted()) return;
    if (this.ctx.state === 'suspended') { this.ctx.resume(); }
    const t = this.ctx.currentTime;
    switch (name) {
      case 'click':  this._osc('square', 880, 660, t, 0.06, 0.10); break;
      case 'day':    this._osc('sine', 523, 523, t, 0.12, 0.14); this._osc('sine', 784, 784, t + 0.1, 0.16, 0.12); break;
      case 'deploy': this._osc('triangle', 220, 440, t, 0.14, 0.16); this._noise(t, 0.08, 0.08, 900); break;
      case 'sword':  this._noise(t, 0.09, 0.20, 2600, 1.2); this._osc('square', 320, 140, t, 0.07, 0.10); break;
      case 'arrow':  this._noise(t, 0.12, 0.12, 3600, 2.5); this._osc('sine', 1200, 500, t, 0.1, 0.06); break;
      case 'magic':  this._osc('sine', 440, 990, t, 0.18, 0.12); this._osc('sine', 660, 1320, t + 0.05, 0.16, 0.08); break;
      case 'heal':   this._osc('sine', 660, 660, t, 0.1, 0.08); this._osc('sine', 880, 880, t + 0.08, 0.12, 0.08); break;
      case 'die':    this._osc('sawtooth', 220, 60, t, 0.25, 0.12); break;
      case 'coin':   this._osc('square', 990, 990, t, 0.06, 0.08); this._osc('square', 1320, 1320, t + 0.06, 0.1, 0.08); break;
      case 'fanfare':
        [523, 659, 784, 1047].forEach((f, i) => this._osc('triangle', f, f, t + i * 0.12, 0.24, 0.14));
        this._osc('triangle', 1319, 1319, t + 0.5, 0.5, 0.14); break;
      case 'defeat':
        [392, 370, 349, 330].forEach((f, i) => this._osc('sawtooth', f, f * 0.97, t + i * 0.18, 0.24, 0.09)); break;
    }
  },
};

/* BGM: 간이 스텝 시퀀서 (룩어헤드 스케줄링) */
const Bgm = {
  mode: null, timer: null, step: 0, next: 0,
  THEMES: {
    /* 느린 단조 아르페지오 + 저음 패드 — 세계맵 */
    map: { bpm: 84, bass: [110, 0, 98, 0, 87.3, 0, 98, 0], lead: [220, 261.6, 329.6, 261.6, 196, 220, 174.6, 196], leadEvery: 2, wave: 'sine', vol: 0.05 },
    /* 빠른 전투 테마 — 저음 스타카토 + 5음 패턴 */
    battle: { bpm: 132, bass: [146.8, 146.8, 0, 146.8, 138.6, 0, 164.8, 0], lead: [293.7, 349.2, 440, 392, 349.2, 293.7, 261.6, 329.6], leadEvery: 1, wave: 'triangle', vol: 0.045 },
  },
  play(mode) {
    if (this.mode === mode) return;
    this.mode = mode; this.step = 0;
    if (Sfx.ctx) { this.stop(); this._start(); }
  },
  resume() { if (this.mode && Sfx.ctx && !this.timer) this._start(); },
  _start() {
    if (!Sfx.ctx || !this.mode || Sfx.muted() || this.timer) return;
    this.next = Sfx.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this._tick(), 80);
  },
  stop() { if (this.timer) { clearInterval(this.timer); this.timer = null; } },
  _tick() {
    if (!Sfx.ctx || !this.mode) return;
    const th = this.THEMES[this.mode]; if (!th) return;
    const spb = 60 / th.bpm / 2;   // 8분음표
    while (this.next < Sfx.ctx.currentTime + 0.25) {
      const i = this.step % 8, t = this.next;
      const b = th.bass[i];
      if (b) Sfx._osc('triangle', b, b, t, spb * 1.8, 0.10);
      if (i % th.leadEvery === 0) {
        const f = th.lead[(this.step / th.leadEvery | 0) % 8];
        Sfx._osc(th.wave, f, f, t, spb * 1.6, th.vol);
      }
      if (this.mode === 'battle' && i % 2 === 0) Sfx._noise(t, 0.05, 0.045, 5000, 1.5);
      this.next += spb; this.step++;
    }
  },
};

/* 첫 터치/클릭에 오디오 활성화 + 버튼 클릭음 + 음소거 토글 */
['touchstart', 'touchend', 'pointerdown', 'mousedown', 'click', 'keydown'].forEach(ev =>
  document.addEventListener(ev, () => { if (!Sfx.ctx || Sfx.ctx.state !== 'running') Sfx.unlock(); }, { capture: true, passive: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden && Sfx.ctx && Sfx.ctx.state !== 'running') Sfx.ctx.resume(); });
document.addEventListener('click', (e) => {
  if (e.target.closest && e.target.closest('button')) Sfx.play('click');
}, { capture: true });
window.addEventListener('DOMContentLoaded', () => {
  const b = document.createElement('button');
  b.id = 'btn-sound';
  const panel = document.createElement('div');
  panel.id = 'snd-panel'; panel.className = 'hidden';
  panel.innerHTML = `<div class="snd-row"><span>음량</span><input type="range" id="snd-vol" min="0" max="100" step="1"><span id="snd-vol-n"></span></div>
    <div class="snd-row"><button id="snd-mute" class="btn ghost">음소거</button></div>`;
  const label = () => { b.textContent = Sfx.muted() ? '음향 꺼짐' : '음량 ' + Math.round(Sfx.volume() * 100); document.getElementById('snd-mute').textContent = Sfx.muted() ? '음소거 해제' : '음소거'; };
  b.onclick = () => { panel.classList.toggle('hidden'); };
  document.body.appendChild(panel);
  document.body.appendChild(b);
  const vol = document.getElementById('snd-vol'), vn = document.getElementById('snd-vol-n');
  vol.value = Math.round(Sfx.volume() * 100); vn.textContent = vol.value;
  vol.oninput = () => { vn.textContent = vol.value; Sfx.setVolume(vol.value / 100); if (Sfx.muted() && vol.value > 0) Sfx.setMuted(false); label(); };
  vol.onchange = () => Sfx.play('coin');
  document.getElementById('snd-mute').onclick = () => { Sfx.setMuted(!Sfx.muted()); label(); };
  label();
});
