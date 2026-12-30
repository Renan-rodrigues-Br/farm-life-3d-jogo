// DeliverySystem: mercado da cidade com demanda que muda por dia, contratos com prazo e descarga de caminhões.
import * as THREE from 'three';
import { gente } from './povo.js';
import { G, emit, on, CITY, clamp, money, angDiff } from './core.js';
import { model } from './assets.js';
import { height } from './terrain.js';
import { chatWith } from './visitors.js';
import { initTown } from './town.js';
import { fixedBox } from './physics.js';
import { inv, ITEMS, qtd } from './inventory.js';
import { eco } from './economy.js';
import { CARGO, BAGS_OF, VOL, box, vols, volsOf, kg, cargoView, move, first } from './cargo.js';
import { trucks, TRUCKS, atDock, spot, refresh } from './trucks.js';
import { route, follow, SOLID } from './route.js';
import { sfx } from './audio.js';
import * as FX from './effects.js';
export const city = { day: 0, dem: {}, offers: [], deals: [], uid: 1 }; export const FEE = .03, MAX_DEALS = 3, FINE = .1;
const pickOne = a => a[Math.random() * a.length | 0], WHO = ['Restaurante Central', 'Rede Bom Preço', 'Padaria Imperial', 'Hospital da Cidade', 'Escolas do Município', 'Hotel Bela Vista', 'Feira do Produtor', 'Fábrica de Alimentos'];
/* ---- demanda: cada produto tem preço do dia e um limite; passou dele, o preço cai ---- */
export function cityDay() {
  city.day = G.day; for (const k of CARGO) { const o = city.dem[k], want = Math.max(50, Math.round((.55 + Math.random() * .95) * 6500 / ITEMS[k].price / 25) * 25); city.dem[k] = { want, got: Math.round((o?.got || 0) * .15), m: +(1.12 + Math.random() * .34).toFixed(2) }; }
  for (const d of [...city.deals]) if (G.day > d.due) { city.deals.splice(city.deals.indexOf(d), 1); const v = Math.min(eco.money, Math.round(d.pay * d.left / d.n * FINE)); eco.money -= v; emit('money', -v); emit('toast', { t: `Contrato vencido com ${d.who}. Multa: ${money(v)}`, kind: 'warn' }); }
  const cap = Math.max(300, ...trucks.map(t => t.T.cap)), can = CARGO.filter(k => ITEMS[k].price > 5 && !['madeira', 'pedra', 'palha'].includes(k) && !/^racao/.test(k) && (inv[k] > 0 || ['milho', 'trigo', 'tomate', 'cenoura'].includes(k)));
  city.offers = Array.from({ length: 3 }, () => { const k = pickOne(can), n = clamp(Math.round(cap * (.25 + Math.random() * .6) * Math.min(1, 14 / ITEMS[k].price) / 25) * 25, 50, 2500); return { id: city.uid++, who: pickOne(WHO), k, n, left: n, pay: Math.round(n * ITEMS[k].price * (1.5 + Math.random() * .25)), days: 2 + (Math.random() * 3 | 0) }; });
}
export const cityPrice = k => { const d = city.dem[k]; return Math.max(1, Math.round(ITEMS[k].price * d.m * (d.got < d.want ? 1 : .55))); };
export function cityValue(k, n) { const d = city.dem[k], a = clamp(d.want - d.got, 0, n), p = ITEMS[k].price * d.m; return a * p + (n - a) * p * .55; }
export function accept(o) { if (city.deals.length >= MAX_DEALS) return sfx('error'); city.offers.splice(city.offers.indexOf(o), 1); city.deals.push({ ...o, due: G.day + o.days, res: true }); sfx('stage'); emit('toast', { t: `Contrato fechado com ${o.who}: ${qtd(o.k, o.n)} até o dia ${G.day + o.days}` }); emit('save'); }
/** o que está separado para contratos e ainda não embarcou: ninguém vende */
export const reserved = k => { let n = 0; for (const d of city.deals) if (d.res && d.k === k) n += d.left; if (!n) return 0; for (const t of trucks) n -= t.load[k] || 0; return clamp(n, 0, inv[k]); };
/* ---- descarga ---- */
const un = t => t.un ||= { on: false, got: {}, pay: 0, deal: 0, vc: 0, vs: 0 };
export function receive(t, k, n, auto) {
  const u = un(t); let v = 0, q = n; for (const d of [...city.deals]) { if (d.k !== k || q <= 0) continue; const a = Math.min(q, d.left), p = d.pay * a / d.n; d.left -= a; q -= a; v += p; u.deal += p; if (d.left <= 0) { city.deals.splice(city.deals.indexOf(d), 1); G.prog.add(60 + Math.round(d.n / 5)); emit('dealdone', d); emit('toast', { t: `Contrato cumprido: ${d.who}!` }); sfx('fanfare'); } }
  if (q > 0) { v += cityValue(k, q); city.dem[k].got += q; } u.got[k] = (u.got[k] || 0) + n; u.pay += v * (auto ? 1 - FEE : 1); if (BAGS_OF.has(k)) u.vs += n / VOL; else u.vc += n / VOL;
}
export function settle(t) {
  const u = t.un; t.un = null; if (!u || !kg(u.got)) return; const pay = Math.round(u.pay); eco.earn(pay); for (const k in u.got) emit('sold', { k, n: u.got[k], v: 0 }); G.prog.add(10 + Math.round(kg(u.got) / 12)); const lost = Math.min(box.mad, Math.round(u.vc * box.mad / Math.max(1, box.mad + box.pla) * .06)), sac = Math.min(box.sac, Math.ceil(u.vs - .01)); box.mad -= lost; box.sac -= sac;
  G.note = { got: u.got, pay, deal: Math.round(u.deal), lost, sac, truck: t.T.name }; sfx('fanfare'); if (!t.hired && Math.hypot(t.x - G.px, t.z - G.pz) < 32 && G.mode === 'play') emit('open', 'nota'); else emit('toast', { t: `Entrega na cidade: ${kg(u.got)} kg por ${money(pay)}` }); emit('delivered', { t, pay, hired: !!t.hired, kg: kg(u.got) }); emit('save');
}
export function unload(t) { if (!atDock(t) || !kg(t.load)) return sfx('error'); un(t).on = true; t.speed = 0; sfx('bell'); emit('toast', { t: 'Os funcionários do mercado começaram a descarga' }); }
export const inHand = t => crew.reduce((a, w) => a + (w.t === t ? kg(w.load) : 0), 0);
/* ---- cenário e equipe do mercado ---- */
let scene, crew = []; const SLOT8 = []; for (let y = 0; y < 2; y++) for (let r = 0; r < 3; r++) for (const x of [-.25, .25]) SLOT8.push([x, .39 + y * .28, .09 + r * .45]);
export function initCity(s) {
  scene = s; const put = (k, x, z, ry = 0) => { const o = model(k); o.position.set(x, .2, z); o.rotation.y = ry; scene.add(o); }; put('mercado_cidade', CITY.x, CITY.z); fixedBox(CITY.x, 2.5, CITY.z + .7, 12.3, 3.5, 4.7); SOLID.push([CITY.x - 12.3, CITY.z - 4, CITY.x + 12.3, CITY.z + 5.6]);
  put('bomba', pumpXZ[0], pumpXZ[1], Math.PI / 2); fixedBox(pumpXZ[0], 1, pumpXZ[1], .5, 1.2, .7); put('barris', 174.5, 16.5, .4); put('fardo', 174, 30, .3); initTown(s);
  const b = document.createElement('canvas'); b.width = 1024; b.height = 140; const x = b.getContext('2d'); x.fillStyle = '#17392c'; x.fillRect(0, 0, 1024, 140); x.fillStyle = '#fff6dc'; x.font = '800 92px "Baloo 2", sans-serif'; x.textAlign = 'center'; x.fillText('MERCADO DA CIDADE', 512, 102); const t = new THREE.CanvasTexture(b); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.28, .14), new THREE.MeshStandardMaterial({ map: t })); m.position.set(CITY.x, 6.7, CITY.z + 4.15); scene.add(m);
  // vagas pintadas no pátio
  const ln = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: .85, depthWrite: false }), bar = (cx, cz, w, d) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), ln); o.position.set(cx, .245, cz); o.renderOrder = 1; scene.add(o); }; for (const [cx, cz] of CITY.dock) { bar(cx - 1.95, cz, .14, 9.4); bar(cx + 1.95, cz, .14, 9.4); bar(cx, cz - 4.7, 4, .14); bar(cx, cz + 4.7, 4, .14); }
  const L = [gente(51, { povo: 'h', cab: 'casual2', corpo: 'worker', pernas: 'worker', pes: 'worker', cor: { pele: '#8f5b3a', p1: '#33475c', c1: '#17704a', c2: '#f2efe6', bone: '#17392c' }, extra: ['bone'] }), gente(52, { povo: 'm', cab: 'adventurer', corpo: 'worker', pernas: 'worker', pes: 'worker', cor: { pele: '#d49a6a', p1: '#33475c', c1: '#17704a', c2: '#f2efe6' }, extra: ['rabo'] }), gente(53, { povo: 'h', cab: 'worker', corpo: 'worker', pernas: 'worker', pes: 'worker', cor: { pele: '#e6b088', p1: '#33475c', c1: '#17704a', c2: '#f2efe6' }, extra: [] })]; L.forEach((k, i) => { const p = G.makePerson(k), c = model('plataforma'); c.visible = false; scene.add(p.obj, c); crew.push({ i, p, c, v: cargoView(c, SLOT8, .86), load: {}, x: 152 + i * 9, z: 16.2, hx: 152 + i * 9, hz: 16.2, _ry: 0, st: 'casa' }); });
}
const pumpXZ = [148.2, 31.5];
const busy = () => trucks.find(t => t.un?.on && atDock(t) && !t.driving && kg(t.load) > 0);
function work(w, dt) {
  w._sp = 0; w.act = false; const t = w.t;
  if (w.st === 'casa') { const b = busy(); if (b) { w.t = b; w.st = 'vai'; w.path = null; return; } w.t = null; if (Math.hypot(w.hx - w.x, w.hz - w.z) > .6) { w.path ||= route(w.x, w.z, w.hx, w.hz); if (follow(w, w.path, dt, 2, crew)) w.path = null; } else w._ry += angDiff(w._ry, 0) * Math.min(1, dt * 3); return; }
  if (w.st === 'vai') { if (t.driving || !atDock(t) || !kg(t.load)) { w.st = 'casa'; w.path = null; return; } if (!w.path) { const [x, z] = spot(t, (w.i - 1) * 1.1, t.T.back - 2.1); w.path = route(w.x, w.z, x, z); } if (follow(w, w.path, dt, 2.5, crew)) { w.path = null; w.st = 'pega'; w.t0 = 0; } return; }
  if (w.st === 'pega') { w.act = true; const [x, z] = spot(t, 0, 0); w._ry += angDiff(w._ry, Math.atan2(x - w.x, z - w.z)) * Math.min(1, dt * 6); if ((w.t0 += dt) < (t.pal ? .14 : .26)) return; w.t0 = 0; const k = !t.driving && atDock(t) && first(t.load); if (k && volsOf(w.load) < SLOT8.length && move(t.load, w.load, k, VOL, SLOT8.length)) { refresh(t); w.v.set(w.load); if (Math.hypot(w.x - G.px, w.z - G.pz) < 30) sfx('place', .25); return; } w.st = kg(w.load) ? 'leva' : 'casa'; return; }
  if (w.st === 'leva') { if (!w.path) w.path = route(w.x, w.z, CITY.doors[w.i][0], CITY.doors[w.i][1] + .8); if (follow(w, w.path, dt, 2.2, crew)) { w.path = null; w.st = 'poe'; w.t0 = 0; } return; }
  if (w.st === 'poe') { w.act = true; if ((w.t0 += dt) < .16) return; w.t0 = 0; const k = first(w.load); if (k) { const n = Math.min(VOL, w.load[k]); w.load[k] -= n; if (!w.load[k]) delete w.load[k]; receive(t, k, n, true); w.v.set(w.load); return; } w.st = 'vai'; if (!kg(t.load) || t.driving || !atDock(t)) { w.st = 'casa'; if (!inHand(t)) settle(t); } }
}
export function updateCity(dt) {
  if (city.day !== G.day) cityDay(); const near = Math.hypot(CITY.x - G.px, 20 - G.pz) < (G.low ? 70 : 100), day = G.hour > 6 && G.hour < 19.5;
  for (const w of crew) { const n = dt > .12 ? Math.ceil(dt / .1) : 1; for (let i = 0; i < n; i++) work(w, dt / n); const on = near && (day || w.st !== 'casa'); w.p.obj.visible = on; w.c.visible = on && w.st !== 'casa'; if (!on) continue; const y = height(w.x, w.z); w.p.obj.position.set(w.x, y, w.z); w.p.obj.rotation.y = w._ry; if (w.st !== 'casa') { w.c.position.set(w.x + Math.sin(w._ry) * .74, y, w.z + Math.cos(w._ry) * .74); w.c.rotation.y = w._ry; } w.p.pose(w.st === 'casa' ? (w._sp ? 'walk' : 'idle') : w.act ? 'sow' : 'push', dt, w._sp, w.act ? (G.time * 1.6) % 1 : 0, 'plat'); }
  for (const t of trucks) if (t.un && !t.un.on && kg(t.un.got) && (t.driving || !atDock(t) || !kg(t.load)) && !inHand(t) && !G.load) settle(t);
}
/** o caminhão saiu no meio: o que já foi entregue é pago e o resto continua na carroceria */
on('drive', d => { if (d) for (const t of trucks) if (t.driving && t.un?.on) t.un.on = false; });
export const saveCity = () => ({ ...city }); export const loadCity = o => { if (o) Object.assign(city, o); };
/** carga que está no carrinho dos funcionários do mercado conta como ainda no caminhão ao salvar */
export const truckLoad = t => { const l = { ...t.load }; for (const w of crew) if (w.t === t) for (const k in w.load) l[k] = (l[k] || 0) + w.load[k]; return l; };

/** os carregadores e o conferente do mercado também conversam */
const NM = ['Jorge', 'Sandra', 'Valdir'], CH = [['Aqui a gente descarrega qualquer caminhão em minutos.', [['Equipe boa!', 'Pare numa das vagas amarelas que a gente já começa.'], ['Já vi trabalhando.', 'Volte com o caminhão cheio, então!']]], ['Os contratos ficam no quadro do mercado, já olhou?', [['Vou olhar agora.', 'Contrato paga melhor que a venda do dia.'], ['Ainda não tenho caminhão.', 'Dá para comprar um a partir da fase 3.']]]];
export function crewTalk(x, z) { for (const w of crew) { if (!w.p.obj.visible || w.st !== 'casa' || Math.hypot(w.x - x, w.z - z) > 2.2) continue; return { d: Math.hypot(w.x - x, w.z - z) - 1.4, label: `Conversar com ${NM[w.i]}`, act: () => chatWith(NM[w.i], ...CH[Math.random() * CH.length | 0]) }; } return null; }
