/* 컨퀘스트 오브 오드 — 스프라이트 로더/렌더러
 * units.json/enemies.json 매니페스트 기반 스프라이트시트 애니메이션 */
const Sprites = {
  manifests: {},   // id -> manifest
  images: {},      // id -> Image
  ready: false,
  async load() {
    const [units, enemies] = await Promise.all([
      fetch('assets/units.json').then(r=>r.json()),
      fetch('assets/enemies.json').then(r=>r.json()),
    ]);
    const jobs = [];
    for (const m of [...units, ...enemies]) {
      this.manifests[m.id] = m;
      const img = new Image();
      img.src = (m.id.startsWith('e-') ? 'assets/enemies/' : 'assets/units/') + m.id + '.png';
      this.images[m.id] = img;
      jobs.push(new Promise(res=>{ img.onload=res; img.onerror=res; }));
    }
    await Promise.all(jobs);
    this.ready = true;
  },
  /* 캔버스에 한 프레임 그리기. t: 초, flip: 좌우반전, scale: 배율 */
  draw(ctx, id, anim, t, x, y, flip=false, scale=2) {
    const m = this.manifests[id]; const img = this.images[id];
    if (!m || !img || !img.complete || !img.naturalWidth) return;
    const a = m.anims[anim] || m.anims.idle;
    const f = a.loop ? Math.floor(t*a.fps)%a.n : Math.min(Math.floor(t*a.fps), a.n-1);
    const sx = f*m.cw, sy = a.row*m.ch;
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1,1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, sy, m.cw, m.ch, -m.ax*scale, -m.ay*scale, m.cw*scale, m.ch*scale);
    ctx.restore();
  },
  animDuration(id, anim) {
    const m = this.manifests[id]; if (!m) return 0.5;
    const a = m.anims[anim] || m.anims.idle;
    return a.n / a.fps;
  },
  hasAnim(id, anim) { const m=this.manifests[id]; return m && !!m.anims[anim]; },
};
