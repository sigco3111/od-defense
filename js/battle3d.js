/* 오드 디펜스 — 전투 3D 뷰 (od-lore-diorama 방식: 정육면 복셀 디오라마 + SD 빌보드)
 * BattleScreen의 로직(p/lane/매크로)은 그대로 두고, 화면만 Three.js로 그린다.
 * 실패 시(WebGL 없음 등) BattleScreen이 2D 폴백을 쓴다.
 * 지형: 복셀 그리드 + 면 컬링 + 정점 AO (od-lore-diorama src/mesher.js, diorama.js 포팅) */
import * as THREE from 'three';

const TILE = 4, VS = 0.25, BASE = 4, STEP = 3, MG = 1;   // 타일=복셀4칸=월드1, 기본높이/단차(복셀)
const W = 14, D = 8, UNIT_H = 1.35;                       // 보드 타일 수: x=진행축, z=레인축
const HASH = (x, y, s = 0) => { let h = (x * 73856093) ^ (y * 19349663) ^ (s * 83492791); h = (h ^ (h >>> 13)) * 0x5bd1e995; return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
function hash2(x, y, s = 0) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hx = (s) => parseInt(s.slice(1), 16);
function shade(hex, k) {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * k)), g = Math.min(255, Math.round(((hex >> 8) & 255) * k)), b = Math.min(255, Math.round((hex & 255) * k));
  return (r << 16) | (g << 8) | b;
}
const pick = (arr, r) => hx(arr[Math.floor(r * arr.length) % arr.length]);

/* 테마: od-lore-diorama src/themes.js에서 초원/설원/사막/용암 */
const THEMES = {
  grass: {
    top: ['#6cc04b', '#74c752', '#63b444', '#7ccf5a'], forest: ['#4e9a3a', '#468f35'], dirt: ['#8c5b37', '#7e5031', '#946142'], stone: ['#7c8087', '#6f737a', '#868a91'],
    canopy: ['#2f8f3a', '#3aa04a', '#278232', '#47b055'], trunk: '#6b4423', tree: 'round', deco: 'flower',
    water: { kind: 'water', color: '#3fa7d6', bed: '#cdb98a', opacity: 0.74 },
    sky: ['#8fd0f4', '#eaf6e6'], fog: '#cfe9ee', fogD: 0.011, sun: '#fff1cf', sunI: 2.6, hemi: ['#cfe8ff', '#6a5a43', 0.9], pos: [-9, 14, 8], particle: 'pollen', frame: '#4b3426', exposure: 1.05,
  },
  snow: {
    top: ['#f0f5fa', '#e4ecf5', '#f7fafd', '#dbe6f2'], forest: ['#d4e0ec', '#c9d8e8'], dirt: ['#a3b1c2', '#97a6b8', '#adbacb'], stone: ['#7d8896', '#717c8a', '#8a95a3'],
    canopy: ['#2e5d4b', '#3a6e57', '#27503f'], trunk: '#5a4636', tree: 'pine', deco: 'snowrock',
    water: { kind: 'ice', color: '#8cc9ea', bed: '#bcd6e8', opacity: 0.8 },
    sky: ['#aecde8', '#f0f6fc'], fog: '#dfeaf4', fogD: 0.007, sun: '#fff6e4', sunI: 1.9, hemi: ['#dcecff', '#6f7f92', 0.7], pos: [-9, 13, 9], particle: 'snow', frame: '#3b3f4a', exposure: 0.95,
  },
  desert: {
    top: ['#e4c577', '#dbba6b', '#edd085', '#d6b261'], forest: ['#c9a458', '#bf9a4e'], dirt: ['#c79d58', '#bc934f', '#d1a862'], stone: ['#a98649', '#9d7b42', '#b5914f'],
    canopy: ['#4f9a4e', '#5aa95a', '#448a45'], trunk: '#4f9a4e', tree: 'cactus', deco: 'drystone',
    water: { kind: 'water', color: '#3fb7c8', bed: '#e7d08e', opacity: 0.72 },
    sky: ['#f3c68a', '#fde9c4'], fog: '#f2d6a6', fogD: 0.012, sun: '#fff0c8', sunI: 3.0, hemi: ['#ffe9c2', '#8d6b3a', 0.95], pos: [-10, 15, 7], particle: 'dust', frame: '#59422a', exposure: 1.05,
  },
  lava: {
    top: ['#4d3d3d', '#433538', '#5a4642', '#3d3033'], forest: ['#33282c', '#2d2327'], dirt: ['#2f2427', '#281f22', '#36292d'], stone: ['#241c20', '#1e171b', '#2a2125'],
    canopy: ['#ff7a2a', '#ffb347', '#ff5a1f'], trunk: '#2a2124', tree: 'spike', deco: 'ember',
    water: { kind: 'lava', color: '#ff6a1f', bed: '#3a1d14', opacity: 1 },
    sky: ['#240d0f', '#6a2315'], fog: '#3a1510', fogD: 0.012, sun: '#ffa268', sunI: 2.2, hemi: ['#ff9a6b', '#3a1a1c', 0.85], pos: [-8, 12, 8], particle: 'ember', frame: '#1f1618', exposure: 1.15, lights: 'lava',
  },
};
const TUFT = {
  grass: ['#3f9a3a', '#56b34c', '#2f7f33', '#7cc65a'], snow: ['#ffffff', '#dfe9f4'],
  desert: ['#a8924a', '#c9ad5a', '#8e7a3c'], lava: ['#1c1518', '#2c2327'],
};

/* ---- 복셀 메셔 (od-lore-diorama mesher.js 포팅: 면 컬링 + 정점 AO) ---- */
function createGrid(X, Y, Z) { return { X, Y, Z, d: new Uint32Array(X * Y * Z) }; }
const gi = (g, x, y, z) => x + g.X * (y + g.Y * z);
function setVox(g, x, y, z, hex, overwrite = false) {
  if (x < 0 || y < 0 || z < 0 || x >= g.X || y >= g.Y || z >= g.Z) return false;
  const i = gi(g, x, y, z);
  if (g.d[i] && !overwrite) return false;
  g.d[i] = (hex & 0xffffff) | 0x1000000;
  return true;
}
function getVox(g, x, y, z) {
  if (x < 0 || y < 0 || z < 0 || x >= g.X || y >= g.Y || z >= g.Z) return 0;
  return g.d[gi(g, x, y, z)];
}
const AO_CURVE = [0.5, 0.68, 0.85, 1.0];
const _colCache = new Map();
function lin(hex) {
  let c = _colCache.get(hex);
  if (!c) { const t = new THREE.Color().setHex(hex); c = [t.r, t.g, t.b]; _colCache.set(hex, c); }
  return c;
}
function buildGeometry(g, opts = {}) {
  const vs = opts.vs ?? VS, gain = opts.gain ?? 1, aoK = opts.ao ?? 1;
  const pos = [], nor = [], col = [], idx = [];
  const dims = [g.X, g.Y, g.Z];
  const p = [0, 0, 0], n = [0, 0, 0], q = [0, 0, 0];
  const solid = (x, y, z) => getVox(g, x, y, z) !== 0;
  for (let z = 0; z < g.Z; z++) for (let y = 0; y < g.Y; y++) for (let x = 0; x < g.X; x++) {
    const v = g.d[gi(g, x, y, z)];
    if (!v) continue;
    const base = lin(v & 0xffffff);
    for (let d = 0; d < 3; d++) {
      for (let s = -1; s <= 1; s += 2) {
        const nx = x + (d === 0 ? s : 0), ny = y + (d === 1 ? s : 0), nz = z + (d === 2 ? s : 0);
        if (solid(nx, ny, nz)) continue;
        const u = (d + 1) % 3, w = (d + 2) % 3;
        const c = [x, y, z];
        const order = s > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 1], [1, 1], [1, 0], [0, 0]];
        const start = pos.length / 3;
        const aos = [];
        for (const [a, b] of order) {
          p[d] = c[d] + (s > 0 ? 1 : 0); p[u] = c[u] + a; p[w] = c[w] + b;
          q[d] = c[d] + s;
          const su = a ? 1 : -1, sw = b ? 1 : -1;
          q[u] = c[u] + su; q[w] = c[w];
          const s1 = solid(q[0], q[1], q[2]) ? 1 : 0;
          q[u] = c[u]; q[w] = c[w] + sw;
          const s2 = solid(q[0], q[1], q[2]) ? 1 : 0;
          q[u] = c[u]; q[w] = c[w] + sw;
          const cn = solid(q[0], q[1], q[2]) ? 1 : 0;
          const ao = s1 && s2 ? 0 : 3 - (s1 + s2 + cn);
          aos.push(ao);
          const k = (1 - aoK) + aoK * AO_CURVE[ao];
          pos.push(p[0] * vs, p[1] * vs, p[2] * vs);
          n[0] = n[1] = n[2] = 0; n[d] = s; nor.push(n[0], n[1], n[2]);
          col.push(base[0] * k * gain, base[1] * k * gain, base[2] * k * gain);
        }
        if (aos[0] + aos[2] >= aos[1] + aos[3]) idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
        else idx.push(start + 1, start + 2, start + 3, start + 1, start + 3, start);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

/* ---- 장식 (od-lore-diorama diorama.js 포팅) ---- */
function sphere(g, cx, cy, cz, r, colorFn, rng, keep = 0.0) {
  const R = Math.ceil(r);
  for (let z = -R; z <= R; z++) for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.sqrt(x * x + y * y * 1.15 + z * z) + (rng() - 0.5) * 0.9;
    if (d <= r && rng() > keep) setVox(g, cx + x, cy + y, cz + z, colorFn(x, y, z));
  }
}
function placeTree(g, glow, th, cx, by, cz, rng) {
  const canopy = (r) => pick(th.canopy, r);
  const trunk = hx(th.trunk);
  switch (th.tree) {
    case 'round': {
      const h = 3 + Math.floor(rng() * 2);
      for (let i = 0; i < h; i++) setVox(g, cx, by + i, cz, shade(trunk, 0.9 + rng() * 0.2));
      const r = 1.9 + rng() * 0.5;
      sphere(g, cx, by + h + 1, cz, r, (x, y) => shade(canopy(rng()), 0.88 + (y + 3) * 0.05), rng);
      break;
    }
    case 'pine': {
      const h = 2;
      for (let i = 0; i < h + 5; i++) setVox(g, cx, by + i, cz, shade(trunk, 0.9));
      for (let L = 0; L < 5; L++) {
        const r = 2.6 - L * 0.5; const y = by + h + L;
        for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) {
          if (Math.hypot(x, z) <= r + 0.2) setVox(g, cx + x, y, cz + z, (L % 2 === 1 && Math.hypot(x, z) > r - 1.1) ? 0xf4f8fc : pick(th.canopy, rng()));
        }
      }
      setVox(g, cx, by + h + 5, cz, 0xf4f8fc);
      break;
    }
    case 'cactus': {
      const h = 5 + Math.floor(rng() * 3), c = () => shade(pick(th.canopy, rng()), 0.9 + rng() * 0.2);
      for (let i = 0; i < h; i++) setVox(g, cx, by + i, cz, c());
      setVox(g, cx + 1, by + 3, cz, c()); setVox(g, cx + 2, by + 3, cz, c()); setVox(g, cx + 2, by + 4, cz, c()); setVox(g, cx + 2, by + 5, cz, c());
      setVox(g, cx - 1, by + 2, cz, c()); setVox(g, cx - 2, by + 2, cz, c()); setVox(g, cx - 2, by + 3, cz, c());
      if (rng() < 0.6) setVox(glow, cx, by + h, cz, 0xff7aa8);
      break;
    }
    case 'spike': {
      const h = 5 + Math.floor(rng() * 5);
      for (let i = 0; i < h; i++) {
        const w = i < 2 ? 1 : 0;
        for (let z = -w; z <= w; z++) for (let x = -w; x <= w; x++) setVox(g, cx + x, by + i, cz + z, shade(0x2c2327, 0.8 + rng() * 0.5));
      }
      setVox(glow, cx, by + h, cz, 0xff8a3a); setVox(glow, cx, by + h - 1, cz, 0xe5561b);
      setVox(g, cx + 2, by, cz, 0x2c2327); setVox(g, cx + 2, by + 1, cz, 0x2c2327); setVox(g, cx - 1, by, cz + 2, 0x2c2327);
      break;
    }
  }
}
function placeDeco(g, glow, th, cx, by, cz, rng) {
  const roll = rng();
  switch (th.deco) {
    case 'flower':
      if (roll < 0.5) { setVox(g, cx, by, cz, 0x3f9a3a); setVox(g, cx, by + 1, cz, pick(['#ffd84a', '#ff7aa8', '#ffffff', '#b78cff'], rng())); }
      else if (roll < 0.75) { setVox(g, cx, by, cz, 0x3f9a3a); setVox(g, cx + 1, by, cz, 0x4aa844); }
      else { setVox(g, cx, by, cz, 0x8a8e95); setVox(g, cx + 1, by, cz, 0x7b7f86); setVox(g, cx, by + 1, cz, 0x969aa1); }
      break;
    case 'snowrock': if (roll < 0.5) { setVox(g, cx, by, cz, 0x8c97a6); setVox(g, cx + 1, by, cz, 0x7d8896); setVox(g, cx, by + 1, cz, 0xf4f8fc); } else { setVox(g, cx, by, cz, 0xffffff); } break;
    case 'drystone': if (roll < 0.5) { setVox(g, cx, by, cz, 0x9b7a44); setVox(g, cx + 1, by, cz, 0xa88650); setVox(g, cx, by + 1, cz, 0xb48f55); } else { setVox(g, cx, by, cz, 0xcfae62); } break;
    case 'ember': if (roll < 0.5) { setVox(g, cx, by, cz, 0x2c2327); setVox(g, cx + 1, by, cz, 0x362a2e); setVox(glow, cx, by + 1, cz, 0xff6a1f); } break;
  }
}

/* ---- 복셀 성 (intact / ruin 두 벌) ---- */
function buildCastleGrid(ruin, rng) {
  const CX = 10, CY = 26, CZ = 16;
  const g = createGrid(CX, CY, CZ);
  const stone = ['#8b8f96', '#7e828a', '#979ba2', '#84888f'];
  const dark = ['#5e626a', '#52565e'];
  const roofC = ['#a8433a', '#963a32', '#b44c40'];
  const st = () => pick(stone, rng());
  const wallH = (x, z) => {
    if (!ruin) return 7;
    return 2 + Math.floor(rng() * 3);  // 폐허: 무너진 높이
  };
  // 외벽 (x 1..8, z 2..13 둘레)
  for (let z = 2; z <= 13; z++) for (let x = 1; x <= 8; x++) {
    const edge = x === 1 || x === 8 || z === 2 || z === 13;
    if (!edge) continue;
    const h = wallH(x, z);
    for (let y = 0; y < h; y++) setVox(g, x, y, z, shade(st(), ruin ? 0.7 : 1));
    if (!ruin) { // 성벽 윗면 총안(번갈아 한 칸씩)
      if ((x + z) % 2 === 0) setVox(g, x, h, z, shade(st(), 1.1));
    }
  }
  // 문 (x=1 면, z 7..9)
  if (!ruin) for (let z = 7; z <= 9; z++) for (let y = 0; y <= 3; y++) setVox(g, 1, y, z, hx('#2c221c'), true);
  // 모서리 망루 4개
  for (const [tx, tz] of [[1, 2], [1, 13], [8, 2], [8, 13]]) {
    const th2 = ruin ? 3 + Math.floor(rng() * 2) : 10;
    for (let y = 0; y < th2; y++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++)
      setVox(g, tx + a - (tx === 8 ? 0 : 0), y, tz + b - (tz === 13 ? 1 : 0), shade(st(), ruin ? 0.7 : 1.02));
    if (!ruin) { // 망루 지붕 (붉은 원뿔)
      const bx = tx, bz = tz - (tz === 13 ? 1 : 0);
      for (let a = -1; a < 3; a++) for (let b = -1; b < 3; b++) setVox(g, bx + a, th2, bz + b, pick(roofC, rng()), true);
      setVox(g, bx, th2 + 1, bz, pick(roofC, rng())); setVox(g, bx + 1, th2 + 1, bz + 1, pick(roofC, rng()));
      setVox(g, bx + 1, th2 + 1, bz, pick(roofC, rng())); setVox(g, bx, th2 + 1, bz + 1, pick(roofC, rng()));
      setVox(g, bx, th2 + 2, bz, shade(pick(roofC, rng()), 1.1));
    }
  }
  // 중앙 킵
  if (!ruin) {
    for (let y = 0; y < 9; y++) for (let z = 5; z <= 10; z++) for (let x = 3; x <= 6; x++) {
      const edge = x === 3 || x === 6 || z === 5 || z === 10;
      if (edge) setVox(g, x, y, z, shade(st(), 0.95));
    }
    for (let z = 5; z <= 10; z++) for (let x = 3; x <= 6; x++) if ((x + z) % 2 === 0) setVox(g, x, 9, z, shade(st(), 1.1));
    // 깃대 + 금기
    for (let y = 9; y < 15; y++) setVox(g, 4, y, 7, hx('#4a3a28'));
    setVox(g, 5, 14, 7, hx('#e8c96a')); setVox(g, 6, 14, 7, hx('#e8c96a')); setVox(g, 5, 13, 7, hx('#d4b04a'));
  } else {
    // 잔해 더미
    sphere(g, 4, 1, 7, 1.8, () => shade(pick(dark, rng()), 0.8 + rng() * 0.3), rng, 0.35);
    sphere(g, 7, 1, 11, 1.3, () => shade(pick(dark, rng()), 0.8 + rng() * 0.3), rng, 0.4);
  }
  return g;
}

const Battle3D = {
  active: false,

  init(host, opts) {
    this.opts = opts;
    const TH = this.TH = THEMES[opts.theme] || THEMES.grass;
    this.themeKey = THEMES[opts.theme] ? opts.theme : 'grass';
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch (e) { return false; }
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setSize(960, 540, false);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = TH.exposure;
    renderer.domElement.style.cssText = 'width:100%;height:auto;display:block';
    host.appendChild(renderer.domElement);

    const scene = this.scene = new THREE.Scene();
    scene.background = this.skyTexture(TH);
    scene.fog = new THREE.FogExp2(new THREE.Color(TH.fog), TH.fogD);

    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -50, 200);
    this.placeCam(opts.az ?? -58, opts.el ?? 34, opts.zoom ?? 1.32);

    scene.add(new THREE.HemisphereLight(new THREE.Color(TH.hemi[0]), new THREE.Color(TH.hemi[1]), TH.hemi[2]));
    const sun = this.sun = new THREE.DirectionalLight(new THREE.Color(TH.sun), TH.sunI);
    sun.position.set(...TH.pos); sun.castShadow = true;
    const ext = 9;
    Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 60 });
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.5;
    scene.add(sun); scene.add(sun.target);

    // 높이맵: Entry 평지 → 중앙 측면 언덕 → 성 고원(2단). FFT식 단차.
    this.hm = [];
    for (let x = 0; x < W; x++) { this.hm[x] = []; for (let z = 0; z < D; z++) {
      let h = 0;
      if (x >= 12) h = 2; else if (x >= 10) h = 1;
      else if (x >= 5 && x <= 8 && (z <= 1 || z >= D - 2) && HASH(x, z, 7) < 0.5) h = 1;
      this.hm[x][z] = h;
    } }
    // 물/용암 웅덩이 (장식, 측면 구석)
    this.pools = [];
    if (opts.theme === 'grass') this.pools = [[2, 6], [3, 6], [2, 7], [3, 7]];
    if (opts.theme === 'snow') this.pools = [[2, 6], [3, 6]];
    if (opts.theme === 'lava') this.pools = [[4, 0], [5, 0], [7, 7], [8, 7]];
    const poolSet = new Set(this.pools.map(([x, z]) => x + ',' + z));
    // 숲 타일 (가장자리 위주)
    this.forest = new Set();
    for (let x = 3; x <= 9; x++) for (const z of [0, 1, D - 2, D - 1]) {
      if (poolSet.has(x + ',' + z)) continue;
      const edge = (z === 0 || z === D - 1) ? 0.34 : 0.12;
      if (HASH(x, z, 21) < edge) this.forest.add(x + ',' + z);
    }
    this.poolSet = poolSet;

    this.buildBoard();
    this.buildCastle();
    this.unitObjs = new Map();
    this.particles = this.makeParticles(TH);
    if (this.particles) scene.add(this.particles);
    this.active = true;
    return true;
  },

  skyTexture(th) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, th.sky[0]); gr.addColorStop(1, th.sky[1]); x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  },

  topVox(x, z) {  // 타일의 지형 최상단 복셀 높이
    const h = this.hm[x]?.[z] ?? 0;
    return BASE + h * STEP - (this.poolSet.has(x + ',' + z) ? 2 : 0);
  },

  buildBoard() {
    const TH = this.TH, themeKey = this.themeKey;
    const X = W * TILE + MG * 2, Z = D * TILE + MG * 2, Y = BASE + 2 * STEP + 20;
    const g = createGrid(X, Y, Z), glow = createGrid(X, Y, Z);
    const seed = (this.opts.castleId || 'xx').split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
    const rng = rngOf(seed * 7919 + 13);
    const frame = hx(TH.frame);
    this.tops = [];

    // 바닥 판 + 테두리 턱 (플린스)
    for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) {
      setVox(g, x, 0, z, shade(frame, 0.8 + hash2(x, z, 3) * 0.2));
      if (x < MG || z < MG || x >= X - MG || z >= Z - MG) for (let y = 1; y < 3; y++) setVox(g, x, y, z, shade(frame, 1.0 + hash2(x, z, y) * 0.25));
    }

    const waterTiles = [];
    for (let tx = 0; tx < W; tx++) { this.tops[tx] = []; for (let tz = 0; tz < D; tz++) {
      const ch = this.topVox(tx, tz); this.tops[tx][tz] = ch;
      const isW = this.poolSet.has(tx + ',' + tz), isF = this.forest.has(tx + ',' + tz);
      const isDeck = tx <= 1 && (tz === 3 || tz === 4);   // Entry 나무 부두
      const checker = ((tx + tz) & 1) ? 1.0 : 0.94;
      for (let dz = 0; dz < TILE; dz++) for (let dx = 0; dx < TILE; dx++) {
        const vx = MG + tx * TILE + dx, vz = MG + tz * TILE + dz;
        for (let y = 1; y < ch; y++) {
          const d = ch - 1 - y;
          let hex;
          if (d === 0) {
            if (isW) hex = hx(TH.water.bed);
            else if (isDeck) hex = pick(['#8a6a42', '#7a5c38', '#946f47'], hash2(vx, vz, 4));
            else if (isF) hex = pick(TH.forest, hash2(vx, vz, 5));
            else hex = pick(TH.top, hash2(vx, vz, 1));
            hex = shade(hex, checker * (0.96 + hash2(vx, vz, 9) * 0.08));
          } else if (d <= 1 + (hash2(vx, vz, 2) > 0.5 ? 1 : 0)) hex = pick(TH.dirt, hash2(vx, y, vz));
          else { hex = pick(TH.stone, hash2(vx, y, vz)); hex = shade(hex, 0.9 + ((y >> 1) % 3) * 0.05); }
          setVox(g, vx, y, vz, hex, true);
        }
      }
      if (isW) { waterTiles.push([tx, tz, ch]); continue; }
      const cx0 = MG + tx * TILE, cz0 = MG + tz * TILE;
      if (isF && tx < 10) {
        placeTree(g, glow, TH, cx0 + 1 + Math.floor(rng() * 2), ch, cz0 + 1 + Math.floor(rng() * 2), rng);
        if ((TH.tree === 'round' || TH.tree === 'pine') && rng() < 0.45)
          placeTree(g, glow, TH, cx0 + (rng() < 0.5 ? 0 : 3), ch, cz0 + (rng() < 0.5 ? 0 : 3), rng);
      } else if (!isF && tx > 1 && tx < 10 && rng() < 0.18) {
        placeDeco(g, glow, TH, cx0 + Math.floor(rng() * 4), ch, cz0 + Math.floor(rng() * 4), rng);
      }
      // 풀 다발 (비숲·비수면·전장 중앙부 제외 가장자리)
      if (!isF && tx > 1 && tx < 10) {
        const tc = TUFT[themeKey] || TUFT.grass;
        const n = 1 + Math.floor(rng() * 2);
        for (let i = 0; i < n; i++) {
          if (rng() < 0.5) continue;
          const vx = cx0 + Math.floor(rng() * 4), vz = cz0 + Math.floor(rng() * 4), h = 1 + (rng() < 0.22 ? 1 : 0);
          const c = hx(tc[Math.floor(rng() * tc.length)]);
          for (let y = 0; y < h; y++) setVox(g, vx, ch + y, vz, shade(c, 0.9 + y * 0.12 + rng() * 0.1));
        }
      }
      // 용암 테마: 갈라진 틈 발광
      if (themeKey === 'lava' && rng() < 0.35) setVox(glow, cx0 + Math.floor(rng() * 4), ch - 1, cz0 + Math.floor(rng() * 4), 0xff6a1f, true);
    } }

    const geoMain = buildGeometry(g, { ao: 0.85 });
    const geoGlow = buildGeometry(glow, { ao: 0.4 });
    const group = this.world = new THREE.Group();
    const mesh = new THREE.Mesh(geoMain, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
    mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    group.add(new THREE.Mesh(geoGlow, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));

    // 물/용암/얼음
    this.waterMats = []; this.isLava = TH.water.kind === 'lava';
    if (waterTiles.length) {
      const pos = [], col = [], nor = [], idx = [];
      const base = new THREE.Color(TH.water.color);
      const isLava = this.isLava;
      for (const [tx, tz, ch] of waterTiles) {
        const sy = (ch + 1.4) * VS;
        for (let dz = 0; dz < TILE; dz++) for (let dx = 0; dx < TILE; dx++) {
          const vx = MG + tx * TILE + dx, vz = MG + tz * TILE + dz;
          const k = 0.82 + hash2(vx, vz, 11) * 0.36;
          const c = base.clone().multiplyScalar(isLava ? k * 1.1 : k);
          if (isLava && hash2(vx, vz, 12) > 0.8) c.set('#ffd25a').multiplyScalar(1.2);
          const s = pos.length / 3;
          pos.push(vx * VS, sy, vz * VS, vx * VS, sy, (vz + 1) * VS, (vx + 1) * VS, sy, (vz + 1) * VS, (vx + 1) * VS, sy, vz * VS);
          for (let i = 0; i < 4; i++) { nor.push(0, 1, 0); col.push(c.r, c.g, c.b); }
          idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      const m = isLava
        ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
        : new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: TH.water.opacity, roughness: 0.15, metalness: 0.05, depthWrite: false });
      const wm = new THREE.Mesh(geo, m); wm.receiveShadow = !isLava; wm.renderOrder = 2;
      group.add(wm); this.waterMats.push(m);
      if (TH.lights === 'lava') {
        this.lavaLights = waterTiles.slice(0, 4).map(([tx, tz, ch]) => {
          const l = new THREE.PointLight(0xff6a2a, 9, 6.5, 1.5);
          l.position.set((MG + tx * TILE + 2) * VS, (ch + 4) * VS, (MG + tz * TILE + 2) * VS);
          group.add(l); return l;
        });
      }
    }

    // 중심 정렬
    const wW = X * VS, wD = Z * VS;
    this.size = [wW, wD];
    group.position.set(-wW / 2, 0, -wD / 2);
    this.scene.add(group);
  },

  buildCastle() {
    const rng = rngOf(991);
    const mkMesh = (ruin) => {
      const geo = buildGeometry(buildCastleGrid(ruin, rng), { ao: 0.8 });
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
      m.castShadow = true; m.receiveShadow = true;
      return m;
    };
    this.castleIntact = mkMesh(false);
    this.castleRuin = mkMesh(true);
    this.castleRuin.visible = false;
    // 성 고원 위: 타일 x 12..13, z 2..5, 고원 윗면 높이
    const topY = (BASE + 2 * STEP) * VS;
    const gx = (MG + 12 * TILE) * VS - this.size[0] / 2;
    const gz = (MG + 2 * TILE) * VS - this.size[1] / 2;
    for (const c of [this.castleIntact, this.castleRuin]) { c.position.set(gx, topY, gz); this.scene.add(c); }
    this.castleAnchor = new THREE.Vector3(gx + 1.125, topY + 3.4, gz + 1.875);
    this.castleSmoke = this.makeCastleSmoke();
    if (this.castleSmoke) { this.castleSmoke.position.copy(this.castleAnchor); this.castleSmoke.visible = false; this.scene.add(this.castleSmoke); }
  },

  makeCastleSmoke() {
    const N = 44;
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { arr[i * 3] = (Math.random() - 0.5) * 0.5; arr[i * 3 + 1] = Math.random() * 2.2; arr[i * 3 + 2] = (Math.random() - 0.5) * 0.5; seed[i] = Math.random() * 100; }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const m = new THREE.PointsMaterial({ color: 0x5a5550, size: 0.24, sizeAttenuation: true, transparent: true, opacity: 0.5, depthWrite: false });
    const pts = new THREE.Points(geo, m);
    pts.frustumCulled = false;
    pts.userData.update = (t, dt, k) => {
      const a = geo.attributes.position.array;
      for (let i = 0; i < N; i++) {
        const s = seed[i];
        a[i * 3 + 1] += dt * (0.5 + k * 0.7 + (s % 1) * 0.3);
        a[i * 3] += Math.sin(t * 0.9 + s) * dt * 0.18;
        a[i * 3 + 2] += Math.cos(t * 0.7 + s * 1.3) * dt * 0.12;
        if (a[i * 3 + 1] > 2.4) { a[i * 3 + 1] = 0; a[i * 3] = (Math.random() - 0.5) * 0.5; a[i * 3 + 2] = (Math.random() - 0.5) * 0.5; }
      }
      geo.attributes.position.needsUpdate = true;
    };
    return pts;
  },

  makeParticles(th) {
    const N = th.particle === 'snow' ? 260 : th.particle === 'dust' ? 90 : 120;
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(N * 3), seed = new Float32Array(N);
    const R = Math.max(this.size[0], this.size[1]) * 0.62;
    for (let i = 0; i < N; i++) { arr[i * 3] = (Math.random() - 0.5) * 2 * R; arr[i * 3 + 1] = Math.random() * 6; arr[i * 3 + 2] = (Math.random() - 0.5) * 2 * R; seed[i] = Math.random() * 100; }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const colors = { pollen: 0xfff3a8, dust: 0xffe9c0, snow: 0xffffff, ember: 0xff8a3a }[th.particle] || 0xffffff;
    const m = new THREE.PointsMaterial({ color: colors, size: th.particle === 'snow' ? 0.07 : 0.09, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
    const pts = new THREE.Points(geo, m);
    pts.frustumCulled = false;
    const kind = th.particle;
    pts.userData.update = (t, dt) => {
      const a = geo.attributes.position.array;
      for (let i = 0; i < N; i++) {
        const s = seed[i]; let y = a[i * 3 + 1];
        if (kind === 'snow') { y -= dt * 0.5; a[i * 3] += Math.sin(t + s) * dt * 0.1; }
        else if (kind === 'ember') { y += dt * (0.4 + (s % 1) * 0.5); a[i * 3] += Math.sin(t * 0.8 + s) * dt * 0.15; }
        else { y += Math.sin(t * 0.6 + s) * dt * 0.12; a[i * 3] += Math.sin(t * 0.3 + s) * dt * 0.1; a[i * 3 + 2] += Math.cos(t * 0.25 + s * 2) * dt * 0.1; }
        if (y < 0) y = 6; if (y > 6) y = 0;
        a[i * 3 + 1] = y;
      }
      geo.attributes.position.needsUpdate = true;
    };
    return pts;
  },

  placeCam(az, el, zoom) {
    const asp = 960 / 540, s = 6.2 * (W + 1) / 9 / Math.min(1, asp * 1.15) / zoom;
    Object.assign(this.cam, { left: -s * asp, right: s * asp, top: s, bottom: -s });
    this.cam.updateProjectionMatrix();
    const a = az * Math.PI / 180, e = el * Math.PI / 180, r = 26;
    this.cam.position.set(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r + 1.2, Math.sin(a) * Math.cos(e) * r);
    this.cam.lookAt(0.8, 1.0, 0);
  },

  topY(x, z) {  // 타일 정수 좌표의 윗면 높이 (월드)
    if (x < 0 || z < 0 || x >= W || z >= D) return BASE * VS;
    return this.tops[x][z] * VS;
  },

  /* p(0..1)/lane(-0.9..0.9) → 월드 좌표 (높이는 이중선형 보간) */
  toWorld(p, lane) {
    const fx = Math.max(0, Math.min(W - 1.001, p * (W - 1)));
    const fz = Math.max(0, Math.min(D - 1.001, ((lane || 0) + 0.9) / 1.8 * (D - 1)));
    const x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0;
    const y00 = this.topY(x0, z0), y10 = this.topY(x0 + 1, z0), y01 = this.topY(x0, z0 + 1), y11 = this.topY(x0 + 1, z0 + 1);
    const y = (y00 * (1 - tx) + y10 * tx) * (1 - tz) + (y01 * (1 - tx) + y11 * tx) * tz;
    return new THREE.Vector3(fx - (W - 1) / 2, y, fz - (D - 1) / 2);
  },

  project(p, lane, above = 0) {  // → 960x540 오버레이 좌표
    const v = this.toWorld(p, lane); v.y += above;
    v.project(this.cam);
    return { x: (v.x + 1) / 2 * 960, y: (1 - v.y) / 2 * 540 };
  },

  /* ---- 유닛: 스프라이트시트 평면 빌보드 (yaw만 카메라 향함, 그림자 캐스팅) ---- */
  sheetTex(id) {
    this._sheets = this._sheets || {};
    if (!this._sheets[id]) {
      const img = Sprites.images[id];
      if (!img || !img.naturalWidth) return null;
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
      t.needsUpdate = true;
      this._sheets[id] = t;
    }
    return this._sheets[id];
  },

  ringTex() {
    if (this._ringTex) return this._ringTex;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const r = 14, p = 10, s = 128 - p * 2;
    x.beginPath(); x.roundRect(p, p, s, s, r); x.lineWidth = 9; x.strokeStyle = '#fff'; x.stroke();
    x.globalAlpha = 0.22; x.fillStyle = '#fff'; x.fill();
    const t = this._ringTex = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  },

  makeUnitObj(u) {
    const m = Sprites.manifests[u.id];
    const sheet = this.sheetTex(u.id);
    const root = new THREE.Group();
    let body = null, tex = null;
    if (m && sheet) {
      tex = sheet.clone();
      tex.repeat.set(m.cw / sheet.image.width, m.ch / sheet.image.height);
      tex.needsUpdate = true;
      const h = UNIT_H * Math.min(1.6, m.ch / 48);  // 시트 크기 보정
      const w = h * m.cw / m.ch;
      const geo = new THREE.PlaneGeometry(w, h);
      geo.translate(w * (0.5 - m.ax / m.cw), h * (m.ay / m.ch - 0.5), 0);  // 시트 앵커(발)를 원점에
      const mat = new THREE.MeshStandardMaterial({
        map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1,
        emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22,
      });
      body = new THREE.Mesh(geo, mat);
      body.castShadow = true;
      body.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
      if (u.side === 'foe') body.scale.x = -1;  // 적은 좌향
      root.add(body);
    } else {
      body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.3, 4, 10),
        new THREE.MeshStandardMaterial({ color: u.side === 'ally' ? 0x2d6fd6 : 0xc0392b, roughness: 0.55 }));
      body.position.y = 0.4; body.castShadow = true; root.add(body);
    }
    // 팀 링 (모서리 둥근 사각 링)
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshBasicMaterial({ map: this.ringTex(), color: u.side === 'ally' ? 0x4ea1ff : 0xff5a4a, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.95 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.renderOrder = 3; root.add(ring);
    // HP 바 (3D 스프라이트)
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 12;
    const hpTex = new THREE.CanvasTexture(cv); hpTex.colorSpace = THREE.SRGBColorSpace;
    const hpSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, transparent: true, depthTest: false }));
    hpSp.scale.set(0.56, 0.105, 1); hpSp.position.y = UNIT_H + 0.32; hpSp.renderOrder = 9; root.add(hpSp);
    this.scene.add(root);
    const obj = { root, body, tex, hpCv: cv, hpTex, hpSp, lastHp: -1, anim: '', phase: Math.random() * 6 };
    this.unitObjs.set(u, obj);
    return obj;
  },

  updateUnitFrame(u, obj) {
    const m = Sprites.manifests[u.id];
    if (!m || !obj.tex) return;
    const anim = u.hp <= 0 ? 'death' : u.anim;
    const a = m.anims[anim] || m.anims.idle;
    const t = anim === 'attack' ? u.animT - u.animStart : u.animT;
    const f = a.loop ? Math.floor(t * a.fps) % a.n : Math.min(Math.floor(t * a.fps), a.n - 1);
    obj.tex.offset.set(f * m.cw / obj.tex.image.width, 1 - (a.row + 1) * m.ch / obj.tex.image.height);
  },

  drawHpBar(u, obj) {
    if (obj.lastHp === u.hp) return;
    obj.lastHp = u.hp;
    const g = obj.hpCv.getContext('2d'); g.clearRect(0, 0, 64, 12);
    g.fillStyle = 'rgba(10,10,14,.85)'; g.fillRect(0, 0, 64, 12);
    g.fillStyle = u.side === 'ally' ? '#4fc27a' : '#e05545';
    g.fillRect(1.5, 1.5, 61 * Math.max(0, u.hp) / u.maxHp, 9);
    obj.hpTex.needsUpdate = true;
  },

  sync(b) {  // b = BattleScreen
    if (!this.active) return;
    const t = b.t, dt = 1 / 60;
    const cam = this.cam;
    for (const u of b.units) {
      let obj = this.unitObjs.get(u);
      if (!obj) obj = this.makeUnitObj(u);
      const w = this.toWorld(u.p, u.lane);
      obj.root.position.set(w.x, w.y, w.z);
      if (obj.body && obj.body.geometry && obj.body.geometry.type === 'PlaneGeometry') {
        obj.body.rotation.y = Math.atan2(cam.position.x - w.x, cam.position.z - w.z);
        obj.body.position.y = Math.max(0, Math.sin(t * 2.2 + obj.phase)) * 0.025;
      }
      this.updateUnitFrame(u, obj);
      this.drawHpBar(u, obj);
      obj.hpSp.visible = u.hp > 0;
    }
    // 성 상태
    const broken = b.dur <= 0;
    this.castleIntact.visible = !broken;
    this.castleRuin.visible = broken;
    if (this.castleSmoke) {
      const dmgK = b.durMax ? 1 - Math.max(0, b.dur) / b.durMax : 0;
      this.castleSmoke.visible = dmgK > 0.25 && !broken;
      if (this.castleSmoke.visible) {
        this.castleSmoke.material.opacity = Math.min(0.85, 0.2 + dmgK * 0.8);
        this.castleSmoke.userData.update(t, dt, dmgK);
      }
    }
    // 파티클/물/용암
    if (this.particles) this.particles.userData.update(t, dt);
    if (this.isLava) this.waterMats.forEach((m) => { const k = 0.92 + 0.12 * Math.sin(t * 1.3); m.color.setScalar(k); });
    else this.waterMats.forEach((m) => { m.opacity = this.TH.water.opacity + 0.04 * Math.sin(t * 0.9); });
    if (this.lavaLights) this.lavaLights.forEach((l, i) => { l.intensity = 9 * (0.9 + 0.12 * Math.sin(t * 7 + i * 1.7) + 0.05 * Math.sin(t * 13 + i)); });
    this.renderer.render(this.scene, this.cam);
  },

  dispose() {
    this.active = false;
    if (this.scene) this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (m.map && !Object.values(this._sheets || {}).includes(m.map)) m.map.dispose(); m.dispose(); }); }
    });
    if (this.scene && this.scene.background && this.scene.background.dispose) this.scene.background.dispose();
    if (this.sun && this.sun.shadow && this.sun.shadow.map) this.sun.shadow.map.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
    this.unitObjs && this.unitObjs.clear();
    this._sheets = null; this._ringTex = null;
  },
};

window.Battle3D = Battle3D;
