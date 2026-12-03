/* 오드 디펜스 — 전투 3D 뷰 (od-lore view3d 방식: 복셀 지형 + SD 빌보드)
 * BattleScreen의 로직(p/lane/매크로)은 그대로 두고, 화면만 Three.js로 그린다.
 * 실패 시(WebGL 없음 등) BattleScreen이 2D 폴백을 쓴다. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const LV = 0.5, GAP = 0.96, UNIT_H = 1.15;
const W = 14, D = 8;             // 보드 타일 수: x=진행축, z=레인축
const HASH = (x, y, s = 0) => { let h = (x * 73856093) ^ (y * 19349663) ^ (s * 83492791); h = (h ^ (h >>> 13)) * 0x5bd1e995; return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

const THEMES = {
  grass:  { sky: [0x4a6ea8, 0xb8c8d8], ground: 0x333f28, water: [0x2e6da8, 0], trees: ['tree_pine','tree_leaf1','tree_leaf2'], tufts: 1 },
  snow:   { top: 'snow_top', side: 'snow_side', tint: [1.3, 1.34, 1.42], sky: [0x5a7aa8, 0xd8e4f0], ground: 0xbfc9d4, water: [0x8fd0e8, 0], trees: ['tree_pine'], tufts: 0 },
  desert: { top: 'desert_top', side: 'desert_side', tint: [1.1, 1.0, 0.85], sky: [0x6a90b8, 0xe8d8b8], ground: 0xa88a5a, water: [0x3aa6b0, 0], trees: ['rock2'], tufts: 0 },
  lava:   { top: 'lava_top', side: 'lava_side', tint: [1.2, 0.9, 0.85], sky: [0x3a1a14, 0xb86848], ground: 0x160a08, water: [0xff4a0a, 0xc02000], trees: ['rock2'], tufts: 0 },
};

const Battle3D = {
  active: false,

  init(host, opts) {
    this.opts = opts;
    const TH = this.TH = THEMES[opts.theme] || THEMES.grass;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch (e) { return false; }
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setSize(960, 540, false);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
    renderer.domElement.style.cssText = 'width:100%;height:auto;display:block';
    host.appendChild(renderer.domElement);

    const scene = this.scene = new THREE.Scene();
    const SKY_TOP = new THREE.Color(TH.sky[0]), SKY_BOT = new THREE.Color(TH.sky[1]);
    scene.fog = new THREE.Fog(SKY_BOT.getHex(), 30, 70);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: SKY_TOP }, bot: { value: SKY_BOT } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float t = clamp(normalize(vP).y * 1.6 + 0.25, 0.0, 1.0); gl_FragColor = vec4(mix(bot, top, t), 1.0); }',
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(90, 24, 12), skyMat));

    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -50, 200);
    this.placeCam(opts.az ?? -58, opts.el ?? 34, opts.zoom ?? 1.32);
    scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x6a5a44, 0.55));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
    sun.position.set(9, 13, -7); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    scene.add(sun);

    // 높이맵: Entry 평지 → 중앙 완만한 언덕 → 성 고원(2단). FFT식 단차.
    this.hm = [];
    for (let x = 0; x < W; x++) { this.hm[x] = []; for (let z = 0; z < D; z++) {
      let h = 0;
      if (x >= 12) h = 2; else if (x >= 10) h = 1;
      else if (x >= 5 && x <= 8 && (z <= 1 || z >= D - 2) && HASH(x, z, 7) < 0.5) h = 1;  // 측면 언덕
      this.hm[x][z] = h;
    } }
    // 물/용암 웅덩이 (장식, 측면 구석)
    this.pools = [];
    if (opts.theme === 'grass') this.pools = [[2, 6], [3, 6], [2, 7], [3, 7]];
    if (opts.theme === 'snow') this.pools = [[2, 6], [3, 6]];
    if (opts.theme === 'lava') this.pools = [[4, 0], [5, 0], [7, 7], [8, 7]];
    for (const [x, z] of this.pools) this.hm[x][z] = -1;

    this.buildBoard();
    this.buildCastle();
    this.buildDock();
    this.loadDecor();
    this.unitObjs = new Map();
    this.uTime = { value: 0 };
    this.active = true;
    return true;
  },

  placeCam(az, el, zoom) {
    const asp = 960 / 540, s = 6.2 * (W + 1) / 9 / Math.min(1, asp * 1.15) / zoom;
    Object.assign(this.cam, { left: -s * asp, right: s * asp, top: s, bottom: -s });
    this.cam.updateProjectionMatrix();
    const a = az * Math.PI / 180, e = el * Math.PI / 180, r = 26;
    this.cam.position.set(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r + 0.8, Math.sin(a) * Math.cos(e) * r);
    this.cam.lookAt(0.8, 0.6, 0);
  },

  topY(x, z) {  // 타일 정수 좌표의 윗면 높이
    if (x < 0 || z < 0 || x >= W || z >= D) return LV;
    return this.hm[x][z] === -1 ? 0.3 : (this.hm[x][z] + 1) * LV;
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

  buildBoard() {
    const TH = this.TH, scene = this.scene;
    const tl = new THREE.TextureLoader();
    const pbrMats = (base, tints) => {
      const out = [];
      for (let r = 0; r < 4; r++) {
        const map = tl.load(`assets3d/tex/pbr/${base}_diff.jpg`); map.colorSpace = THREE.SRGBColorSpace;
        map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
        map.center.set(0.5, 0.5); map.rotation = r * Math.PI / 2;
        const nor = tl.load(`assets3d/tex/pbr/${base}_nor.jpg`); nor.wrapS = nor.wrapT = THREE.RepeatWrapping;
        nor.center.set(0.5, 0.5); nor.rotation = r * Math.PI / 2;
        for (const tint of tints) out.push(new THREE.MeshStandardMaterial({
          map, normalMap: nor, normalScale: new THREE.Vector2(0.8, 0.8),
          color: new THREE.Color(tint[0], tint[1], tint[2]), roughness: 0.95, metalness: 0, vertexColors: true }));
      }
      return out;
    };
    const themeMats = (file, tint) => {
      const out = [];
      for (let rr = 0; rr < 4; rr++) {
        const map = tl.load(`assets3d/tex/themes/${file}.jpg`); map.colorSpace = THREE.SRGBColorSpace;
        map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
        map.center.set(0.5, 0.5); map.rotation = rr * Math.PI / 2;
        out.push(new THREE.MeshStandardMaterial({ map, color: new THREE.Color(tint[0], tint[1], tint[2]), roughness: 0.95, metalness: 0, vertexColors: true }));
      }
      return out;
    };
    const TINTS = [[1, 1, 1], [0.95, 1, 0.93], [1.04, 1.05, 1], [0.91, 0.97, 0.88]];
    const EARTH = [[1.08, 1.04, 0.96], [1.02, 0.98, 0.9], [1.12, 1.08, 1], [1.06, 1, 0.92]];
    const grassM = pbrMats('grass', TINTS), dirtM = pbrMats('dirt', EARTH), stoneM = pbrMats('stone', EARTH), gravelM = pbrMats('gravel', EARTH);
    const tTop = TH.top ? themeMats(TH.top, TH.tint) : grassM;
    const tSide = TH.side ? themeMats(TH.side, TH.tint.map(v => v * 0.8)) : stoneM;
    const tEarth = TH.side ? tSide : dirtM;
    const tBed = TH.side ? tSide : gravelM;
    const pick = (arr, x, y, s) => arr[Math.floor(HASH(x, y, s) * arr.length) % arr.length];

    const bakeAO = (geo, lo, hi, pow_ = 0.75) => {
      const p = geo.attributes.position, col = new Float32Array(p.count * 3);
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < p.count; i++) { mn = Math.min(mn, p.getY(i)); mx = Math.max(mx, p.getY(i)); }
      for (let i = 0; i < p.count; i++) { const t = Math.pow((p.getY(i) - mn) / Math.max(1e-6, mx - mn), pow_); const v = lo + (hi - lo) * t; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v; }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return geo;
    };
    const capGeo = bakeAO(new RoundedBoxGeometry(GAP, LV, GAP, 2, 0.045), 0.86, 1);
    const colGeos = {};
    for (let h = 1; h <= 3; h++) colGeos[h] = bakeAO(new RoundedBoxGeometry(GAP, h * LV, GAP, 2, 0.045), 0.6, 1);
    const bedGeo = bakeAO(new RoundedBoxGeometry(GAP, 0.3, GAP, 2, 0.03), 0.78, 1);
    const wx = x => x - (W - 1) / 2, wz = z => z - (D - 1) / 2;

    const world = this.world = new THREE.Group(); this.scene.add(world);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(W + 3, D + 3), new THREE.MeshStandardMaterial({ color: TH.ground, roughness: 1 }));
    g.rotation.x = -Math.PI / 2; g.position.y = -0.02; g.receiveShadow = true; world.add(g);

    const mesh6 = (geo, mats) => new THREE.Mesh(geo, mats);
    const waterTiles = [];
    for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
      const h = this.hm[x][z];
      if (h === -1) {
        const bed = mesh6(bedGeo, [3, 4, 5, 6, 7, 8].map(s => pick(tBed, x, z, s)));
        bed.position.set(wx(x), 0.15, wz(z)); bed.receiveShadow = true; world.add(bed);
        waterTiles.push([x, z]);
        continue;
      }
      const ct = (h + 1) * LV;
      if (h > 0) {
        const col = mesh6(colGeos[Math.min(3, h)], [pick(tSide, x, z, 1), pick(tSide, x, z, 2), pick(tEarth, x, z, 9), pick(tEarth, x, z, 10), pick(tSide, x, z, 2), pick(tSide, x, z, 1)]);
        col.position.set(wx(x), h * LV / 2, wz(z)); col.castShadow = col.receiveShadow = true; world.add(col);
      }
      const cap = mesh6(capGeo, [pick(tEarth, x, z, 11), pick(tEarth, x, z, 11), pick(tTop, x, z, 0), pick(tEarth, x, z, 12), pick(tEarth, x, z, 11), pick(tEarth, x, z, 11)]);
      cap.position.set(wx(x), ct - LV / 2, wz(z)); cap.castShadow = cap.receiveShadow = true; world.add(cap);
    }
    // 물/용암 표면
    const waterMat = new THREE.MeshStandardMaterial({ color: TH.water[0], emissive: TH.water[1], emissiveIntensity: TH.water[1] ? 0.7 : 0, transparent: true, opacity: TH.water[1] ? 0.95 : 0.78, roughness: 0.18, metalness: 0 });
    const uT = this.uTime;
    waterMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uT;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         float wv = sin(position.x * 9.0 + uTime * 1.7) * cos(position.y * 7.0 + uTime * 1.3);
         transformed.z += wv * 0.02;`);
    };
    for (const [x, z] of waterTiles) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(GAP, GAP, 6, 6), waterMat);
      w.rotation.x = -Math.PI / 2; w.position.set(wx(x), 0.36, wz(z)); w.receiveShadow = true; world.add(w);
    }
  },

  buildCastle() {
    const TH = this.TH;
    const g = this.castleGroup = new THREE.Group();
    const base = this.toWorld(0.985, 0); // plateau 중앙 (z 중앙)
    const cz = 0; // z 중앙
    const stone = new THREE.MeshStandardMaterial({ color: 0x8a8278, roughness: 0.9 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x6a6258, roughness: 0.95 });
    const flagC = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.6, side: THREE.DoubleSide });
    const bx = W / 2 - 0.4; // 성 x 위치 (보드 오른쪽 끝 바깥 약간)
    const py = this.topY(W - 1, Math.floor(D / 2));
    // 주 성체
    const keep = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.0, 2.2), stone);
    keep.position.set(bx, py + 1.0, cz); keep.castShadow = keep.receiveShadow = true; g.add(keep);
    // 망루 2개
    for (const dz of [-1.3, 1.3]) {
      const tw = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.8, 0.8), dark);
      tw.position.set(bx, py + 1.4, cz + dz); tw.castShadow = true; g.add(tw);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.7, 4), new THREE.MeshStandardMaterial({ color: 0x7a3a2a, roughness: 0.8 }));
      roof.position.set(bx, py + 3.15, cz + dz); roof.rotation.y = Math.PI / 4; g.add(roof);
    }
    // 성벽 치형
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.24), dark);
      c.position.set(bx - 0.7 + i * 0.35, py + 2.15, cz - 1.05); g.add(c);
    }
    // 깃발
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2), dark);
    pole.position.set(bx, py + 2.6, cz); g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.32), flagC);
    flag.position.set(bx + 0.29, py + 3.0, cz); g.add(flag);
    this.castleIntact = g;
    // 폐허 (내구도 0일 때)
    const r = this.castleRuin = new THREE.Group();
    const rb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 2.0), dark);
    rb.position.set(bx, py + 0.25, cz); rb.rotation.y = 0.2; r.add(rb);
    const rb2 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7), stone);
    rb2.position.set(bx + 0.3, py + 0.45, cz + 0.8); rb2.rotation.z = 0.3; r.add(rb2);
    r.visible = false;
    this.world.add(g); this.world.add(r);
  },

  buildDock() {
    // Entry 나무 부두 (보드 왼쪽 끝)
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4c2e, roughness: 0.95 });
    const dock = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.9), wood);
      plank.position.set(-W / 2 - 0.3, 0.42, -1.5 + i * 1.0);
      plank.castShadow = plank.receiveShadow = true; dock.add(plank);
    }
    for (const dz of [-1.8, 1.9]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.9), new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 1 }));
      post.position.set(-W / 2 - 0.9, 0.4, dz); dock.add(post);
    }
    this.world.add(dock);
  },

  loadDecor() {
    const TH = this.TH;
    const protos = this.protos = {};
    const glt = new GLTFLoader();
    const NAMES = ['tree_pine', 'tree_leaf1', 'tree_leaf2', 'grass1', 'grass2', 'grass3', 'bush1', 'bush2', 'pebble', 'rock1', 'rock2'];
    let done = 0;
    NAMES.forEach(n => glt.load(`assets3d/models/nature/${n}.gltf`, (gl) => {
      const o = gl.scene;
      o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; if (m.material) m.material.roughness = 0.9; } });
      const box = new THREE.Box3().setFromObject(o), sz = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
      const w = new THREE.Group(); o.position.set(-ctr.x, -box.min.y, -ctr.z); w.add(o); w.userData.h = sz.y || 1;
      protos[n] = w; if (++done === NAMES.length) this.scatter();
    }, undefined, () => { if (++done === NAMES.length) this.scatter(); }));
  },

  scatter() {
    const TH = this.TH, decor = new THREE.Group(); this.world.add(decor);
    const put = (name, x, z, dx, dz, targetH, rot) => {
      const p = this.protos[name]; if (!p) return;
      const t = p.clone(true), s = targetH / p.userData.h; t.scale.setScalar(s);
      t.position.set(x - (W - 1) / 2 + dx, this.topY(x, z), z - (D - 1) / 2 + dz); t.rotation.y = rot; decor.add(t);
    };
    // 나무: 보드 양 끝 코너 + 측면 언덕
    const spots = [[0, 0], [1, 0], [0, D - 1], [1, D - 1], [W - 3, 0], [W - 3, D - 1], [6, 0], [6, D - 1], [7, 0], [7, D - 1]];
    for (const [x, z] of spots) {
      if (this.hm[x][z] === -1) continue;
      const kinds = TH.trees;
      put(kinds[Math.floor(HASH(x, z, 20) * kinds.length) % kinds.length], x, z,
        (HASH(x, z, 21) - 0.5) * 0.3, (HASH(x, z, 22) - 0.5) * 0.3, 1.1 + HASH(x, z, 23) * 0.4, HASH(x, z, 24) * Math.PI * 2);
    }
    // 풀/돌 소품
    for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
      if (this.hm[x][z] === -1) continue;
      if (TH.tufts) {
        const n = 2 + Math.floor(HASH(x, z, 31) * 2);
        for (let i = 0; i < n; i++) {
          const a = HASH(x, z, 32 + i) * Math.PI * 2, rr = 0.3 + HASH(x, z, 36 + i) * 0.14;
          put(['grass1', 'grass2', 'grass3'][Math.floor(HASH(x, z, 40 + i) * 3) % 3], x, z, Math.cos(a) * rr, Math.sin(a) * rr, 0.12 + HASH(x, z, 44 + i) * 0.07, a);
        }
      }
      if (HASH(x, z, 55) < 0.15) put(HASH(x, z, 56) < 0.5 ? 'pebble' : 'rock1', x, z, 0.36 * (HASH(x, z, 57) - 0.5), 0.36 * (HASH(x, z, 58) - 0.5), 0.08 + HASH(x, z, 59) * 0.06, HASH(x, z, 60) * 6);
      if (HASH(x, z, 61) < 0.05) put('rock2', x, z, 0.3 * (HASH(x, z, 62) - 0.5), 0.3 * (HASH(x, z, 63) - 0.5), 0.3, HASH(x, z, 64) * 6);
    }
  },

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

  makeUnitObj(u) {
    const m = Sprites.manifests[u.id];
    const sheet = this.sheetTex(u.id);
    const root = new THREE.Group();
    let sp = null, tex = null;
    if (m && sheet) {
      tex = sheet.clone();
      tex.repeat.set(m.cw / sheet.image.width, m.ch / sheet.image.height);
      tex.needsUpdate = true;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.08 });
      sp = new THREE.Sprite(mat);
      const h = UNIT_H * Math.min(1.6, m.ch / 48);  // 시트 크기 보정
      sp.scale.set(h * m.cw / m.ch, h, 1);
      sp.center.set(m.ax / m.cw, 1 - m.ay / m.ch);
      root.add(sp);
    } else {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.3, 4, 10),
        new THREE.MeshStandardMaterial({ color: u.side === 'ally' ? 0x2d6fd6 : 0xc0392b, roughness: 0.55 }));
      body.position.y = 0.4; body.castShadow = true; root.add(body);
    }
    // 팀 링
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24),
      new THREE.MeshBasicMaterial({ color: u.side === 'ally' ? 0x3f8fff : 0xff4646, transparent: true, opacity: 0.4, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; disc.renderOrder = 3; root.add(disc);
    // HP 바 (3D 스프라이트)
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 12;
    const hpTex = new THREE.CanvasTexture(cv); hpTex.colorSpace = THREE.SRGBColorSpace;
    const hpSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, transparent: true, depthTest: false }));
    hpSp.scale.set(0.56, 0.105, 1); hpSp.position.y = UNIT_H + 0.22; hpSp.renderOrder = 9; root.add(hpSp);
    this.world.add(root);
    const obj = { root, sp, tex, hpCv: cv, hpTex, hpSp, lastHp: -1, anim: '' };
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
    this.uTime && (this.uTime.value = b.t);
    for (const u of b.units) {
      let obj = this.unitObjs.get(u);
      if (!obj) obj = this.makeUnitObj(u);
      const w = this.toWorld(u.p, u.lane);
      obj.root.position.set(w.x, w.y, w.z);
      this.updateUnitFrame(u, obj);
      this.drawHpBar(u, obj);
      obj.hpSp.visible = u.hp > 0;
    }
    // 성 상태
    const broken = b.dur <= 0;
    this.castleIntact.visible = !broken;
    this.castleRuin.visible = broken;
    this.renderer.render(this.scene, this.cam);
  },

  dispose() {
    this.active = false;
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
    this.unitObjs && this.unitObjs.clear();
  },
};

window.Battle3D = Battle3D;
