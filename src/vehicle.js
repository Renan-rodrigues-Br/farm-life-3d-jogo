// VehicleSystem: trator de direção leve (acompanha o relevo e desliza nos obstáculos em vez de prender), combustível, implementos acopláveis e marcas de pneu.
import * as THREE from 'three';
import { G, EDGE, emit, on, clamp, damp, angDiff, HALF, money } from './core.js';
import { model, implModel, tintTractor } from './assets.js';
import { RAPIER, world, onStep } from './physics.js';
import { drivePhysics, PROFILE, D as DR } from './drive.js';
import { height, paint } from './terrain.js';
import { IMPLEMENTS, workImplement, hint } from './landcleaning.js';
import { player, warp, setSolid } from './player.js';
import * as FX from './effects.js';
import { sfx } from './audio.js';
export const V = { owned: false, driving: false, fuel: 40, tank: 40, attached: null, down: false, impl: {}, speed: 0, ry: Math.PI, rpm: 0, body: null, price: 900 }; G.vehicle = V;
export const SPAWN = { x: 29.5, z: 45.5, ry: Math.PI }; const RAD = [.68, .68, .4, .4], NM = ['rodaTE', 'rodaTD', 'rodaDE', 'rodaDD'], POS = [[.63, .68, -.73], [-.63, .68, -.73], [.54, .41, 1.03], [-.54, .41, 1.03]], REST = .22;
let obj, nodes = {}, scene, steer = 0, vis = new THREE.Vector3(), vq = new THREE.Quaternion(), spin = [0, 0, 0, 0], acc = 0; const q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3();
export function initVehicle(sc) {
  scene = sc; obj = model('trator'); scene.add(obj); obj.traverse(o => { nodes[o.name] ||= o; });
  V.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()); world.createCollider(RAPIER.ColliderDesc.cuboid(.6, .75, 1.3).setTranslation(0, .95, 0), V.body);
  setPose(SPAWN.x, SPAWN.z, SPAWN.ry); onStep(step);
}
const rot = new THREE.Quaternion(), tmp0 = 0; let box, pit = 0, rol = 0, py = 0;
const NOT_ME = c => c.parent()?.handle !== V.body.handle && c !== G.ground;
export function setPose(x, z, ry, fy) { V.ry = ry; V.speed = 0; const y = fy ?? floorAt(x, z, height(x, z) + 1.2); py = y; pit = rol = 0; vis.set(x, y, z); vq.setFromAxisAngle(v3.set(0, 1, 0), ry); put(x, y, z); V.body.setTranslation({ x, y, z }, true); V.body.setRotation(vq, true); }
function put(x, y, z) { rot.setFromEuler(e.set(-pit, V.ry, rol, 'YXZ')); V.body.setNextKinematicTranslation({ x, y, z }); V.body.setNextKinematicRotation(rot); }
/** altura do chão embaixo de um ponto: terreno, piso do celeiro ou rampa */
function floorAt(x, z, top) { const g = height(x, z), h = world.castRay(new RAPIER.Ray({ x, y: top, z }, { x: 0, y: -1, z: 0 }), 4, true, undefined, undefined, undefined, undefined, c => NOT_ME(c) && c.shapeType() === RAPIER.ShapeType.Cuboid); return h ? Math.max(g, top - (h.timeOfImpact ?? h.toi)) : g; }
/** há algo no caminho? A caixa testada é um pouco menor que o trator, para passar raspando sem travar */
function hits(x, y, z, ry) { box ||= new RAPIER.Cuboid(.5, .32, 1.12); return !!world.intersectionWithShape({ x, y: y + 1.05, z }, { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }, box, undefined, undefined, undefined, V.body, NOT_ME); }
const wet = (x, z) => Math.abs(x) > EDGE || Math.abs(z) > EDGE || height(x, z) < -1;
function step(dt) {
  if (V.lent) return; const p = V.body.translation(); let thr = 0, turn = 0;
  if (V.driving) { const work = V.down && V.attached ? IMPLEMENTS[V.attached].drag * (V.mk2 ? 7 : 5) : V.mk2 ? 13 : 9.5, dead = V.fuel <= 0 || G.wear?.trator >= 1; ({ yaw: turn, thr } = drivePhysics(V, PROFILE.trator, dt, { top: dead ? 1.8 : work, tow: !!V.attached && V.attached !== 'carregadeira', load: 0, pit, x: p.x, z: p.z, floor: py - height(p.x, p.z) > .2, work: V.down && V.attached && V.pto !== false })); }
  else { V.speed += clamp(-V.speed, -7 * dt, 7 * dt); V.steer = damp(V.steer || 0, 0, 3, dt); } steer = V.steer;
  const sp = Math.abs(V.speed); if (sp < .02 && !V.driving) return; let ry = V.ry + turn * dt;
  const inside = hits(p.x, py, p.z, V.ry); if (!inside && hits(p.x, py, p.z, ry)) ry = V.ry; let nx = p.x, nz = p.z;
  if (sp > .02) { // tenta seguir reto; se algo atrapalha, escorrega para o lado livre e vai virando
    const dir = Math.sign(V.speed); let ok = false; for (const o of [0, .3, -.3, .62, -.62, 1, -1, 1.35, -1.35]) { const a = ry + o * (V.side || 1), k = Math.cos(o) * V.speed * dt, x = p.x + Math.sin(a) * k, z = p.z + Math.cos(a) * k; if (wet(x, z) && !wet(p.x, p.z)) continue; if (inside || !hits(x + Math.sin(a) * dir * .06, py, z + Math.cos(a) * dir * .06, ry)) { nx = x; nz = z; ok = true; if (o && !inside) { V.side = Math.sign(o) * (V.side || 1); const r2 = ry + o * V.side * Math.min(1, dt * 1.6) * .6 * dir; if (!hits(nx, py, nz, r2)) ry = r2; V.speed *= 1 - Math.abs(o) * .9 * dt; } break; } }
    // de frente para algo estreito (árvore, mourão): contorna pelo lado que estiver livre
    if (!ok && !inside && Math.abs(thr) > .2) for (const o of [V.side || 1, -(V.side || 1)]) { const S = Math.sin(ry), C = Math.cos(ry), lx = C * o, lz = -S * o; if (![.55, 1, 1.35].some(q => !hits(p.x + lx * q + S * dir * .5, py, p.z + lz * q + C * dir * .5, ry))) continue; const v = 1.7 * dt, x = p.x + lx * v - S * dir * .3 * dt, z = p.z + lz * v - C * dir * .3 * dt; if (hits(x, py, z, ry)) continue; nx = x; nz = z; ok = true; V.side = o; V.speed = dir * Math.max(1.4, Math.min(sp, 2.4)); const r2 = ry + o * dir * dt * .5; if (!hits(nx, py, nz, r2)) ry = r2; break; }
    if (!ok) { if (sp > 3 && !(V.bump > 0)) { sfx('thud', .4); V.bump = .6; } V.speed *= Math.max(0, 1 - 12 * dt); if (V.sus && sp > 1.5) V.sus.pv += sp * .06; } } V.bump = (V.bump || 0) - dt;
  V.ry = Math.atan2(Math.sin(ry), Math.cos(ry)); const s = Math.sin(V.ry), c = Math.cos(V.ry), top = py + 1.1, f = floorAt(nx + s * 1.05, nz + c * 1.05, top), b = floorAt(nx - s * .75, nz - c * .75, top), l = floorAt(nx + c * .6, nz - s * .6, top), r = floorAt(nx - c * .6, nz + s * .6, top);
  py = damp(py, (f + b) / 2, 14, dt); pit = damp(pit, clamp(Math.atan2(f - b, 1.8), -.4, .4), 9, dt); rol = damp(rol, clamp(Math.atan2(l - r, 1.2), -.25, .25), 8, dt); put(nx, py, nz);
}
export function enter() { if (G.mount || V.lent) return; V.driving = true; V.lastUse = 0; setSolid(false); player.person.setTool(null); obj.add(player.person.obj); player.person.obj.position.set(0, .4, -.62); player.person.obj.rotation.set(0, 0, 0); V.o = obj; V.sus = null; V.steer = 0; sfx('engine'); emit('drive', true); document.exitPointerLock?.(); }
export function exit() {
  V.driving = false; player.person.obj.rotation.set(0, 0, 0); scene.add(player.person.obj); const y = V.ry; let best = null; for (const [a, b] of [[1.7, 0], [-1.7, 0], [0, -3.4]]) { const x = vis.x + Math.cos(y) * a + Math.sin(y) * b, z = vis.z - Math.sin(y) * a + Math.cos(y) * b; const hitB = world.intersectionWithShape({ x, y: vis.y + 1.15, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(.4, .3), undefined, undefined, undefined, V.body); if (!hitB) { best = [x, z]; break; } best ||= [x, z]; }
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
/** o que dá para fazer com cada implemento, em linguagem de quem usa */
export const JOBS = { triturador: 'Limpar o mato', arado: 'Arar a terra', semeadeira: 'Plantar', pulverizador: 'Regar', colheitadeira: 'Colher', niveladora: 'Nivelar o terreno', carregadeira: 'Arrancar pedras e tocos', reboque: 'Levar carga' };
export const whereIs = k => V.attached === k ? 'No trator' : stored(k) ? 'Guardado no celeiro' : Math.abs(V.impl[k].x - 34.5) < 5 && V.impl[k].z > 38 && V.impl[k].z < 74 ? 'No pátio do mercado' : 'Solto no campo';
/** escolha feita no volante: traz o implemento de onde estiver; o anterior vai para o celeiro ou, sem celeiro, para o lugar deste */
export function chooseImpl(k) {
  if (!V.driving || k === V.attached) return; const old = V.attached, B = G.buildings.filter(b => b.type === 'celeiro' && b.done), I = V.impl[k], was = I && { x: I.x, z: I.z, ry: I.ry }; let to = ''; V.down = false;
  if (!k) { if (old && B.some(b => storeImpl(old, b))) emit('toast', { t: `${IMPLEMENTS[old].name}: guardado no celeiro` }); else if (old) toggleAttach(); return; }
  I.barn = I.y = undefined; V.attached = null; if (old) { if (B.some(b => storeImpl(old, b))) to = `${IMPLEMENTS[old].name} foi para o celeiro.`; else { Object.assign(V.impl[old], was, { y: undefined, barn: undefined }); mountImpl(old); to = `${IMPLEMENTS[old].name} ficou no lugar dele.`; } }
  V.attached = k; mountImpl(k); sfx('hammer'); emit('attach', k); emit('impl'); emit('toast', { t: `${JOBS[k]}: ${IMPLEMENTS[k].name.toLowerCase()} no trator. Chegue ao lugar e toque em Abaixar. ${to}` });
}
on('unbuild', b => { for (const k in V.impl) if (V.impl[k].barn === b.id) { V.impl[k].barn = V.impl[k].y = undefined; if (k !== V.attached) mountImpl(k); } });
export const nearImpl = () => { let b = null, d = 5.5; for (const k in V.impl) { if (k === V.attached) continue; const l = Math.hypot(V.impl[k].x - vis.x, V.impl[k].z - vis.z); if (l < d) { d = l; b = k; } } return b; };
export function toggleDown() { if (!V.driving) return; if (!V.attached) return emit('toast', { t: 'Nenhum implemento acoplado', kind: 'warn' }); V.down = !V.down; V.pto = true; sfx('place'); emit('impl'); }
export function updateVehicle(dt) {
  const p = V.body.translation(), r = V.body.rotation(), k = 1 - Math.exp(-26 * dt); vis.x += (p.x - vis.x) * k; vis.y += (p.y - vis.y) * k; vis.z += (p.z - vis.z) * k; q.set(r.x, r.y, r.z, r.w); vq.slerp(q, k); obj.position.copy(vis); obj.quaternion.copy(vq);
  const jig = V.driving ? Math.sin(G.time * 34) * .006 : 0; obj.position.y += jig; const U = V.sus, up = U ? U.h : 0, flat = vis.y - height(vis.x, vis.z) < .15; if (U) { nodes.corpo.rotation.set(U.p, 0, U.r); nodes.corpo.position.y = up; if (V.driving) player.person.obj.rotation.set(U.p, 0, U.r); } NM.forEach((n, i) => { const o = nodes[n]; let lift = 0; if (V.driving && flat) { v3.set(POS[i][0], 0, POS[i][2]).applyQuaternion(vq).add(vis); lift = clamp(height(v3.x, v3.z) - v3.y, -.09, .13); } o.position.y = POS[i][1] - jig + (o.lift = damp(o.lift || 0, lift, 16, dt)); spin[i] += V.speed / RAD[i] * dt * (i < 2 ? 1 + DR.slip * 1.5 : 1); e.set(spin[i], i > 1 ? steer : 0, 0, 'YXZ'); o.quaternion.setFromEuler(e); }); nodes.volante.rotation.z = 0; nodes.volante.rotation.y = steer * 2.2;
  if (V.attached) { const o = V.impl[V.attached].o, front = V.attached === 'carregadeira'; o.position.y = damp(o.position.y, V.down ? -.1 : front ? .55 : .38, 7, dt); }
  const sp = Math.abs(V.speed); V.rpm = V.driving ? DR.rpm : 0; V.moving = sp > .4;
  if (!V.driving) return; G.px = vis.x; G.py = vis.y; G.pz = vis.z; player.person.pose('sit', dt, 0, steer);
  if (G.mode !== 'play') return; if (DR.on) V.fuel = Math.max(0, V.fuel - dt * (.012 + sp * .004 + DR.thr * .02) * (V.down && V.attached ? 1.7 : 1)); if (V.fuel <= 0) hint('fuel', 'Sem combustível: o trator anda devagar na reserva. Abasteça no posto do mercado.');
  if ((acc += dt) > .09) { const d = acc; acc = 0; const s = Math.sin(V.ry), c = Math.cos(V.ry); if (sp > .6) { for (const [x, , z] of [POS[0], POS[1]]) { const wx = vis.x + c * x + s * z, wz = vis.z - s * x + c * z; paint(wx, wz, .42, 3, 150, 14); if (sp > 2) FX.dust(wx - s * .5, vis.y + .15, wz - c * .5, 1); } } const ex = vis.x + s * .62, ez = vis.z + c * .62; if (DR.on) FX.smoke(ex, vis.y + 2.05, ez, V.rpm); if (V.down && V.attached && DR.on && V.pto !== false && (sp > .3 || (V.attached === 'carregadeira' && DR.thr > .1))) { if (!G.wearMachine(V.attached, d)) hint('broke' + V.attached, `${IMPLEMENTS[V.attached].name}: quebrou. Conserte na Oficina, em Minha gente.`); else { V.worked = true; workImplement(V.attached, vis.x, vis.z, V.ry, V.speed, d); } } else if (sp > .5) G.wearMachine(null, d * .5); }
}
export const vpos = () => vis;
/** emprestado a um funcionário: o modelo que aparece é o que ele dirige */
export function lend(on) { V.lent = on; obj.visible = !on; }
export function modernize() { V.mk2 = true; V.tank = 80; V.fuel = 80; tintTractor(obj, 205); emit('impl'); }
export const saveVehicle = () => ({ owned: V.owned, mk2: V.mk2, fuel: V.fuel, attached: V.attached, x: vis.x, y: vis.y, z: vis.z, ry: V.ry, impl: Object.fromEntries(Object.entries(V.impl).map(([k, i]) => [k, { x: i.x, z: i.z, ry: i.ry, y: i.y, barn: i.barn, slot: i.slot }])) });
export function loadVehicle(o) { V.owned = o.owned; if (o.mk2) modernize(); V.fuel = o.fuel; V.attached = o.attached; setPose(o.x, o.z, o.ry, o.y); for (const k in o.impl) { V.impl[k] = o.impl[k]; mountImpl(k); } }

/** liga e desliga a máquina acoplada sem levantar */
export const PTO = ['triturador', 'semeadeira', 'pulverizador', 'colheitadeira']; export function togglePto() { if (!V.attached) return; V.pto = V.pto === false; sfx(V.pto ? 'engine' : 'thud', V.pto ? .6 : .3); emit('impl'); }
V.eye = [0, 1.86, -.42];
