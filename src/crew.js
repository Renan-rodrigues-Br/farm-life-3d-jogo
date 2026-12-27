// Equipe motorizada: quem tem a permissão dirige o seu trator (quando está livre) ou um trator da equipe,
// escolhe o implemento da tarefa e trabalha a roça em faixas.
import * as THREE from 'three';
import { ownedAt, G, N, emit, on, LOTS, clamp, angDiff, cell, cellX, cellZ, cellsRect, money } from './core.js';
import { model, implModel, tintTractor } from './assets.js';
import { height } from './terrain.js';
import { inv, take, room } from './inventory.js';
import { soil, crops, soilState, ripe, harvest, plant, water, dry, blocked, till, CROPS } from './farming.js';
import { items, veg } from './vegetation.js';
import { IMPLEMENTS, mow } from './landcleaning.js';
import { V, vpos, setPose, lend, storeImpl, stored } from './vehicle.js'; import { list } from './construction.js';
import { fixedBox, drop } from './physics.js';
import { eco } from './economy.js';
import { staff, canDo, conf, walk, did } from './staff.js';
import { zones, zoneOf, allowed, cropAt, banned, within } from './zones.js';
import { canUse, broken, use, wantFix, toolsOf } from './toolshed.js';
import * as FX from './effects.js';
import { sfx } from './audio.js';

export const TEAM = { price: 2800, upkeep: 35, cap: [0, 0, 1, 2, 4] }; export const fleet = []; const capNow = () => TEAM.cap[G.prog.level - 1];
const USE = { colher: 'colheitadeira', plantar: 'semeadeira', regar: 'pulverizador', arar: 'arado', mato: 'triturador' }, DOING = { colher: 'Colhendo com a colheitadeira', plantar: 'Plantando com a semeadeira', regar: 'Regando com o pulverizador', arar: 'Arando com o trator', mato: 'Limpando com o triturador' };
let scene; const mine = { own: true };   // o trator do jogador também é uma máquina da equipe quando emprestado
export const initCrew = s => { scene = s; };
/* ---- máquina: modelo próprio que anda sem física ---- */
function rig(m) { if (m.o) return; m.o = new THREE.Group(); const t = model('trator'); if (!m.own) tintTractor(t, 48); else if (V.mk2) tintTractor(t, 205); m.o.add(t); m.w = []; t.traverse(n => { if (/^roda/.test(n.name)) m.w.push(n); n.castShadow = true; }); m.a = 0; m.o.rotation.order = 'YXZ'; scene.add(m.o); }
function solid(m, on) { if (m.col) { drop(m.col); m.col = null; } if (on && !m.own) m.col = fixedBox(m.x, height(m.x, m.z) + .9, m.z, .75, .9, 1.4, m.ry); }
/* ---- fim do expediente: máquinas dentro do celeiro ---- */
const barns = () => list.filter(b => b.type === 'celeiro' && b.done), inB = (b, x, z) => [b.x + x * Math.cos(b.ry) + z * Math.sin(b.ry), b.z - x * Math.sin(b.ry) + z * Math.cos(b.ry)];
export const LATE = 19.4; const late = () => G.hour > LATE || G.hour < 5.2;
/** vaga livre: o seu trator no meio, os da equipe dos lados */
function bayFor(m) { for (const b of barns()) { const S = m.own ? [0] : [-2.15, 2.15]; for (const x of S) { if (m.own ? inside(b) : fleet.some(o => o !== m && o.bn === b.id && o.bx === x)) continue; const [u, v] = inB(b, x, m.own ? .9 : 1.7), [fx, fz] = inB(b, 0, 8.4); return { b, x, u, v, fx, fz }; } } return null; }
const inside = b => { const p = vpos(), dx = p.x - b.x, dz = p.z - b.z; return V.owned && Math.abs(dx * Math.cos(b.ry) - dz * Math.sin(b.ry)) < 4.6 && Math.abs(dx * Math.sin(b.ry) + dz * Math.cos(b.ry)) < 5.7 ? b : null; };
const barnOf = m => m.bn ? barns().find(b => b.id === m.bn) || (m.bn = null) : null;
function shelter(m, B) { if (m.own) { setPose(B.u, B.v, B.b.ry, B.b.y + .34); return; } solid(m, false); m.bn = B.b.id; m.bx = B.x; m.x = B.u; m.z = B.v; m.ry = B.b.ry; m.sp = 0; place(m, .001); }
/** quem fecha o dia recolhe o que ficou solto no campo, longe dos seus olhos */
let closed = -1; export function closeDay() { if (!late() || closed === G.day || !staff.some(w => !w.owed)) return; const away = (x, z) => Math.hypot(x - G.px, z - G.pz) > 16 || G.mode === 'sleep', B = barns(); if (!B.length) return; let n = 0, wait = false; for (const m of fleet) if (!m.driver && !barnOf(m)) { const q = bayFor(m); if (!q) continue; if (!away(m.x, m.z)) { wait = true; continue; } shelter(m, q); n++; } const p = vpos(); if (V.owned && !V.driving && !V.lent && !B.some(inside)) { const q = bayFor(mine); if (q) { if (away(p.x, p.z)) { shelter(mine, q); n++; } else wait = true; } } for (const k in V.impl) if (k !== V.attached && !stored(k)) for (const b of B) if (storeImpl(k, b)) { n++; break; } if (wait) return; closed = G.day; if (n) { emit('work', { who: staff.find(w => !w.owed).name, text: 'guardou o trator e os implementos no celeiro' }); emit('save'); } }
function place(m, dt = 0) { const y = barnOf(m) ? barnOf(m).y + .34 : height(m.x, m.z), s = Math.sin(m.ry), c = Math.cos(m.ry), p = Math.atan2(height(m.x + s * 1.2, m.z + c * 1.2) - height(m.x - s * 1.2, m.z - c * 1.2), 2.4); m.o.position.set(m.x, y, m.z); m.o.rotation.set(-p, m.ry, 0); m.a += (m.sp || 0) * dt; for (const w of m.w) w.rotation.x = m.a / (/^rodaT/.test(w.name) ? .68 : .4); if (m.i) m.i.position.y += ((m.down ? -.1 : .38) - m.i.position.y) * Math.min(1, dt * 7); if (m.own && dt) setPose(m.x, m.z, m.ry); }
export const busyWith = k => busy(k); const busy = k => fleet.concat(mine).some(m => m.driver && m.k === k) || (V.driving && V.attached === k);
function hitch(m, k) { if (m.i) m.o.remove(m.i); if (m.k && V.impl[m.k]?.o && !(m.own && V.attached === m.k)) V.impl[m.k].o.visible = true; m.k = k; m.i = null; if (k) { m.i = implModel(k); m.i.position.y = .38; m.o.add(m.i); if (V.impl[k]?.o) V.impl[k].o.visible = false; } }
export const canBuyTeam = () => fleet.length < capNow();
export function buyTeam() {
  const l = LOTS[0]; let x = l.gateX - 7, z = 21; for (let i = 0; i < 60; i++) { const u = l.gateX - 7 - (i % 6) * 3.2, v = 21 - (i / 6 | 0) * 4.2; if (!blocked[cell(u, v)] && !fleet.some(m => Math.hypot(m.x - u, m.z - v) < 3)) { x = u; z = v; break; } }
  addTeam({ x, z, ry: 0 }); emit('toast', { t: 'Trator da equipe entregue no sítio. Escolha quem pode dirigir em Minha gente, no botão Tarefas.' });
}
function addTeam(o) { const m = { ...o, px: o.px ?? o.x, pz: o.pz ?? o.z, pr: o.pr ?? o.ry }; fleet.push(m); rig(m); const b = barnOf(m); if (b) [m.x, m.z] = inB(b, m.bx, 1.7), m.ry = b.ry; place(m, .001); solid(m, !b); }
export const saveFleet = () => fleet.map(m => ({ bn: m.driver ? null : m.bn, bx: m.bx, x: m.px, z: m.pz, ry: m.pr, wear: m.wear || 0 })); export function loadFleet(L) { for (const o of L || []) addTeam(o); }
/* ---- o que há para fazer com máquina ---- */
const owned = (x, z) => !!ownedAt(x, z, .5);
function wants(w, k) {
  const L = []; if (k === 'arar' && zones.length) { for (const o of zones) if (!o.nw) for (let z = o.z0; z < o.z1; z++) for (let x = o.x0; x < o.x1; x++) { const c = cell(x + .5, z + .5); if (within(o, c) && soilState(c) === 'livre' && !banned(c) && allowed(w, c, 'arar')) L.push(c); } return L; }
  if (k === 'arar') { let n = 0, z0 = 1e9, z1 = -1e9, x0 = 1e9, x1 = -1e9; for (let c = 0; c < soil.length; c++) if (soil[c]) { n++; const x = cellX(c), z = cellZ(c); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } if (!n || n >= conf.campo) return L; for (let z = z0; z <= z1; z++) for (let x = x0 - 3; x <= x1 + 3; x++) { const c = cell(x, z); if (c >= 0 && soilState(c) === 'livre' && !banned(c)) L.push(c); } return L; }
  if (k === 'mato') { if (room('palha') < 20) return L; for (let c = 0; c < veg.length; c++) if (veg[c] && owned(cellX(c), cellZ(c)) && allowed(w, c) && (canDo(w).mato || zoneOf(c))) L.push(c); return L; }
  if (k === 'colher' && room('milho') < 20) return L;
  for (let c = 0; c < soil.length; c++) if (soil[c] && allowed(w, c, k) && (k === 'colher' ? ripe(c) : k === 'plantar' ? !crops.has(c) && inv[CROPS[cropAt(w, c)].item] > 9 && soilState(c) === 'arado' : crops.has(c) && !ripe(c) && dry(c))) L.push(c); return L;
}
const wall = (x, z) => { const c = cell(x, z); if (c < 0 || blocked[c]) return true; for (const i of items) if (i.alive && i.type !== 'bush' && Math.abs(i.x - x) < 1.5 && Math.abs(i.z - z) < 1.5) return true; return false; };
/** próxima faixa: a mais perto que compense e que esteja livre de obstáculos */
function lane(w, k, m) {
  const L = wants(w, k); if (L.length < 12) return null; const hw = IMPLEMENTS[USE[k]].hw, S = L.map(c => [cellX(c), cellZ(c)]).sort((a, b) => Math.hypot(a[0] - m.x, a[1] - m.z) - Math.hypot(b[0] - m.x, b[1] - m.z)), seen = [];
  for (const [x] of S) {
    const X = Math.round((x + hw * .5) * 2) / 2; if (seen.some(q => Math.abs(q - X) < 1)) continue; seen.push(X); if (seen.length > 14) break; if (fleet.concat(mine).some(o => o !== m && o.driver && o.job && Math.abs(o.job.x - X) < 2.6)) continue;
    const Z = L.filter(c => Math.abs(cellX(c) - X) <= hw).map(cellZ).sort((a, b) => a - b), runs = []; for (const z of Z) { const r = runs[runs.length - 1]; if (r && z - r[1] < 4.5) { r[1] = z; r[2]++; } else runs.push([z, z, 1]); }
    for (const r of runs.sort((a, b) => b[2] - a[2])) { if (r[2] < 5) break; let z0 = r[0] - 2.5, z1 = r[1] + 2.5, ok = 0; for (let z = r[0]; z <= r[1]; z += 1.5) if (wall(X, z)) { ok = 1; break; } if (ok) continue; const up = Math.abs(m.z - z0) < Math.abs(m.z - z1); return { k, x: X, a: up ? z0 : z1, b: up ? z1 + 2 : z0 - 2 }; }
  } return null;
}
const free = m => !m.driver, usable = () => V.owned && conf.meu !== false && !V.driving && V.fuel > 4 && !G.vehicle.lentOff;
/** existe trabalho de máquina para esta pessoa? */
export function seekRig(w) {
  if (late()) return false;
  const C = canDo(w), P = toolsOf(w); if (w._rig || !(P.trator || P.equipe)) return false; const p = vpos(); mine.x = p.x; mine.z = p.z; mine.ry = V.ry; const M = fleet.filter(m => P.equipe && free(m) && !m.wear || P.equipe && free(m) && m.wear < 1).concat(canUse(w, 'trator') && usable() && free(mine) ? [mine] : []).sort((a, b) => Math.hypot(a.x - w.x, a.z - w.z) - Math.hypot(b.x - w.x, b.z - w.z)); if (!M.length) { const q = P.equipe && fleet.find(m => m.wear >= 1 && !m.driver); if (q) wantFix(w, 'equipe', q); else if (P.trator && V.owned && broken('trator')) wantFix(w, 'trator'); return false; }
  for (const k of ['colher', 'plantar', 'regar', 'arar', 'mato']) { if (!(C[k] || (k === 'mato' && C.arar && zones.length)) || !P[USE[k]] || !V.impl[USE[k]] || busy(USE[k])) continue; const j = lane(w, k, M[0]); if (!j) continue; if (broken(USE[k])) { wantFix(w, USE[k]); continue; } const m = M[0]; { const b = m.own ? barns().find(inside) : barnOf(m); if (b) { const [x, z] = inB(b, m.own ? 0 : m.bx * .5, 8.6); m.bn = null; m.x = x; m.z = z; m.ry = b.ry; m.px = x; m.pz = z; m.pr = b.ry; if (m.own) setPose(x, z, b.ry); else { place(m, .001); solid(m, true); } } else if (m.own) { m.px = m.x; m.pz = m.z; m.pr = m.ry; } } m.driver = w; m.job = j; w._rig = m; w._rs = 'buscar'; w._rt = 0; return true; } return false;
}
export function dropRig(w) {
  const m = w._rig; if (!m) return; w._rig = null; if (w._up) { w._up = false; scene.add(w._p.obj); w.x = m.x + Math.cos(m.ry) * 1.7; w.z = m.z - Math.sin(m.ry) * 1.7; w._p.obj.rotation.set(0, w._ry, 0); } m.driver = null; m.job = null; m.sp = 0; m.down = false; hitch(m, null); if (m.own) { m.o && (m.o.visible = false); setPose(m.x, m.z, m.ry); lend(false); } else { place(m, .001); solid(m, true); }
}
/** você pediu o seu trator de volta */
export function recall() { const w = mine.driver; if (!w) return; dropRig(w); w._wait = 6; emit('toast', { t: `${w.name} devolveu o trator` }); } export const lentTo = () => mine.driver && mine.driver._up ? mine.driver : null;
function drive(m, x, z, dt, v) {
  const dx = x - m.x, dz = z - m.z, l = Math.hypot(dx, dz), a = Math.atan2(dx, dz); let go = a; if ((m.pt = (m.pt || 0) - dt) < 0) { m.pt = .15; m.off = 0; if (l > 3) for (const o of [0, .5, -.5, 1, -1, 1.6, -1.6]) if (!wall(m.x + Math.sin(a + o) * 3, m.z + Math.cos(a + o) * 3)) { m.off = o; break; } } go += m.off || 0;
  const d = angDiff(m.ry, go); m.ry += clamp(d, -1.5 * dt, 1.5 * dt); const want = Math.abs(d) > 1.2 ? 1.1 : Math.abs(d) > .5 ? 2 : v; m.sp = (m.sp || 0) + clamp(want - (m.sp || 0), -6 * dt, 3 * dt); m.x += Math.sin(m.ry) * m.sp * dt; m.z += Math.cos(m.ry) * m.sp * dt; m.steer = clamp(d, -.5, .5); return l;
}
function toil(w, m, dt) {
  const k = m.job.k, I = IMPLEMENTS[m.k], x = m.x + Math.sin(m.ry) * I.z, z = m.z + Math.cos(m.ry) * I.z, L = []; if ((m.wt = (m.wt || 0) - dt) > 0) return; m.wt = .1; cellsRect(x, z, m.ry, I.hw, .8, (c, u, v) => { if (owned(u, v) && allowed(w, c) && (k !== 'arar' || !zones.length || zoneOf(c))) L.push([c, u, v]); }); let n = 0, sown = w.crop;
  if (k === 'mato') n = mow(L); else for (const [c] of L) { if (k === 'arar') n += !banned(c) && till(c) ? 1 : 0; else if (k === 'colher') n += harvest(c) ? 1 : 0; else if (k === 'regar') n += water(c, true) ? 1 : 0; else if (soilState(c) === 'arado' && take(CROPS[cropAt(w, c)].item, 1)) { sown = cropAt(w, c); plant(c, sown); n++; } }
  if (n) { did(w, 't_' + k, n, k === 'plantar' ? CROPS[sown].name.toLowerCase() : ''); const y = height(x, z), near = Math.hypot(x - G.px, z - G.pz) < 60; if (near) { if (k === 'regar') FX.splash(x, y + .5, z); else FX.dust(x, y + .2, z, 2); } sfx({ regar: 'water', plantar: 'sow', arar: 'dig' }[k] || 'cut', .35 * G.far); } if (m.own) V.fuel = Math.max(0, V.fuel - .1 * .045);
}
export function rigStep(w, dt) {
  if (dt > .12) { const n = Math.ceil(dt / .1); for (let i = 0; i < n && w._rig; i++) rigStep(w, dt / n); return; }
  const m = w._rig, C = canDo(w); w._pose = null; if ((m.own && (V.driving || V.fuel <= .5))) return dropRig(w); w._rt += dt;
  if (w._rs === 'buscar') { w.st = m.own ? 'Buscando o seu trator' : 'Indo para o trator da equipe'; if (m.own) { const p = vpos(); m.x = p.x; m.z = p.z; m.ry = V.ry; } if (w._rt > 70) return dropRig(w); if (!walk(w, m.x, m.z, dt, 3.2, 2.3)) return; rig(m); m.o.visible = true; solid(m, false); if (m.own) lend(true); w._up = true; m.o.add(w._p.obj); w._p.setTool(null); w._tn = null; w._p.obj.position.set(0, .4, -.62); w._p.obj.rotation.set(0, 0, 0); hitch(m, USE[m.job.k]); w._rs = 'vai'; w._rt = 0; m.sp = 0; sfx('engine', .5 * clamp(1 - Math.hypot(m.x - G.px, m.z - G.pz) / 40, 0, 1)); return; }
  if (late() && w._rs !== 'volta') { w._rs = 'volta'; w._rt = 0; const B = bayFor(m); m.home = B; if (B) { m.px = B.fx; m.pz = B.fz; } }
  const j = m.job; G.far = clamp(1 - Math.hypot(m.x - G.px, m.z - G.pz) / 40, 0, 1);
  if (w._rs === 'vai') { w.st = 'Dirigindo até a faixa'; m.down = false; const l = drive(m, j.x, j.a, dt, 4.4); if (l < 1.3 || w._rt > 45) { if (w._rt > 45) w._rt = 0; w._rs = 'faixa'; w._rt = 0; } }
  else if (w._rs === 'faixa') { w.st = DOING[j.k]; const s = Math.sign(j.b - j.a), far = (j.b - m.z) * s; const near = Math.abs(m.x - j.x) < 1.6; m.down = near; drive(m, j.x, m.z + s * Math.max(3, Math.min(5, far)), dt, 3.1); if (near) toil(w, m, dt); if ((near && use(w, m.k, dt)) || (m.own ? use(w, 'trator', dt) : use(w, 'equipe', dt, m))) { G.far = 1; dropRig(w); w._wait = 2; return; } if (far < 0 || w._rt > 70) { w._rs = 'escolhe'; w._rt = 0; } }
  else if (w._rs === 'escolhe') { m.down = false; m.sp = 0; if (w._rt > .3) { m.job = null; let q = null; for (const k of [j.k, 'colher', 'plantar', 'regar', 'arar', 'mato']) if ((C[k] || (k === 'mato' && C.arar && zones.length)) && canUse(w, USE[k]) && (m.k === USE[k] || !busy(USE[k])) && (q = lane(w, k, m))) break; if (q) { m.job = q; if (m.k !== USE[q.k]) { hitch(m, USE[q.k]); sfx('hammer', .5 * G.far); } w._rs = 'vai'; } else { m.job = j; w._rs = 'volta'; } w._rt = 0; } }
  else { w.st = 'Guardando o trator'; const l = drive(m, m.px, m.pz, dt, 4.4); if (l < 1.6 || w._rt > 50) { const B = m.home; m.home = null; dropRig(w); w._wait = 3; if (B) { shelter(m, B); did(w, 'guardar'); } } }
  G.far = 1; if (w._rig) { w.x = m.x; w.z = m.z; w._ry = m.ry; place(m, dt); if (m.sp > .5 && (m.ft = (m.ft || 0) - dt) < 0 && Math.hypot(m.x - G.px, m.z - G.pz) < 60) { m.ft = .12; FX.smoke(m.x + Math.sin(m.ry) * .62, height(m.x, m.z) + 2.05, m.z + Math.cos(m.ry) * .62, .5); } }
}
/** a cada quadro: quem está ao volante senta; máquinas longe não são desenhadas */
export function showRigs(dt) { for (const m of fleet) { if (m.o) m.o.visible = Math.hypot(m.x - G.px, m.z - G.pz) < (G.low ? 70 : 120); } for (const w of staff) if (w._up && w._rig) { w._p.obj.visible = true; w._p.pose('sit', dt, 0, w._rig.steer || 0); } }
on('drive', d => { if (d && mine.driver) dropRig(mine.driver); });
