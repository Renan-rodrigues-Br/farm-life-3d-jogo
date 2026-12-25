// VehicleSystem: trator com suspensão por raio (Rapier), combustível, implementos acopláveis e marcas de pneu.
import * as THREE from 'three';
import { G, emit, on, clamp, damp, angDiff, HALF, money } from './core.js';
import { model, implModel, tintTractor } from './assets.js';
import { RAPIER, world, onStep } from './physics.js';
import { input } from './input.js';
import { height, paint } from './terrain.js';
import { IMPLEMENTS, workImplement, hint } from './landcleaning.js';
import { player, warp, setSolid } from './player.js';
import * as FX from './effects.js';
import { sfx } from './audio.js';
export const V = { owned: false, driving: false, fuel: 40, tank: 40, attached: null, down: false, impl: {}, speed: 0, ry: Math.PI, rpm: 0, body: null, price: 900 }; G.vehicle = V;
export const SPAWN = { x: 29.5, z: 45.5, ry: Math.PI }; const RAD = [.68, .68, .4, .4], NM = ['rodaTE', 'rodaTD', 'rodaDE', 'rodaDD'], POS = [[.63, .68, -.73], [-.63, .68, -.73], [.54, .41, 1.03], [-.54, .41, 1.03]], REST = .22;
let ctl, obj, nodes = {}, scene, steer = 0, vis = new THREE.Vector3(), vq = new THREE.Quaternion(), spin = [0, 0, 0, 0], acc = 0; const q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3();
export function initVehicle(sc) {
  scene = sc; obj = model('trator'); scene.add(obj); obj.traverse(o => { nodes[o.name] ||= o; });
  V.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setLinearDamping(.15).setAngularDamping(1.6).setCanSleep(false)); world.createCollider(RAPIER.ColliderDesc.cuboid(.5, .4, 1.25).setTranslation(0, 1.0, 0).setMass(150).setFriction(.3), V.body); world.createCollider(RAPIER.ColliderDesc.cuboid(.35, .1, .8).setTranslation(0, .55, .1).setMass(750).setFriction(.2), V.body);
  ctl = world.createVehicleController(V.body); POS.forEach(([x, y, z], i) => { ctl.addWheel({ x, y: y + REST, z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, REST, RAD[i]); ctl.setWheelSuspensionStiffness(i, 34); ctl.setWheelSuspensionCompression(i, 3.2); ctl.setWheelSuspensionRelaxation(i, 4.2); ctl.setWheelMaxSuspensionTravel(i, .2); ctl.setWheelMaxSuspensionForce(i, 30000); ctl.setWheelFrictionSlip(i, 2.1); ctl.setWheelSideFrictionStiffness(i, .9); });
  setPose(SPAWN.x, SPAWN.z, SPAWN.ry); onStep(step);
}
export function setPose(x, z, ry, fy = height(x, z)) { V.body.setTranslation({ x, y: fy + .12, z }, true); V.body.setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }, true); V.body.setLinvel({ x: 0, y: 0, z: 0 }, true); V.body.setAngvel({ x: 0, y: 0, z: 0 }, true); vis.set(x, fy, z); vq.setFromAxisAngle(v3.set(0, 1, 0), ry); V.ry = ry; }
let sleepT = 0;
function step(dt) {
  const D = V.driving && G.mode === 'play', b = V.body, r = b.rotation(), lv = b.linvel(); q.set(r.x, r.y, r.z, r.w); const f = v3.set(0, 0, 1).applyQuaternion(q); V.speed = lv.x * f.x + lv.y * f.y + lv.z * f.z;
  const thr = D ? -input.z : 0, st = D ? input.x : 0; const slow = V.down && V.attached ? IMPLEMENTS[V.attached].drag * (V.mk2 ? 7 : 5) : V.mk2 ? 13 : 9.2, max = (V.fuel <= 0 ? 1.6 : slow) * (thr < 0 ? .5 : 1) * (input.run || !V.down ? 1 : 1);
  steer = damp(steer, -st * lerpS(Math.abs(V.speed)), 7, dt); let F = 0, br = 0; const want = thr * max; if (Math.abs(thr) > .05) { F = clamp((want - V.speed) * 900, -3400, 3400); if (thr * V.speed < -.5) br = 22; } else br = Math.abs(V.speed) < .4 ? 40 : 9; if (D && input.jump) { br = 60; F = 0; } if (!D) br = 60;
  for (let i = 0; i < 4; i++) { ctl.setWheelEngineForce(i, i < 2 ? F : F * .25); ctl.setWheelBrake(i, br); ctl.setWheelSteering(i, i > 1 ? steer : 0); }
  ctl.updateVehicle(dt, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, c => c.parent()?.handle !== b.handle);
  if (!D && Math.abs(V.speed) < .25) { const a = b.angvel(); b.setLinvel({ x: lv.x * .8, y: lv.y, z: lv.z * .8 }, true); b.setAngvel({ x: a.x * .9, y: a.y * .8, z: a.z * .9 }, true); }
  const up = v3.set(0, 1, 0).applyQuaternion(q).y, p = b.translation(); if (up < .35 || p.y < height(p.x, p.z) - 1.5) { sleepT += dt; if (sleepT > 1.2) { sleepT = 0; setPose(p.x, p.z, yawOf()); if (D) emit('toast', { t: 'Trator desvirado' }); } } else sleepT = 0;
  if (Math.abs(p.x) > 113 || Math.abs(p.z) > 113 || height(p.x, p.z) < -1.2) { b.setLinvel({ x: -Math.sign(p.x) * 2, y: 0, z: height(p.x, p.z) < -1.2 ? 3 : -Math.sign(p.z) * 2 }, true); }
}
const lerpS = s => .62 - Math.min(s, 9) * .036; const yawOf = () => { const f = v3.set(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z); };
export function enter() { if (G.mount) return; V.driving = true; V.lastUse = 0; setSolid(false); player.person.setTool(null); obj.add(player.person.obj); player.person.obj.position.set(0, .4, -.62); player.person.obj.rotation.y = 0; sfx('engine'); emit('drive', true); document.exitPointerLock?.(); }
export function exit() {
  V.driving = false; scene.add(player.person.obj); const y = V.ry; let best = null; for (const [a, b] of [[1.7, 0], [-1.7, 0], [0, -3.4]]) { const x = vis.x + Math.cos(y) * a + Math.sin(y) * b, z = vis.z - Math.sin(y) * a + Math.cos(y) * b; const hitB = world.intersectionWithShape({ x, y: vis.y + 1.15, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(.4, .3), undefined, undefined, undefined, V.body); if (!hitB) { best = [x, z]; break; } best ||= [x, z]; }
  setSolid(true); warp(...best, Math.max(vis.y, height(...best))); player.ry = y; emit('tool'); G.reTool(); emit('drive', false);
}
export function buyImplement(k, at) { const n = Object.keys(V.impl).length; V.impl[k] = at || { x: 34.5, z: 42 + (n - 1) * 4, ry: Math.PI / 2 }; mountImpl(k); }
export function mountImpl(k) { const o = implModel(k); o.traverse(m => { m.castShadow = true; }); V.impl[k].o?.parent?.remove(V.impl[k].o); V.impl[k].o = o; if (V.attached === k) { obj.add(o); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); } else drop(k); }
function drop(k) { const I = V.impl[k], z0 = IMPLEMENTS[k].z; scene.add(I.o); I.o.rotation.set(0, I.ry, 0); I.o.position.set(I.x - Math.sin(I.ry) * z0, I.y ?? height(I.x, I.z) - .08, I.z - Math.cos(I.ry) * z0); }
export function toggleAttach() {
  if (!V.driving) return; if (V.attached) { const k = V.attached, z = IMPLEMENTS[k].z; Object.assign(V.impl[k], { x: vis.x + Math.sin(V.ry) * z, z: vis.z + Math.cos(V.ry) * z, ry: V.ry }); V.attached = null; V.down = false; const B = G.inside?.type === 'celeiro' ? G.inside : null; V.impl[k].y = B ? B.y + .34 : undefined; V.impl[k].barn = B?.id; drop(k); sfx('place'); emit('toast', { t: 'Desacoplou: ' + IMPLEMENTS[k].name }); emit('impl'); return; }
  const k = nearImpl(); if (!k) return emit('toast', { t: 'Aproxime o trator de um implemento (até 5 m)', kind: 'warn' }); V.impl[k].barn = V.impl[k].y = undefined; V.attached = k; mountImpl(k); V.down = false; sfx('hammer'); emit('attach', k); emit('toast', { t: 'Acoplou: ' + IMPLEMENTS[k].name }); emit('impl');
}
// garagem: vagas dos implementos no fundo do celeiro (coordenadas do prédio: x, z, giro)
const SLOT = [[-2.75, -2.75, 0], [0, -2.75, 0], [2.75, -2.75, 0], [3.35, 1.6, Math.PI / 2], [-2.75, -2.85, 0, 1.25], [0, -2.85, 0, 1.25], [2.75, -2.85, 0, 1.25], [-3.35, 2.6, Math.PI / 2]];
export const stored = k => !!V.impl[k]?.barn;
export function storeImpl(k, b) { const used = Object.keys(V.impl).filter(q => q !== k && V.impl[q].barn === b.id).map(q => V.impl[q].slot), n = SLOT.findIndex((_, i) => !used.includes(i)); if (n < 0) return false; if (V.attached === k) { V.attached = null; V.down = false; } const [x, z, r, dy = 0] = SLOT[n], c = Math.cos(b.ry), s = Math.sin(b.ry); Object.assign(V.impl[k], { x: b.x + x * c + z * s, z: b.z - x * s + z * c, ry: b.ry + r, y: b.y + .34 + dy, barn: b.id, slot: n }); mountImpl(k); emit('impl'); return true; }
export function storeAll(b) { let n = 0; for (const k in V.impl) if (k !== V.attached && V.impl[k].barn !== b.id && storeImpl(k, b)) n++; return n; }
/** acopla direto da garagem, trocando com o que estiver no trator */
export function takeImpl(k, b) { const old = V.attached; V.impl[k].barn = undefined; V.impl[k].y = undefined; if (old) storeImpl(old, b); V.attached = k; V.down = false; mountImpl(k); sfx('hammer'); emit('attach', k); emit('impl'); }
on('unbuild', b => { for (const k in V.impl) if (V.impl[k].barn === b.id) { V.impl[k].barn = V.impl[k].y = undefined; if (k !== V.attached) mountImpl(k); } });
export const nearImpl = () => { let b = null, d = 5.5; for (const k in V.impl) { if (k === V.attached) continue; const l = Math.hypot(V.impl[k].x - vis.x, V.impl[k].z - vis.z); if (l < d) { d = l; b = k; } } return b; };
export function toggleDown() { if (!V.driving) return; if (!V.attached) return emit('toast', { t: 'Nenhum implemento acoplado', kind: 'warn' }); V.down = !V.down; sfx('place'); emit('impl'); }
export function updateVehicle(dt) {
  const p = V.body.translation(), r = V.body.rotation(), k = 1 - Math.exp(-30 * dt); vis.x += (p.x - vis.x) * k; vis.y += (p.y - vis.y) * k; vis.z += (p.z - vis.z) * k; q.set(r.x, r.y, r.z, r.w); vq.slerp(q, k); obj.position.copy(vis); obj.quaternion.copy(vq); const f = v3.set(0, 0, 1).applyQuaternion(vq); V.ry = Math.atan2(f.x, f.z);
  NM.forEach((n, i) => { const o = nodes[n], L = ctl.wheelSuspensionLength(i) ?? REST; o.position.y = damp(o.position.y, POS[i][1] + REST - Math.min(L, REST + .15), 20, dt); spin[i] += V.speed / RAD[i] * dt; e.set(spin[i], i > 1 ? steer : 0, 0, 'YXZ'); o.quaternion.setFromEuler(e); }); nodes.volante.rotation.z = 0; nodes.volante.rotation.y = steer * 2.2;
  if (V.attached) { const o = V.impl[V.attached].o, front = V.attached === 'carregadeira'; o.position.y = damp(o.position.y, V.down ? -.1 : front ? .55 : .38, 7, dt); }
  const sp = Math.abs(V.speed); V.rpm = damp(V.rpm, V.driving ? .15 + clamp(sp / 9, 0, 1) * .7 + (V.down && sp > .5 ? .25 : 0) + (Math.abs(input.z) > .1 ? .12 : 0) : 0, 5, dt); V.moving = sp > .4;
  if (!V.driving) return; G.px = vis.x; G.py = vis.y; G.pz = vis.z; player.person.pose('sit', dt, 0, steer);
  if (G.mode !== 'play') return; V.fuel = Math.max(0, V.fuel - dt * (.012 + sp * .006) * (V.down && V.attached ? 1.7 : 1)); if (V.fuel <= 0) hint('fuel', 'Sem combustível: o trator anda devagar na reserva. Abasteça no posto do mercado.');
  if ((acc += dt) > .09) { const d = acc; acc = 0; const s = Math.sin(V.ry), c = Math.cos(V.ry); if (sp > .6) { for (const [x, , z] of [POS[0], POS[1]]) { const wx = vis.x + c * x + s * z, wz = vis.z - s * x + c * z; paint(wx, wz, .42, 3, 150, 14); if (sp > 2) FX.dust(wx - s * .5, vis.y + .15, wz - c * .5, 1); } } const ex = vis.x + s * .62, ez = vis.z + c * .62; FX.smoke(ex, vis.y + 2.05, ez, V.rpm); if (V.down && V.attached && (sp > .3 || (V.attached === 'carregadeira' && Math.abs(input.z) > .1))) { V.worked = true; workImplement(V.attached, vis.x, vis.z, V.ry, V.speed, d); } }
}
export const vpos = () => vis;
export function modernize() { V.mk2 = true; V.tank = 80; V.fuel = 80; tintTractor(obj, 205); emit('impl'); }
export const saveVehicle = () => ({ owned: V.owned, mk2: V.mk2, fuel: V.fuel, attached: V.attached, x: vis.x, y: vis.y, z: vis.z, ry: V.ry, impl: Object.fromEntries(Object.entries(V.impl).map(([k, i]) => [k, { x: i.x, z: i.z, ry: i.ry, y: i.y, barn: i.barn, slot: i.slot }])) });
export function loadVehicle(o) { V.owned = o.owned; if (o.mk2) modernize(); V.fuel = o.fuel; V.attached = o.attached; setPose(o.x, o.z, o.ry, o.y); for (const k in o.impl) { V.impl[k] = o.impl[k]; mountImpl(k); } }
