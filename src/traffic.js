// TrafficSystem: carros, caminhões e carroças na estrada, gente na vila, atendente do mercado
// e clientes que param na frente do sítio com o pedido em cima da cabeça.
import * as THREE from 'three';
import { chatWith } from './visitors.js';
import { G, HALF, emit, on, LOTS, MARKET, clamp, damp, angDiff, cell, money } from './core.js';
import { model, thumb } from './assets.js';
import { height } from './terrain.js';
import { inv, take, ITEMS, qtd } from './inventory.js';
import { blocked } from './farming.js';
import { list, BUILDINGS } from './construction.js';
import { eco, price, sellable, forSale } from './economy.js'; import { cargoView } from './cargo.js';
import { addRep } from './reputation.js';
import { sfx } from './audio.js';
import * as FX from './effects.js';

BUILDINGS.banca = { name: 'Vendinha', w: 3.8, d: 2.8, xp: 80, desc: 'Você põe os produtos e ela vende sozinha, por mais que no mercado', quick: true, stages: [{ name: 'Base', madeira: 8, pedra: 2, rs: 0 }, { name: 'Balcão', madeira: 8, pedra: 0, rs: 0 }, { name: 'Toldo', madeira: 4, pedra: 0, rs: 60 }], solid: [[0, .6, .7, 1.7, .6, .4]] };
const KINDS = [['carro_a', 9.5, 2], ['carro_b', 10, 2], ['carro_c', 9, 2], ['carro_d', 10.5, 2], ['picape', 8.5, 2.5], ['caminhao', 7.5, 3.4], ['carroca', 2.7, 3.6]], LOOKS = [{ man: 1, hue: 210 }, { man: 1, hue: 28 }, { man: 1, hue: 120 }, { hair: 'cabelo_rabo', tint: '#3a2016', hue: 210 }, { hair: 'cabelo_cachos', tint: '#2b1a12', hue: 20, skin: '#c98f6a' }, { hair: 'cabelo_longo', tint: '#4a2a18', hue: 120 }, { hair: 'cabelo_rabo', tint: '#8d8580', hue: 330 }, { hair: 'chapeu', hue: 90, boy: 1 }];
const roadZ = x => 36.5 + Math.sin(x * .05) * .4, pick = a => a[Math.random() * a.length | 0]; let scene, cars = [], next = 3, clients = [], cWait = 45, walkers = [], seller = null, greet = 0;
export const initTraffic = s => { scene = s; };
function car(kind, dir, x) {
  const [k, v, len] = KINDS.find(q => q[0] === kind), o = new THREE.Group(), w = []; if (k === 'carroca') { const c = model('carroca'); c.rotation.y = Math.PI / 2; c.position.z = -1.6; const h = model('bicho_burro'); h.traverse(n => { if (n.name.startsWith('sela')) n.visible = false; }); h.position.z = 1.9; o.add(c, h); const legs = []; h.traverse(n => { if (/^pata/.test(n.name)) legs.push(n); }); o.userData.legs = legs; } else { const c = model(k); o.add(c); c.traverse(n => { if (/^roda/.test(n.name)) w.push(n); }); }
  scene.add(o); const c = { k, o, w, dir, x: x ?? -dir * (HALF - 9), z: 0, v, len, sp: v, ry: dir > 0 ? Math.PI / 2 : -Math.PI / 2, a: 0 }; c.z = roadZ(c.x) + dir * 1.25; cars.push(c); return c;
}
const drop = c => { scene.remove(c.o); cars.splice(cars.indexOf(c), 1); };
function ahead(c) { let m = 99; const chk = (x, z, r) => { const d = (x - c.x) * c.dir; if (d > 0 && d < 16 && Math.abs(z - c.z) < r) m = Math.min(m, d); }; const V = G.vehicle.pos(); chk(G.px, G.pz, 1.5); if (G.vehicle.owned) chk(V.x, V.z, 2.1); for (const t of G.trucks) if (Math.abs(t.z - 36.5) < 6) for (const o of [t.T.back, 0, t.T.front]) chk(t.x + Math.sin(t.ry) * o, t.z + Math.cos(t.ry) * o, 2.1); for (const o of cars) if (o !== c && !o.park) chk(o.x - o.dir * o.len * .5, o.z, 1.2); for (const p of clients) if (p.p.obj.visible) chk(p.x, p.z, 1.2); return m - c.len; }
function drive(c, dt) {
  if (c.wait) { c.sp = 0; } else {
    let want = c.v, tz = roadZ(c.x) + c.dir * 1.25; if (c.stop !== undefined) { const d = (c.stop - c.x) * c.dir; if (d < 16) { want = Math.min(want, Math.max(.7, d * .7)); if (d < 11) tz = c.pz; } if (d < .25) { c.wait = true; c.sp = 0; c.o.position.set(c.x, height(c.x, c.z), c.z); c.arrive?.(); return; } }
    const f = ahead(c); if (f < 7) { want = Math.min(want, Math.max(0, (f - 1.5) * 1.2)); if (want < .3 && !c.horn && Math.hypot(c.x - G.px, c.z - G.pz) < 18) { c.horn = 6; if (c.k !== 'carroca') sfx('horn', .6); } } if (c.horn) c.horn = Math.max(0, c.horn - dt); c.sp = damp(c.sp, want, want < c.sp ? 4 : 1.2, dt); const nz = damp(c.z, tz, c.sp > .3 ? 1.3 : 0, dt), dz = nz - c.z; c.z = nz; c.x += c.dir * c.sp * dt; c.ry += angDiff(c.ry, Math.atan2(c.dir * Math.max(.02, c.sp * dt), dz)) * Math.min(1, dt * 6);
  }
  c.a += c.sp * dt; const d = Math.hypot(c.x - G.fx, c.z - G.fz); c.o.visible = d < (G.low ? 75 : 130); c.o.position.set(c.x, height(c.x, c.z), c.z); c.o.rotation.y = c.ry; for (const w of c.w) w.rotation.x = c.a / .36; if (c.o.userData.legs) c.o.userData.legs.forEach((l, i) => { l.rotation.x = c.sp > .2 ? Math.sin(c.a * 2.6 + (i % 3 ? Math.PI : 0)) * .45 : 0; }); if (c.sp > 5 && d < 40 && Math.random() < dt * 6) FX.dust(c.x - c.dir * c.len * .8, height(c.x, c.z) + .2, c.z, 1);
}
/* ---- balão com o pedido ---- */
const imgs = {}; const pic = k => { if (!imgs[k]) { imgs[k] = new Image(); imgs[k].src = thumb(ITEMS[k].thumb); } return imgs[k]; };
function bubble(w) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false })); s.scale.set(1.5, .94, 1); s.position.y = 2.45; s.renderOrder = 9; const x = c.getContext('2d'); let last = '';
  s.userData.paint = () => { const p = Math.ceil(clamp(1 - w.t / w.max, 0, 1) * 20), im = pic(w.k), have = w.stall || inv[w.k] >= w.n, id = `${w.n}${p}${have}${im.complete}${w.mood}`; if (id === last) return; last = id; x.clearRect(0, 0, 256, 160); x.fillStyle = '#fffaf0'; x.strokeStyle = have ? '#2f9e8f' : '#c39a5a'; x.lineWidth = 8; x.beginPath(); const r = 26; x.moveTo(8 + r, 8); x.arcTo(248, 8, 248, 126, r); x.arcTo(248, 126, 8, 126, r); x.lineTo(146, 126); x.lineTo(128, 152); x.lineTo(110, 126); x.arcTo(8, 126, 8, 8, r); x.arcTo(8, 8, 248, 8, r); x.closePath(); x.fill(); x.stroke(); if (w.mood) { x.font = '800 64px "Baloo 2", sans-serif'; x.fillStyle = w.mood > 0 ? '#2f7d4a' : '#c4391f'; x.textAlign = 'center'; x.fillText(w.mood > 0 ? 'Valeu!' : 'Tchau', 128, 88); } else { x.fillStyle = '#cfe6c4'; x.beginPath(); x.arc(66, 58, 44, 0, 7); x.fill(); if (im.complete) x.drawImage(im, 22, 14, 88, 88); x.fillStyle = '#43301c'; x.font = '800 66px "Baloo 2", sans-serif'; x.textAlign = 'left'; x.fillText('×' + w.n, 118, 82); x.fillStyle = '#e6d9b8'; x.fillRect(24, 104, 208, 11); x.fillStyle = p > 8 ? '#2f9e8f' : p > 4 ? '#ffb52e' : '#d0402b'; x.fillRect(24, 104, 208 * p / 20, 11); } t.needsUpdate = true; }; return s;
}
/* ---- vendinha: só vende o que você puser no balcão, e vende sozinha ---- */
export const STALL = 120; export const stall = b => b.data.st ||= {}; export const stallSum = b => Object.values(stall(b)).reduce((a, n) => a + n, 0);
G.restall = (b, k, n) => stock(b, k, n);
export function stock(b, k, n) { if (n > 0) { const M = b.data.menu ||= []; if (!M.includes(k)) M.push(k); } else if (-n >= (stall(b)[k] || 0) && b.data.menu) b.data.menu = b.data.menu.filter(q => q !== k); const s = stall(b); if (n > 0) { n = Math.min(n, forSale(k), STALL - stallSum(b)); if (n <= 0) return; inv[k] -= n; s[k] = (s[k] || 0) + n; } else { n = Math.min(-n, s[k] || 0); s[k] -= n; if (!s[k]) delete s[k]; inv[k] += n; } emit('inv'); emit('save'); b._v = null; }
on('unbuild', b => { if (b.type === 'banca') for (const k in b.data.st || {}) inv[k] += b.data.st[k]; });
function showStall(b) { const s = stall(b), id = Object.keys(s).map(k => k + Math.ceil(s[k] / 25)).join(); if (b._v === id && b._g?.parent) return; b._v = id; if (!b._g?.parent) { b._g = new THREE.Group(); b.obj.add(b._g); b._cv = cargoView(b._g, [[-1.35, .1, 1.35], [-.8, .1, 1.35], [-.25, .1, 1.35], [.3, .1, 1.35], [.85, .1, 1.35], [1.4, .1, 1.35], [-1.1, .38, 1.3], [-.52, .38, 1.3], [.02, .38, 1.3], [.57, .38, 1.3]], .95); } b._cv.set(s); }
function stallSale(c) { const s = stall(c.stall), q = Math.min(c.n, s[c.k] || 0); if (!q) { c.mood = -1; c.st = 'volta'; c.t2 = 0; return; } const at = G.time - (G.clerkOn ?? -99) < 3, pay = Math.max(1, Math.round(c.pay * q / c.n * (at ? 1.1 : 1))); s[c.k] -= q; if (!s[c.k]) delete s[c.k]; eco.earn(pay); emit('sold', { k: c.k, n: q, v: pay }); G.prog.add(3 + q); emit('client'); emit('toast', { t: `Vendinha: ${qtd(c.k, q)} por ${money(pay)}` }); if (!stallSum(c.stall)) emit('toast', { t: 'A vendinha ficou vazia. Ponha mais produtos.', kind: 'warn' }); c.mood = 1; c.st = 'volta'; c.t2 = 0; }
export const stand = () => list.find(b => b.type === 'banca' && b.done);
const spots = i => { const b = stand(); if (b) { const c = Math.cos(b.ry), s = Math.sin(b.ry), x = (i - 1) * 1.5, z = 2.35 + (i % 2) * .5; return [b.x + x * c + z * s, b.z - x * s + z * c, Math.atan2(-s, -c)]; } const l = LOTS[0]; return [l.gateX + 1.2 + i * 1.5, 28.9, Math.PI]; }; /* sem vendinha, o cliente espera do lado de fora do portão */
function wish() {
  const S = stand(); if (S) { const s = stall(S), k = pick(Object.keys(s).filter(G.folkBuys)); if (!k) return null; return [k, clamp(Math.round((30 + G.prog.level * 28) * (.5 + Math.random()) / ITEMS[k].price), 1, Math.min(16, s[k]))]; }
  const own = sellable.filter(k => inv[k] > 0 && !['palha', 'madeira', 'pedra'].includes(k) && G.folkBuys(k)), can = ['milho', ...G.folkMeat(), ...(G.count('galinheiro') ? ['ovo', 'ovo'] : []), ...(G.count('curral') ? ['leite', 'leite'] : []), ...(G.count('aprisco') ? ['la', 'leite_cabra'] : []), ...['laranja', 'manga', 'goiaba', 'banana'].filter(f => G.count('pe_' + f))], k = own.length && Math.random() < .7 ? pick(own) : pick(can), cost = ITEMS[k].price, n = clamp(Math.round((30 + G.prog.level * 28) * (.5 + Math.random()) / cost), 1, 16); return [k, n];
}
export function spawnClient(k, n) { // chega de carro, estaciona no acostamento e vem a pé
  const l = LOTS[0], used = clients.map(c => c.i), i = [0, 1, 2].find(q => !used.includes(q)); if (i === undefined) return null; const w = k ? [k, n] : wish(); if (!w) return null; const dir = Math.random() < .5 ? 1 : -1, c = car(pick(KINDS)[0], dir, l.gateX - dir * 58); if (dir < 0) c.z = roadZ(c.x) - 1.25;
  const cl = { i, k: w[0], n: w[1], c, st: 'carro', t: 0, max: stand() ? 150 : 110, x: 0, z: 0, ry: 0, mood: 0, pay: Math.round(w[1] * price(w[0]) * (stand() ? 1.55 : 1.35)) + 2 }; { const S = stand(); if (S && (stall(S)[cl.k] || !k)) cl.stall = S; } cl.p = G.makePerson(pick(LOOKS)); cl.p.obj.visible = false; scene.add(cl.p.obj); cl.b = bubble(cl); cl.b.visible = false; cl.p.obj.add(cl.b);
  c.stop = l.gateX + [7, 12.5, -7][i] + 0; c.pz = 32.4; c.arrive = () => { cl.st = 'vem'; cl.x = c.x; cl.z = c.z - 1.4; sfx('door'); cl.p.obj.visible = true; }; clients.push(cl); return cl;
}
const path = c => { const l = LOTS[0], [sx, sz, sr] = spots(c.i); return c.z > 27.5 && stand() ? [l.gateX + clamp(c.x - l.gateX, -1.5, 1.5), c.z > 29.2 ? 28.9 : 26.4] : [sx, sz, sr]; };
export const clientPay = (c, q) => Math.max(1, Math.round(c.pay * q / c.n * (q < c.n ? .85 : 1)));
export function serve(c, q = c.n) {
  if (c.st !== 'pede') return; if (q < 1 || !take(c.k, q)) { sfx('error'); return emit('toast', { t: `Falta ${qtd(c.k, c.n - inv[c.k])}`, kind: 'warn' }); } const all = q >= c.n, pay = clientPay(c, q), tip = all && c.t < c.max * .35 ? Math.ceil(c.pay * .15) : 0; eco.earn(pay + tip); emit('sold', { k: c.k, n: q, v: pay }); G.prog.add(6 + q); if (all) { emit('client'); addRep(2); }
  FX.confetti(c.x, height(c.x, c.z) + 2, c.z); if (tip) emit('toast', { t: `Atendimento rápido: gorjeta de ${money(tip)}` }); if (all) { c.mood = 1; c.st = 'volta'; c.t2 = 0; } else { c.pay = Math.max(1, Math.round(c.pay * (c.n - q) / c.n)); c.n -= q; c.t = Math.max(0, c.t - c.max * .3); emit('toast', { t: `Levou ${q}. Ainda quer ${qtd(c.k, c.n)}.` }); }
}
export function clientAction(x, z) {
  let r = null; for (const c of clients) {
    const bye = c.st === 'volta' && c.mood < 0; if (c.stall || c.st !== 'pede' && !bye) continue; const d = Math.hypot(c.x - x, c.z - z); if (d > 3.6 || (r && d > r.q)) continue; const ok = inv[c.k] >= c.n;
    r = { q: d, d: .12, label: bye ? 'Chamar o cliente de volta' : ok ? `Entregar ${qtd(c.k, c.n)}: ${money(c.pay)}` : inv[c.k] ? `Pede ${qtd(c.k, c.n)}: vender só uma parte` : `Falar com o cliente (pede ${qtd(c.k, c.n)})`, act: () => { if (bye) { c.mood = 0; c.st = 'vem'; c.b.visible = true; c.back = 1; sfx('bell', .5); } else if (ok) serve(c); else { G.cli = c; emit('open', 'cliente'); } } };
  } return r;
}
/** gente da vila: dá para puxar conversa */
export function townAction(x, z) { let r = null; walkers.forEach((w, i) => { if (!w.p.obj.visible) return; const d = Math.hypot(w.x - x, w.z - z); if (d < 2.4 && (!r || d < r.q)) r = { q: d, d: d - 1.6, label: `Falar com ${['Bento', 'Rosana', 'Dona Filó'][i]}`, act: () => { w.g = null; w.w = 8; chatWith(['Bento', 'Rosana', 'Dona Filó'][i]); } }; }); return r; }
function walk(o, tx, tz, v, dt) { const dx = tx - o.x, dz = tz - o.z, l = Math.hypot(dx, dz); if (l < .25) return false; const a = Math.atan2(dx, dz); let go = a; if (o.z < 26) for (const q of [0, .6, -.6, 1.2, -1.2, 1.9, -1.9]) { const c = cell(o.x + Math.sin(a + q) * .9, o.z + Math.cos(a + q) * .9); if (c < 0 || !blocked[c]) { go = a + q; break; } } const s = Math.min(l, v * dt); o.x += Math.sin(go) * s; o.z += Math.cos(go) * s; o.ry += angDiff(o.ry, go) * Math.min(1, dt * 8); return true; }
export function updateTraffic(dt) {
  const day = G.hour > 6 && G.hour < 19.5, L = LOTS[0]; if ((next -= dt) < 0) { next = (day ? 7 : 22) + Math.random() * 14; if (cars.length < (G.low ? 5 : 9)) car(pick(KINDS)[0], Math.random() < .5 ? 1 : -1); } for (const c of [...cars]) { drive(c, dt); if (Math.abs(c.x) > HALF - 8) drop(c); }
  if (day && G.hour > 7 && G.hour < 18 && G.prog.mission > 1 && clients.length < (stand() ? 3 : 1) && (cWait -= dt) < 0) { cWait = ((stand() ? 28 : 75) + Math.random() * (stand() ? 35 : 70)) * (G.repFlow?.() ?? 1); spawnClient(); }
  { const S = stand(); if (S) showStall(S); }
  for (const c of [...clients]) {
    let sp = 0; const o = c.p.obj; if (c.st === 'carro') continue; const far = Math.hypot(c.x - G.px, c.z - G.pz) > 85;
    if (c.st === 'vem') { const g = path(c); if (walk(c, g[0], g[1], 2.5, dt)) sp = 2.5; else if (g.length > 2) { c.st = 'pede'; c.t = c.back ? c.max * .55 : 0; c.back = 0; c.b.visible = true; sfx('bell', clamp(1 - Math.hypot(c.x - G.px, c.z - G.pz) / 70, .15, .8)); if (!c.stall) emit('toast', { t: `Cliente no portão: ${qtd(c.k, c.n)}` }); } }
    else if (c.st === 'pede') { c.t += dt; if (c.stall && c.t > 4) { list.includes(c.stall) ? stallSale(c) : c.stall = null; continue; } const g = spots(c.i), near = Math.hypot(c.x - G.px, c.z - G.pz) < 6; c.ry += angDiff(c.ry, near ? Math.atan2(G.px - c.x, G.pz - c.z) : g[2]) * Math.min(1, dt * 4); if (c.t > c.max || G.hour > 19) { if (!c.stall && c.t > c.max) addRep(-2, 'Um cliente cansou de esperar no portão.'); c.mood = -1; c.st = 'volta'; c.t2 = 0; } }
    else { c.t2 += dt; if (c.t2 > 1.1) { const g = c.z < 28.6 ? [L.gateX + clamp(c.x - L.gateX, -1.5, 1.5), c.z < 26 && Math.abs(c.x - L.gateX) > 1.6 ? 26 : 28.9] : [c.c.x, c.c.z - 1.4]; if (walk(c, g[0], g[1], 2.6, dt)) sp = 2.6; else if (g[1] > 29.5) { scene.remove(o); c.b.material.map.dispose(); clients.splice(clients.indexOf(c), 1); c.c.wait = false; c.c.stop = undefined; sfx('door', .4); continue; } if (c.t2 > 4) c.b.visible = false; } }
    o.visible = !far; o.position.set(c.x, height(c.x, c.z), c.z); o.rotation.y = c.ry; c.b.userData.paint(); { const q = G.near(o.position); c.b.scale.set(1.3 * q, .81 * q, 1); c.b.position.y = 2.05 + .4 * q; c.b.material.opacity = G.indoor ? 0 : 1; } c.p.pose(sp ? 'walk' : 'idle', dt, sp);
  }
  // atendente e gente na vila
  if (!seller) { seller = { p: G.makePerson({ hair: 'cabelo_cachos', tint: '#5a3018', hue: 175 }), x: MARKET.x + 1.5, z: MARKET.z - 2.95, ry: Math.PI }; scene.add(seller.p.obj); for (let i = 0; i < (G.low ? 1 : 3); i++) { const w = { p: G.makePerson(LOOKS[i * 2 + 1]), x: MARKET.x - 8 + i * 9, z: 43 + i, ry: 0, g: null, w: i * 2 }; scene.add(w.p.obj); walkers.push(w); } }
  { const s = seller, d = Math.hypot(G.px - s.x, G.pz - s.z), o = s.p.obj; o.visible = d < 75; if (o.visible) { s.ry += angDiff(s.ry, d < 7 ? Math.atan2(G.px - s.x, G.pz - s.z) : Math.PI) * Math.min(1, dt * 4); o.position.set(s.x, height(MARKET.x, MARKET.z) + .3, s.z); o.rotation.y = s.ry; s.hi = Math.max(0, (s.hi || 0) - dt); s.p.pose(s.hi > 0 ? 'hold' : 'idle', dt, 0); if (d < 4.5 && greet <= 0) { greet = 60; s.hi = 1.2; emit('toast', { t: `Dona Neusa: "${pick(['Bem-vindo! O que vai levar hoje?', 'Chegou coisa fresquinha, pode olhar!', 'Bom te ver! Trouxe o que para vender?'])}"` }); } greet -= dt; } }
  for (const w of walkers) { const o = w.p.obj, d = Math.hypot(G.px - w.x, G.pz - w.z); o.visible = day && d < 75; if (!o.visible) continue; w.w -= dt; if (!w.g || w.w < 0) { w.w = 5 + Math.random() * 9; w.g = Math.random() < .35 ? null : [MARKET.x - 12 + Math.random() * 24, 42.6 + Math.random() * 3.2]; } const go = w.g && walk(w, w.g[0], w.g[1], 1.25, dt); o.position.set(w.x, height(w.x, w.z), w.z); o.rotation.y = w.ry; w.p.pose(go ? 'walk' : 'idle', dt, go ? 1.25 : 0); }
}
G.clients = clients;
