// 시트 원본이 왼쪽을 보는 유닛 (좌우 반전 기준 보정)
// 공격 모션이 이동/대기와 반대 방향을 보는 시트
const ATTACK_FLIP = new Set(['lm-mw3','lm-fw']);
const NATIVE_LEFT = new Set(['vx-dk','e-dark_knight','e-eye','uf-gunner','lm-mh','lm-hu2']);
/* 오드 디펜스 — 전투 3D 뷰 (od-lore-diorama 방식: 정육면 복셀 디오라마 + SD 빌보드)
 * BattleScreen의 로직(p/lane/매크로)은 그대로 두고, 화면만 Three.js로 그린다.
 * 실패 시(WebGL 없음 등) BattleScreen이 2D 폴백을 쓴다.
 * 지형: 복셀 그리드 + 면 컬링 + 정점 AO (od-lore-diorama src/mesher.js, diorama.js 포팅) */
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const TILE = 4, VS = 0.25, BASE = 4, STEP = 3, MG = 1;   // 타일=복셀4칸=월드1, 기본높이/단차(복셀)
const W = 18, D = 9, UNIT_H = 1.35;                       // 보드 타일 수: x=진행축, z=레인축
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
    water: { kind: 'ice', color: '#b9dff0', bed: '#dcebf4', opacity: 0.88 },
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
  abyss: {
    top: ['#5c4a72', '#534265', '#665380', '#4b3c5e'], forest: ['#463a5a', '#3d3350'], dirt: ['#6e5a7e', '#655072', '#776388'], stone: ['#4a3f5c', '#433755', '#50455f'],
    canopy: ['#3a7a4a', '#2f6a40', '#458a52'], trunk: '#3a3346', tree: 'cactus', deco: 'drystone',
    water: { kind: 'water', color: '#7a4ad0', bed: '#3a2a55', opacity: 0.8 },
    sky: ['#160b26', '#46266a'], fog: '#241637', fogD: 0.013, sun: '#c9a8ff', sunI: 2.1, hemi: ['#a88ae0', '#241a36', 0.8], pos: [-9, 13, 8], particle: 'void', frame: '#221832', exposure: 1.08, lights: 0x9a5aff, glow: 0x8a4aff, ring: 'mv:crystal_purple',
  },
  goblin: {
    top: ['#d4b86e', '#c8ac62', '#bea058', '#e0c67c'], forest: ['#b09a54', '#a38d4c'], dirt: ['#b08c50', '#a6824a', '#bb9656'], stone: ['#9d7f47', '#8f7340', '#a98a4e'],
    canopy: ['#4f9a4e', '#5aa95a', '#448a45'], trunk: '#4f9a4e', tree: 'cactus', deco: 'drystone',
    water: { kind: 'water', color: '#3fb7c8', bed: '#e7d08e', opacity: 0.72 },
    sky: ['#e8bd80', '#f8e2ba'], fog: '#eed3a2', fogD: 0.012, sun: '#ffedc2', sunI: 2.8, hemi: ['#ffe6bc', '#8d6b3a', 0.95], pos: [-10, 15, 7], particle: 'dust', frame: '#59422a', exposure: 1.05, glow: 0xffc86a,
  },
  orc: {
    top: ['#a06a48', '#956040', '#ab7450', '#8a5a3c'], forest: ['#7a4e36', '#6f4630'], dirt: ['#8a5638', '#7e4e33', '#965e3e'], stone: ['#6e4a34', '#644430', '#785138'],
    canopy: ['#4a7a3e', '#3f6a36'], trunk: '#4a3527', tree: 'spike', deco: 'drystone',
    water: { kind: 'water', color: '#7a5a3a', bed: '#4a3626', opacity: 0.85 },
    sky: ['#2e140e', '#7a3a20'], fog: '#3c1c12', fogD: 0.013, sun: '#ffb88a', sunI: 2.2, hemi: ['#e89a6a', '#331812', 0.85], pos: [-9, 13, 8], particle: 'ember', frame: '#2a1812', exposure: 1.1, glow: 0xff8a4a,
  },
  wraith: {
    top: ['#9aa4b4', '#8d97a8', '#a6b0c0', '#848e9e'], forest: ['#6a7488', '#5f6a7e'], dirt: ['#7a8494', '#717b8b', '#84909f'], stone: ['#5f6879', '#566073', '#6a7488'],
    canopy: ['#4a5568', '#3e4a5c'], trunk: '#4a4340', tree: 'spike', deco: 'drystone',
    water: { kind: 'ice', color: '#b8d8e8', bed: '#d8e4ee', opacity: 0.85 },
    sky: ['#12161f', '#2e3a50'], fog: '#1e2534', fogD: 0.014, sun: '#c8d8f0', sunI: 1.8, hemi: ['#a8bcd8', '#1c2230', 0.75], pos: [-9, 13, 9], particle: 'mist', frame: '#161c28', exposure: 1.0, lights: 0x8ac8e8, glow: 0x8ab8e8, ring: 'mv:crystal_white',
  },
  altar: {
    top: ['#4a3a3e', '#423236', '#534046', '#3c2e33'], forest: ['#33282c', '#2d2327'], dirt: ['#3a2c30', '#33272b', '#433338'], stone: ['#2c2226', '#261e22', '#33282c'],
    canopy: ['#c8863a', '#e0a04a'], trunk: '#2a2124', tree: 'spike', deco: 'drystone',
    water: { kind: 'water', color: '#8a4ad0', bed: '#2e2038', opacity: 0.85 },
    sky: ['#160d12', '#3e2030'], fog: '#1e1216', fogD: 0.013, sun: '#ffc98a', sunI: 2.2, hemi: ['#e8b87a', '#241218', 0.85], pos: [-9, 12, 8], particle: 'ember', frame: '#1c1216', exposure: 1.1, lights: 0xd08a4a, glow: 0xd08a4a, ring: 'mv:crystal_purple',
  },
  cave: {
    top: ['#3d3a44', '#36333d', '#45424e', '#302d36'], forest: ['#2a2731', '#252229'], dirt: ['#332f3a', '#2e2a34', '#3a3641'], stone: ['#26232c', '#211f27', '#2d2a33'],
    canopy: ['#4a5a7a', '#3e4c68'], trunk: '#28242e', tree: 'spike', deco: 'drystone',
    water: { kind: 'water', color: '#2a4a6a', bed: '#161c26', opacity: 0.9 },
    sky: ['#080a12', '#181e2e'], fog: '#0e1018', fogD: 0.013, sun: '#8aa8d0', sunI: 2.0, hemi: ['#6a8ab8', '#0e1016', 0.75], pos: [-8, 12, 8], particle: 'wail', frame: '#0e1018', exposure: 1.08, lights: 0x6a8ac8, glow: 0x6a8ac8,
  },
  swamp: {
    top: ['#5a6e3a', '#526536', '#647744', '#4a5c32'], forest: ['#3e5230', '#36482a'], dirt: ['#565436', '#4e4c31', '#605e3c'], stone: ['#4e5240', '#464a3a', '#565c48'],
    canopy: ['#3a6a3a', '#2f5a32'], trunk: '#3e3226', tree: 'cactus', deco: 'drystone',
    water: { kind: 'water', color: '#4a7a3a', bed: '#32401f', opacity: 0.82 },
    sky: ['#1a2414', '#3a4c2c'], fog: '#242f1c', fogD: 0.013, sun: '#d8e8b8', sunI: 1.9, hemi: ['#c0d0a0', '#202a18', 0.8], pos: [-9, 13, 8], particle: 'pollen', frame: '#1e2a18', exposure: 1.02, lights: 0x6ac84a, glow: 0x7ac86a,
  },
  colony: {
    top: ['#8a6a9a', '#7e5f8e', '#9675a6', '#745685'], forest: ['#5f4a70', '#554166'], dirt: ['#7a5c88', '#715380', '#856694'], stone: ['#544268', '#4c3c5e', '#5e4a72'],
    canopy: ['#5a4a8a', '#4c3e78'], trunk: '#3a3040', tree: 'spike', deco: 'drystone',
    water: { kind: 'water', color: '#7a4ad0', bed: '#33224a', opacity: 0.82 },
    sky: ['#180e24', '#4a2a72'], fog: '#261838', fogD: 0.012, sun: '#d0a8ff', sunI: 2.2, hemi: ['#b89ae8', '#261a38', 0.85], pos: [-9, 13, 8], particle: 'void', frame: '#221832', exposure: 1.08, lights: 0x9a5aff, glow: 0x8a4aff, ring: 'mv:crystal_purple',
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
    case 'bigoak': {
      for (let i = 0; i < 6; i++) { setVox(g, cx, by + i, cz, shade(trunk, 0.85 + rng() * 0.25)); setVox(g, cx + 1, by + i, cz, shade(trunk, 0.8 + rng() * 0.25)); }
      sphere(g, cx, by + 8, cz, 3.2, (x, y) => shade(canopy(rng()), 0.86 + (y + 4) * 0.05), rng, 0.06);
      sphere(g, cx - 2, by + 6, cz + 1, 2.1, (x, y) => shade(canopy(rng()), 0.85 + (y + 3) * 0.05), rng, 0.06);
      sphere(g, cx + 2, by + 7, cz - 1, 2.1, (x, y) => shade(canopy(rng()), 0.85 + (y + 3) * 0.05), rng, 0.06);
      break;
    }
    case 'bigpine': {
      for (let i = 0; i < 3; i++) setVox(g, cx, by + i, cz, shade(trunk, 0.9));
      let yy = by + 3;
      for (let L = 0; L < 7; L++) {
        const r = 3.6 - L * 0.5;
        for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++)
          if (Math.hypot(x, z) <= r && rng() > 0.08) setVox(g, cx + x, yy, cz + z, shade(pick(th.canopy, rng()), 0.85 + L * 0.04 + rng() * 0.1));
        yy += (L % 2 === 0 ? 1 : 2);
      }
      setVox(g, cx, yy, cz, shade(pick(th.canopy, rng()), 1.15));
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



function pickTreeKind(theme, rng) {
  const r = rng();
  if (theme === 'grass') return r < 0.45 ? 'round' : r < 0.7 ? 'bigoak' : r < 0.86 ? 'cw:Tree_1' : r < 0.95 ? 'cw:Tree_2' : 'round';
  if (theme === 'snow') return r < 0.55 ? 'pine' : r < 0.8 ? 'bigpine' : r < 0.9 ? 'cw:Tree_3' : 'pine';
  if (theme === 'desert') return r < 0.75 ? 'cactus' : r < 0.9 ? 'cw:DeadTree_1' : 'cactus';
  if (theme === 'goblin') return r < 0.7 ? 'cactus' : r < 0.9 ? 'cw:DeadTree_1' : 'cactus';
  if (theme === 'orc') return r < 0.55 ? 'cw:DeadTree_1' : 'spike';
  if (theme === 'wraith') return r < 0.85 ? 'cw:DeadTree_1' : 'spike';
  if (theme === 'altar' || theme === 'cave') return r < 0.7 ? 'spike' : 'cw:DeadTree_1';
  if (theme === 'swamp') return r < 0.5 ? 'cw:DeadTree_1' : r < 0.8 ? 'cactus' : 'spike';
  if (theme === 'colony') return r < 0.6 ? 'spike' : 'cw:DeadTree_1';
  if (theme === 'abyss') return r < 0.6 ? 'cw:DeadTree_1' : 'spike';
  return r < 0.7 ? 'spike' : r < 0.9 ? 'cw:DeadTree_1' : 'spike';
}
function pickPropKind(theme, rng) {
  const pk = (arr) => arr[Math.floor(rng() * arr.length)];
  const r = rng();
  if (theme === 'grass') return r < 0.3 ? 'Flowers_1' : r < 0.45 ? 'Chest_Closed' : pk(['dk:barrel','dk:crate','dk:mushrooms','dk:pot_large','dk:straw_pile','dk:sack_coins','mv:wheat','mv:hay','mv:pumpkin','mv:cabbage','mv:bush_a','mv:bush_b','mv:flower_red','mv:flower_yellow','mv:stall_b','mv:trough','mv:bush_d','mv:crate_big']);
  if (theme === 'snow') return r < 0.35 ? 'Crystal_Big' : r < 0.45 ? 'Flowers_1' : pk(['dk:lantern','dk:pillar_broken','dk:urn','dk:rubble_small','dk:obelisk','mv:snowdrift','mv:whiterock','mv:crystal_white','mv:igloo']);
  if (theme === 'desert') return r < 0.3 ? 'Chest_Closed' : r < 0.4 ? 'Crystal_Big' : pk(['dk:bones','dk:skull_pile','dk:rubble_large','dk:jars','dk:obelisk','dk:pillar_broken','mv:rock_b','mv:canopy_a','mv:canopy_b','mv:basket','mv:firepit','mv:rocks']);
  if (theme === 'goblin') return r < 0.3 ? 'Chest_Closed' : pk(['dk:barrel','dk:crate','dk:sack_coins','dk:bones','dk:jars','dk:straw_pile','mv:canopy_a','mv:canopy_b','mv:basket','mv:firepit','mv:rock_b']);
  if (theme === 'orc') return r < 0.35 ? 'dk:skull_pile' : pk(['dk:bones','dk:brazier','dk:chains','dk:obelisk','mv:totem','mv:darkrock','mv:bone_arch','mv:firepit']);
  if (theme === 'wraith') return r < 0.3 ? 'Crystal_Big' : pk(['dk:obelisk','dk:pillar_broken','dk:urn','dk:rubble_small','dk:rubble_large','mv:whiterock','mv:crystal_white']);
  if (theme === 'altar') return r < 0.4 ? 'dk:brazier' : pk(['dk:urn','dk:chains','dk:obelisk','mv:totem','mv:crystal_purple','mv:darkrock']);
  if (theme === 'cave') return r < 0.3 ? 'Crystal_Big' : pk(['dk:rubble_large','dk:ore_rock','dk:chains','mv:darkrock','mv:whiterock','mv:crystal_white']);
  if (theme === 'swamp') return r < 0.3 ? 'dk:bones' : pk(['dk:skull_pile','dk:mushrooms','dk:rubble_small','mv:bush_d','mv:rock_b','mv:whiterock']);
  if (theme === 'colony') return r < 0.5 ? 'mv:crystal_purple' : pk(['mv:crystal_white','mv:darkrock','dk:obelisk','dk:rubble_large','mv:totem','Crystal_Big']);
  if (theme === 'abyss') return r < 0.45 ? 'mv:crystal_purple' : r < 0.55 ? 'Crystal_Big' : pk(['dk:chains','dk:obelisk','dk:bones','dk:skull_pile','dk:rubble_large','mv:darkrock','mv:totem','mv:crystal_purple']);
  return r < 0.35 ? 'Crystal_Big' : r < 0.45 ? 'Chest_Closed' : pk(['dk:brazier','dk:bones','dk:chains','dk:obelisk','dk:rubble_large','dk:ore_rock','mv:darkrock','mv:totem','mv:bone_arch']);
}

/* 대형 복셀 성 (Grand): 4코너 타워 + 게이트하우스 + 대형 킵 */
function castleGridGrand() {
  const g = createGrid(20, 38, 27); const rng = rngOf(772);
  const stone = ['#8b8f96', '#7e828a', '#979ba2', '#84888f'], roofC = ['#a8433a', '#963a32', '#b44c40'];
  const st = () => pick(stone, rng());
  for (let z = 2; z <= 23; z++) for (let x = 1; x <= 18; x++) {
    if (!(x === 1 || x === 18 || z === 2 || z === 23)) continue;
    for (let y = 0; y < 9; y++) setVox(g, x, y, z, st());
    if ((x + z) % 2 === 0) setVox(g, x, 9, z, shade(st(), 1.1));
  }
  for (let z = 2; z <= 3; z++) for (let y = 0; y <= 4; y++) for (const x of [9, 10]) setVox(g, x, y, z, hx('#2c221c'), true);
  for (const [tx, tz] of [[1, 2], [1, 21], [16, 2], [16, 21]]) {
    for (let y = 0; y < 14; y++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) setVox(g, tx + a, y, tz + b, shade(st(), 1.02));
    for (let l = 0; l < 2; l++) for (let a = l; a < 3 - l; a++) for (let b = l; b < 3 - l; b++) setVox(g, tx + a, 14 + l, tz + b, pick(roofC, rng()), true);
    setVox(g, tx + 1, 16, tz + 1, shade(pick(roofC, rng()), 1.15));
  }
  for (let y = 0; y < 18; y++) for (let z = 9; z <= 16; z++) for (let x = 7; x <= 12; x++) {
    if (x === 7 || x === 12 || z === 9 || z === 16) setVox(g, x, y, z, shade(st(), 0.97));
  }
  for (let z = 9; z <= 16; z++) for (let x = 7; x <= 12; x++) if ((x === 7 || x === 12 || z === 9 || z === 16) && (x + z) % 2 === 0) setVox(g, x, 18, z, shade(st(), 1.1));
  for (let y = 18; y < 27; y++) setVox(g, 9, y, 12, hx('#4a3a28'));
  setVox(g, 10, 26, 12, hx('#e8c96a')); setVox(g, 11, 26, 12, hx('#e8c96a')); setVox(g, 10, 25, 12, hx('#d4b04a'));
  return g;
}
/* 궁전형 복셀 성 (Palace): 백색 석재 + 청색 지붕 + 고층 킵 */
function castleGridPalace() {
  const g = createGrid(18, 42, 23); const rng = rngOf(515);
  const stone = ['#c9cdd4', '#bfc4cc', '#d2d6dd'], roofC = ['#3a5f9e', '#33548c', '#4169ab'];
  const st = () => pick(stone, rng());
  for (let z = 2; z <= 19; z++) for (let x = 1; x <= 16; x++) {
    if (!(x === 1 || x === 16 || z === 2 || z === 19)) continue;
    for (let y = 0; y < 7; y++) setVox(g, x, y, z, st());
    if ((x + z) % 2 === 0) setVox(g, x, 7, z, shade(st(), 1.06));
  }
  for (const [tx, tz] of [[1, 2], [1, 18], [15, 2], [15, 18]]) {
    for (let y = 0; y < 13; y++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) setVox(g, tx + a, y, tz + b, shade(st(), 1.0));
    for (let l = 0; l < 3; l++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { if (l < 2 || (a + b) % 2 === 0) setVox(g, tx + a, 13 + l, tz + b, pick(roofC, rng()), true); }
    setVox(g, tx, 16, tz, hx('#e8c96a')); setVox(g, tx + 1, 16, tz + 1, hx('#e8c96a'));
  }
  for (let y = 0; y < 24; y++) for (let z = 8; z <= 13; z++) for (let x = 6; x <= 11; x++) {
    if (x === 6 || x === 11 || z === 8 || z === 13) setVox(g, x, y, z, shade(st(), 0.98));
  }
  for (let l = 0; l < 4; l++) for (let z = 8 + l; z <= 13 - l; z++) for (let x = 6 + l; x <= 11 - l; x++) setVox(g, x, 24 + l, z, pick(roofC, rng()), true);
  for (let y = 28; y < 34; y++) setVox(g, 8, y, 10, hx('#4a3a28'));
  setVox(g, 9, 33, 10, hx('#e8c96a')); setVox(g, 10, 33, 10, hx('#e8c96a')); setVox(g, 9, 32, 10, hx('#d4b04a'));
  return g;
}
/* 요새형 복셀 성 (Fortress): 흑암 석재, 두꺼운 벽, 바스티온 */
function castleGridFortress() {
  const g = createGrid(22, 32, 26); const rng = rngOf(913);
  const stone = ['#5f6066', '#565760', '#67686f'], roofC = ['#7a2f2a', '#6e2a26', '#863530'];
  const st = () => pick(stone, rng());
  for (let z = 2; z <= 21; z++) for (let x = 2; x <= 19; x++) {
    if (!(x <= 3 || x >= 18 || z <= 3 || z >= 20)) continue;
    for (let y = 0; y < 8; y++) setVox(g, x, y, z, st());
    if ((x + z) % 2 === 0) setVox(g, x, 8, z, shade(st(), 1.12));
  }
  for (let z = 2; z <= 3; z++) for (let y = 0; y <= 3; y++) for (const x of [10, 11]) setVox(g, x, y, z, hx('#241c16'), true);
  for (const [tx, tz] of [[1, 1], [1, 20], [17, 1], [17, 20]]) {
    for (let y = 0; y < 11; y++) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) setVox(g, tx + a, y, tz + b, shade(st(), 1.04));
    for (let a = -1; a < 5; a++) for (let b = -1; b < 5; b++) if (a === -1 || a === 4 || b === -1 || b === 4) setVox(g, tx + a, 11, tz + b, shade(st(), 1.15));
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) setVox(g, tx + a, 12, tz + b, pick(roofC, rng()), true);
    for (let a = 1; a < 3; a++) for (let b = 1; b < 3; b++) setVox(g, tx + a, 13, tz + b, pick(roofC, rng()), true);
  }
  for (let y = 0; y < 12; y++) for (let z = 9; z <= 14; z++) for (let x = 8; x <= 13; x++) {
    if (x === 8 || x === 13 || z === 9 || z === 14) setVox(g, x, y, z, shade(st(), 0.92));
  }
  for (let z = 9; z <= 14; z++) for (let x = 8; x <= 13; x++) if ((x + z) % 2 === 0) setVox(g, x, 12, z, shade(st(), 1.1));
  for (let y = 12; y < 19; y++) setVox(g, 10, y, 11, hx('#3a2e20'));
  setVox(g, 11, 18, 11, hx('#b43a32')); setVox(g, 12, 18, 11, hx('#b43a32')); setVox(g, 11, 17, 11, hx('#a03328'));
  return g;
}
function cloneGrid(g) { return { X: g.X, Y: g.Y, Z: g.Z, d: g.d.slice() }; }
/* 폐허화: 높을수록 많이 무너뜨리고 어둡게 + 잔해 더미 */
function ruinify(g, rng) {
  for (let z = 0; z < g.Z; z++) for (let y = 0; y < g.Y; y++) for (let x = 0; x < g.X; x++) {
    const i = gi(g, x, y, z); const v = g.d[i];
    if (!v) continue;
    const p = y < 2 ? 0 : 0.16 + (y / g.Y) * 0.55;
    if (rng() < p) { g.d[i] = 0; continue; }
    g.d[i] = shade(v, 0.62);
  }
  const dark = ['#4a4d54', '#3f4249'];
  sphere(g, Math.floor(g.X / 2), 1, Math.floor(g.Z / 2), 2.0, () => shade(pick(dark, rng()), 0.8 + rng() * 0.3), rng, 0.3);
  return g;
}
const CASTLES = [
  () => buildCastleGrid(false, rngOf(991)),
  () => castleGridGrand(),
  () => castleGridPalace(),
  () => castleGridFortress(),
];

/* 성 시안 미리보기 (?castle=0|1|2 → 장성형/첨탑형/왕성형, 게임 배치에는 미사용) */
function castleGridLong() {
  const g = createGrid(22, 30, 46); const rng = rngOf(641);
  const stone = ['#8b8f96', '#7e828a', '#979ba2', '#84888f'], roofC = ['#a8433a', '#963a32', '#b44c40'];
  const st = () => pick(stone, rng());
  for (let z = 1; z <= 44; z++) for (let x = 1; x <= 20; x++) {
    if (!(x === 1 || x === 20 || z === 1 || z === 44)) continue;
    for (let y = 0; y < 6; y++) setVox(g, x, y, z, st());
    if ((x + z) % 2 === 0) setVox(g, x, 6, z, shade(st(), 1.1));
  }
  for (const [tx, tz] of [[1, 1], [1, 21], [1, 42], [18, 1], [18, 21], [18, 42]]) {
    for (let y = 0; y < 11; y++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) setVox(g, tx + a, y, tz + b, shade(st(), 1.02));
    for (let l = 0; l < 2; l++) for (let a = l; a < 3 - l; a++) for (let b = l; b < 3 - l; b++) setVox(g, tx + a, 11 + l, tz + b, pick(roofC, rng()), true);
    setVox(g, tx + 1, 13, tz + 1, shade(pick(roofC, rng()), 1.15));
  }
  for (const gx of [7, 13]) {
    for (let y = 0; y < 9; y++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) setVox(g, gx + a, y, b, shade(st(), 1.05));
    for (let l = 0; l < 2; l++) for (let a = l; a < 2 - l; a++) for (let b = l; b < 2 - l; b++) setVox(g, gx + a, 9 + l, b, pick(roofC, rng()), true);
    setVox(g, gx, 11, 0, shade(pick(roofC, rng()), 1.15)); setVox(g, gx + 1, 11, 1, pick(roofC, rng()));
  }
  for (let z = 1; z <= 2; z++) for (let y = 0; y <= 4; y++) for (const x of [10, 11]) setVox(g, x, y, z, hx('#2c221c'), true);
  for (let y = 0; y < 13; y++) for (let z = 33; z <= 42; z++) for (let x = 6; x <= 15; x++) {
    if (x === 6 || x === 15 || z === 33 || z === 42) setVox(g, x, y, z, shade(st(), 0.97));
  }
  for (let z = 33; z <= 42; z++) for (let x = 6; x <= 15; x++) if ((x + z) % 2 === 0) setVox(g, x, 13, z, shade(st(), 1.1));
  for (let l = 0; l < 4; l++) for (let z = 34 + l; z <= 41 - l; z++) for (let x = 7 + l; x <= 14 - l; x++) setVox(g, x, 14 + l, z, pick(roofC, rng()), true);
  for (let y = 18; y < 24; y++) setVox(g, 10, y, 37, hx('#4a3a28'));
  setVox(g, 11, 23, 37, hx('#e8c96a')); setVox(g, 12, 23, 37, hx('#e8c96a')); setVox(g, 11, 22, 37, hx('#d4b04a'));
  return g;
}
function castleGridSpire() {
  const g = createGrid(24, 40, 30); const rng = rngOf(287);
  const stone = ['#93979e', '#878b93', '#a0a4ab', '#7e828a'], roofC = ['#8a3a8e', '#7a3280', '#9a449c'];
  const st = () => pick(stone, rng());
  for (let z = 1; z <= 28; z++) for (let x = 1; x <= 22; x++) {
    if (!(x === 1 || x === 22 || z === 1 || z === 28)) continue;
    for (let y = 0; y < 8; y++) setVox(g, x, y, z, st());
    if ((x + z) % 2 === 0) setVox(g, x, 8, z, shade(st(), 1.1));
  }
  for (let z = 1; z <= 2; z++) for (let y = 0; y <= 4; y++) for (const x of [11, 12]) setVox(g, x, y, z, hx('#2c221c'), true);
  for (const [tx, tz] of [[1, 1], [1, 26], [20, 1], [20, 26]]) {
    for (let y = 0; y < 15; y++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) setVox(g, tx + a, y, tz + b, shade(st(), 1.02));
    for (let l = 0; l < 4; l++) for (let a = -1; a < 4; a++) for (let b = -1; b < 4; b++) {
      if (Math.abs(a - 1) <= 1.6 - l * 0.55 && Math.abs(b - 1) <= 1.6 - l * 0.55) setVox(g, tx + a, 15 + l, tz + b, pick(roofC, rng()), true);
    }
    for (let y = 19; y < 23; y++) setVox(g, tx + 1, y, tz + 1, shade(pick(roofC, rng()), 1.1));
    setVox(g, tx + 1, 23, tz + 1, hx('#e8c96a'));
  }
  for (let y = 0; y < 20; y++) for (let z = 10; z <= 19; z++) for (let x = 8; x <= 15; x++) {
    if (x === 8 || x === 15 || z === 10 || z === 19) setVox(g, x, y, z, shade(st(), 0.97));
  }
  for (const [tx, tz] of [[8, 10], [8, 18], [14, 10], [14, 18]]) {
    for (let y = 0; y < 23; y++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) setVox(g, tx + a, y, tz + b, shade(st(), 1.04), true);
    for (let l = 0; l < 2; l++) for (let a = l; a < 2 - l; a++) for (let b = l; b < 2 - l; b++) setVox(g, tx + a, 23 + l, tz + b, pick(roofC, rng()), true);
    setVox(g, tx, 25, tz, hx('#e8c96a'));
  }
  for (let l = 0; l < 4; l++) for (let z = 11 + l; z <= 18 - l; z++) for (let x = 9 + l; x <= 14 - l; x++) setVox(g, x, 20 + l, z, pick(roofC, rng()), true);
  for (let y = 24; y < 31; y++) setVox(g, 11, y, 14, hx('#4a3a28'));
  setVox(g, 12, 30, 14, hx('#e8c96a')); setVox(g, 13, 30, 14, hx('#e8c96a')); setVox(g, 12, 29, 14, hx('#d4b04a'));
  return g;
}
function castleGridCitadel() {
  const g = createGrid(26, 36, 34); const rng = rngOf(454);
  const stone = ['#9a8f7c', '#8d8270', '#a79b87', '#847a68'], roofC = ['#2f6b4f', '#2a6046', '#357757'];
  const st = () => pick(stone, rng());
  for (let z = 1; z <= 32; z++) for (let x = 1; x <= 24; x++) {
    if (!(x === 1 || x === 24 || z === 1 || z === 32)) continue;
    for (let y = 0; y < 7; y++) setVox(g, x, y, z, st());
    if ((x + z) % 2 === 0) setVox(g, x, 7, z, shade(st(), 1.12));
  }
  for (let z = 1; z <= 2; z++) for (let y = 0; y <= 4; y++) for (const x of [12, 13]) setVox(g, x, y, z, hx('#2c221c'), true);
  for (const [tx, tz] of [[1, 1], [1, 29], [21, 1], [21, 29]]) {
    for (let y = 0; y < 10; y++) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) setVox(g, tx + a, y, tz + b, shade(st(), 1.04), true);
    for (let a = -1; a < 5; a++) for (let b = -1; b < 5; b++) if (a === -1 || a === 4 || b === -1 || b === 4) setVox(g, tx + a, 10, tz + b, shade(st(), 1.15), true);
    for (let a = 1; a < 3; a++) for (let b = 1; b < 3; b++) setVox(g, tx + a, 11, tz + b, pick(roofC, rng()), true);
  }
  for (let y = 0; y < 16; y++) for (let z = 20; z <= 30; z++) for (let x = 8; x <= 17; x++) {
    if (x === 8 || x === 17 || z === 20 || z === 30) setVox(g, x, y, z, shade(st(), 0.95));
  }
  for (const [tx, tz] of [[8, 20], [8, 29], [16, 20], [16, 29]]) {
    for (let y = 0; y < 19; y++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) setVox(g, tx + a, y, tz + b, shade(st(), 1.05), true);
    for (let l = 0; l < 3; l++) for (let a = l; a < 2 - l; a++) for (let b = l; b < 2 - l; b++) setVox(g, tx + a, 19 + l, tz + b, pick(roofC, rng()), true);
    setVox(g, tx, 22, tz, hx('#e8c96a'));
  }
  for (let l = 0; l < 5; l++) for (let z = 21 + l; z <= 29 - l; z++) for (let x = 9 + l; x <= 16 - l; x++) setVox(g, x, 16 + l, z, pick(roofC, rng()), true);
  for (let y = 21; y < 28; y++) setVox(g, 12, y, 25, hx('#4a3a28'));
  setVox(g, 13, 27, 25, hx('#e8c96a')); setVox(g, 14, 27, 25, hx('#e8c96a')); setVox(g, 13, 26, 25, hx('#d4b04a'));
  return g;
}

/* 성벽형 시안 A (Curtain Wall): 두꺼운 성곽 벽 + drum 탑 2 + 중앙 게이트하우스 */
function castleGridWall() {
  const g = createGrid(8, 22, 26); const rng = rngOf(833);
  const stone = ['#8b8f96', '#7e828a', '#979ba2', '#84888f'], roofC = ['#a8433a', '#963a32', '#b44c40'];
  const st = () => pick(stone, rng());
  for (let z = 0; z < 26; z++) for (let x = 0; x < 8; x++) for (let y = 0; y < 11; y++) setVox(g, x, y, z, st());
  for (let z = 0; z < 26; z++) for (const x of [0, 7]) setVox(g, x, 5, z, shade(st(), 0.82), true);
  for (const z of [5, 9, 16, 20]) { setVox(g, 0, 7, z, hx('#2c221c'), true); setVox(g, 0, 8, z, hx('#2c221c'), true); }
  for (let z = 0; z < 26; z += 2) { setVox(g, 0, 11, z, shade(st(), 1.1), true); setVox(g, 7, 11, z, shade(st(), 1.1), true); }
  for (const tz of [0, 22]) {
    for (let y = 0; y < 15; y++) for (let z = tz; z < tz + 4; z++) for (let x = 0; x < 8; x++) setVox(g, x, y, z, shade(st(), 1.02));
    for (let l = 0; l < 2; l++) for (let z = tz + l; z < tz + 4 - l; z++) for (let x = l; x < 8 - l; x++) setVox(g, x, 15 + l, z, pick(roofC, rng()), true);
    setVox(g, 3, 17, tz + 1, shade(pick(roofC, rng()), 1.15)); setVox(g, 4, 17, tz + 2, pick(roofC, rng()));
  }
  for (let y = 0; y < 17; y++) for (let z = 11; z < 15; z++) for (let x = 0; x < 8; x++) setVox(g, x, y, z, shade(st(), 1.05));
  for (let y = 0; y <= 5; y++) for (const z of [12, 13]) setVox(g, 0, y, z, hx('#2c221c'), true);
  for (let l = 0; l < 2; l++) for (let z = 11 + l; z < 15 - l; z++) for (let x = l; x < 8 - l; x++) setVox(g, x, 17 + l, z, pick(roofC, rng()), true);
  for (let y = 19; y < 21; y++) setVox(g, 3, y, 12, hx('#4a3a28'));
  setVox(g, 4, 20, 12, hx('#e8c96a')); setVox(g, 5, 20, 12, hx('#e8c96a')); setVox(g, 4, 19, 12, hx('#d4b04a'));
  return g;
}
/* 성벽형 시안 B (Gate Fort): 낮은 성곽 + 대형 관문 + 쌍첨탑 */
function castleGridGate() {
  const g = createGrid(9, 26, 26); const rng = rngOf(559);
  const stone = ['#8d8578', '#7f786c', '#9a9284', '#857d70'], roofC = ['#8a3a3a', '#7c3434', '#984242'];
  const st = () => pick(stone, rng());
  for (let z = 0; z < 26; z++) for (let x = 0; x < 9; x++) for (let y = 0; y < 8; y++) setVox(g, x, y, z, st());
  for (let z = 0; z < 26; z++) for (const x of [0, 8]) setVox(g, x, 4, z, shade(st(), 0.82), true);
  for (let z = 0; z < 26; z += 2) { setVox(g, 0, 8, z, shade(st(), 1.1), true); setVox(g, 8, 8, z, shade(st(), 1.1), true); }
  for (const tz of [0, 22]) {
    for (let y = 0; y < 12; y++) for (let z = tz; z < tz + 4; z++) for (let x = 0; x < 9; x++) setVox(g, x, y, z, shade(st(), 1.02));
    for (let l = 0; l < 2; l++) for (let z = tz + l; z < tz + 4 - l; z++) for (let x = l; x < 9 - l; x++) setVox(g, x, 12 + l, z, pick(roofC, rng()), true);
    setVox(g, 4, 14, tz + 1, shade(pick(roofC, rng()), 1.15)); setVox(g, 4, 14, tz + 2, pick(roofC, rng()));
  }
  for (let y = 0; y < 17; y++) for (let z = 10; z < 16; z++) for (let x = 0; x < 9; x++) setVox(g, x, y, z, shade(st(), 1.06));
  for (let y = 0; y <= 6; y++) for (const z of [12, 13]) { setVox(g, 0, y, z, hx('#241b16'), true); setVox(g, 1, y, z, hx('#241b16'), true); }
  for (const z of [12, 13]) setVox(g, 0, 6, z, shade(st(), 1.2), true);
  for (let l = 0; l < 3; l++) for (let z = 10 + l; z < 16 - l; z++) for (let x = l; x < 9 - l; x++) setVox(g, x, 17 + l, z, pick(roofC, rng()), true);
  for (const [tx, tz] of [[1, 10], [6, 14]]) {
    for (let y = 17; y < 21; y++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) setVox(g, tx + a, y, tz + b, shade(st(), 1.08), true);
    setVox(g, tx, 21, tz, pick(roofC, rng()), true); setVox(g, tx + 1, 21, tz + 1, pick(roofC, rng()), true);
    setVox(g, tx, 22, tz, hx('#e8c96a'));
  }
  for (let y = 20; y < 24; y++) setVox(g, 4, y, 12, hx('#4a3a28'));
  setVox(g, 5, 23, 12, hx('#e8c96a')); setVox(g, 6, 23, 12, hx('#e8c96a')); setVox(g, 5, 22, 12, hx('#d4b04a')); setVox(g, 6, 22, 12, hx('#d4b04a'));
  return g;
}
const PREVIEW_CASTLES = [castleGridLong, castleGridSpire, castleGridCitadel, castleGridWall, castleGridGate];

const Battle3D = {
  active: false,

  init(host, opts) {
    this.opts = opts;
    const TH = this.TH = THEMES[opts.theme] || THEMES.grass;
    this.themeKey = THEMES[opts.theme] ? opts.theme : 'grass';
    // 성 id 시드: 숲/언덕 패턴의 소금으로 써서 성마다 고유한 지형 배치
    this.seed = (opts.castleId || 'xx').split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
    this.salt = this.seed % 977;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch (e) { return false; }
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setSize(host.clientWidth || 960, host.clientHeight || 540, false);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = TH.exposure;
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';
    host.appendChild(renderer.domElement);

    const scene = this.scene = new THREE.Scene();
    scene.background = this.skyTexture(TH);
    scene.fog = new THREE.FogExp2(new THREE.Color(TH.fog), TH.fogD);

    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -50, 200);
    const hostAsp = (host.clientWidth || 960) / (host.clientHeight || 540);
    this.az = opts.az ?? -58; this.el = opts.el ?? 34;
    this.zoom = opts.zoom ?? (hostAsp < 1.1 ? 1.62 : 1.52);
    this.placeCam(this.az, this.el, this.zoom);
    this.attachInput(renderer.domElement);

    // 타겟 가이드(포물선 궤적) 레이어 — fate-shards drawGuides 포팅
    this.guideGroup = new THREE.Group();
    scene.add(this.guideGroup);
    this.guideObjs = new Map();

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
      if (x >= W - 2) h = 2; else if (x >= W - 4) h = 1;
      else if (x >= 6 && x <= 10 && (z <= 1 || z >= D - 2) && HASH(x, z, 7 + this.salt) < 0.5) h = 1;
      this.hm[x][z] = h;
    } }
    // 물/용암 웅덩이 (장식, 측면 구석)
    this.pools = [];
    if (opts.theme === 'grass') this.pools = [[2, 6], [3, 6], [2, 7], [3, 7]];
    if (opts.theme === 'snow') this.pools = [[2, 6], [3, 6]];
    if (opts.theme === 'desert') this.pools = [[5, 6], [5, 7]];   // 오아시스
    if (opts.theme === 'goblin') this.pools = [[5, 6], [5, 7]];
    if (opts.theme === 'wraith') this.pools = [[3, 2], [7, 5]];
    if (opts.theme === 'altar') this.pools = [[5, 6], [8, 2]];
    if (opts.theme === 'cave') this.pools = [[2, 7], [8, 2], [5, 4]];
    if (opts.theme === 'swamp') this.pools = [[2, 6], [3, 7], [5, 6], [8, 3]];
    if (opts.theme === 'colony') this.pools = [[5, 6], [8, 2], [2, 3]];
    if (opts.theme === 'abyss') this.pools = [[5, 6], [5, 7], [8, 2]];   // 파편 못
    if (opts.theme === 'lava') this.pools = [[4, 0], [5, 0], [7, 7], [8, 7]];
    const poolSet = new Set(this.pools.map(([x, z]) => x + ',' + z));
    // 숲 타일 (가장자리 위주)
    this.forest = new Set();
    for (let x = 3; x <= W - 6; x++) for (const z of [0, 1, D - 2, D - 1]) {
      if (poolSet.has(x + ',' + z)) continue;
      const edge = (z === 0 || z === D - 1) ? 0.34 : 0.12;
      if (HASH(x, z, 21 + this.salt) < edge) this.forest.add(x + ',' + z);
    }
    // 숲 최소 밀도 보정: 시드 편차로 나무가 너무 적게 나온 필드 보완
    {
      const cands = [];
      for (let x = 3; x <= W - 6; x++) for (const z of [0, 1, D - 2, D - 1]) {
        const k = x + ',' + z;
        if (!this.forest.has(k) && !poolSet.has(k)) cands.push([x, z]);
      }
      let fi = (this.seed * 13 + 7) % 1000003;
      while (this.forest.size < 8 && cands.length) {
        const [x, z] = cands.splice(fi % cands.length, 1)[0];
        this.forest.add(x + ',' + z);
        fi = (fi * 7 + 13) % 1000003;
      }
    }
    this.poolSet = poolSet;

    this.extTrees = []; this.extProps = [];
    this.buildBoard();
    // 성 고원 입구 고정 장식: 깃발 + 화로/횃불 (테마별)
    const zMid = Math.floor(D / 2);
    const acc = this.themeKey === 'lava' ? 'dk:brazier' : this.themeKey === 'snow' ? 'dk:lantern' : 'dk:torch_standing';
    this.extProps.push({ kind: 'dk:banner_standing', tx: W - 4, tz: zMid - 2, ch: this.topVox(W - 4, zMid - 2) });
    this.extProps.push({ kind: 'dk:banner_standing', tx: W - 4, tz: zMid + 1, ch: this.topVox(W - 4, zMid + 1) });
    this.extProps.push({ kind: acc, tx: W - 3, tz: zMid - 2, ch: this.topVox(W - 3, zMid - 2) });
    this.extProps.push({ kind: acc, tx: W - 3, tz: zMid + 1, ch: this.topVox(W - 3, zMid + 1) });
    // 수도 성: 중세 복셀 석탑 쌍 + 고원 장식 2배 (깃발·화로 한 쌍씩 추가)
    if (this.opts.capital) {
      this.extProps.push({ kind: 'mv:tower_d', tx: W - 3, tz: zMid - 3, ch: this.topVox(W - 3, zMid - 3) });
      this.extProps.push({ kind: 'mv:tower_d', tx: W - 3, tz: zMid + 2, ch: this.topVox(W - 3, zMid + 2) });
      this.extProps.push({ kind: 'dk:banner_standing', tx: W - 2, tz: zMid - 3, ch: this.topVox(W - 2, zMid - 3) });
      this.extProps.push({ kind: 'dk:banner_standing', tx: W - 2, tz: zMid + 2, ch: this.topVox(W - 2, zMid + 2) });
      this.extProps.push({ kind: acc, tx: W - 2, tz: zMid - 2, ch: this.topVox(W - 2, zMid - 2) });
      this.extProps.push({ kind: acc, tx: W - 2, tz: zMid + 1, ch: this.topVox(W - 2, zMid + 1) });
    }
    // 테마별 성 입구 고리 장식 (TH.ring)
    if (TH.ring) {
      for (const [cx, cz] of [[W - 3, zMid - 4], [W - 3, zMid + 3], [W - 6, zMid - 3], [W - 6, zMid + 2]])
        this.extProps.push({ kind: TH.ring, tx: cx, tz: cz, ch: this.topVox(cx, cz) });
    }
    // 테마별 성 주변 광원 (TH.glow)
    if (TH.glow) {
      const gl = new THREE.PointLight(TH.glow, 14, 12, 1.3);
      gl.position.set((MG + (W - 6) * TILE) * VS - this.size[0] / 2, 4.5, (MG + zMid * TILE) * VS - this.size[1] / 2);
      scene.add(gl);
    }
    this.buildCastle();
    this.loadExtModels();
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
      const isDeck = tx <= 1 && (tz === 4 || tz === 5);   // Entry 나무 부두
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
      if (isF && tx < W - 4) {
        const kind = pickTreeKind(themeKey, rng);
        if (kind.startsWith('cw:')) this.extTrees.push({ kind: kind.slice(3), tx, tz, ch });
        else {
          const th2 = { ...TH, tree: kind };
          placeTree(g, glow, th2, cx0 + 1 + Math.floor(rng() * 2), ch, cz0 + 1 + Math.floor(rng() * 2), rng);
          if (['round', 'pine', 'bigoak', 'bigpine'].includes(kind) && rng() < 0.45)
            placeTree(g, glow, th2, cx0 + (rng() < 0.5 ? 0 : 3), ch, cz0 + (rng() < 0.5 ? 0 : 3), rng);
        }
      } else if (!isF && tx > 1 && tx < W - 4 && rng() < 0.18) {
        if (rng() < 0.3) this.extProps.push({ kind: pickPropKind(themeKey, rng), tx, tz, ch });
        else placeDeco(g, glow, TH, cx0 + Math.floor(rng() * 4), ch, cz0 + Math.floor(rng() * 4), rng);
        this._decoN = (this._decoN | 0) + 1;
      }
      // 풀 다발 (비숲·비수면·전장 중앙부 제외 가장자리)
      if (!isF && tx > 1 && tx < W - 4) {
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

    // 소품 최소 밀도 보정: 전장(tx 2..W-5) + 성 고원 측면 가장자리를 후보로 하한까지 추가
    {
      const elig = [];
      for (let tx = 2; tx <= W - 5; tx++) for (let tz = 0; tz < D; tz++) {
        const k = tx + ',' + tz;
        if (this.poolSet.has(k) || this.forest.has(k)) continue;
        elig.push([tx, tz, this.tops[tx][tz]]);
      }
      for (let tx = W - 4; tx <= W - 3; tx++) for (const tz of [0, 1, D - 2, D - 1]) {
        const k = tx + ',' + tz;
        if (this.poolSet.has(k) || this.forest.has(k)) continue;
        elig.push([tx, tz, this.tops[tx][tz]]);
      }
      while ((this._decoN | 0) < 10 && elig.length) {
        const i = Math.floor(rng() * elig.length);
        const [tx, tz, ch] = elig.splice(i, 1)[0];
        this.extProps.push({ kind: pickPropKind(themeKey, rng), tx, tz, ch });
        this._decoN++;
      }
    }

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
      if (TH.lights) {
        const lightCol = typeof TH.lights === 'number' ? TH.lights : 0xff6a2a;
        this.lavaLights = waterTiles.slice(0, 4).map(([tx, tz, ch]) => {
          const l = new THREE.PointLight(lightCol, 9, 6.5, 1.5);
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
    const seed = (this.opts.castleId || 'xx').split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
    const forced = new URLSearchParams(location.search).get('castle');
    // 고정 매핑: 수도=왕성형(⑦), 그 외 전부 장성형(⑤). ?castle=0|1|2 는 미리보기 오버라이드
    const intactG = forced !== null && PREVIEW_CASTLES[+forced] ? PREVIEW_CASTLES[+forced]() : (this.opts.capital ? castleGridGate() : castleGridWall());
    const ruinG = ruinify(cloneGrid(intactG), rngOf(seed * 31 + 5));
    // 성 전체(성벽·탑 포함)가 필드 사각 경계 안에 들어오도록 스케일·위치 클램프.
    // 고원(뒤쪽 2타일) 폭과 필드 깊이를 넘지 않게 축소하고, 뒤쪽 경계 안쪽에 우정렬.
    const MARGIN = 0.12;
    const plateauX0 = (MG + (W - 2) * TILE) * VS - this.size[0] / 2;
    const fieldX1 = this.size[0] / 2 - MARGIN, fieldZ1 = this.size[1] / 2 - MARGIN;
    const gz0 = (MG + 2 * TILE) * VS - this.size[1] / 2;
    const k = Math.min(1, 3.4 / (intactG.X * VS), 6.9 / (intactG.Z * VS),
      (fieldX1 - plateauX0) / (intactG.X * VS), (fieldZ1 - gz0) / (intactG.Z * VS));
    const mkMesh = (grid) => {
      const geo = buildGeometry(grid, { ao: 0.8 });
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
      m.castShadow = true; m.receiveShadow = true;
      m.scale.setScalar(k);
      return m;
    };
    this.castleIntact = mkMesh(intactG);
    this.castleRuin = mkMesh(ruinG);
    this.castleRuin.visible = false;
    // 성 고원 위: 고원~필드 뒤쪽 경계 안에 우정렬, z는 고원 시작점부터 (경계 클램프 포함)
    const topY = (BASE + 2 * STEP) * VS;
    const gx = fieldX1 - intactG.X * VS * k;
    const gz = Math.min(gz0, fieldZ1 - intactG.Z * VS * k);
    for (const c of [this.castleIntact, this.castleRuin]) { c.position.set(gx, topY, gz); this.scene.add(c); }
    let maxY = 0;
    for (let y = intactG.Y - 1; y >= 0; y--) { let found = false; for (let z = 0; z < intactG.Z && !found; z++) for (let x = 0; x < intactG.X && !found; x++) if (getVox(intactG, x, y, z)) { maxY = y; found = true; } if (found) break; }
    this.castleAnchor = new THREE.Vector3(gx + intactG.X * 0.5 * VS * k, topY + (maxY + 1) * VS * k * 0.72, gz + intactG.Z * 0.5 * VS * k);
    this.castleSmoke = this.makeCastleSmoke();
    if (this.castleSmoke) { this.castleSmoke.position.copy(this.castleAnchor); this.castleSmoke.visible = false; this.scene.add(this.castleSmoke); }
  },

  loadExtModels() {
    const items = [...(this.extTrees || []), ...(this.extProps || [])];
    if (!items.length) return;
    const BASEP = 'assets3d/cubeworld/';
    const mtlL = new MTLLoader(), objL = new OBJLoader(), glbL = new GLTFLoader();
    const cache = {};
    const loadOne = (kind) => kind.startsWith('mv:')
      ? (cache[kind] || (cache[kind] = new Promise((res) => {
          glbL.load('assets3d/medieval/glb/' + (kind === 'mv:crystal_purple' ? 'crystal_white' : kind.slice(3)) + '.glb', (g) => res(g.scene), undefined, () => res(null));
        })))
      : kind.startsWith('dk:')
      ? (cache[kind] || (cache[kind] = new Promise((res) => {
          glbL.load('assets3d/dungeon/glb/' + kind.slice(3) + '.glb', (g) => res(g.scene), undefined, () => res(null));
        })))
      : (cache[kind] || (cache[kind] = new Promise((res) => {
      mtlL.load(BASEP + kind + '.mtl', (mtl) => {
        mtl.preload();
        for (const kk in mtl.materials) { const mm = mtl.materials[kk]; if (mm.map) { mm.map.magFilter = THREE.NearestFilter; mm.map.minFilter = THREE.NearestFilter; } }
        objL.setMaterials(mtl);
        objL.load(BASEP + kind + '.obj', res, undefined, () => res(null));
      }, undefined, () => { objL.setMaterials(null); objL.load(BASEP + kind + '.obj', res, undefined, () => res(null)); });
      })));
    for (const it of items) {
      loadOne(it.kind).then((tpl) => {
        if (!tpl || !this.active || !this.scene) return;
        const bb = new THREE.Box3().setFromObject(tpl);
        const size = bb.getSize(new THREE.Vector3());
        const DK_TALL = ['dk:banner_standing','dk:obelisk','dk:pillar_broken','dk:brazier','dk:torch_standing','dk:lantern'];
        const target = (it.kind.startsWith('Tree') || it.kind.startsWith('DeadTree')) ? 1.5 : DK_TALL.includes(it.kind) ? 0.95 : it.kind === 'mv:tower_d' ? 1.75 : it.kind.startsWith('mv:stall') || it.kind.startsWith('mv:canopy') ? 0.85 : it.kind === 'mv:totem' ? 1.6 : it.kind === 'mv:crystal_purple' ? 1.25 : it.kind === 'mv:crystal_white' ? 1.1 : it.kind === 'mv:firepit' ? 0.7 : it.kind === 'mv:snowdrift' ? 0.12 : it.kind === 'mv:wheat' || it.kind === 'mv:hay' ? 0.7 : 0.55;
        const k = target / (size.y || 1);
        const m = tpl.clone(true);
        m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        if (it.kind === 'mv:crystal_purple') m.traverse((o) => {
          if (o.isMesh && o.material) {
            o.material = o.material.clone();
            if (o.material.color) o.material.color.set(0x8a5aff);
            if ('emissive' in o.material) { o.material.emissive.set(0x6a2aff); o.material.emissiveIntensity = 0.85; }
          }
        });
        m.scale.setScalar(k);
        const wx = (MG + it.tx * TILE + TILE / 2) * VS - this.size[0] / 2;
        const wz = (MG + it.tz * TILE + TILE / 2) * VS - this.size[1] / 2;
        const wy = it.ch * VS - bb.min.y * k;
        m.position.set(wx, wy, wz);
        m.rotation.y = HASH(it.tx, it.tz, 3) * Math.PI * 2;
        this.scene.add(m);
      });
    }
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
    const N = th.particle === 'snow' ? 260 : th.particle === 'dust' ? 90 : th.particle === 'void' ? 170 : th.particle === 'wail' ? 140 : 120;
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(N * 3), seed = new Float32Array(N);
    const R = Math.max(this.size[0], this.size[1]) * 0.62;
    for (let i = 0; i < N; i++) { arr[i * 3] = (Math.random() - 0.5) * 2 * R; arr[i * 3 + 1] = Math.random() * 6; arr[i * 3 + 2] = (Math.random() - 0.5) * 2 * R; seed[i] = Math.random() * 100; }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const colors = { pollen: 0xfff3a8, dust: 0xffe9c0, snow: 0xffffff, ember: 0xff8a3a, void: 0xb08aff, mist: 0xcfd8e8, wail: 0x7a9ad0 }[th.particle] || 0xffffff;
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
        else if (kind === 'void' || kind === 'wail') { y += dt * (0.15 + (s % 1) * 0.25); a[i * 3] += Math.sin(t * 0.5 + s) * dt * 0.2; a[i * 3 + 2] += Math.cos(t * 0.4 + s * 1.7) * dt * 0.2; }
        else { y += Math.sin(t * 0.6 + s) * dt * 0.12; a[i * 3] += Math.sin(t * 0.3 + s) * dt * 0.1; a[i * 3 + 2] += Math.cos(t * 0.25 + s * 2) * dt * 0.1; }
        if (y < 0) y = 6; if (y > 6) y = 0;
        a[i * 3 + 1] = y;
      }
      geo.attributes.position.needsUpdate = true;
    };
    return pts;
  },

  /* 카메라 조작: 드래그=방위각/고도 회전, 휠·핀치=줌 */
  attachInput(el) {
    this.detachInput();
    el.style.touchAction = 'none';
    el.style.cursor = 'grab';
    const st = this._input = { el, pts: new Map(), pinchD: 0 };
    st.down = (e) => { st.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture && el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; };
    st.move = (e) => {
      const p = st.pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (st.pts.size === 1) {
        this.az += dx * 0.35;
        this.el = Math.max(15, Math.min(70, this.el + dy * 0.25));
        this.placeCam(this.az, this.el, this.zoom);
      } else if (st.pts.size === 2) {
        const [a, b] = [...st.pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (st.pinchD > 0) this.setZoom(this.zoom * (d / st.pinchD));
        st.pinchD = d;
      }
    };
    st.up = (e) => { st.pts.delete(e.pointerId); st.pinchD = 0; if (!st.pts.size) el.style.cursor = 'grab'; };
    st.wheel = (e) => { e.preventDefault(); this.setZoom(this.zoom * (e.deltaY > 0 ? 0.92 : 1.087)); };
    el.addEventListener('pointerdown', st.down);
    el.addEventListener('pointermove', st.move);
    el.addEventListener('pointerup', st.up);
    el.addEventListener('pointercancel', st.up);
    el.addEventListener('wheel', st.wheel, { passive: false });
  },

  detachInput() {
    const st = this._input;
    if (!st) return;
    st.el.removeEventListener('pointerdown', st.down);
    st.el.removeEventListener('pointermove', st.move);
    st.el.removeEventListener('pointerup', st.up);
    st.el.removeEventListener('pointercancel', st.up);
    st.el.removeEventListener('wheel', st.wheel);
    this._input = null;
  },

  setZoom(z) {
    this.zoom = Math.max(0.8, Math.min(2.8, z));
    this.placeCam(this.az, this.el, this.zoom);
  },

  resize(w, h) {
    if (!this.renderer) return;
    this.renderer.setSize(w, h, false);
    this.placeCam(this.az, this.el, this.zoom);
  },

  placeCam(az, el, zoom) {
    const cv = this.renderer.domElement;
    const asp = (cv.width || 960) / (cv.height || 540);
    // 가로 시계는 항상 필드 전폭(±9.7) 확보: 세로가 길수록 위아래 여유가 늘어남
    const s = 6.2 * (W + 1) / 9 * 1.78 / Math.min(asp, 1.78) / zoom;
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
      body.scale.x = (u.side === 'foe' ? -1 : 1) * (NATIVE_LEFT.has(u.id) ? -1 : 1);  // 적은 좌향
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

  /* ---- 타겟 가이드: 아군 → 현재 타겟 포물선 궤적 (fate-shards render.js drawGuides 포팅) ---- */
  _cometTex() {
    if (this._ct) return this._ct;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(200,232,255,0.85)');
    g.addColorStop(1, 'rgba(110,190,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const t = this._ct = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  },
  _markerTex() {
    if (this._mt) return this._mt;
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d');
    x.fillStyle = '#bee6ff';
    x.beginPath(); x.moveTo(16, 28); x.lineTo(3, 7); x.lineTo(29, 7); x.closePath(); x.fill();
    const t = this._mt = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  },
  makeGuide() {
    const N = 14;
    // 카메라를 향하는 리본(삼각형 스트립) — WebGL 1px 선 대신 실제 굵기를 가진 궤적
    const mk = () => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 2 * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array((N + 1) * 2 * 3), 3));
      const idx = [];
      for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        vertexColors: true, blending: THREE.AdditiveBlending, transparent: true,
        depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.frustumCulled = false; m.renderOrder = 20; this.guideGroup.add(m); return m;
    };
    const comets = [];
    for (let j = 0; j < 2; j++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this._cometTex(), blending: THREE.AdditiveBlending, transparent: true,
        depthWrite: false, toneMapped: false }));
      s.scale.set(0.3, 0.3, 1); s.renderOrder = 21; this.guideGroup.add(s); comets.push(s);
    }
    const marker = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this._markerTex(), transparent: true, depthWrite: false, toneMapped: false }));
    marker.scale.set(0.34, 0.34, 1); marker.renderOrder = 22; this.guideGroup.add(marker);
    const g = { glow: mk(), core: mk(), comets, marker, phase: Math.random() };
    return g;
  },
  hideGuide(g) {
    g.glow.visible = g.core.visible = g.marker.visible = false;
    g.comets.forEach((s) => { s.visible = false; });
  },
  updateGuides(b, t) {
    if (!this.guideGroup) return;
    const N = 14, seen = new Set();
    const pt = (a, c, h, k, out) => {
      out.set(a.x + (c.x - a.x) * k, a.y + (c.y - a.y) * k + Math.sin(k * Math.PI) * h, a.z + (c.z - a.z) * k);
      return out;
    };
    const tmp = this._gtmp || (this._gtmp = new THREE.Vector3());
    const tmp2 = this._gtmp2 || (this._gtmp2 = new THREE.Vector3());
    const view = this._gview || (this._gview = new THREE.Vector3());
    const side = this._gside || (this._gside = new THREE.Vector3());
    this.cam.getWorldDirection(view);
    // 리본 한 장 채우기: 각 점을 카메라 수직 방향으로 ±w/2 확장
    const fill = (mesh, a, c, h, w, r0, g0, b0, alFn) => {
      const pos = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color;
      for (let i = 0; i <= N; i++) {
        const k = i / N;
        pt(a, c, h, k, tmp);
        pt(a, c, h, Math.min(1, k + 1 / N), tmp2).sub(tmp);   // 곡선 접선
        side.crossVectors(tmp2, view).normalize().multiplyScalar(w / 2);
        pos.setXYZ(i * 2, tmp.x - side.x, tmp.y - side.y, tmp.z - side.z);
        pos.setXYZ(i * 2 + 1, tmp.x + side.x, tmp.y + side.y, tmp.z + side.z);
        const al = alFn(k);
        col.setXYZ(i * 2, r0 * al, g0 * al, b0 * al);
        col.setXYZ(i * 2 + 1, r0 * al, g0 * al, b0 * al);
      }
      pos.needsUpdate = col.needsUpdate = true;
    };
    for (const u of b.units) {
      const e = u._tgt;
      if (!b.alive || u.side !== 'ally' || u.hp <= 0 || !e || e.hp <= 0) continue;
      const a = this.toWorld(u.p, u.lane), c = this.toWorld(e.p, e.lane);
      a.y += UNIT_H * 0.95; c.y += UNIT_H * 0.85;
      const d = a.distanceTo(c); if (d < 1.0) continue;
      seen.add(u);
      let g = this.guideObjs.get(u);
      if (!g) { g = this.makeGuide(); this.guideObjs.set(u, g); }
      const h = Math.min(1.7, 0.35 + d * 0.13);
      fill(g.glow, a, c, h, 0.088, 0.43, 0.75, 1.0, (k) => 0.024 + 0.21 * k * k);  // 글로우(넓고 약함)
      fill(g.core, a, c, h, 0.026, 0.72, 0.90, 1.0, (k) => 0.064 + 0.4 * k);       // 코어(가늘고 밝음)
      g.glow.visible = g.core.visible = true;
      // 흐르는 빛 입자 2개: 곡선을 따라 이동
      for (let j = 0; j < 2; j++) {
        const hd = ((t * 0.8 + j * 0.5 + g.phase) % 1);
        pt(a, c, h, hd, tmp);
        const s = g.comets[j];
        s.position.copy(tmp);
        const f = 0.7 + 0.5 * hd;
        s.scale.set(0.21 * f, 0.21 * f, 1);
        s.visible = true;
      }
      // 타겟 마커: 대상 머리 위 역삼각형, 위아래로 살짝 흔들림
      g.marker.position.set(c.x, c.y + 0.5 + Math.sin(t * 5) * 0.06, c.z);
      g.marker.visible = true;
    }
    for (const [u, g] of this.guideObjs) {
      if (!seen.has(u)) { this.hideGuide(g); this.guideObjs.delete(u); }
    }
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
        obj.body.scale.x = (u.face != null ? u.face : (u.side === 'foe' ? -1 : 1)) * (NATIVE_LEFT.has(u.id) ? -1 : 1) * (u.anim === 'attack' && ATTACK_FLIP.has(u.id) ? -1 : 1);
      }
      this.updateUnitFrame(u, obj);
      this.drawHpBar(u, obj);
      obj.hpSp.visible = u.hp > 0;
    }
    this.updateGuides(b, t);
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
    this.detachInput();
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
