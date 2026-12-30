// TownSystem: o bairro da cidade (avenida, praça, igreja, comércio, escola, prefeitura), gente passeando e o que dá para fazer em cada porta.
import * as THREE from 'three';
import { G, CITY, emit, on, clamp, angDiff, money } from './core.js';
import { model } from './assets.js';
import { fixedBox, drop } from './physics.js';
import { SOLID } from './route.js';
import { inv, fri, take, give, ITEMS, qtd } from './inventory.js';
import { eco, price, forSale } from './economy.js';
import { vit } from './survival.js';
import { addRep } from './reputation.js';
import { chatWith } from './visitors.js';
import { initView, updateView } from './cityview.js';
import { sfx } from './audio.js';
let nodes = {}, sites = {}; export const O = { x: CITY.x - 1, z: -16 }; const Y = .2, at = (x, z) => [O.x + x, O.z + z];
/* porta de cada prédio, em coordenadas do mundo */
export const DOORS = { padaria: at(-10.3, -5.6), prefeitura: at(13.4, -4.6), escola: at(-8, -24.3), igreja: at(1, -18.2), farmacia: at(-11, 5.4), banco: at(-.9, 5.4), sorveteria: at(4.9, 5.4), posto: at(12.2, 5.4) };
export const NAMES = { padaria: 'Padaria', prefeitura: 'Prefeitura', escola: 'Escola', igreja: 'Igreja e praça', farmacia: 'Farmácia', sorveteria: 'Sorveteria', posto: 'Posto de saúde' };
export const SHOPS = { padaria: ['Padaria', 'Pão quentinho e café para levar', [['pao', 9], ['cafe', 10], ['bolo', 26], ['pamonha', 14]]], farmacia: ['Farmácia', 'Para os seus bichos', [['remedio', 58], ['suplemento', 27]]], sorveteria: ['Sorveteria', 'Tome um sorvete e venda as suas frutas', []] };
/* ---- a cidade cresce com o que você vende, compra, doa e investe nela ---- */
export const STAGE = [['Vilarejo', 0, 'Padaria, prefeitura, igreja e farmácia'], ['Vila', 60, 'Escola e casas para alugar'], ['Cidade pequena', 180, 'Sorveteria e posto de saúde'], ['Cidade', 400, 'Banco e ruas cheias de gente'], ['Cidade modelo', 800, 'Festa na avenida e negócios rendendo mais']];
const BUILT = { padaria: 0, prefeitura: 0, igreja: 0, farmacia: 0, escola: 1, casa1: 1, casa2: 1, casa3: 1, sorveteria: 2, posto: 2, banco: 3, festa: 4 }; export const isBuilt = k => town.lv >= (BUILT[k] ?? 0);
export const progress = () => { const a = STAGE[town.lv][1], n = STAGE[town.lv + 1]; return n ? (town.pts - a) / (n[1] - a) : 1; };
export function grow(v) { town.pts += v; while (STAGE[town.lv + 1] && town.pts >= STAGE[town.lv + 1][1]) { town.lv++; sfx('fanfare'); emit('cityup', STAGE[town.lv]); G.prog.add(60 * town.lv); town.fresh = 1; } raise(); emit('city'); }
/* ---- negócios: compre, melhore e receba todo dia; o grupo completo rende 50% a mais ---- */
export const BIZ = { padaria: ['Padaria', 'Comércio', 4200], farmacia: ['Farmácia', 'Saúde', 5600], sorveteria: ['Sorveteria', 'Comércio', 7800], posto: ['Clínica', 'Saúde', 9500], casa1: ['Casa rosa', 'Aluguel', 5200], casa2: ['Casa azul', 'Aluguel', 5800], casa3: ['Casa verde', 'Aluguel', 5200], banco: ['Banco', 'Finanças', 32000] };
const group = g => Object.keys(BIZ).filter(k => BIZ[k][1] === g); export const mono = g => group(g).length > 1 && group(g).every(k => town.own[k]); export const upPrice = k => Math.round(BIZ[k][2] * .6 * town.own[k] / 100) * 100;
export const rent = k => { const n = town.own[k] || 1; return Math.round(BIZ[k][2] * .045 * (1 + .6 * (n - 1)) * (1 + .12 * town.lv) * (mono(BIZ[k][1]) ? 1.5 : 1)); }, income = () => Object.keys(town.own).reduce((a, k) => a + rent(k), 0);
export function buyBiz(k) { if (!isBuilt(k) || (town.own[k] || 0) >= 3) return; const n = town.own[k], p = n ? upPrice(k) : BIZ[k][2]; if (!eco.spend(p)) return sfx('error'); town.own[k] = (n || 0) + 1; sfx('fanfare'); grow(p / 200); emit('biz', k); emit('toast', { t: n ? `${BIZ[k][0]} melhorada: rende ${money(rent(k))} por dia` : `${BIZ[k][0]} é sua! Rende ${money(rent(k))} por dia${mono(BIZ[k][1]) ? `. Monopólio de ${BIZ[k][1].toLowerCase()}: +50%` : ''}` }); emit('save'); }
export function invest(v) { if (!eco.spend(v)) return sfx('error'); sfx('coin'); grow(v / 100); addRep(Math.min(4, v / 1000), ''); emit('save'); }
on('midnight', () => { const v = income(); if (v) { eco.earn(v); setTimeout(() => emit('toast', { t: `Seus negócios na cidade renderam ${money(v)}` }), 2200); } town.sold = {}; }); on('delivered', o => grow(o.pay / 250)); on('dealdone', () => grow(4));
/* cada loja compra o que usa: paga 20% a mais que a vila, até 40 de cada por dia */
export const WANTS = { padaria: ['milho', 'trigo', 'ovo', 'leite', 'queijo'], sorveteria: ['laranja', 'manga', 'goiaba', 'banana', 'leite'], farmacia: ['girassol', 'rosa', 'la'] }, CAPD = 40; export const shopPays = k => Math.max(1, Math.round(price(k) / (G.repK?.() || 1) * 1.2)); export const roomFor = (s, k) => Math.min(forSale(k), CAPD - (town.sold[s + k] || 0));
export function sellTo(s, k) { const n = roomFor(s, k); if (n <= 0) return sfx('error'); const v = n * shopPays(k); take(k, n); town.sold[s + k] = (town.sold[s + k] || 0) + n; eco.earn(v); emit('sold', { k, n, v }); sfx('coin'); grow(v / 250); emit('toast', { t: `Vendeu ${qtd(k, n)} por ${money(v)}` }); emit('save'); }
export const priceIn = (s, p) => town.own[s] ? Math.ceil(p / 2) : p;
export const town = { school: 0, ice: 0, pts: 0, lv: 0, own: {}, sold: {} }; export const saveTown = () => ({ ...town }), loadTown = o => { if (o) Object.assign(town, o); raise(true); };
export function buy(k, p) { if (!eco.spend(p)) return sfx('error'); if (!give(k, 1)) { eco.earn(p); return emit('toast', { t: 'Não cabe no estoque', kind: 'warn' }); } sfx('coin'); grow(p / 100); emit('save'); }
const MEAL = ['leite', 'laranja', 'manga', 'goiaba', 'cenoura', 'tomate', 'couve', 'ovo', 'feijao', 'arroz', 'milho'];
/** merenda: uma doação por dia, que a vila inteira comenta */
export const mealOf = () => MEAL.filter(k => inv[k] >= 10).sort((a, b) => ITEMS[a].price - ITEMS[b].price)[0]; export function donate() { const k = mealOf(); if (town.school === G.day) return emit('toast', { t: 'A escola já recebeu a sua doação hoje. Volte amanhã.' }); if (!k) return emit('toast', { t: 'A merenda precisa de 10 de alguma comida da roça: leite, fruta, ovo, milho...', kind: 'warn' }); take(k, 10); town.school = G.day; G.prog.add(15); sfx('fanfare'); emit('donate'); grow(5); addRep(5, `As crianças adoraram: ${qtd(k, 10)}!`); }
export function icecream() { if (!eco.spend(priceIn('sorveteria', 12))) return sfx('error'); grow(.2); vit.food = Math.min(100, vit.food + 12); vit.rest = Math.min(100, vit.rest + 14); emit('vit'); sfx('munch'); sfx('stage', .4); emit('toast', { t: 'Que delícia! Mais ânimo para o dia.' }); }
function doctor() { if (vit.hp > 98) return emit('toast', { t: 'O enfermeiro mediu tudo: você está ótimo!' }); if (!eco.spend(priceIn('posto', 40))) return sfx('error'); grow(.4); vit.hp = 100; emit('vit'); sfx('stage'); emit('toast', { t: 'Consulta feita: vida cheia de novo.' }); }
export function townDoor(x, z) {
  if (Math.abs(x - O.x) > 24 || z > -4 || z < -44) return null; let k = null, m = 2.6; for (const q in DOORS) { if (!isBuilt(q)) continue; const d = Math.hypot(DOORS[q][0] - x, DOORS[q][1] - z); if (d < m) { m = d; k = q; } }
  const fa = G.folkAct?.(x, z), w = fa?.w; if (w && (!k || m > 1.4)) return { d: fa.d - 1.6, label: `Conversar com ${w.n}`, act: () => chatWith(w.n, ...G.chatLines(w)) }; if (!k || k === 'igreja') return null; const open = G.hour > 6.5 && G.hour < 20; if (!open) return { d: m - .5, info: true, label: `${NAMES[k]}: abre às 7h` };
  return { d: m - .5, label: { padaria: 'Entrar na padaria', farmacia: 'Entrar na farmácia', escola: 'Escola: doar para a merenda', posto: 'Posto de saúde: consulta (R$ 40)', sorveteria: 'Entrar na sorveteria', banco: 'Banco: seus negócios', prefeitura: 'Prefeitura: a cidade e os negócios' }[k], act: () => { if (SHOPS[k]) { G.shopSel = k; emit('open', 'loja'); } else ({ escola: donate, posto: doctor, banco: () => emit('open', 'negocios', 1), prefeitura: () => emit('open', 'negocios') })[k](); } };
}
const BOX = { padaria: [-12.7, -10.4, 7.8, 6.8, 7], prefeitura: [13.4, -10.2, 8.2, 7.4, 8], escola: [-12.4, -24.3, 7.2, 12.2, 4.5], casa1: [13.7, -28.3, 5.8, 3.9, 4.5], casa2: [13.7, -24.35, 5.8, 3.9, 4.5], casa3: [13.7, -20.4, 5.8, 3.9, 4.5], farmacia: [-8.7, 10, 7.4, 6.6, 5], sorveteria: [6.9, 10, 7, 6.6, 5], posto: [14, 10, 6.6, 6.6, 5], banco: [-.9, 10, 8, 6.8, 7], igreja: [1, -25.6, 7.6, 10.4, 8] };
/** mostra os prédios da fase atual; os que faltam ficam como canteiro de obras */
function raise(now) { for (const k in nodes) { const n = nodes[k], on = isBuilt(k); if (n.on === on) continue; n.on = on; n.o.visible = on; for (const m of n.s) m.visible = on; if (sites[k]) sites[k].visible = !on; if (on && !now) n.up = .02; if (!n.b) continue; const [x, z, w, d, h] = n.b; if (on) { n.c = [fixedBox(O.x + x, Y + h / 2, O.z + z, w / 2, h / 2, d / 2)]; n.sl = [O.x + x - w / 2, O.z + z - d / 2, O.x + x + w / 2, O.z + z + d / 2]; SOLID.push(n.sl); } else { n.c.forEach(drop); n.c = []; if (n.sl) SOLID.splice(SOLID.indexOf(n.sl), 1); n.sl = null; } } }
export function initTown(s) {
  const o = model('cidade'); o.position.set(O.x, Y, O.z); s.add(o); o.traverse(m => { if (m.isMesh) m.receiveShadow = true; }); for (const k of [...Object.keys(BUILT)]) nodes[k] = { o: o.getObjectByName(k), s: [], c: [] };
  const box = (x, z, w, d, h) => { fixedBox(O.x + x, Y + h / 2, O.z + z, w / 2, h / 2, d / 2); SOLID.push([O.x + x - w / 2, O.z + z - d / 2, O.x + x + w / 2, O.z + z + d / 2]); }; for (const [x, z, w, d, h] of [[.25, -5, 34.5, 4, .15], [2.3, 4.75, 30.4, 3.5, .15], [1, -13.2, 17, 12.6, .17], [1, -25, 34, 11.2, .15]]) fixedBox(O.x + x, Y + h / 2 - .1, O.z + z, w / 2, h / 2 + .1, d / 2); box(1, -12.6, 4, 4, 1.4); box(-6.9, -5.2, 1.8, 1.4, 2.4); for (const [a, b] of [[-5.3, -11.4], [7.3, -11.4], [-5.3, -16.4], [7.3, -16.4]]) box(a, b, .7, .7, 3);
  for (const k in BOX) nodes[k].b = BOX[k];
  const sg = (own, t, x, y, z, ry, w = 3.4, bg = '#fff6dc', fg = '#43301c') => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const q = c.getContext('2d'); q.fillStyle = bg; q.fillRect(0, 0, 512, 96); q.strokeStyle = fg; q.lineWidth = 6; q.strokeRect(6, 6, 500, 84); q.fillStyle = fg; q.textAlign = 'center'; let f = 62; do { q.font = `800 ${f}px "Baloo 2", sans-serif`; } while (q.measureText(t).width > 470 && (f -= 3)); q.fillText(t, 256, 48 + f * .35); const T = new THREE.CanvasTexture(c); T.encoding = THREE.sRGBEncoding; T.anisotropy = 4; const m = new THREE.Mesh(new THREE.BoxGeometry(w, w * .1875, .1), new THREE.MeshStandardMaterial({ map: T, roughness: .8 })); m.position.set(O.x + x, Y + y, O.z + z); m.rotation.y = ry; s.add(m); nodes[own].s.push(m); };
  const P = Math.PI; sg('padaria', 'PADARIA', -12.7, 3.62, -6.36, 0, 3.0, '#a8322a', '#fff6dc'); sg('prefeitura', 'PREFEITURA', 13.4, 6.78, -5.98, 0, 2.5); sg('escola', 'ESCOLA', -7.98, 3.92, -24.3, P / 2, 2.1, '#2f77b5', '#ffffff'); sg('farmacia', 'FARMÁCIA', -8.7, 4.12, 6.7, P, 3.4, '#1f8a5b', '#ffffff'); sg('banco', 'BANCO', -.9, 6.3, 6.18, P, 2.4); sg('sorveteria', 'SORVETERIA', 6.9, 4.05, 6.7, P, 3.4, '#7a4fb0', '#ffffff'); sg('posto', 'POSTO DE SAÚDE', 14, 3.86, 6.7, P, 3.2, '#ffffff', '#2f77b5'); initView(s, nodes);
  for (const [k, x, z, r] of [['carro_a', -4.6, 2.1, P / 2], ['carro_d', 9.2, 2.1, -P / 2], ['picape', 2.5, -2.1, P / 2]]) { const c = model(k); c.position.set(O.x + x, Y + .04, O.z + z); c.rotation.y = r; s.add(c); fixedBox(O.x + x, 1, O.z + z, 2, .8, .85); }
  for (const k in BOX) if (BUILT[k]) { const [x, z, w, d] = BOX[k], g = new THREE.Group(), a = model('andaime'), t = model('toras'); a.scale.set(Math.min(1.2, w / 7), .5, 1); a.position.z = 0; t.position.set(w * .22, 0, d * .2); g.add(a, t); g.position.set(O.x + x, Y + .1, O.z + z); s.add(g); sites[k] = g; } raise(true);
}
export function updateTown(dt) {
  for (const k in nodes) { const n = nodes[k]; if (n.up) { n.up = Math.min(1, n.up + dt * .5); n.o.scale.y = 1 - (1 - n.up) ** 3; if (n.up >= 1) { n.up = 0; n.o.scale.y = 1; } } }
  updateView(dt, nodes);
}
