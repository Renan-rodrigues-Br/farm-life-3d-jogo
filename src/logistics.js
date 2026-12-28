// LogisticsSystem: carrinhos, carga na mão, carregadores, motorista contratado e loja de transporte.
import * as THREE from 'three';
import { G, emit, on, clamp, angDiff, LOTS, MARKET, CITY, money, lotAt } from './core.js';
import { model } from './assets.js';
import { height } from './terrain.js';
import { RAPIER, world, fixedBox, drop as dropCol } from './physics.js';
import { inv, ITEMS } from './inventory.js';
import { list, def } from './construction.js';
import { eco, saleValue } from './economy.js';
import { player } from './player.js'; import { input } from './input.js';
import { V, vpos } from './vehicle.js';
import { staff, home, canDo, tell } from './staff.js';
import { box, cargoView, pick, back, backAll, move, first, volsOf, vols, kg, VOL, CARGO, handBox, onLoads, packs, packName, BAGS_OF } from './cargo.js';
import { TRUCKS, trucks, addTruck, cur, board, leave, gap, spot, local, refresh, atFarm, atDock, refuelTruck, pumps, FUEL, running, sync, bay, dead, initTrucks, updateTrucks, saveTrucks } from './trucks.js';
import { route, follow } from './route.js';
import { city, receive, settle, unload, truckLoad, loadCity, saveCity, initCity, updateCity } from './citymarket.js';
import { sfx } from './audio.js';
import * as FX from './effects.js';
const P2 = []; for (let y = 0; y < 2; y++) for (let r = 0; r < 3; r++) for (const x of [-.25, .25]) P2.push([x, .39 + y * .28, .09 + r * .45]);
/* off: distância da pessoa até a origem do modelo; grip: onde as mãos seguram */
export const CARTS = {
  mao: { name: 'Carrinho de mão', model: 'carrinho', price: 140, level: 1, v: .84, off: 1.24, sc: .84, slots: [[0, .66, .14], [0, .66, .55], [0, .93, .34]], desc: 'Você ou um funcionário empurra. Na venda direta, Dona Neusa paga 10% a mais' },
  plat: { name: 'Carrinho de transporte', model: 'plataforma', price: 780, level: 3, v: .7, off: .76, sc: .9, slots: P2, desc: 'Plataforma de quatro rodas. Mais pesada de empurrar' } };
for (const k in CARTS) CARTS[k].cap = CARTS[k].slots.length * VOL;
export const carts = []; let scene; G.load = null; export const DEP = ['deposito', 'celeiro', 'silo_milho', 'silo_trigo', 'paiol', 'galpao', 'camara'];
/* ---- pontos de carga: porta do celeiro, depósito, silos; sem nenhum, a porta de casa ---- */
export const depots = () => { const L = list.filter(b => b.done && DEP.includes(b.type)).map(b => { const d = def(b).d / 2 + 1.3; return { b, name: def(b).name.toLowerCase(), x: b.x + Math.sin(b.ry) * d, z: b.z + Math.cos(b.ry) * d }; }); if (!L.length) { const [x, z] = home(); L.push({ b: null, name: 'casa', x, z }); } return L; };
export const depotOf = (x, z) => depots().sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
export const ready = t => atFarm(t) && !t.driving && !t.hired && Math.hypot(depotOf(t.x, t.z).x - t.x, depotOf(t.x, t.z).z - t.z) < 45;
/* ---- carrinhos ---- */
export function addCart(o) { const T = CARTS[o.t], c = { load: {}, ...o, T, user: null, spin: 0 }; c.o = model(T.model); c.w = []; c.o.traverse(n => { if (/^roda/.test(n.name)) c.w.push(n); if (n.isMesh) n.castShadow = true; }); scene.add(c.o); c.v = cargoView(c.o, T.slots, T.sc); c.v.set(c.load); carts.push(c); rest(c); return c; }
function rest(c) { c.o.visible = !c.in; c.o.position.set(c.x, height(c.x, c.z), c.z); c.o.rotation.y = c.ry; if (c.col) { dropCol(c.col); c.col = null; } if (!c.in && !c.user) c.col = fixedBox(c.x + Math.sin(c.ry) * .4, c.o.position.y + .4, c.z + Math.cos(c.ry) * .4, .34, .4, .6, c.ry); }
function carry(c, x, z, ry, dt, sp) { c.x = x + Math.sin(ry) * c.T.off; c.z = z + Math.cos(ry) * c.T.off; c.ry = ry; c.spin += sp * dt / .2; c.o.visible = true; c.o.position.set(c.x, height(c.x, c.z), c.z); c.o.rotation.y = ry; for (const w of c.w) w.rotation.x = c.spin; }
const nearDepot = (n = 0) => { const D = depotOf(G.px, G.pz); return [D.x + 1.6 + n * 1.1, D.z + .4]; };
/** guarda no depósito ou traz para fora */
export function stow(c, on) { if (c.user) return; if (on && volsOf(c.load)) { backAll(c.load); c.v.set(c.load); } c.in = on; if (!on) { [c.x, c.z] = nearDepot(carts.filter(o => !o.in && o !== c).length); c.ry = 0; emit('toast', { t: `${c.T.name} ao lado: ${depotOf(G.px, G.pz).name}` }); } rest(c); emit('save'); }
/* ---- o jogador com carga: empurrando ou com um volume na mão ---- */
export const pushing = () => G.load?.cart || null, hand = () => G.load?.hand || null;
export function grab(c) { if (G.load || G.mount || c.user) return; c.user = 'eu'; if (c.col) { dropCol(c.col); c.col = null; } G.load = { cart: c }; player.person.setTool(null); player.ry = c.ry; sfx('place'); emit('tool'); }
export function release() { const L = G.load; if (!L) return; G.load = null; if (L.cart) { L.cart.user = null; rest(L.cart); } else { backAll(L.hand); player.person.hold(null); emit('toast', { t: 'O volume voltou para o estoque' }); } G.reTool(); sfx('place'); emit('tool'); emit('save'); }
function take(k) { const l = {}; if (G.load || !pick(l, k, VOL, 1)) { sfx('error'); return packWarn(k); } G.load = { hand: l }; player.person.setTool(null); player.person.hold(handBox(k)); sfx('place'); emit('tool'); } export { take as takeOne };
export const packWarn = k => { if (inv[k] > 0) emit('toast', { t: `Faltam ${packName(k)} para embalar. Compre no mercado, em Transporte.`, kind: 'warn' }); };
const emptyHand = () => { if (G.load?.hand && !first(G.load.hand)) { G.load = null; player.person.hold(null); G.reTool(); emit('tool'); } };
/** passa um volume por vez, com som e atualização da carga */
let xf = null; const pour = (a, b, slots, step, end) => { xf = { a, b, slots, step, end, t: 0 }; }; export const pouring = () => !!xf;
function runPour(dt) { if (!xf) return; G.holding ||= {}; G.holdAnim = 'sow'; if ((xf.t += dt) < .28) return; xf.t = 0; const k = first(xf.a), n = k && move(xf.a, xf.b, k, VOL, xf.slots); if (n) { xf.step(); sfx('place', .5); return; } const f = xf.end; xf = null; f?.(); emit('save'); }
G.pushTest = (x, z, ry) => { const c = pushing(); if (!c) return false; const s = Math.sin(ry), k = Math.cos(ry), d = c.T.off + .42; return !!world.intersectionWithShape({ x: x + s * d, y: height(x, z) + .75, z: z + k * d }, { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }, new RAPIER.Cuboid(.3, .25, .55), undefined, undefined, undefined, player.body, q => q !== G.ground && q.parent()?.handle !== player.body.handle); };
const toTruck = (from, t, step) => pour(from, t.load, t.T.slots, () => { step(); refresh(t); }, () => { emptyHand(); if (first(from)) emit('toast', { t: 'O caminhão está cheio', kind: 'warn' }); });
/** ações com o que está por perto; devolve a lista para o aviso da tela */
export function loadActions(x, z) {
  const L = [], c = pushing(), h = hand(); if (xf) return [{ d: 0, info: true, label: 'Passando a carga...' }]; const D = depotOf(x, z), dd = Math.hypot(D.x - x, D.z - z), t = trucks.filter(t => !t.driving && !t.hired).sort((a, b) => gap(a, x, z) - gap(b, x, z))[0], tg = t ? gap(t, x, z) : 99, doc = Math.min(...CITY.doors.map(([a, b]) => Math.hypot(a - x, b - z)));
  if (c) {
    const has = volsOf(c.load); if (has && tg < 2.6) L.push({ d: 0, label: `Carregar no ${t.T.name.toLowerCase()}`, act: () => toTruck(c.load, t, () => c.v.set(c.load)) }); if (dd < 3.4) L.push({ d: .5, label: has ? 'Pôr ou guardar produtos' : `Encher o carrinho: ${D.name}`, act: () => { G.fillCart = c; emit('open', 'encher'); } });
    if (has && Math.abs(x - MARKET.x) < 6.5 && Math.abs(z - (MARKET.z - 4)) < 3) L.push({ d: .1, label: `Vender a carga: ${money(cartValue(c))}`, act: () => sellCart(c) }); if (!input.touch) L.push({ d: 5, label: `Soltar o ${c.T.name.toLowerCase()}`, act: release });
  } else if (h) {
    if (tg < 1.8) L.push(atDock(t) && t.un ? { d: 1, label: 'Pôr de volta no caminhão', act: () => toTruck(h, t, () => {}) } : { d: 0, label: `Pôr no ${t.T.name.toLowerCase()}`, act: () => toTruck(h, t, () => {}) }); if (doc < 2.6 && t && atDock(t)) L.push({ d: 0, label: 'Entregar ao mercado', act: () => { const k = first(h); receive(t, k, h[k], false); delete h[k]; emptyHand(); sfx('coin'); if (!kg(t.load)) settle(t); } });
    const k = carts.filter(o => !o.in && !o.user).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (k && Math.hypot(k.x - x, k.z - z) < 2.1) L.push({ d: .2, label: `Pôr no ${k.T.name.toLowerCase()}`, act: () => pour(h, k.load, k.T.slots.length, () => k.v.set(k.load), emptyHand) }); if (dd < 3) L.push({ d: .6, label: 'Devolver ao estoque', act: release }); if (!L.length) L.push({ d: 5, info: true, label: 'Leve até o caminhão, o carrinho ou o depósito' });
  } return L;
}
export function freeActions(x, z) {
  const L = []; for (const t of trucks) { if (t.driving) continue; const g = gap(t, x, z); if (g > 1.9) continue; if (t.hired) { L.push({ d: g + .4, info: true, label: `${t.hired.name} está com o caminhão` }); continue; } const [, v] = local(t, x, z), cab = v > t.T.bz + t.T.rows * .23 + .1, dock = atDock(t);
    if (cab) L.push({ d: g - .6, label: `Dirigir ${t.T.name.toLowerCase()}`, act: () => board(t) }); else if (dock && kg(t.load)) { if (t.un?.on) L.push({ d: g - .5, info: true, label: `Descarregando: faltam ${kg(t.load)} kg` }); else L.push({ d: g - .5, label: 'Descarregar um volume', act: () => { const k = first(t.load), l = {}; move(t.load, l, k, VOL, 1); refresh(t); t.un ||= { on: false, got: {}, pay: 0, deal: 0, vc: 0, vs: 0 }; G.load = { hand: l }; player.person.setTool(null); player.person.hold(handBox(k)); emit('tool'); } }); } else L.push({ d: g - .5, label: `Carga do ${t.T.name.toLowerCase()}`, act: () => { G.truckSel = t; emit('open', 'caminhao'); } }); }
  for (const c of carts) if (!c.in && !c.user) { const hx = c.x - Math.sin(c.ry) * .7, hz = c.z - Math.cos(c.ry) * .7, d = Math.min(Math.hypot(c.x - x, c.z - z), Math.hypot(hx - x, hz - z)); if (d < 1.7) L.push({ d: d - .7, label: `Empurrar ${c.T.name.toLowerCase()}${volsOf(c.load) ? ` (${kg(c.load)} kg)` : ''}`, act: () => grab(c) }); }
  if ((carts.length || trucks.length)) { const D = depotOf(x, z), d = Math.hypot(D.x - x, D.z - z); if (d < 2 && !G.inside) L.push({ d: d + .9, label: 'Separar carga', act: () => { G.fillCart = null; emit('open', 'encher'); } }); } if (Math.hypot(CITY.x - x, 14.8 - z) < 3) L.push({ d: 1, label: 'Preços e contratos da cidade', act: () => { emit('open', 'cidade'); } }); return L;
}
/** ao volante: o que dá para fazer parado */
export function driveAction() {
  const t = cur(); if (Math.abs(t.speed) > 1.5) return null; if (t.fuel < t.T.tank - 1 && pumps.some(([a, b]) => gap(t, a, b) < 4.2)) return { label: `Abastecer (${money(Math.ceil(t.T.tank - t.fuel) * FUEL)})`, act: () => refuelTruck(t) };
  if (atDock(t) && kg(t.load)) return { label: `Entregar a carga: ${kg(t.load)} kg`, act: () => { G.truckSel = t; emit('open', 'entrega'); } }; return { label: 'Descer do caminhão', act: leave };
}
export const cartValue = c => Math.round(Object.keys(c.load).reduce((a, k) => a + saleValue(k, c.load[k]), 0) * 1.1);
function sellCart(c) { const v = cartValue(c); let sac = 0; for (const k in c.load) { const n = c.load[k]; eco.sold[k] = (eco.sold[k] || 0) + n; emit('sold', { k, n, v: 0 }); if (BAGS_OF.has(k)) sac += vols(n); } box.sac = Math.max(0, box.sac - sac); c.load = {}; c.v.set(c.load); eco.earn(v); FX.confetti(MARKET.x, height(MARKET.x, MARKET.z) + 2, MARKET.z - 4); emit('save'); }
/* ---- carregadores: cada um leva um carrinho livre ou um volume por vez ---- */
export const loaders = t => staff.filter(w => w._cg?.t === t); const bin = w => w._cg.cart ? w._cg.cart.load : w._cg.load, space = w => w._cg.cart ? w._cg.cart.T.slots.length : 1;
export const waiting = t => Object.values(t.order).reduce((a, b) => a + b, 0), transit = t => loaders(t).reduce((a, w) => a + kg(bin(w)), 0);
const nextItem = t => Object.keys(t.order).find(k => t.order[k] > 0 && inv[k] > 0 && packs(k) > 0);
export function startLoad(t) { t.go = true; t.goal = kg(t.load) + waiting(t); t.why = ''; const P = staff.filter(w => t.who?.length ? t.who.includes(w.id) : canDo(w).carga); for (const w of P) if (!w._job) w._wait = 0; sfx('bell'); emit('toast', { t: P.length ? `${P.map(w => w.name).join(' e ')} ${P.length > 1 ? 'vão' : 'vai'} carregar o caminhão` : 'Ninguém tem a tarefa de carregar. Leve você mesmo ou libere em Minha gente.', kind: P.length ? '' : 'warn' }); emit('save'); }
export function stopLoad(t) { t.go = false; for (const w of loaders(t)) dropCargo(w); t.order = {}; emit('save'); }
export function dropCargo(w) { const c = w._cg; if (c) { const l = bin(w); for (const k of Object.keys(l)) { c.t.order[k] = (c.t.order[k] || 0) + l[k]; back(l, k); } if (c.cart) { c.cart.user = null; c.cart.v.set(c.cart.load); rest(c.cart); } w._p.hold(null); w._carry = null; w._cg = null; } if (w._fr) quit(w); }
export function seekCargo(w) {
  const C = canDo(w); for (const t of trucks) if (t.send && t.by === w.id && !t.driving && !t.hired && !t.go) { t.hired = w; w._fr = { t, st: 'sobe', px: t.x, pz: t.z, pr: t.ry }; w.path = null; return true; }
  for (const t of trucks) { if (t.who?.length ? !t.who.includes(w.id) : !C.carga) continue; if (!t.go || !ready(t) || loaders(t).length >= t.crew || !nextItem(t)) continue; const cart = carts.filter(c => !c.user && !volsOf(c.load)).sort((a, b) => b.T.slots.length - a.T.slots.length)[0] || null, D = depotOf(t.x, t.z); if (cart?.in) { cart.in = false; cart.x = D.x + 1; cart.z = D.z; cart.ry = 0; } if (cart) { cart.user = w.id; rest(cart); } w._cg = { t, D, cart, load: {}, st: cart ? 'cart' : 'busca', t0: 0 }; w._path = null; return true; } return false;
}
const go = (w, x, z, dt, v) => { w._path ||= route(w.x, w.z, x, z); if (!follow(w, w._path, dt, v, staff)) return false; w._path = null; return true; };
export function cargoStep(w, dt) {
  if (dt > .12) { const n = Math.ceil(dt / .1); for (let i = 0; i < n && (w._cg || w._fr); i++) cargoStep(w, dt / n); return; } if (w._fr) return haul(w, dt);
  const c = w._cg, t = c.t, l = bin(w), slots = space(w), k = c.cart?.T.v || .95; w._pose = null; w._sp = 0; if (!trucks.includes(t) || t.driving || t.hired || !atFarm(t)) return dropCargo(w); w._ry ??= 0;
  if (c.st === 'cart') { w.st = 'Buscando o carrinho'; const q = c.cart; if (go(w, q.x - Math.sin(q.ry) * q.T.off, q.z - Math.cos(q.ry) * q.T.off, dt, 2.9)) c.st = 'busca'; return; }
  if (c.st === 'busca') { w.st = `Indo ao estoque: ${c.D.name}`; w._carry = c.cart ? 'push' : null; const i = w.id % 3 - 1; if (go(w, c.D.x + Math.cos(c.D.b?.ry || 0) * i, c.D.z - Math.sin(c.D.b?.ry || 0) * i, dt, 3 * k)) { c.st = 'pega'; c.t0 = 0; } return; }
  if (c.st === 'pega') { w.st = 'Separando a carga'; w._carry = null; w._pose = 'sow'; if ((c.t0 += dt) < .4) return; c.t0 = 0; const q = volsOf(l) < slots && nextItem(t), n = q && pick(l, q, Math.min(VOL, t.order[q]), slots); if (n) { t.order[q] -= n; if (t.order[q] <= 0) delete t.order[q]; if (c.cart) c.cart.v.set(l); else w._p.hold(handBox(q)); } if (n && volsOf(l) < slots && nextItem(t)) return; if (q && !n && !kg(l)) t.why = `Faltam ${packName(q)} para embalar`; c.st = kg(l) ? 'leva' : 'fim'; return; }
  if (c.st === 'leva') { w.st = 'Levando ao caminhão'; w._carry = c.cart ? 'push' : 'carry'; if (!w._path) c.at = tail(t, w); if (go(w, ...c.at, dt, 2.7 * k)) { c.st = 'poe'; c.t0 = 0; } return; }
  if (c.st === 'poe') { w.st = 'Arrumando a carroceria'; w._ry += angDiff(w._ry, Math.atan2(t.x - w.x, t.z - w.z)) * Math.min(1, dt * 6); w._carry = null; w._pose = 'sow'; if ((c.t0 += dt) < (t.pal ? .32 : .55)) return; c.t0 = 0; const q = first(l), n = q && move(l, t.load, q, VOL, t.T.slots); if (n) { refresh(t); if (c.cart) c.cart.v.set(l); else w._p.hold(null); if (Math.hypot(w.x - G.px, w.z - G.pz) < 30) sfx('place', .4); return; } if (q) { backAll(l); c.cart?.v.set(l); w._p.hold(null); t.order = {}; } c.st = nextItem(t) ? 'busca' : 'fim'; return; }
  if (c.cart && !c.end) { w.st = 'Guardando o carrinho'; w._carry = 'push'; if (!go(w, c.D.x + 2 + w.id % 3, c.D.z - .4, dt, 2.8 * k)) return; c.end = 1; } dropCargo(w); w._wait = .5;
}
/** atrás do caminhão; se não couber, ao lado da carroceria */
function tail(t, w) { const i = loaders(t).indexOf(w), o = w._cg.cart ? w._cg.cart.T.off + .75 : .75, T = t.T, C = [[(i % 3 - 1) * .8, T.back - o], [T.W / 2 + o, T.bz - (i % 2) * 1.2], [-T.W / 2 - o, T.bz - (i % 2) * 1.2]]; for (const [a, b] of C) { const p = spot(t, a, b); if (lotAt(...p)?.owned && !G.blockedAt(...p)) return p; } return spot(t, ...C[0]); }
/* ---- motorista contratado: leva à cidade, espera a descarga e volta ---- */
const roadZ = x => 36.5 + Math.sin(x * .05) * .4;
function toCity(t) { const l = lotAt(t.x, t.z) || LOTS[0], s = l.south ? 1 : -1, gi = l.south ? l.z0 + 5 : l.z1 - 5; t.hide = true; const a = route(t.x, t.z, l.gateX, gi); t.hide = false; const i = [0, 1, 2].find(i => !trucks.some(o => o !== t && Math.hypot(o.x - CITY.dock[i][0], o.z - CITY.dock[i][1]) < 4)) ?? 1, P = [...a, [l.gateX, 36.5 + s * 6]]; for (let x = l.gateX + 5; x < CITY.gate - 5; x += 8) P.push([x, roadZ(x) + 1.3]); return [...P, [CITY.gate - 1, 33.5], [CITY.dock[i][0], 27], CITY.dock[i]]; }
function toFarm(t, f) { const l = lotAt(f.px, f.pz) || LOTS[0], s = l.south ? 1 : -1, gi = l.south ? l.z0 + 5 : l.z1 - 5, P = [[t.x + 3.4, 26], [CITY.gate + 1, 31.5]]; for (let x = CITY.gate - 5; x > l.gateX + 5; x -= 8) P.push([x, roadZ(x) - 1.3]); t.hide = true; const a = route(l.gateX, gi, f.px, f.pz); t.hide = false; return [...P, [l.gateX, 36.5 + s * 5], [l.gateX, gi], ...a]; }
function quit(w) { const f = w._fr, t = f.t; w._fr = null; w._path = null; t.hired = null; t.speed = 0; if (w._up) { w._up = false; scene.add(w._p.obj); [w.x, w.z] = spot(t, t.T.W / 2 + .8, t.T.seat[2]); w._p.obj.rotation.set(0, w._ry, 0); } t.send = false; sync(t); }
function autopilot(t, P, dt) {
  const [x, z] = P[0], dx = x - t.x, dz = z - t.z, l = Math.hypot(dx, dz), a = Math.atan2(dx, dz), d = angDiff(t.ry, a); if (l < (P.length === 1 ? .7 : 2.4) || (P.length > 1 && l < 5 && Math.abs(d) > 1.5)) P.shift(); let want = Math.abs(d) > .8 ? 2.2 : Math.abs(d) > .35 ? 4 : t.T.v * .8; if (P.length === 1) want = Math.min(want, 1 + l * .7); if (dead(t)) want = Math.min(want, 2);
  const s = Math.sin(t.ry), c = Math.cos(t.ry), chk = (px, pz) => { const u = px - t.x, v = pz - t.z, f = u * s + v * c, r = Math.abs(u * c - v * s); return f > 0 && f < t.T.front + 4.5 && r < t.T.W / 2 + .7; }; let stop = chk(G.px, G.pz) || trucks.some(o => o !== t && chk(o.x, o.z)); if (stop && (t.halt = (t.halt || 0) + dt) < 9) want = 0; else if (!stop) t.halt = 0; t.speed += clamp(want - t.speed, -14 * dt, 3.6 * dt); t.steer += (clamp(d, -.5, .5) - t.steer) * Math.min(1, dt * 6); t.ry += clamp(d, -1, 1) * Math.min(1, t.speed / 2) * dt * 1.35; t.x += Math.sin(t.ry) * t.speed * dt; t.z += Math.cos(t.ry) * t.speed * dt; t.y += (height(t.x, t.z) - t.y) * Math.min(1, dt * 10); t.pit *= .9; t.rol *= .9; running(t, dt); return !P.length;
}
function haul(w, dt) {
  const f = w._fr, t = f.t; w._pose = null; w._sp = 0; if (!trucks.includes(t) || t.driving) return quit(w);
  if (f.st === 'sobe') { w.st = 'Indo para o caminhão'; if (t.fuel < 12) refuelTruck(t); if (t.fuel < 12) { emit('toast', { t: `${w.name}: o caminhão está sem combustível para a viagem`, kind: 'warn' }); return quit(w); } f.at ||= spot(t, t.T.W / 2 + .9, t.T.seat[2]); if (!go(w, ...f.at, dt, 3)) return; w._up = true; t.o.add(w._p.obj); w._p.setTool(null); w._tn = null; w._p.obj.position.set(...t.T.seat); w._p.obj.rotation.set(0, 0, 0); f.P = toCity(t); f.st = 'ida'; tell(w, `saiu para a cidade com ${kg(t.load)} kg`); return; }
  if (f.st === 'ida') { w.st = 'Levando a carga à cidade'; if (autopilot(t, f.P, dt)) { t.speed = 0; unload(t); f.st = 'espera'; } }
  else if (f.st === 'espera') { w.st = 'Descarregando na cidade'; t.speed = 0; if (!kg(t.load) && !t.un) { f.P = toFarm(t, f); f.st = 'volta'; } }
  else if (f.st === 'volta') { w.st = 'Voltando da cidade'; if (autopilot(t, f.P, dt)) { f.st = 'vaga'; f.k = 0; } }
  else { f.k += dt; const k = Math.min(1, dt * 3); t.speed = 0; t.x += (f.px - t.x) * k; t.z += (f.pz - t.z) * k; t.ry += angDiff(t.ry, f.pr) * k; if (f.k > 2) { t.x = f.px; t.z = f.pz; t.ry = f.pr; tell(w, 'voltou da cidade'); quit(w); w._wait = 3; emit('save'); return; } }
  w.x = t.x; w.z = t.z; w._ry = t.ry; sync(t); if (t.o.visible) w._p.pose('sit', dt, 0, t.steer);
}
/* ---- loja ---- */
const lv = l => l > G.prog.level ? `Fase ${l}` : '', bx = (id, k, n, p, name, desc, thumb) => ({ id, name, desc: `${desc}. Você tem ${box[k]}`, thumb, price: p, buy: () => { box[k] += n; if (k === 'pal') share(); emit('inv'); } });
/** paletes comprados vão para os caminhões médio e grande */
export function share() { let n = box.pal; for (const t of [...trucks].sort((a, b) => b.T.cap - a.T.cap)) { const q = t.T.cols % 2 ? 0 : Math.min(n, Math.floor(t.T.cols / 2) * Math.floor(t.T.rows / 2)); t.pal = q; n -= q; refresh(t); } }
export const cargoShop = () => ({ g: 'Transporte', items: [
  ...Object.entries(CARTS).map(([k, T]) => { const n = carts.filter(c => c.t === k).length; return { id: 'c' + k, name: T.name, desc: `Leva ${T.cap} kg. ${T.desc}${n ? `. Você tem ${n}` : ''}`, thumb: T.model, price: T.price, own: n >= 4, lock: lv(T.level), buy: () => { const [x, z] = nearDepot(carts.filter(c => !c.in).length); addCart({ t: k, x, z, ry: 0, in: true }); if (!box.mad) { box.mad += 3; box.sac += 6; } emit('toast', { t: `${T.name} no depósito. Retire no Estoque, em Transporte.` }); } }; }),
  bx('bm', 'mad', 5, 60, '5 caixas de madeira', 'Para frutas, legumes, ovos e leite. 25 kg cada. Algumas quebram na viagem', 'caixa_mad'), bx('bp', 'pla', 5, 140, '5 caixas plásticas', 'Como as de madeira, mas não quebram', 'caixa_pla'), bx('bs', 'sac', 20, 50, '20 sacos para grãos', 'Milho, trigo, arroz, feijão, café, adubo. Um uso cada, 25 kg', 'saco_graos'), { ...bx('bq', 'pal', 2, 90, '2 paletes', 'Carga e descarga mais rápidas nos caminhões médio e grande', 'palete'), lock: lv(4) },
  ...Object.entries(TRUCKS).map(([k, T]) => ({ id: 't' + k, name: T.name, desc: `${T.desc}. Leva ${T.cap.toLocaleString('pt-BR')} kg, tanque de ${T.tank} litros`, thumb: T.model, price: T.price, own: trucks.some(t => t.t === k), lock: lv(T.level), buy: () => { const [x, z, ry] = bay(k); addTruck({ t: k, x, z, ry }); box.mad += 6; box.sac += 12; share(); emit('truck', k); emit('toast', { t: `${T.name} entregue no sítio, perto da porteira. Veio com 6 caixas e 12 sacos.` }); } }))] });
/* ---- laço, área de carga pintada e salvamento ---- */
let zone, zt = 0; onLoads(() => [...carts.map(c => c.load), ...trucks.map(t => t.load), ...staff.filter(w => w._cg && !w._cg.cart).map(w => w._cg.load), ...(hand() ? [hand()] : [])]);
export function initLogistics(s) {
  scene = s; initTrucks(s); initCity(s); G.tractor = () => V.owned && !V.driving ? { ...vpos(), ry: V.ry } : null; const m = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: .8, depthWrite: false }); zone = new THREE.Group(); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1, .03, 1), m); zone.add(b); } zone.visible = false; s.add(zone);
  on('unbuild', () => { for (const w of staff) if (w._cg) { w._cg.D = depotOf(w._cg.t.x, w._cg.t.z); w._path = null; } });
}
export function updateLogistics(dt) {
  updateTrucks(dt); updateCity(dt); runPour(dt); const c = pushing(); if (c) carry(c, G.px, G.pz, player.ry, dt, player.speed);
  for (const w of staff) { const q = w._cg?.cart; if (q && w._cg.st !== 'cart') { if (w._sp) carry(q, w.x, w.z, w._ry, dt, w._sp); q.o.visible = Math.hypot(q.x - G.px, q.z - G.pz) < 90; } }
  if ((zt -= dt) < 0) { zt = .3; for (const t of trucks) if (t.go) { if (!loaders(t).length && (!waiting(t) || !nextItem(t))) { const lack = Object.keys(t.order).filter(k => t.order[k] > 0); t.go = false; if (lack.length) emit('toast', { t: t.why || (inv[lack[0]] ? `Faltam ${packName(lack[0])} para embalar` : `Acabou no estoque: ${ITEMS[lack[0]].name.toLowerCase()}`), kind: 'warn' }); t.order = {}; if (kg(t.load)) { sfx('stage'); emit('toast', { t: `${t.T.name} carregado: ${kg(t.load)} kg` }); t.asked = false; if (t.by && staff.some(w => w.id === t.by)) { t.send = true; t.asked = true; } } emit('save'); } } }
  const z = trucks.filter(t => !t.driving && !t.hired && (ready(t) || atDock(t)) && (t.go || gap(t, G.px, G.pz) < 9)).sort((a, b) => gap(a, G.px, G.pz) - gap(b, G.px, G.pz))[0]; zone.visible = !!z; if (z) { const T = z.T, w = T.W / 2 + .8, a = T.front + .7, b = T.back - .7, m = (a + b) / 2, l = a - b, [q, r, u, v] = zone.children; zone.position.set(...[z.x, z.y + .06, z.z]); zone.rotation.set(-z.pit, z.ry, 0); q.position.set(-w, 0, m); r.position.set(w, 0, m); q.scale.set(.14, 1, l); r.scale.set(.14, 1, l); u.position.set(0, 0, a); v.position.set(0, 0, b); u.scale.set(w * 2 + .14, 1, .14); v.scale.set(w * 2 + .14, 1, .14); }
}
/** o que está no carrinho ou na mão de alguém volta ao estoque no arquivo salvo: nada some nem dobra */
export function saveInv(i) { const o = { ...i }, add = l => { for (const k in l) o[k] = (o[k] || 0) + l[k]; }; for (const w of staff) if (w._cg) add(bin(w)); if (hand() && !trucks.some(t => t.un)) add(hand()); return o; }
export function saveLog() {
  return { box: { ...box }, carts: carts.map(c => ({ t: c.t, x: c.x, z: c.z, ry: c.ry, in: c.in, load: c.user && c.user !== 'eu' ? {} : { ...c.load } })), city: saveCity(), trucks: saveTrucks(t => { const l = truckLoad(t); if (hand() && t === trucks.find(o => o.un)) for (const k in hand()) l[k] = (l[k] || 0) + hand()[k]; return l; }).map((o, i) => { const t = trucks[i]; for (const w of loaders(t)) for (const k in bin(w)) o.order[k] = (o.order[k] || 0) + bin(w)[k]; if (t.hired?._fr) Object.assign(o, { x: t.hired._fr.px, z: t.hired._fr.pz, ry: t.hired._fr.pr, send: kg(o.load) > 0 }); o.go = t.go; o.who = t.who; o.goal = t.goal; o.asked = t.asked; return o; }) };
}
export function loadLog(o) { if (!o) return; Object.assign(box, o.box); loadCity(o.city); for (const c of o.carts || []) addCart(c); for (const t of o.trucks || []) addTruck(t); share(); }
