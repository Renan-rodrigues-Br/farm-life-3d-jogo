// VegetationSystem: mato por célula, árvores, arbustos, pedras e tocos, tudo instanciado.
import * as THREE from 'three';
import { SEAMS, G, HALF, N, LOTS, MARKET, CITY, NORTH, inLake, rng, cell, cellX, cellZ, noise, lotAt, gateway, smooth, clamp } from './core.js';
import { parts, instanced } from './assets.js';
import { height, riverZ, maskAt, setGraded, graded } from './terrain.js';
import { fixedCyl, drop } from './physics.js'; import { ROCKS, TREES, hpOf, logsOf } from './mining.js';

const TILE = 13, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
const q2 = new THREE.Quaternion(), ax = new THREE.Vector3();
export const veg = new Uint8Array(N * N);      // 0 sem mato, 1 mato alto
export const bare = new Uint8Array(N * N), kill = bare;          // 1 = nem capim baixo (arado, construção)
const slotOf = new Int32Array(N * N).fill(-1), tileOf = new Int16Array(N * N).fill(-1), tiles = [], anim = new Map();
const h01 = c => { const v = Math.sin(c * 12.9898) * 43758.5453; return v - Math.floor(v); };

function setWeed(c, k) {
  const t = tiles[tileOf[c]]; if (!t) return; const a = h01(c), b = h01(c + 7777), x = cellX(c) + (a - .5) * .5, z = cellZ(c) + (b - .5) * .5;
  const hgt = kill[c] || (graded[c] && !k) ? 0 : .2 + (.95 + b * .5 - .2) * k; p.set(x, height(x, z) - (hgt ? 0 : 5), z); e.set(0, a * 6.28, 0); q.setFromEuler(e); s.set(1 + a * .25, Math.max(hgt, .001), 1 + a * .25);
  m4.compose(p, q, s); t.setMatrixAt(slotOf[c], m4); t.instanceMatrix.needsUpdate = true;
}
// itens individuais
export const items = []; const pools = {};
class Pool {
  constructor(kind, cap, scene, shadow) {
    this.kind = kind; this.free = []; this.n = 0;
    this.ms = parts(kind).map(o => { const m = instanced(o.geo, o.mat, cap); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; if (o.depth) m.customDepthMaterial = o.depth; scene.add(m); return m; });
  }
  add(tint) { const i = this.free.pop() ?? this.n++; tint.toArray(this.T ||= new Float32Array(this.ms[0].instanceMatrix.count * 3), i * 3); (this.on ||= new Uint8Array(this.ms[0].instanceMatrix.count))[i] = 1; this.dirty = true; return i; }
  set(i, mat) { mat.toArray(this.M ||= new Float32Array(this.ms[0].instanceMatrix.count * 16), i * 16); this.dirty = true; }
  remove(i) { this.on[i] = 0; this.free.push(i); this.dirty = true; }
  /** desenha só o que pode aparecer: os escolhidos vão juntos para o começo da lista */
  pack(see) { this.dirty = false; let k = 0; const { M, T, on, ms } = this; if (!M) return; for (let i = 0; i < this.n; i++) { if (!on[i] || !see(M[i * 16 + 12], M[i * 16 + 14])) continue; for (const m of ms) { const a = m.instanceMatrix.array, c = m.instanceColor.array; for (let q = 0; q < 16; q++) a[k * 16 + q] = M[i * 16 + q]; c[k * 3] = T[i * 3]; c[k * 3 + 1] = T[i * 3 + 1]; c[k * 3 + 2] = T[i * 3 + 2]; } k++; } for (const m of ms) { m.count = k; m.visible = k > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } }
}
/* quem entra na lista: tudo por perto (por causa da sombra) e, mais longe, só o que está na frente da câmera */
let eye = [1e9, 0, 0, 0]; const dirv = new THREE.Vector3(); function cullItems() {
  const c = G.cam; if (!c) return; c.getWorldDirection(dirv); const top = dirv.y < -.5 || G.mode === 'build', yaw = Math.atan2(dirv.x, dirv.z), turn = Math.abs(((yaw - eye[2]) % 6.2832 + 9.4248) % 6.2832 - 3.1416), mv = Math.hypot(c.position.x - eye[0], c.position.z - eye[1]) > 3 || turn > .13 || top !== eye[3]; if (mv) eye = [c.position.x, c.position.z, yaw, top];
  const [ex, ez, a] = eye, fx = Math.sin(a), fz = Math.cos(a), half = Math.atan(Math.tan(c.fov * Math.PI / 360) * c.aspect) + .34, cs = Math.cos(Math.min(1.5, half)), near = G.low ? 30 : 48, far = G.low ? 150 : 230, see = top ? () => true : (x, z) => { const dx = x - ex, dz = z - ez, d = Math.hypot(dx, dz); return d < near || (d < far && (dx * fx + dz * fz) > (d + 6) * cs - 6); }; for (const k in pools) if (mv || pools[k].dirty) pools[k].pack(see);
}
const MIX = ['mangueira', 'eucalipto', 'ipe', 'mangueira'], RAD = { tree: .3, rock: .62, stump: .3 };
function place(it, tilt = 0, sink = 0, sc = 1) {
  p.set(it.x, height(it.x, it.z) - .05 - sink, it.z); e.set(0, it.ry, 0); q.setFromEuler(e);
  if (tilt) { ax.set(it.fz, 0, -it.fx); q2.setFromAxisAngle(ax, tilt); q.premultiply(q2); }
  s.setScalar(it.s * sc); m4.compose(p, q, s); pools[it.pool].set(it.slot, m4);
}
function spawn(it) {
  col.setHSL(.1 + it.r * .08, .25, .82 + it.r * .16); if (it.type === 'rock') col.setScalar(.8 + it.r * .25);
  it.pool = it.kind + (it.lot < 0 && it.type === 'tree' ? '_f' : ''); it.slot = pools[it.pool].add(col); it.alive = true; place(it);
  const y = height(it.x, it.z); if (it.type !== 'bush') it.col = fixedCyl(it.x, y + 1, it.z, RAD[it.type] * it.s, it.type === 'stump' ? 1.2 : 1.6);
}
export const HP = { tree: 5, bush: 2, rock: 4, stump: 2 };
/** dá tamanho às pedras: umas pequenas, muitas médias, algumas grandes e poucos rochedos. As maiores só onde há espaço livre */
function sizeRock(it, c) { it.c = c; const Q = ROCKS[c]; if (Q.kinds) { it.kind = Q.kinds[it.id % Q.kinds.length]; it.s = Q.s * (.92 + it.r * .16); } else { it.kind = it.kind0; it.s = it.s0; } it.hp = Q.hp; }
function sizeTree(it, c) { it.c = c; const Q = TREES[c]; it.s = Q.s ? Q.s * (.93 + it.r * .14) : it.s0; it.hp = Q.hp; }
function pickSize(it) { const v = h01(it.id * 31 + 5), room = r => { for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) { const k = cell(it.x + x, it.z + z); if (k < 0 || kill[k] || lotAt(it.x + x, it.z + z)?.id !== it.lot) return false; } return !items.some(o => o !== it && o.alive !== false && (o.x - it.x) ** 2 + (o.z - it.z) ** 2 < (r + .5) ** 2); }; return v < .3 ? 0 : v > .86 && room(2) ? 3 : v > .66 && room(2) ? 2 : 1; }
export function initVegetation(scene) {
  const r = rng(20260), geo = parts('mato')[0];
  // os terrenos do sul usam sorteio próprio: assim nada muda de lugar nos salvamentos antigos
  for (const l of LOTS) { const rr = l.id > 2 ? rng(777 + l.id) : r; for (let tz = l.z0; tz < l.z1; tz += TILE) for (let tx = l.x0; tx < l.x1; tx += TILE) {
    const g = geo.geo.clone(), w = Math.min(TILE, l.x1 - tx), d = Math.min(TILE, l.z1 - tz); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(tx + w / 2, 1, tz + d / 2), 10.5);
    const m = instanced(g, geo.mat, w * d); m.receiveShadow = true; m.userData.c = [tx + w / 2, tz + d / 2]; let k = 0; const ti = tiles.push(m) - 1; scene.add(m);
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const c = cell(tx + i + .5, tz + j + .5), x = cellX(c), z = cellZ(c); slotOf[c] = k; tileOf[c] = ti;
      col.setHSL(.17 + .08 * noise(x * .1, z * .1), .4, .5 + .3 * noise(x * .2 + 9, z * .2)); m.setColorAt(k++, col);
      const drive = gateway(l, x, z); veg[c] = !drive && rr() < l.weeds ? 1 : 0; if (drive) kill[c] = 1; if (l.lake && inLake(x, z, 1.12)) { veg[c] = 0; kill[c] = 1; }
      if (l.id === 0) { if (Math.hypot(x, z - 21) < 5) veg[c] = 0; if (Math.hypot(x + 9, z - 7.5) < 4.5) veg[c] = 0; if (Math.abs(x + 9) < 4.6 && Math.abs(z - 2) < 4.6) { veg[c] = 0; kill[c] = 1; } if (Math.hypot(x - 1, z - 3) < 2.2) { veg[c] = 0; if (Math.hypot(x - 1, z - 3) < 1.3) kill[c] = 1; } }
    }
  } }
  // faixas entre terrenos vizinhos: já nascem com lugar para mato e arado, para quando os dois forem seus
  for (const f of SEAMS) for (let tz = f.z0; tz < f.z1; tz += TILE) for (let tx = f.x0; tx < f.x1; tx += TILE) {
    const g = geo.geo.clone(), w = Math.min(TILE, f.x1 - tx), d = Math.min(TILE, f.z1 - tz); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(tx + w / 2, 1, tz + d / 2), 10.5); const m = instanced(g, geo.mat, w * d); m.receiveShadow = true; m.userData.c = [tx + w / 2, tz + d / 2]; let k = 0; const ti = tiles.push(m) - 1; scene.add(m);
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const c = cell(tx + i + .5, tz + j + .5), x = cellX(c), z = cellZ(c); slotOf[c] = k; tileOf[c] = ti; col.setHSL(.17 + .08 * noise(x * .1, z * .1), .4, .5 + .3 * noise(x * .2 + 9, z * .2)); m.setColorAt(k++, col); }
  } veg0 = veg.slice(); kill0 = kill.slice();
  for (const k of ['mangueira', 'ipe', 'eucalipto']) { pools[k] = new Pool(k, 230, scene, true); pools[k + '_f'] = new Pool(k + '_f', 330, scene, false); }
  pools.arbusto = new Pool('arbusto', 300, scene, true); pools.pedraA = new Pool('pedraA', 130, scene, true); pools.pedraB = new Pool('pedraB', 130, scene, true); pools.pedraC = new Pool('pedraC', 130, scene, true); pools.pedraD = new Pool('pedraD', 130, scene, true); pools.toco = new Pool('toco', 220, scene, true);
  const taken = [];
  const put = (type, kind, x, z, s, lot, gap) => { for (const t of taken) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < (gap + t[2]) ** 2) return false; taken.push([x, z, gap]); const it = { id: items.length, type, kind, x, z, s, ry: r() * 6.28, r: r(), lot, hp: HP[type] }; items.push(it); return true; };
  const treeKind = () => { const v = r(); return v < .55 ? 'mangueira' : v < .78 ? 'ipe' : 'eucalipto'; };
  const old = LOTS.filter(l => l.id < 3), oldAt = (x, z) => old.some(l => x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1); for (const l of old) for (const [type, n] of [['tree', l.trees], ['rock', l.rocks], ['bush', l.bushes]]) for (let k = 0, t = 0; k < n && t < 900; t++) {
    const x = l.x0 + 2 + r() * (l.x1 - l.x0 - 4), z = l.z0 + 2 + r() * (l.z1 - l.z0 - 4);
    if (Math.abs(x - l.gateX) < 5 && z > 10) continue; if (l.id === 0 && (Math.hypot(x + 9, z - 3) < 8.5 || Math.hypot(x - 1, z - 3) < 3.5)) continue;
    if (put(type, type === 'tree' ? treeKind() : type === 'rock' ? (r() < .5 ? 'pedraA' : 'pedraB') : 'arbusto', x, z, type === 'tree' ? .8 + r() * .35 : .75 + r() * .5, l.id, type === 'tree' ? 1.8 : 1)) k++;
  }
  for (let k = 0, t = 0; k < 620 && t < 9000; t++) {
    const far = t % 3 === 0, x = (r() - .5) * (far ? 420 : 236), z = (r() - .5) * (far ? 420 : 236), lot = old.some(l => x > l.x0 - 3.5 && x < l.x1 + 3.5 && z > l.z0 - 3.5 && z < l.z1 + 3.5);
    if (lot || Math.abs(z - 36.5) < 7 || (x > -7 && x < 44 && z > 38 && z < 63) || Math.abs(z - riverZ(x)) < 10 + 14 * Math.exp(-(((x - 45) / 26) ** 2)) || noise(x * .045 + 20, z * .045) < .42) continue;
    if (Math.max(Math.abs(x), Math.abs(z)) > 119) { if (x * x + z * z < 1) continue; } if (put('tree', treeKind(), x, z, .85 + r() * .6, -1, 1.5)) k++;
  }
  for (let k = 0; k < 90; k++) { const x = (r() - .5) * 220, z = (r() - .5) * 220; if (oldAt(x, z) || Math.abs(z - 36.5) < 6 || (x > -5 && x < 42 && z > 38 && z < 60) || Math.abs(z - riverZ(x)) < 9) continue; put('bush', 'arbusto', x, z, .7 + r() * .7, -1, .8); }
  // terrenos do sul: as árvores que já estavam lá passam a fazer parte do terreno; pedras são novas
  for (const l of LOTS) if (l.id > 2 && l.id < 9 && !l.far) {
    const n = rng(555 + l.id), gate = (x, z) => gateway(l, x, z, 5, 13); let tr = 0; for (const it of items) if (it.lot < 0 && it.x > l.x0 - 1.5 && it.x < l.x1 + 1.5 && it.z > l.z0 - 1.5 && it.z < l.z1 + 1.5) { if (gate(it.x, it.z) || it.x < l.x0 + 1 || it.x > l.x1 - 1 || it.z < l.z0 + 1 || it.z > l.z1 - 1 || (it.type === 'tree' && tr >= 14)) it.gone = 1; else { it.lot = l.id; if (it.type === 'tree') { tr++; it.s = Math.min(it.s, 1.15); } } } l.trees = tr;
    for (let k = 0, t = 0; k < l.rocks && t < 500; t++) { const x = l.x0 + 2 + n() * (l.x1 - l.x0 - 4), z = l.z0 + 2 + n() * (l.z1 - l.z0 - 4); if (!gate(x, z) && put('rock', n() < .5 ? 'pedraA' : 'pedraB', x, z, .75 + n() * .5, l.id, 1)) k++; }
  }
  // capim e flores fora dos lotes, em blocos para descarte por distância
  for (const [kind, n] of [['capim', 14000], ['flores', 3800]]) {
    const g = parts(kind), B = {}; for (let k = 0; k < n; k++) { const x = (r() - .5) * 342, z = (r() - .5) * 342; if (lotAt(x, z) || maskAt(x, z, 2) > 60 || height(x, z) < -.25) continue; (B[(x + HALF) / 40 | 0] ||= {}); ((B[(x + HALF) / 40 | 0][(z + HALF) / 40 | 0]) ||= []).push([x, z, .8 + r() * .9]); }
    for (const a in B) for (const b in B[a]) for (const o of g) {
      const L = B[a][b], gg = o.geo.clone(), cx = a * 40 - HALF + 20, cz = b * 40 - HALF + 20; gg.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 2, cz), 32); const m = instanced(gg, o.mat, L.length); m.userData.c = [cx, cz]; m.userData.decor = 1; m.receiveShadow = true;
      L.forEach(([x, z, sc], i) => { p.set(x, height(x, z), z); e.set(0, x * 9, 0); q.setFromEuler(e); s.setScalar(sc); m4.compose(p, q, s); m.setMatrixAt(i, m4); if (kind === 'flores') col.set(['#ffffff', '#ffe066', '#f7a1c4', '#c7a6ff'][i % 4]); else col.setHSL(.2, .3, .75 + (i % 5) * .05); m.setColorAt(i, col); }); tiles.push(m); scene.add(m);
    }
  }
  // terrenos distantes: cada um com o seu tipo de mata; a estrada, a ponte e a cidade ficam limpas
  for (const it of items) if (it.lot < 0 && (LOTS.some(l => (l.far || l.id > 8) && it.x > l.x0 - 1.5 && it.x < l.x1 + 1.5 && it.z > l.z0 - 1.5 && it.z < l.z1 + 1.5) || (it.x > CITY.x0 - 2 && it.z > CITY.z0 - 3 && it.z < 52) || Math.abs(it.z - NORTH) < 4 || (Math.abs(it.x) < 4.5 && it.z < -24 && it.z > -86) || (Math.abs(it.x - 43) < 4.5 && it.z > 38 && it.z < 72))) it.gone = 1;
  for (const l of LOTS) if (l.far || l.id > 8) { const n = rng(555 + l.id); for (const [type, m] of [['tree', l.trees], ['rock', l.rocks], ['bush', l.bushes]]) for (let k = 0, t = 0; k < m && t < 900; t++) { const x = l.x0 + 2 + n() * (l.x1 - l.x0 - 4), z = l.z0 + 2 + n() * (l.z1 - l.z0 - 4); if (gateway(l, x, z, 5, 10) || (l.lake && inLake(x, z, 1.25))) continue; if (put(type, type === 'tree' ? (l.mix || MIX)[n() * (l.mix || MIX).length | 0] : type === 'rock' ? (n() < .5 ? 'pedraA' : 'pedraB') : 'arbusto', x, z, type === 'tree' ? .85 + n() * .35 : .75 + n() * .5, l.id, type === 'tree' ? 1.8 : 1)) k++; } }
  for (const it of items) if (it.lot < 0 && !it.gone) { const f = SEAMS.find(f => it.x > f.x0 - .5 && it.x < f.x1 + .5 && it.z > f.z0 && it.z < f.z1); if (f) it.lot = f.l.id; }
  for (const it of items) it.kind0 = it.kind, it.type0 = it.type, it.s0 = it.s;
  G.veg = { relift(b) { const [x0, z0, x1, z1] = b || [-HALF, -HALF, HALF, HALF], a = v => clamp(Math.floor(v) + HALF, 0, N - 1); for (let j = a(z0); j <= a(z1); j++) for (let i = a(x0); i <= a(x1); i++) { const c = i + j * N; if (slotOf[c] >= 0 && !anim.has(c)) setWeed(c, veg[c]); } for (const it of items) if (it.alive && !it.fall && it.lot >= 0 && it.x >= x0 && it.x <= x1 && it.z >= z0 && it.z <= z1) place(it); } };
}
let veg0, kill0;
export function startVegetation(sv, lots = LOTS.length) {
  if (sv) { veg.set(sv.veg); kill.set(sv.kill); if (lots < LOTS.length) for (let c = 0; c < veg.length; c++) if (lotAt(cellX(c), cellZ(c))?.id >= Math.max(3, lots)) { veg[c] = veg0[c]; kill[c] = kill0[c]; } bare.dirty = true; }
  for (let c = 0; c < slotOf.length; c++) if (slotOf[c] >= 0) setWeed(c, veg[c]);
  for (const it of items) { if (it.gone) { it.alive = false; continue; } const st = sv ? sv.st[it.id] || 0 : 0; if (it.type === 'rock' && it.lot >= 0) { sizeRock(it, sv?.rk ? sv.rk[it.id] ?? 1 : pickSize(it)); const w = sv?.rh?.find(q => q[0] === it.id); if (w) it.hp = w[1]; } if (it.type === 'tree' && it.lot >= 0) { sizeTree(it, sv && it.id < (sv.tk || 0) ? sv.rk[it.id] ?? 1 : sv && !sv.tk && LOTS[it.lot].owned ? 1 : pickSize(it)); const w = sv?.rh?.find(q => q[0] === it.id); if (w) it.hp = w[1]; } if (st === 1) toStump(it); if (G.low && it.lot < 0 && it.id % 5 < 2) it.alive = false; else if (st !== 2) spawn(it); else it.alive = false; }
}
export const saveVegetation = () => ({ tk: items.length, rk: Uint8Array.from(items, i => i.c ?? 1), rh: items.filter(i => (i.type === 'rock' || i.type === 'tree') && i.alive && !i.fall && i.lot >= 0 && i.hp < hpOf(i)).map(i => [i.id, +i.hp.toFixed(2)]), veg: veg.slice(), kill: kill.slice(), st: Uint8Array.from(items, i => !i.alive || (i.fall && i.type !== 'tree') ? 2 : i.type === 'stump' || i.fall ? 1 : 0) });
export function cutWeed(c) { if (!veg[c]) return false; veg[c] = 0; anim.set(c, 1); return true; }
export function growWeed(c) { if (veg[c] || kill[c] || slotOf[c] < 0) return; setGraded(c, 0); veg[c] = 1; anim.set(c, -.01); }
export function setBare(c, on) { if (slotOf[c] < 0) return; kill[c] = on ? 1 : 0; bare.dirty = true; if (on) veg[c] = 0; setWeed(c, veg[c]); }
export const flatten = c => { if (setGraded(c, 1) !== false) setWeed(c, 0); };
export const isBare = c => kill[c] === 1;
/** a natureza volta devagar: a cada dia, um pouco de mato e, de vez em quando, uma muda, pedra ou arbusto onde já houve */
export function regrow(free) {
  let n = 0; for (let c = 0; c < veg.length; c++) if (slotOf[c] >= 0 && !veg[c] && !kill[c] && free(cellX(c), cellZ(c), 0)) { const near = veg[c - 1] || veg[c + 1] || veg[c - N] || veg[c + N]; if (Math.random() < (near ? .03 : .002)) { growWeed(c); n++; } }
  for (const l of LOTS) if (l.owned && Math.random() < .5) { const L = items.filter(i => i.lot === l.id && !i.gone && (!i.alive || i.type === 'stump') && !i.fall && free(i.x, i.z, 1.6)); if (!L.length) continue; const it = L[Math.random() * L.length | 0]; if (it.alive) hide(it); it.type = it.type0; it.kind = it.kind0; it.s = it.s0 * .8; it.hp = HP[it.type]; if (it.type === 'rock') sizeRock(it, Math.random() < .6 ? 0 : 1); if (it.type === 'tree') sizeTree(it, 0); it.cut = it._cr = null; spawn(it); }
  return n;
}
export const inLotCell = c => slotOf[c] >= 0;
function toStump(it) { it.cut = null; it.type = 'stump'; it.kind = 'toco'; it.hp = HP.stump; it.s *= 1.05; }
export function hide(it) { pools[it.pool].remove(it.slot); drop(it.col); it.col = null; it.alive = false; }
/** golpe; devolve true quando o item cede */
export function hit(it, dmg, fx, fz) {
  if (!it.alive || it.fall) return false; it.hp -= dmg; it.shake = .25; if (it.hp > 0) return false;
  const l = Math.hypot(fx, fz) || 1; it.fx = fx / l; it.fz = fz / l; it.fall = .001; it.v = .25; if (it.type === 'tree') { it._logs = logsOf(it); drop(it.col); it.col = null; } return true;
}
const active = new Set(); export const touch = it => active.add(it);
export function nearest(x, z, r, types) { let b = null, bd = r; for (const it of items) { if (!it.alive || it.fall || !types.includes(it.type)) continue; const d = Math.hypot(it.x - x, it.z - z) - (it.type === 'rock' ? .5 * it.s : .2); if (d < bd) { bd = d; b = it; } } return b; }
export function around(x, z, r, types) { return items.filter(it => it.alive && !it.fall && types.includes(it.type) && (it.x - x) ** 2 + (it.z - z) ** 2 < r * r); }
let lodT = 0;
export function updateVegetation(dt, cam) {
  for (const [c, k] of anim) { if (k < 0) { const n = k - dt * .8; if (n <= -1) { anim.delete(c); setWeed(c, 1); } else { anim.set(c, n); setWeed(c, -n); } } else { const n = k - dt * 6; if (n <= 0) { anim.delete(c); setWeed(c, 0); } else { anim.set(c, n); setWeed(c, n); } } }
  for (const it of active) {
    if (!it.alive) { active.delete(it); continue; }
    if (it.fall) {
      if (it.type === 'tree') {
        if (it.fall < 1.5) { it.v += dt * (1.2 + it.fall * 4); it.fall += it.v * dt; if (it.fall >= 1.5) { it.fall = 1.5; it.lie = 0; G.onTreeLand?.(it); } place(it, it.fall); }
        else { it.lie += dt; if (it.lie > .9) { const k = 1 - (it.lie - .9) / .5; if (k <= 0) { pools[it.pool].remove(it.slot); it.fall = 0; toStump(it); spawn(it); active.delete(it); G.onTreeDone?.(it); } else place(it, 1.5, 0, k); } }
      } else { it.fall += dt * (it.type === 'rock' ? 11 : 3); if (it.fall >= 1) { it.fall = 0; hide(it); active.delete(it); } else place(it, 0, it.type === 'rock' ? it.fall * .5 : 0, 1 - it.fall); }
    } else if (it.shake > 0) { it.shake -= dt; it.fx ??= 1; it.fz ??= 0; place(it, Math.max(0, it.shake) * (it.type === 'rock' ? .1 / it.s : .18) * Math.sin(it.shake * 60)); } else { place(it); active.delete(it); }
  }
  cullItems();
  if ((lodT -= dt) <= 0) { lodT = .4; const R = G.low ? 62 : 115; for (const t of tiles) t.visible = Math.hypot(t.userData.c[0] - cam.x, t.userData.c[1] - cam.z) < (t.userData.decor ? R * .62 : R); }
}
/** só na tela de abertura: deita o mato em volta da cena, sem mexer no terreno nem no salvamento */
export function trimView(f) { for (let c = 0; c < slotOf.length; c++) if (slotOf[c] >= 0 && veg[c] && (!f || f(cellX(c), cellZ(c)))) setWeed(c, f ? 0 : veg[c]); }
