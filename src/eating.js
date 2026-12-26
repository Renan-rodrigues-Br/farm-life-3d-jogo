// EatingSystem: o fazendeiro vai até a cadeira, senta e come garfada a garfada. Fora de casa, come em pé com a comida na mão.
import * as THREE from 'three';
import { G, emit, on, clamp, angDiff } from './core.js';
import { takeFood, ITEMS } from './inventory.js';
import { def } from './construction.js';
import { vit, FOODS, at } from './survival.js';
import { model, foodModel } from './assets.js';
import { input } from './input.js';
import { sfx } from './audio.js';

const COLOR = { bife: '#7a3a22', linguica_frita: '#8a2f1f', ovo_cozido: '#fdfdf8', coalhada: '#fffdf6', semente_torrada: '#6a5238', pao: '#d98f42', laranja: '#ff8f1f', goiaba: '#a9c94a', banana: '#ffe58a', banana_frita: '#d98a2a', bolo_banana: '#c98a3c', manga: '#f2a51e', milho_cozido: '#ffc62e', omelete: '#ffcf4a', pamonha: '#e6d58a', bolo: '#e8a92c', cafe: '#3d2413', leite: '#fdfaf2', queijo: '#ffd65a', cenoura: '#ff8a2a', tomate: '#e2382a', salada: '#6fb53a', sopa: '#f2932b', suco: '#ff9d2e', vitamina: '#ffd98a', salada_frutas: '#f2b41e', goiabada: '#b0263a', doce_leite: '#b06a2c', prato_feito: '#fffdf5', frango_assado: '#c9772c', churrasco: '#7a3320', galinhada: '#f2b93a', feijoada: '#4a2418', hamburguer: '#d98f42', pizza: '#ffd65a' };
const CUP = { cafe: 1, leite: 1, suco: 1, vitamina: 1 }, FORK = { bife: 1, linguica_frita: 1, ovo_cozido: 1, coalhada: 1, salada: 1, sopa: 1, salada_frutas: 1, goiabada: 1, banana_frita: 1, bolo_banana: 1, doce_leite: 1, prato_feito: 1, frango_assado: 1, churrasco: 1, galinhada: 1, feijoada: 1, omelete: 1, pamonha: 1, bolo: 1 }, TABLE = [1.95, -.4], SEAT = [1.95, -1.13], TOP = .795, N = 3, BITE = .95;
const mat = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: .6, ...o }), clip = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); let scene;
export const initEating = s => { scene = s; on('unbuild', b => { if (G.eating?.b === b) stop(); }); };
// o que vai na mão: garfo com um pedaço, xícara ou o próprio alimento
export function prop(k) {
  const g = new THREE.Group(); let bite = null;
  if (CUP[k]) { const w = mat('#f6f0e2', { roughness: .35 }), m = new THREE.Mesh(new THREE.CylinderGeometry(.062, .05, .11, 18), w), d = new THREE.Mesh(new THREE.CylinderGeometry(.054, .054, .004, 18), mat(COLOR[k])), h = new THREE.Mesh(new THREE.TorusGeometry(.03, .009, 8, 16), w); m.position.set(.075, 0, .03); d.position.set(.075, .054, .03); h.position.set(.005, 0, .03); g.add(m, d, h); g.userData.up = 1; }
  else if (FORK[k]) {
    const m = mat('#dfe5e8', { metalness: .55, roughness: .3 }), h = new THREE.Mesh(new THREE.CylinderGeometry(.007, .01, .17, 8).rotateX(Math.PI / 2), m); h.position.z = .05; g.add(h); const p = new THREE.Mesh(new THREE.BoxGeometry(.034, .006, .03), m); p.position.z = .145; g.add(p);
    for (let i = -1; i < 2; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(.006, .006, .05), m); t.position.set(i * .013, 0, .18); g.add(t); } bite = new THREE.Mesh(new THREE.BoxGeometry(.06, .045, .055), mat(COLOR[k])); bite.position.set(0, .012, .19);
  } else { bite = new THREE.Mesh(new THREE.SphereGeometry(.062, 14, 10), mat(COLOR[k])); bite.scale.set(1, .85, k === 'pao' || k === 'milho_cozido' ? 1.6 : 1.1); bite.position.set(0, 0, .055); }
  if (bite) { g.add(bite); g.userData.bite = bite; } g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
function serve(e) { // prato na mesa; a comida some do lado de quem come
  const g = new THREE.Group(), [x, z] = at(e.b, SEAT[0], -.69); g.position.set(x, e.b.y + .48 + TOP, z); g.rotation.y = e.b.ry; const p = new THREE.Mesh(new THREE.CylinderGeometry(.205, .145, .02, 26), mat('#f6f0e2', { roughness: .35 })); p.position.y = .01; p.receiveShadow = true; g.add(p);
  if (!CUP[e.k]) { const f = foodModel(e.k); f.scale.setScalar(.6); f.position.y = .004; f.traverse(o => { if (o.isMesh) { const m = o.material.clone(); m.onBeforeCompile = o.material.onBeforeCompile; m.clippingPlanes = [clip]; m.side = THREE.DoubleSide; o.material = m; o.castShadow = true; } }); g.add(f); } scene.add(g); e.plate = g; cutFood(e, 0);
}
function cutFood(e, f) { const c = Math.cos(e.b.ry), s = Math.sin(e.b.ry), [x, z] = at(e.b, SEAT[0], -.69 - .22 + .44 * f); clip.normal.set(s, 0, c); clip.constant = -(x * s + z * c); }
function local(b) { const dx = G.px - b.x, dz = G.pz - b.z, c = Math.cos(b.ry), s = Math.sin(b.ry); return [dx * c - dz * s, dx * s + dz * c]; }
function gain(e, n) { const f = FOODS[e.k]; for (const q in f) vit[q] = clamp(vit[q] + f[q] * n / N, 0, 100); e.left -= n; emit('vit'); }
export function eat(k) {
  if (!FOODS[k] || G.cooking) { if (G.cooking) emit('toast', { t: 'Espere a comida ficar pronta.', kind: 'warn' }); return sfx('error'); }
  const old = G.eating; if (old) { if (old.left) gain(old, old.left); if (old.plate) scene.remove(old.plate); } if (!takeFood(k, 1)) return sfx('error');
  const P = G.player, b = G.inside && def(G.inside).room ? G.inside : null, e = { k, b, t: 0, left: N, n: 0 }; emit('eat', k);
  if (G.vehicle.driving || G.mount) { gain(e, N); return sfx('eat'); }
  if (b && old?.seated) Object.assign(e, { seated: 1, path: [], side: old.side, seat: old.seat });
  else if (b) { // contorna a mesa até o lado da cadeira
    const [x, z] = local(b), sx = x < TABLE[0] ? 1.12 : 2.8, pts = [[x, z]]; if (z > -.95) { if (z > .05 && Math.abs(x - TABLE[0]) < .7) pts.push([sx, Math.max(z, .75)]); else pts.push([sx, z]); } pts.push([sx, SEAT[1]], SEAT);
    let L = 0; e.path = pts.map((p, i) => { if (i) L += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return [...at(b, ...p), L]; }); e.len = L; e.v = Math.max(2.7, L / 1.3); e.d = 0; e.side = at(b, sx, SEAT[1]); e.seat = at(b, ...SEAT);
  }
  if (b && def(b).rooms && G.room !== 'cozinha') { G.py = b.y + .47; e.path = [[...at(b, 1.12, -1.6), 0], [...at(b, 1.12, SEAT[1]), .5], [...at(b, ...SEAT), 1.3]]; e.len = 1.3; e.v = 2.7; e.side = at(b, 1.12, SEAT[1]); }
  G.eating = e; P.person.setTool(null); if (e.b && e.seated) serve(e); P.person.hold(prop(k)); if (e.b && !e.seated) P.person.hold(null);
}
function stop() { const e = G.eating; if (!e) return; if (e.left) gain(e, e.left); if (e.plate) { scene.remove(e.plate); e.plate = null; } G.eating = null; G.player.person.hold(null); if (e.b) G.warp(e.side[0], e.side[1], e.b.y + .47); G.reTool(); }
G.stopEating = stop;
/** Posição e pose do jogador enquanto come; devolve true quando está na cadeira ou a caminho dela. */
export function updateEating(dt) {
  const e = G.eating; if (!e) return false; const P = G.player, H = P.person; e.t += dt;
  if (e.b) {
    const y = e.b.y + .47, face = e.b.ry; let kind = 'eat';
    if (e.path?.length && e.d < e.len) { e.d = Math.min(e.len, e.d + e.v * dt); const i = Math.max(1, e.path.findIndex(p => p[2] >= e.d - 1e-6)), a = e.path[i - 1], c = e.path[i], f = clamp((e.d - a[2]) / Math.max(.001, c[2] - a[2]), 0, 1); G.px = a[0] + (c[0] - a[0]) * f; G.pz = a[1] + (c[1] - a[1]) * f; const last = i === e.path.length - 1; P.ry += angDiff(P.ry, last ? face : Math.atan2(c[0] - a[0], c[1] - a[1])) * (1 - Math.exp(-14 * dt)); kind = 'walk'; e.t = 0; if (e.d >= e.len) { e.seated = 1; serve(e); H.hold(prop(e.k)); sfx('tick'); } }
    else { [G.px, G.pz] = e.seat; P.ry += angDiff(P.ry, face) * (1 - Math.exp(-14 * dt)); }
    G.py = y; H.obj.position.set(G.px, G.py, G.pz); H.obj.rotation.y = P.ry; if (kind === 'walk') { H.pose('walk', dt, 3); return true; }
  }
  const t0 = e.b ? .4 : .12, q = (e.t - t0) / BITE, n = Math.floor(q), u = q - n, sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const lift = q < 0 || n >= N ? 0 : sm((u - .2) / .3) * (1 - sm((u - .68) / .3)), bite = H.held?.userData.bite;
  if (q >= 0 && n < N && u > .55 && e.n <= n) { e.n = n + 1; gain(e, 1); sfx('eat'); }
  if (bite) { if (FORK[e.k]) bite.visible = q >= 0 && u > .14 && e.n <= n && n < N; else { const w = 1 - .27 * e.n; bite.scale.x = w; bite.scale.y = .85 * w; bite.visible = e.n < N; } }
  if (e.plate) cutFood(e, e.n / N * .96);
  const chew = e.n > 0 && (u > .55 || u < .25) ? Math.sin(e.t * 19) : 0, end = t0 + N * BITE + .3; e.f = clamp((e.t - t0) / (N * BITE), 0, 1);
  if (e.b) H.pose('eat', dt, 0, 0, null, { lift, chew, seat: 1, cup: !!CUP[e.k], up: 0 }); else e.pose = { lift, chew, seat: 0, cup: !!CUP[e.k] };
  if (e.t > end || (e.b && e.n >= 1 && Math.hypot(input.x, input.z) > .4)) { stop(); return !!e.b; }
  return !!e.b;
}
