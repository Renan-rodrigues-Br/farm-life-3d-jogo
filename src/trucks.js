// TruckCargoSystem: caminhões dirigíveis com carroceria, combustível, desgaste e carga visível.
import * as THREE from 'three';
import { G, EDGE, emit, on, clamp, damp, angDiff, LOTS, CITY, ownedAt, money } from './core.js';
import { model } from './assets.js';
import { RAPIER, world, onStep } from './physics.js';
import { drivePhysics, PROFILE, D as DR } from './drive.js';
import { height, paint } from './terrain.js';
import { player, warp, setSolid } from './player.js';
import { cargoView, volsOf, kg, backAll, VOL } from './cargo.js';
import * as FX from './effects.js';
import { sfx } from './audio.js';
/* cols × rows × lay: lugares na carroceria; medidas em metros, no espaço do modelo */
export const TRUCKS = {
  k: { name: 'Carro', model: 'carro_b', price: 2600, level: 2, cols: 2, rows: 1, lay: 1, bz: -1.45, by: .62, W: 1.7, front: 1.95, back: -1.95, r: .33, seat: [-.36, -.42, -.05], eye: [-.36, 1.16, .02], v: 18, tank: 35, desc: 'Leve e rápido, com um porta-malas pequeno' },
  c: { name: 'Caminhonete', model: 'cam_c', price: 4200, level: 2, cols: 3, rows: 3, lay: 1, bz: -1.22, by: .945, W: 1.74, front: 2.4, back: -2.2, r: .4, seat: [-.38, -.3, .2], eye: [-.38, 1.42, .3], v: 17, tank: 50, desc: 'Direção leve e caçamba para entregas rápidas' },
  s: { name: 'Sedã clássico', model: 'carro_s', price: 9800, level: 3, cols: 2, rows: 2, lay: 1, bz: -1.75, by: .5, W: 1.92, front: 2.36, back: -2.84, r: .335, seat: [-.4, -.5, -.1], eye: [-.4, 1.14, .02], v: 20, tank: 60, shut: 1, desc: 'Carro antigo de quatro portas, o mais rápido da estrada' },
  h: { name: 'Picape pesada', model: 'cam_h', price: 14500, level: 3, cols: 3, rows: 3, lay: 2, bz: -1.95, by: 1.09, W: 2.02, front: 2.62, back: -2.98, r: .47, seat: [-.45, .1, .1], eye: [-.45, 1.8, .2], v: 16.5, tank: 90, shut: 1, desc: 'Alta e forte: anda bem na terra e na grama, até carregada' },
  p: { name: 'Caminhão pequeno', model: 'cam_p', price: 6500, level: 3, cols: 3, rows: 4, lay: 2, bz: -1.11, by: .88, W: 1.95, front: 2.36, back: -2.24, r: .38, seat: [-.42, .28, .55], v: 12, tank: 45, desc: 'Carroceria aberta para entregas pequenas' },
  m: { name: 'Caminhão médio', model: 'cam_m', price: 15000, level: 4, cols: 4, rows: 7, lay: 2, bz: -.9, by: 1.06, W: 2.36, front: 2.8, back: -2.76, r: .46, seat: [-.5, .5, 1.62], v: 11, tank: 70, desc: 'Carroceria maior, bom para o mercado da cidade' },
  g: { name: 'Caminhão grande', model: 'cam_g', price: 34000, level: 5, cols: 4, rows: 10, lay: 3, bz: -1.07, by: 1.18, W: 2.44, front: 3.6, back: -3.66, r: .5, seat: [-.52, .58, 2.4], v: 10, tank: 110, desc: 'Leva grandes produções e contratos' } };
for (const k in TRUCKS) { const T = TRUCKS[k]; T.slots = T.cols * T.rows * T.lay; T.cap = T.slots * VOL; }
export const trucks = G.trucks = []; export const cur = () => trucks.find(t => t.driving) || null; let scene, palMesh = null;
const slotsOf = T => { const L = []; for (let y = 0; y < T.lay; y++) for (let r = T.rows - 1; r >= 0; r--) for (let c = 0; c < T.cols; c++) L.push([(c - (T.cols - 1) / 2) * .54, T.by + .01 + y * .3, T.bz + (r - (T.rows - 1) / 2) * .46]); return L; };
export const initTrucks = s => { scene = s; onStep(step); };
/** ponto do mundo a partir do espaço do caminhão */
export const spot = (t, x, z) => { const s = Math.sin(t.ry), c = Math.cos(t.ry); return [t.x + x * c + z * s, t.z - x * s + z * c]; };
export const local = (t, x, z) => { const s = Math.sin(t.ry), c = Math.cos(t.ry), dx = x - t.x, dz = z - t.z; return [dx * c - dz * s, dx * s + dz * c]; };
/** distância de um ponto até a lataria */
export const gap = (t, x, z) => { const [u, v] = local(t, x, z), T = t.T; return Math.hypot(Math.max(0, Math.abs(u) - T.W / 2), Math.max(0, v - T.front, T.back - v)); };
export function addTruck(o) {
  const T = TRUCKS[o.t], t = { fuel: T.tank, wear: 0, crew: 3, order: {}, load: {}, ...o, T, speed: 0, steer: 0, owned: true, cam: o.t === 'g' ? 4 : o.t === 'm' ? 2.4 : T.shut ? 2 : 1.2 }; t.o = model(T.model); t.w = []; t.o.traverse(n => { if (/^roda/.test(n.name)) t.w.push(n); if (n.isMesh) n.castShadow = true; }); t.w.forEach(n => { n.rotation.order = 'YXZ'; }); t.o.rotation.order = 'YXZ'; scene.add(t.o); t.b = t.o.getObjectByName('corpo') || t.o; t.v = cargoView(t.b, slotsOf(T)); t.eye = T.eye || [T.seat[0], T.seat[1] + 1.68, T.seat[2] + .12]; t.spin = 0;
  t.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()); world.createCollider(RAPIER.ColliderDesc.cuboid(T.W / 2 - .02, .95, (T.front - T.back) / 2 - .05).setTranslation(0, 1.25, (T.front + T.back) / 2), t.body); t.box = new RAPIER.Cuboid(T.W / 2 - .12, .35, (T.front - T.back) / 2 - .16);
  t.pos = () => ({ x: t.x, y: t.y, z: t.z }); trucks.push(t); place(t, t.x, t.z, t.ry); refresh(t); return t;
}
/** redesenha a carga; com paletes, os volumes ficam sobre eles */
export function refresh(t) { if (t.b !== t.o) { t.low = -(PROFILE[t.t].sh || 0) * Math.min(1, kg(t.load) / t.T.cap); } const n = volsOf(t.load), P = t.T.cols % 2 ? 0 : Math.min(t.pal || 0, Math.ceil(n / 8)); t.v.set(t.load, P ? .13 : 0); t.pm ||= []; while (t.pm.length < P) { const i = t.pm.length, o = model('volumes', 'palete'); o.position.set((i % 2 - .5) * 1.08, t.T.by, t.T.bz + ((t.T.rows - 2) / 2 - (i >> 1) * 2) * .46); o.scale.z = .88; t.b.add(o); t.pm.push(o); } t.pm.forEach((o, i) => { o.visible = i < P; }); }
export function place(t, x, z, ry) { t.x = x; t.z = z; t.ry = ry; t.y = height(x, z); t.speed = 0; t.pit = t.rol = 0; ground(t, 1); pose(t); t.body.setTranslation({ x, y: t.y, z }, true); t.body.setRotation(t.o.quaternion, true); }
function ground(t, k) { const [a, b] = spot(t, 0, t.T.front - .7), [c, d] = spot(t, 0, t.T.back + .7), [e, f] = spot(t, .8, 0), [g, h] = spot(t, -.8, 0), F = height(a, b), B = height(c, d); t.y += ((F + B) / 2 - t.y) * k; t.pit = (t.pit || 0) + (Math.atan2(F - B, t.T.front - t.T.back - 1.4) - (t.pit || 0)) * k; t.rol = (t.rol || 0) + (clamp(Math.atan2(height(e, f) - height(g, h), 1.6), -.2, .2) - (t.rol || 0)) * k; }
const v0 = new THREE.Vector3(); function pose(t) { t.o.position.set(t.x, t.y, t.z); t.o.rotation.set(-t.pit, t.ry, t.rol); const U = t.driving && t.sus; if (t.b !== t.o) { t.b.position.y = U ? U.h : t.low || 0; t.b.rotation.set(U ? U.p : 0, 0, U ? U.r : 0); } t.o.updateMatrixWorld(); for (const n of t.w) { n.y0 ??= n.position.y; if (U) { v0.set(n.position.x, 0, n.position.z).applyMatrix4(t.o.matrixWorld); n.position.y = n.y0 + (n.lift = (n.lift || 0) * .7 + clamp(height(v0.x, v0.z) - v0.y, -.08, .12) * .3); } else n.position.y = n.y0; n.rotation.x = t.spin; n.rotation.y = /^roda[01]$/.test(n.name) ? t.steer : 0; } }
const other = t => c => c.parent()?.handle !== t.body.handle && c !== G.ground;
const hits = (t, x, z, ry) => { const m = (t.T.front + t.T.back) / 2, s = Math.sin(ry), c = Math.cos(ry); return !!world.intersectionWithShape({ x: x + m * s, y: t.y + 1.25, z: z + m * c }, { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }, t.box, undefined, undefined, undefined, t.body, other(t)); };
const wet = (x, z) => Math.abs(x) > EDGE || Math.abs(z) > EDGE || height(x, z) < -1;
export const dead = t => t.fuel <= 0 || t.wear >= 1;
/** direção do jogador: a mesma ideia do trator, mais pesada */
function step(dt) {
  const t = cur(); if (!t) return; const full = kg(t.load) / t.T.cap, { yaw: turn } = drivePhysics(t, PROFILE[t.t], dt, { top: dead(t) ? 2 : t.T.v, load: full, pit: t.pit, x: t.x, z: t.z });
  const sp = Math.abs(t.speed); if (sp < .02) { if (DR.thr < .03) t.speed = 0; ground(t, 1 - Math.exp(-12 * dt)); sync(t); return; } let ry = t.ry + turn * dt; const stuck = hits(t, t.x, t.z, t.ry); if (!stuck && hits(t, t.x, t.z, ry)) ry = t.ry;
  const dir = Math.sign(t.speed); let ok = false; for (const o of [0, .3, -.3, .62, -.62, 1, -1, 1.35, -1.35]) { const a = ry + o * (t.side || 1), k = Math.cos(o) * t.speed * dt, x = t.x + Math.sin(a) * k, z = t.z + Math.cos(a) * k; if (wet(x, z) && !wet(t.x, t.z)) continue; if (stuck || !hits(t, x + Math.sin(a) * dir * .06, z + Math.cos(a) * dir * .06, ry)) { t.x = x; t.z = z; ok = true; if (o && !stuck) { t.side = Math.sign(o) * (t.side || 1); const r2 = ry + o * t.side * Math.min(1, dt * 1.4) * .5 * dir; if (!hits(t, x, z, r2)) ry = r2; t.speed *= 1 - Math.abs(o) * .9 * dt; } break; } }
  if (!ok) { if (sp > 3 && !(t.bump > 0)) { sfx('thud', .5); t.bump = .6; } t.speed *= Math.max(0, 1 - 12 * dt); if (t.sus && sp > 1.5) t.sus.pv += sp * .05; } t.bump = (t.bump || 0) - dt; t.ry = Math.atan2(Math.sin(ry), Math.cos(ry)); ground(t, 1 - Math.exp(-12 * dt)); sync(t);
}
export function sync(t) { pose(t); t.body.setNextKinematicTranslation({ x: t.x, y: t.y, z: t.z }); t.body.setNextKinematicRotation(t.o.quaternion); }
let tr = null;
export function board(t) { if (G.mount || t.hired) return; if (!tr) tr = G.vehicle; t.driving = true; t.go = false; t.impl = tr.impl; G.vehicle = t; setSolid(false); player.person.setTool(null); t.b.add(player.person.obj); t.sus = null; player.person.obj.position.set(...t.T.seat); player.person.obj.rotation.y = 0; sfx('engine'); emit('drive', true); document.exitPointerLock?.(); }
export function leave() {
  const t = cur(); if (!t) return; t.driving = false; t.speed = 0; pose(t); G.vehicle = tr; scene.add(player.person.obj); let best = null; for (const [a, b] of [[t.T.W / 2 + .75, t.T.seat[2]], [-t.T.W / 2 - .75, t.T.seat[2]], [0, t.T.back - 1], [0, t.T.front + 1]]) { const [x, z] = spot(t, a, b), hit = world.intersectionWithShape({ x, y: height(x, z) + 1.1, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(.4, .3), undefined, undefined, undefined, undefined, c => c !== G.ground); if (!hit) { best = [x, z]; break; } best ||= [x, z]; }
  setSolid(true); warp(...best); player.ry = t.ry; emit('tool'); G.reTool(); emit('drive', false); emit('save');
}
/** estacionado dentro de um terreno seu */
export const atFarm = t => { const l = ownedAt(t.x, t.z, .5); return !!l && !l.far; };
export const atDock = t => t.x > CITY.x0 + 2 && t.x < CITY.x1 && t.z > 13 && t.z < 31;
export const FUEL = 3; export const pumps = [[6, 46.5], [149.5, 31.5]];
export function refuelTruck(t) { const n = Math.ceil(t.T.tank - t.fuel), c = Math.min(n * FUEL, Math.floor(G.eco.money / FUEL) * FUEL); if (n < 1) return; if (c < FUEL) return G.eco.spend(FUEL); G.eco.spend(c); t.fuel = Math.min(t.T.tank, t.fuel + c / FUEL); sfx('water'); emit('toast', { t: `Abastecido: ${Math.round(c / FUEL)} L por ${money(c)}` }); emit('save'); }
/** lugar livre perto da porteira para entregar ou rebocar um caminhão */
export function bay(t) { const L = LOTS.filter(l => l.owned && !l.far), T = TRUCKS[t]; for (const l of L) for (let i = 0; i < 24; i++) { const x = l.gateX + [6.5, -6.5, 10.5, -10.5, 14.5, -14.5][i % 6], z = l.south ? l.z0 + 7 + (i / 6 | 0) * 6 : l.z1 - 7 - (i / 6 | 0) * 6, ry = l.south ? Math.PI : 0; if (trucks.some(o => Math.hypot(o.x - x, o.z - z) < 7)) continue; const h = world.intersectionWithShape({ x, y: height(x, z) + 1.2, z }, { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }, new RAPIER.Cuboid(T.W / 2 + .3, .5, (T.front - T.back) / 2 + .3), undefined, undefined, undefined, undefined, c => c !== G.ground); if (!h) return [x, z, ry]; } const l = L[0]; return [l.gateX, l.south ? l.z0 + 6 : l.z1 - 6, l.south ? Math.PI : 0]; }
export const TOW = 60; export function tow(t) { if (t.driving || t.hired || !G.eco.spend(TOW)) return; place(t, ...bay(t.t)); emit('toast', { t: `${t.T.name} de volta à porteira` }); emit('save'); }
let acc = 0;
/** combustível, pneus e poeira; vale para você e para o motorista contratado */
export function running(t, dt) { const sp = Math.abs(t.speed), full = kg(t.load) / t.T.cap; t.spin += t.speed / t.T.r * dt; if (!t.driving || DR.on) t.fuel = Math.max(0, t.fuel - dt * (.008 + sp * .0045 * (1 + .5 * full) * (t.t === 'g' ? 1.5 : t.t === 'm' ? 1.2 : 1))); const a = t.wear; if (sp > .5) t.wear = Math.min(1, t.wear + dt / 4200); if (a < .8 && t.wear >= .8) emit('toast', { t: `${t.T.name} precisa de revisão. Veja a Oficina, em Minha gente.`, kind: 'warn' }); if (a < 1 && t.wear >= 1) { sfx('thud'); emit('toast', { t: `${t.T.name} quebrou: anda bem devagar até o conserto na Oficina.`, kind: 'warn' }); } if ((acc += dt) > .1) { acc = 0; if (sp > 2 && Math.hypot(t.x - G.px, t.z - G.pz) < 60) { const [x, z] = spot(t, 0, t.T.back + .6); FX.dust(x, t.y + .15, z, 1); if (ownedAt(x, z)) for (const s of [-1, 1]) { const [u, v] = spot(t, s * .85, t.T.back + 1); paint(u, v, .42, 3, 130, 12); } } } }
export function updateTrucks(dt) {
  for (const t of trucks) { t.o.visible = Math.hypot(t.x - G.fx, t.z - G.fz) < (G.low ? 85 : 140); if (!t.driving) { if (!t.hired) { t.steer = damp(t.steer, 0, 3, dt); if (t.o.visible) pose(t); } continue; }
    running(t, dt); G.px = t.x; G.py = t.y; G.pz = t.z; player.person.pose('sit', dt, 0, t.steer); t.rpm = DR.rpm; }
}
export function wreck(t) { backAll(t.load); }
export const saveTrucks = extra => trucks.map(t => ({ t: t.t, x: t.x, z: t.z, ry: t.ry, fuel: t.fuel, wear: t.wear, load: extra(t), order: { ...t.order }, crew: t.crew, pal: t.pal, by: t.by, un: t.un && { ...t.un, on: false } }));
on('drive', d => { if (!d) emit('inv'); });
