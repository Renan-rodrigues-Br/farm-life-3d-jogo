// StaffSystem: funcionários com função, salário por dia e trabalho visível no mapa.
// Sem salário em dia, o funcionário para até receber.
import { G, N, emit, on, LOTS, MARKET, clamp, angDiff, cellX, cellZ, cell, cellsIn, money } from './core.js';
import { height } from './terrain.js';
import { inv, take, give, ITEMS, total, capacity } from './inventory.js';
import { fleet, TEAM, closeDay, dropRig, seekRig, rigStep, showRigs } from './crew.js';
import { zones, cleans, delZone, zoneOf, allowed, cropAt } from './zones.js';
import { GEARS, canUse, toolsOf, broken, wantFix, use, KIT } from './toolshed.js'; import { askFix } from './supply.js';
import { chatWith } from './visitors.js';
import { room as space } from './inventory.js';
import { soil, crops, soilState, ripe, harvest, plant, water, dry, blocked, CROPS } from './farming.js';
import { till } from './farming.js'; import { mow, breakItem } from './landcleaning.js'; import { items, veg, isBare } from './vegetation.js'; import { work, deliver, priceOf } from './construction.js';
import { list, def, bestHome, BUILDINGS } from './construction.js';
import { ready, pickFruit } from './orchard.js';
import { eco, price, sellable, saleValue } from './economy.js';
import { pens, penJob, collect, feedPen, animals } from './livestock.js';
import { starving, askFeed, askSeeds, askSale } from './supply.js';
import { bowlLow, bowlXZ, fillBowls } from './guard.js'; import { henFeed } from './inventory.js'; import { seekCargo, cargoStep, dropCargo } from './logistics.js'; import { reserved } from './citymarket.js';
import { sfx } from './audio.js';

export const ROLES = {
  plantador: { name: 'Plantador', wage: 120, desc: 'Planta, rega e colhe a roça e o pomar', tint: '#cfeec2' },
  tratador: { name: 'Tratador', wage: 90, desc: 'Alimenta todos os animais e recolhe ovos, leite e lã', tint: '#ffe0b0' },
  vendedor: { name: 'Vendedor', wage: 140, desc: 'Leva os produtos ao mercado e volta com o dinheiro', tint: '#c6d6ff' },
  carregador: { name: 'Carregador', wage: 130, desc: 'Leva caixas e sacos do depósito ao caminhão, com carrinho se houver', tint: '#ffd3a0' },
  motorista: { name: 'Transportador', wage: 190, desc: 'Carrega e também leva o caminhão à cidade e volta', tint: '#d9c6ff' },
  faztudo: { name: 'Faz-tudo', wage: 230, desc: 'Rega, planta, colhe, cuida dos animais, corta mato e trabalha nas obras', tint: '#f3d7ef' },
};
/* tudo o que você faz, o funcionário também pode fazer: cada tarefa é uma permissão por pessoa */
export const TASKS = {
  regar: ['Regar a plantação', 'Com o balde dele, sem gastar o seu regador'], colher: ['Colher', 'Roça madura e frutas do pomar'], plantar: ['Plantar', 'Usa as sementes do saco na terra arada livre'], arar: ['Arar', 'Precisa do kit manual ou de trator com arado'],
  animais: ['Cuidar dos animais', 'Ração, água, ovos, leite e lã'], mato: ['Cortar mato', 'Precisa do kit, da roçadeira ou do triturador'], lenha: ['Cortar árvores', 'Precisa do kit manual ou da motosserra'], pedra: ['Quebrar pedras', 'Precisa do kit manual'],
  obra: ['Trabalhar nas obras', 'Entrega o material e constrói'], vender: ['Vender no mercado', 'Duas idas por dia, de manhã e à tarde'], carga: ['Carregar o caminhão', 'Leva a carga do depósito até a carroceria'], frete: ['Levar carga à cidade', 'Dirige o caminhão carregado, espera a descarga e volta'] };
const BASE = { plantador: ['regar', 'colher', 'plantar', 'arar'], tratador: ['animais'], vendedor: ['vender'], carregador: ['carga'], motorista: ['carga', 'frete'], faztudo: ['regar', 'colher', 'plantar', 'arar', 'animais', 'mato', 'obra'] }, EXTRA = 8;
/** permissões da pessoa; sem escolha, vale o padrão da função */
export const canDo = w => w.can ||= Object.fromEntries(Object.keys(TASKS).map(k => [k, BASE[w.role].includes(k)]));
/* quem mora na fazenda ganha mais, começa antes e para depois */
export const LIVE = 1.5, crewHouses = () => list.filter(b => b.type === 'alojamento' && b.done), bedsOf = b => staff.filter(w => w.res === b.id), freeBed = () => crewHouses().find(b => bedsOf(b).length < BUILDINGS.alojamento.beds), doorOf = b => { const o = b.id && (bedsOf(b).length ? 1 : 0), x = 3, z = 2.5, c = Math.cos(b.ry), s = Math.sin(b.ry); return [b.x + x * c + z * s, b.z - x * s + z * c]; };
export const liveWhy = () => G.prog.level < 3 ? 'Libera na fase Grande produtor' : !crewHouses().length ? 'Construa a Casa dos funcionários' : !freeBed() ? 'As camas estão ocupadas' : '';
export function setLive(w, on) { const b = on && freeBed(); if (on && (liveWhy() || !b)) return sfx('error'); w.res = on ? b.id : 0; sfx(on ? 'stage' : 'tick'); emit('toast', { t: on ? `${w.name} se mudou para a fazenda` : `${w.name} voltou a morar na vila` }); emit('staff'); emit('save'); } G.watchmen = () => staff.filter(w => w.res && !w.owed).length;
const baseWage = w => ROLES[w.role].wage + EXTRA * Math.max(0, Object.keys(TASKS).filter(k => canDo(w)[k]).length - BASE[w.role].length);
export const wage = w => Math.round(baseWage(w) * (w.res ? LIVE : 1));
export function setTask(w, k, on) { canDo(w)[k] = on; if (on && PICK[k]) armed(w); dropRig(w); dropCargo(w); if (w._job && !w.bag && !w.cash) w._job = null; w._wait = 0; emit('save'); }
export const SLOTS = [1, 2, 3, 4, 6], slots = () => SLOTS[G.prog.level - 1] + [0, 0, 1, 3][G.homeTier()] + LOTS.filter(l => l.id && l.owned).length + 2 * crewHouses().length; 
// quem pode ser contratado, cada um com a sua aparência
export const PEOPLE_W = {
  'Tião': { man: 1, hue: 120 }, 'Zefa': { hair: 'cabelo_rabo', tint: '#7a3f1c', hue: 45 }, 'Bento': { hair: 'chapeu', hue: 205, boy: 1 }, 'Rosa': { hair: 'cabelo_cachos', tint: '#2b1a12', hue: 300, skin: '#c98f6a' }, 'Juca': { man: 1, hue: 28, pants: 90 }, 'Nair': { hair: 'cabelo_rabo', tint: '#8d8580', hue: 175 },
  'Chico': { hair: 'chapeu', hue: 50, pants: 25, boy: 1, skin: '#c08560' }, 'Dalva': { hair: 'cabelo_longo', tint: '#8a4a1e', hue: 95 }, 'Ciço': { man: 1, hue: 265, pants: 1 }, 'Lurdinha': { hair: 'cabelo_marias', tint: '#4a2a18', hue: 15, pants: 300 },
  'Damião': { man: 1, hue: 175, pants: 28 }, 'Cícera': { hair: 'cabelo_cachos', tint: '#1d1512', hue: 50, pants: 90 }, 'Toninho': { hair: 'chapeu', hue: 300, boy: 1 }, 'Marlene': { hair: 'cabelo_rabo', tint: '#5a3018', hue: 0 }, 'Raimundo': { man: 1, hue: 210, pants: 28, skin: '#a8714d' },
};
export const SHIRTS = [['#d6202a', 0], ['#e08a1e', 28], ['#d8b91c', 50], ['#4f9a2f', 110], ['#2a9a8e', 175], ['#2f74c0', 210], ['#7d4cc0', 270], ['#d0468f', 330]], PANTS = [['#2f5f86', 0], ['#4a4a4a', 1], ['#8a5a2c', 28], ['#5d7a34', 90], ['#7a4a86', 290]];
export const roleName = (r, n) => { const l = PEOPLE_W[n]; return ROLES[r].name.toLowerCase() + (!['faztudo', 'motorista'].includes(r) && l && !l.man && !l.boy ? 'a' : ''); };
let who = 'Zefa'; export const cand = () => staff.some(w => w.name === who) ? (who = Object.keys(PEOPLE_W).find(n => !staff.some(w => w.name === n)) || 'Zé') : who; export const setCand = n => { who = n; };
/** troca a roupa na hora, sem parar o serviço */
export function dress(w, o) { dropRig(w); dropCargo(w); w.look = { ...w.look, ...o }; scene.remove(w._p.obj); const r = w._ry; body(w); w._ry = r; w._tn = undefined; emit('save'); }

export const staff = []; let scene, uid = 1;
export const conf = { auto: true, restock: true, autofeed: false, news: true, campo: 300, arar: 1, meu: true, askSell: true, keep: 10, sell: { trigo: false, feijao: false, arroz: false, cafe_grao: true, cana: true, bife: false, linguica_frita: false, milho: true, ovo: true, girassol: true, rosa: true, laranja: true, manga: true, goiaba: true, palha: false, leite: true, leite_cabra: true, la: true, ovo_pato: true, adubo: true, queijo: false, cenoura: true, tomate: true, abobora: true, carne: false, frango: false, linguica: false, goiabada: false, doce_leite: false, pizza: false, madeira: false, pedra: false, pamonha: false, bolo: false } };
export const initStaff = s => { scene = s; on('unbuild', b => { for (const w of staff) if (w.res === b.id) { w.res = 0; if (freeBed()) w.res = freeBed().id; } }); on('midnight', payday); };
export const home = () => { const b = bestHome(); if (!b) return [0, 20]; const e = def(b).tier > 1 ? def(b).d / 2 + 1.2 : 6; const c = Math.cos(b.ry), s = Math.sin(b.ry); return [b.x + 2.4 * c + e * s, b.z - 2.4 * s + e * c]; };
function body(w) { w.look ||= { ...(PEOPLE_W[w.name] || PEOPLE_W['Tião']) }; w._p = G.makePerson(w.look); w._ry = 0; scene.add(w._p.obj); }
export function hireStaff(role) {
  if (staff.length >= slots()) { sfx('error'); return emit('toast', { t: G.prog.level < 5 ? `Suba para a fase ${G.prog.level + 1} para ter mais funcionários` : 'Equipe completa', kind: 'warn' }); } const bed = G.hireLive && !liveWhy() ? freeBed() : null; if (!eco.spend(Math.round(ROLES[role].wage * (bed ? LIVE : 1)))) return;
  const [x, z] = home(), w = { id: uid++, role, name: cand(), x: x + staff.length * .9, z, owed: 0, crop: 'milho', bag: null, cash: 0, res: bed ? bed.id : 0 }; staff.push(w); body(w); sfx('coin'); emit('staff'); emit('hiredStaff', w); emit('toast', { t: `${w.name} começou como ${roleName(role, w.name)}. ${bed ? 'Vai morar na fazenda. ' : ''}O primeiro dia já está pago.` }); emit('save');
}
export function dismiss(w) { if (w.owed && !eco.spend(w.owed)) return; dropRig(w); dropCargo(w); if (w.bag) for (const k in w.bag) give(k, w.bag[k]); if (w.cash) eco.earn(w.cash); scene.remove(w._p.obj); staff.splice(staff.indexOf(w), 1); emit('staff'); emit('save'); }
export function pay(w) { if (w.owed && eco.spend(w.owed)) { w.owed = 0; sfx('coin'); emit('staff'); emit('save'); } }
export const daily = () => staff.reduce((a, w) => a + wage(w), 0) + fleet.length * TEAM.upkeep, owed = () => staff.reduce((a, w) => a + w.owed, 0);
function payday() {
  if (fleet.length) { const v = Math.min(eco.money, fleet.length * TEAM.upkeep); eco.money -= v; if (v) emit('toast', { t: `Diesel e manutenção da equipe: ${money(v)}` }); } if (!staff.length) return; let paid = 0, stop = 0; for (const w of staff) { if (w.owed) { stop++; continue; } const v = wage(w); if (conf.auto && eco.money >= v) { eco.money -= v; paid += v; } else { w.owed = v; stop++; } }
  if (paid) { emit('money', -paid); emit('toast', { t: `Salários pagos: ${money(paid)}` }); } if (stop) { sfx('error'); emit('toast', { t: `${stop} ${stop > 1 ? 'funcionários pararam' : 'funcionário parou'} por falta de pagamento`, kind: 'warn' }); } emit('staff');
}
// anda até o alvo desviando de construções
export function walk(w, x, z, dt, v = 2.7, r = .35) {
  const dx = x - w.x, dz = z - w.z, l = Math.hypot(dx, dz); if (l < r) { w._stuck = 0; return true; } const a = Math.atan2(dx, dz), st = Math.min(v * dt, l), here = blocked[cell(w.x, w.z)], goal = blocked[cell(x, z)];
  let go = a; if (!here && l > 1.6 && w._stuck < 9) for (const o of [0, .6, -.6, 1.2, -1.2, 1.9, -1.9]) { const b = a + o * (w._side || 1), c = cell(w.x + Math.sin(b) * 1.1, w.z + Math.cos(b) * 1.1); if (c < 0 || !blocked[c] || (goal && l < 3)) { go = b; if (o) { w._side = Math.sign(o) * (w._side || 1); w._stuck = (w._stuck || 0) + dt; } break; } } 
  w.x += Math.sin(go) * st; w.z += Math.cos(go) * st; w._ry += angDiff(w._ry, go) * Math.min(1, dt * 9); w._sp = v; return false;
}
const act = (w, dt, dur, pose) => { w._pose = pose; w._t = (w._t || 0) + dt; if (w._t < dur) return false; w._t = 0; return true; };
const lotOK = c => LOTS.some(l => l.owned && cellX(c) > l.x0 && cellX(c) < l.x1 && cellZ(c) > l.z0 && cellZ(c) < l.z1);
function findJob(w) {
  let best = null, bd = 1e9; const room = space('milho') > 4 || space('trigo') > 4; const others = staff.filter(o => o !== w && o._job).map(o => o._job);
  for (let c = 0; c < soil.length; c++) { if (!soil[c] || !allowed(w, c)) continue; let k = null, p = 0; const C = canDo(w); if (ripe(c)) { if (room && C.colher) k = 'colher'; } else if (!crops.has(c)) { if (C.plantar && inv[CROPS[cropAt(w, c)].item] > 0 && soilState(c) === 'arado') { k = 'plantar'; p = 4; } } else if (C.regar && dry(c)) { k = 'regar'; p = 5; } if (!k) continue; const x = cellX(c), z = cellZ(c), d = Math.hypot(x - w.x, z - w.z) + p; if (d < bd && !others.some(o => Math.hypot(o.x - x, o.z - z) < 1.8)) { bd = d; best = { k, c, x, z }; } }
  /* fruta madura passa na frente da rega: senão, com roça grande, ninguém chega ao pomar */
  if (canDo(w).colher) for (const b of list) if (def(b).orchard && ready(b) && space(def(b).orchard) > 0 && !staff.some(o => o !== w && o._job?.b === b)) { const d = Math.hypot(b.x - w.x, b.z - w.z) * .4 - 12; if (d < bd) { bd = d; best = { k: 'fruta', b, x: b.x + 1.1, z: b.z + .6 }; } } return best;
}
/* ---- diário: junta o que cada um fez e avisa em uma frase ---- */
export const diary = []; const pl = (n, a, b) => `${n} ${n > 1 ? b : a}`, SAY = { guardar: () => 'guardou o trator no celeiro', colher: n => `colheu ${pl(n, 'pé', 'pés')} da plantação`, plantar: (n, x) => `plantou ${n} de ${x}`, regar: () => 'regou a plantação', fruta: n => `colheu ${pl(n, 'fruta', 'frutas')}`, ovos: n => `recolheu ${pl(n, 'ovo', 'ovos')}`, milho: () => 'deu comida para as galinhas', pet: () => 'encheu as tigelas dos bichos', agua: (n, x) => `trocou a água do ${x}`, racao: (n, x) => `alimentou os animais do ${x}`, comprada: (n, x) => `levou a ração comprada ao ${x}`, t_colher: n => `colheu ${pl(n, 'pé', 'pés')} com a colheitadeira`, t_plantar: (n, x) => `semeou ${n} de ${x} com o trator`, t_regar: () => 'regou a roça com o pulverizador', t_arar: n => `arou ${n} m² com o trator`, t_mato: n => `limpou ${n} m² com o triturador`, mato: n => `cortou ${n} m² de mato`, lenha: n => `derrubou ${pl(n, 'árvore', 'árvores')}`, pedra: n => `quebrou ${pl(n, 'pedra', 'pedras')}`, arar: n => `arou ${n} m² de terra`, obra: (n, x) => `trabalhou na obra: ${x}`, produtos: (n, x) => `recolheu ${pl(n, 'produto', 'produtos')} do ${x}` };
export function tell(w, text) { diary.unshift({ who: w.name, text, day: G.day, h: G.hour }); if (diary.length > 12) diary.pop(); if (conf.news) emit('work', { who: w.name, text }); }
const flush = w => { const o = w._log; w._log = null; if (o) tell(w, SAY[o.k](o.n, o.x)); };
export function did(w, k, n = 1, x = '') { const o = w._log; if (o && (o.k !== k || o.x !== x)) { flush(w); } (w._log ??= { k, x, n: 0, t: 0, age: 0 }).n += n; w._log.t = 0; }
const T = { colher: 'Colhendo', plantar: 'Plantando', regar: 'Regando', fruta: 'Colhendo frutas' };
function plantador(w, dt) {
  if (!w._job) { if ((w._wait = (w._wait || 0) - dt) > 0) return idle(w, dt); w._job = findJob(w); w._t = 0; if (!w._job) { w._wait = 2.5; let none = null; if (canDo(w).plantar) for (let c = 0; c < soil.length; c++) if (soil[c] && !crops.has(c) && allowed(w, c) && !inv[CROPS[cropAt(w, c)].item]) { none = cropAt(w, c); break; } if (none) askSeeds({ name: w.name, x: w.x, z: w.z, crop: none }); w.st = none && canDo(w).plantar ? 'Sem sementes' : soil.some(Boolean) || list.some(b => def(b).orchard) ? 'Esperando crescer' : 'Falta terra arada'; return; } }
  const j = w._job; w.st = T[j.k]; if (!walk(w, j.x, j.z, dt, 2.9, .9)) return; if (!act(w, dt, .85, { colher: 'sow', plantar: 'sow', regar: 'pour', fruta: 'sow' }[j.k])) return;
  let n = 0, sown = w.crop; if (j.k === 'fruta') n = pickFruit(j.b); else cellsIn(j.x, j.z, 1.3, c => { if (!lotOK(c) || !allowed(w, c)) return; if (j.k === 'colher') n += harvest(c) ? 1 : 0; else if (j.k === 'regar') n += water(c, true) ? 1 : 0; else if (soilState(c) === 'arado' && take(CROPS[cropAt(w, c)].item, 1)) { sown = cropAt(w, c); plant(c, sown); n++; } }); if (n) did(w, j.k, n, j.k === 'plantar' ? CROPS[sown].name.toLowerCase() : ''); w._job = null;
}
function tratador(w, dt) {
  if (!w._job) { if ((w._wait = (w._wait || 0) - dt) > 0) return idle(w, dt); for (const b of list) { if (b.type !== 'galinheiro' || !b.done || !b.data.birds?.length) continue; const d = b.data, k = d.eggs?.length ? 'ovos' : d.feed < 55 && henFeed() ? 'milho' : d.drink < 55 ? 'agua' : null; if (k) { const f = def(b).fence, c = Math.cos(b.ry), s = Math.sin(b.ry); w._job = { k, b, x: b.x + (f - 1) * s, z: b.z + (f - 1) * c }; break; } } if (!w._job) for (const b of pens()) { const k = b.done && penJob(b); if (k) { const f = def(b).fence, c = Math.cos(b.ry), q = Math.sin(b.ry); w._job = { k, b, x: b.x + (f - 1) * q, z: b.z + (f - 1) * c }; break; } } if (!w._job) { const b = list.find(b => b.data.paid && b.done && (b.data.birds?.length || b.data.an?.length)); if (b) { const f = def(b).fence, c = Math.cos(b.ry), q = Math.sin(b.ry); w._job = { k: 'comprada', b, x: b.x + (f - 1) * q, z: b.z + (f - 1) * c }; } } if (!w._job && bowlLow()) { const [x, z] = bowlXZ(); w._job = { k: 'pet', x: x + .4, z: z + .7, b: null }; } if (!w._job && starving().length) { w._wait = 1; w.st = 'Sem ração: aguarda você'; askFeed(w, conf.autofeed); return; } if (!w._job) { w._wait = 2; w.st = list.some(b => b.data.birds?.length) || animals().length ? (inv.milho || inv.palha > 3 ? 'Animais bem cuidados' : 'Sem milho nem palha') : 'Sem animais'; return; } w._t = 0; }
  const j = w._job; w.st = { ovos: 'Recolhendo ovos', milho: 'Dando milho', agua: 'Trocando a água', racao: 'Enchendo o cocho', produtos: 'Recolhendo produtos', comprada: 'Levando a ração comprada', pet: 'Cuidando do cachorro e do gato' }[j.k]; if (!walk(w, j.x, j.z, dt, 2.7, .6)) return; if (!act(w, dt, 1.2, j.k === 'agua' ? 'pour' : 'sow')) return; if (j.k === 'pet') { if (fillBowls(true)) did(w, 'pet'); w._job = null; w._wait = 4; return; } const d = j.b.data, nm = def(j.b).name.toLowerCase(); let n = 1;
  if (j.k === 'comprada') { d.feed = 100; d.paid = 0; emit('feed'); } else if (j.k === 'racao') feedPen(j.b); else if (j.k === 'produtos') n = collect(j.b); else if (j.k === 'ovos') { const g = n = give('ovo', d.eggs.length, [j.b.x, j.b.z]); d.eggs.splice(0, g); if (g) emit('egg', g); } else if (j.k === 'milho') { const [f, v] = henFeed() || ['milho', 14], q = Math.min(6, inv[f]); if (take(f, q)) { d.feed = Math.min(100, d.feed + q * v); emit('feed'); } } else d.drink = 100; if (n) did(w, j.k, n, ['ovos', 'milho'].includes(j.k) ? '' : nm); w._job = null; w._wait = .5;
}
const spare = () => { const r = {}; let n = 0; for (const k of sellable) if (conf.sell[k]) { const q = Math.max(0, inv[k] - reserved(k) - (k === 'milho' ? conf.keep : k === 'ovo' ? 4 : 0)); if (q) { r[k] = q; n += q; } } return [r, n]; };
/** você decidiu: separa os produtos e o vendedor fecha a venda */
export function orderSale(w, q) { if (w._ph !== 'venda') return; w.bag = {}; for (const k in q) { const n = Math.min(q[k], inv[k]); if (n > 0 && take(k, n)) w.bag[k] = n; } w._t = 0; w._kept = spare()[1]; }
export const saleList = () => { const [r] = spare(); return sellable.filter(k => inv[k] > 0).sort((a, b) => (r[b] ? 1 : 0) - (r[a] ? 1 : 0)).map(k => [k, r[k] || 0]); };
const route = w => { const l = LOTS.find(l => w._hx >= l.x0 && w._hx <= l.x1) || LOTS[0]; return [[l.gateX, 25], [l.gateX, 34], [MARKET.x - 2, 37.5], [MARKET.x - 2, MARKET.z - 4.6]]; };
/* vender é um turno de trabalho: uma ida de manhã e outra à tarde, com folga entre elas */
export const TRIPS = [[8, 11.5], [14, 17.5]];
function nextTrip(w) {
  const t = TRIPS.findIndex(([a, b]) => G.hour >= a && G.hour < b), id = G.day * 2 + t; if (t >= 0 && (w.trip ?? -1) < id) return ''; const nx = t === 0 || G.hour < TRIPS[1][0] && G.hour >= TRIPS[0][1] ? TRIPS[1][0] : TRIPS[0][0]; return `Juntando produtos. Próxima ida ao mercado: ${nx}h`;
}
const gone = w => { w.trip = G.day * 2 + (G.hour >= 13 ? 1 : 0); };
function vendedor(w, dt) {
  w._ph ??= w.bag ? 'ida' : w.cash ? 'volta' : 'casa';
  if (w._ph === 'casa') { const [x, z] = home(); w._hx = x; if (!walk(w, x, z, dt, 3, .6)) { w.st = 'Voltando ao ponto'; return; } w._w = (w._w || 0) + dt; const [r, n] = spare(); w.st = n ? 'Separando produtos' : 'Esperando produtos'; idle(w, dt); const wait = nextTrip(w); if (wait) { if (n) w.st = wait; return; } const more = n; if (more >= (G.hour > 14 ? 1 : 12) && w._w > 4) { if (conf.askSell) { w.bag = {}; w._w = 0; gone(w); w._ph = 'ida'; w._i = 0; w._r = route(w); w._order = null; w._wt = 0; tell(w, 'foi ao mercado'); emit('staff'); return; } let left = 160; w.bag = {}; for (const k of Object.keys(r).sort((a, b) => price(b) - price(a))) { const q = Math.min(left, r[k]); if (q > 0 && take(k, q)) { w.bag[k] = q; left -= q; } } w._w = 0; gone(w); w._ph = 'ida'; w._i = 0; w._r = route(w); tell(w, `saiu para vender ${160 - left} itens`); emit('staff'); } return; }
  if (w._ph === 'ida') { w._hx ??= home()[0]; w._r ||= route(w); w._i ??= 0; w.st = 'Indo ao mercado'; if (walk(w, ...w._r[w._i], dt, 3.3, .7) && ++w._i >= w._r.length) { w._ph = 'venda'; w._t = 0; } return; }
  if (w._ph === 'venda' && conf.askSell && !Object.keys(w.bag || {}).length) {
    w.st = 'No mercado: esperando você dizer quanto vender'; idle(w); w._ry = 0; if (G.mode === 'play') w._wt = (w._wt || 0) + dt; const [r, n] = spare(), back = () => { w.bag = null; w._ph = 'volta'; w._i = 2; w._nap = 1; w._kept = n; tell(w, 'voltou sem vender'); }; if (!n || w._wt > 240) return back();
    askSale(w, n, Object.keys(r).reduce((a, k) => a + Math.round(saleValue(k, r[k])), 0), { here: () => staff.includes(w) && w._ph === 'venda', all: () => orderSale(w, spare()[0]), pick: () => { G.seller = w; G.saleQ = null; emit('open', 'venda'); }, no: back }); return;
  }
  if (w._ph === 'venda') { w.st = 'Vendendo no mercado'; if (!act(w, dt, 35, 'idle')) return; let v = 0; for (const k in w.bag) { const q = Math.round(saleValue(k, w.bag[k])); eco.sold[k] = (eco.sold[k] || 0) + w.bag[k]; v += q; emit('sold', { k, n: w.bag[k], v: q }); } const sold = Object.values(w.bag).reduce((a, b) => a + b, 0); w.bag = null; w.cash = v; tell(w, `vendeu ${sold} ${sold > 1 ? 'itens' : 'item'} por ${money(v)}`); if (conf.restock) restock(w); if (w.seeds) tell(w, 'comprou sementes no mercado'); w._ph = 'volta'; w._i = 2; return; }
  if (w._ph === 'volta') { w._hx ??= home()[0]; w._r ||= route(w); w._i ??= 2; w.st = w.cash ? `Voltando com ${money(w.cash)}` : 'Voltando do mercado'; if (w._i >= 0) { if (walk(w, ...w._r[w._i], dt, 3.3, .7)) w._i--; return; } const [x, z] = home(); if (walk(w, x, z, dt, 3.3, .8)) { const c = w.cash; w.cash = 0; if (c) { eco.earn(c); tell(w, `trouxe ${money(c)} do mercado`); } if (w.seeds) { for (const k in w.seeds) give(k, w.seeds[k], [w.x, w.z]); w.seeds = null; } w._ph = 'casa'; w._w = 0; w._nap = 0; emit('staff'); emit('save'); } }
}
function restock(w) { for (const crop of new Set([...staff.filter(p => canDo(p).plantar).map(p => p.crop), ...zones.map(z => z.crop)])) { const C = CROPS[crop], n = 30; if (inv[C.item] + (w.seeds?.[C.item] || 0) < 15 && w.cash >= n * C.seed) { w.cash -= n * C.seed; w.seeds = { ...w.seeds, [C.item]: (w.seeds?.[C.item] || 0) + n }; } } }
function idle(w) { w._pose = 'idle'; }
/* ---- serviços gerais: arar, mato, lenha, pedra e obras ---- */
const mine = (x, z) => LOTS.some(l => l.owned && x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1), canPay = b => { const q = def(b).stages[b.stage]; return inv.madeira >= q.madeira && inv.pedra >= q.pedra && eco.money >= q.rs; };
function findExtra(w) {
  const C0 = canDo(w), C = { ...C0 }; for (const k of ['arar', 'mato', 'lenha', 'pedra']) if (C[k] && !gearFor(w, k)) { C[k] = false; const t = PICK[k].find(t => toolsOf(w)[t] && broken(t)); if (t) wantFix(w, t); w._lack = t ? 'Ferramenta quebrada: conserte na Oficina' : 'Sem ferramenta: libere uma em Ajustes'; } if (C.obra) for (const b of list) if (!b.done && !b.hired && !def(b).orchard && (b.paid || canPay(b))) { const D = def(b), c = Math.cos(b.ry), q = Math.sin(b.ry), f = D.d / 2 + .8; return { k: 'obra', b, x: b.x + f * q, z: b.z + f * c }; }
  if (C0.arar && !C.arar && !G.gear.kit && (zones.length || soil.some(Boolean))) askFix(w, 'kit', 'Para arar a terra preciso do kit manual: enxada, foice, machado e picareta. Compro?', KIT, () => { if (G.gear.kit || !eco.spend(KIT)) return; G.gear.kit = 1; for (const p of staff) armed(p); w._wait = 0; emit('save'); }, () => !!G.gear.kit);
  if (C.arar && !zones.length && !soil.some(Boolean)) w._lack = 'Marque uma área de trabalho para arar';
  let r = null, m = 1e9; const near = (k, x, z, o) => { const d = Math.hypot(x - w.x, z - w.z); if (d < m && !staff.some(p => p !== w && p._job && Math.hypot(p._job.x - x, p._job.z - z) < 1.6)) { m = d; r = { k, x, z, ...o }; } };
  if (C.arar && zones.length) { for (const o of zones) for (let z = o.z0; z < o.z1; z++) for (let x = o.x0; x < o.x1; x++) { const q = cell(x + .5, z + .5); if (!allowed(w, q)) continue; const st = soilState(q); if (st === 'livre') near('arar', x + .5, z + .5); else if (st === 'mato' && gearFor(w, 'mato')) near('mato', x + .5, z + .5); } if (r) return r; }
  if (C.arar && !zones.length) { let n = 0; for (let c = 0; c < soil.length; c++) if (soil[c]) n++; if (n && n < conf.campo) for (let c = 0; c < soil.length; c++) if (soil[c]) for (const q of [c - 1, c + 1, c - N, c + N]) if (soilState(q) === 'livre') near('arar', cellX(q), cellZ(q)); if (r) return r; }
  if (C.lenha || C.pedra) for (const it of items) { if (!it.alive || it.fall || it.lot < 0 || !mine(it.x, it.z)) continue; const k = it.type === 'rock' ? 'pedra' : it.type === 'bush' ? null : 'lenha'; if (!k || !C[k] || space(k === 'pedra' ? 'pedra' : 'madeira') < 14) continue; near(k, it.x + .9, it.z + .5, { it }); } if (r) return r;
  if (C.mato && space('palha') > 2) for (let c = 0; c < veg.length; c++) if (veg[c]) { const x = cellX(c), z = cellZ(c); if (Math.abs(x - w.x) + Math.abs(z - w.z) < m * 1.5 && mine(x, z)) near('mato', x, z); } return r;
}
/** ordem de limpeza: a pessoa escolhida (ou qualquer uma) deixa a área marcada livre de mato, árvores e pedras */
function cleanJob(w) {
  for (const o of [...cleans]) { if (!o.go || (o.w && o.w !== w.id)) continue; let r = null, m = 1e9, any = false; const near = (k, x, z, q) => { any = true; const d = Math.hypot(x - w.x, z - w.z); if (d < m && !staff.some(p => p !== w && p._job && Math.hypot(p._job.x - x, p._job.z - z) < 1.6)) { m = d; r = { k, x, z, ...q }; } };
    if (o.mato) for (let z = o.z0; z < o.z1; z++) for (let x = o.x0; x < o.x1; x++) if (veg[cell(x + .5, z + .5)]) near('mato', x + .5, z + .5); for (const it of items) if (it.alive && !it.fall && it.x > o.x0 - .3 && it.x < o.x1 + .3 && it.z > o.z0 - .3 && it.z < o.z1 + .3) { const k = it.type === 'rock' ? 'pedra' : 'lenha'; if (o[k]) near(k, it.x + .9, it.z + .5, { it }); }
    if (!any) { if (!staff.some(p => p !== w && p._job?.o === o) && !items.some(i => i.fall && i.x > o.x0 && i.x < o.x1 && i.z > o.z0 && i.z < o.z1)) { delZone(o); tell(w, 'terminou de limpar a área que você marcou'); emit('toast', { t: `${w.name} terminou a limpeza` }); } continue; }
    if (!r) continue; r.o = o; if (!gearFor(w, r.k)) { if (G.gear.kit) toolsOf(w).kit = true; if (!gearFor(w, r.k)) { w.st = 'Sem ferramenta para limpar a área'; if (G.gear.kit) wantFix(w, 'kit'); else askFix(w, 'kit', 'Para limpar a área preciso do kit manual: foice, machado, picareta e enxada. Compro?', KIT, () => { if (G.gear.kit || !eco.spend(KIT)) return; G.gear.kit = 1; toolsOf(w).kit = true; w._wait = 0; emit('save'); }, () => !!G.gear.kit); return null; } } return r; } return null;
}
/** rotinas prontas da tela de ordens */
export const ROUTINES = [['roca', 'Cuidar da roça', 'Ara, planta, rega e colhe onde houver terra', ['arar', 'plantar', 'regar', 'colher']], ['pomar', 'Colher frutas e a roça madura', 'Pomar e plantação no ponto', ['colher']], ['bichos', 'Cuidar dos animais', 'Ração, água, ovos, leite, lã e as tigelas dos cães e gatos', ['animais']], ['campo', 'Limpar o terreno todo', 'Mato, árvores e pedras em qualquer lugar', ['mato', 'lenha', 'pedra']], ['obras', 'Trabalhar nas obras', 'Leva material e constrói', ['obra']], ['venda', 'Vender no mercado', 'Duas idas por dia', ['vender']], ['carga', 'Carregar o caminhão', 'Do depósito até a carroceria', ['carga']], ['frete', 'Levar carga à cidade', 'Dirige o caminhão, descarrega e volta', ['frete']]];
export const routineOn = (w, L) => L.every(k => canDo(w)[k]); export function setRoutine(w, L, on) { for (const k of L) setTask(w, k, on); }
export const onlyRoutine = (w, L) => { for (const k in TASKS) setTask(w, k, L.includes(k)); emit('toast', { t: `${w.name} agora só faz isto` }); };
const XT = { arar: ['Arando', 'chop', .7], mato: ['Cortando mato', 'swing', .6], lenha: ['Cortando lenha', 'chop', .8], pedra: ['Quebrando pedra', 'chop', .85], obra: ['Trabalhando na obra', 'hammer', 0] };
/** ferramenta comprada para o serviço à mão: a melhor liberada e inteira; as suas, da barra inicial, ele nunca pega */
const PICK = { lenha: ['motosserra', 'kit'], mato: ['rocadeira', 'kit'], pedra: ['kit'], arar: ['kit'] };
/** quem recebe um serviço de mão já pode usar o kit da equipe, se ele foi comprado */
const armed = w => { if (G.gear.kit && toolsOf(w).kit === undefined && Object.keys(PICK).some(k => canDo(w)[k])) toolsOf(w).kit = true; };
const gearFor = (w, k) => PICK[k]?.find(t => canUse(w, t)) || null, motor = (w, k) => { const t = gearFor(w, k); return t === 'kit' ? null : t; };
function extra(w, dt) {
  if (!w._job) { w._job = findExtra(w); w._t = 0; if (!w._job) { w._wait = 3; w.st = w._lack || 'Tudo em ordem'; w._lack = null; return; } } const j = w._job, tk = gearFor(w, j.k), M = tk === 'kit' ? null : tk; if (PICK[j.k] && !tk) { w._job = null; w._wait = 1; return; } const [st, pose, dur] = M ? [XT[j.k][0], 'hold', j.k === 'mato' ? .28 : .3] : XT[j.k]; w.st = st; if (!walk(w, j.x, j.z, dt, 2.8, .8)) { if ((w._stuck || 0) > 14) { w._stuck = 0; w._job = null; w._wait = 2; } return; }
  G.far = clamp(1 - Math.hypot(w.x - G.px, w.z - G.pz) / 32, 0, 1);
  if (j.k === 'obra') { const b = j.b; w._pose = pose; if (!list.includes(b) || b.done) { w._job = null; } else if (!b.paid && !(canPay(b) && deliver(b))) { w._job = null; w._wait = 1; } else { const s0 = b.stage, nm = def(b).name.toLowerCase(); work(b, dt * .6); if (b.stage !== s0) did(w, 'obra', 1, nm); } G.far = 1; return; }
  if (tk && use(w, tk, dt)) { w._job = null; w._wait = 2; G.far = 1; return; }
  if (act(w, dt, dur, pose)) {
    if (j.k === 'mato') { const L = []; cellsIn(j.x, j.z, M ? 1.8 : 1.3, (c, u, v) => L.push([c, u, v])); const n = mow(L); if (n) did(w, 'mato', n); w._job = null; } else if (j.k === 'arar') { let n = 0; cellsIn(j.x, j.z, .9, c => { if (lotOK(c) && (!zones.length || (zoneOf(c) && allowed(w, c))) && till(c)) n++; }); if (n) did(w, 'arar', n); w._job = null; }
    else { const it = j.it; if (!it.alive || it.fall) w._job = null; else { const tree = it.type === 'tree'; breakItem(it, 1, w.x, w.z); if (!it.alive || it.fall) { if (tree || it.type === 'rock') did(w, j.k); w._job = null; w._wait = tree ? 1.5 : 0; } } }
  } G.far = 1;
}
/** decide o que fazer: segue as permissões da pessoa, do mais urgente ao menos urgente */
function geral(w, dt) {
  const C = canDo(w); if (w._rig) return rigStep(w, dt); if (w._cg || w._fr) return cargoStep(w, dt); if (w.bag || w.cash || (w._ph && w._ph !== 'casa')) return vendedor(w, dt); if (w._job) return { bicho: tratador, roca: plantador, extra }[w._g || (w.role === 'tratador' ? 'bicho' : 'roca')](w, dt); if ((w._wait = (w._wait || 0) - dt) > 0) return C.vender ? vendedor(w, dt) : idle(w, dt);
  const st = [], go = (g, f) => { w._wait = 0; f(w, 0); if (w._job) { w._g = g; return true; } st.push(w.st); }; if (cleans.length) { const j = cleanJob(w); if (j) { w._job = j; w._g = 'extra'; w._t = 0; return; } if (!w._job && /^Sem ferramenta para limpar/.test(w.st) && cleans.some(o => o.w === w.id)) { w._wait = 2; return; } } if ((C.carga || C.frete) && seekCargo(w)) return; if (C.animais && go('bicho', tratador)) return; if (seekRig(w)) return; const field = () => (C.regar || C.colher || C.plantar) && go('roca', plantador) && (w._row = (w._row || 0) + 1), other = () => (C.arar || C.mato || C.lenha || C.pedra || C.obra) && go('extra', extra) && !(w._row = 0); /* depois de alguns serviços na roça, vê se há terra para arar, mato ou obra */ if (w._row >= 5 ? other() || field() : field() || other()) return; if (w._row >= 5) w._row = 0;
  w._wait = 2.5; if (!C.vender) w.st = (C.carga || C.frete) && !st.length ? 'Pronto para a próxima carga' : st.find(x => /^(Sem|Ferram)/.test(x) && x !== 'Sem animais') || st[0] || 'Sem tarefas: escolha em Minha gente'; else vendedor(w, dt);
}
export function simStaff(dt) { closeDay(); for (const w of staff) { w._sp = 0; w._pose = null; const B = w.res && list.find(b => b.id === w.res), rest = (w.res ? G.hour > 22 || G.hour < 4.3 : G.hour > 20.5 || G.hour < 5.2) && !(w._ph && w._ph !== 'casa') && !w._fr && !w._rig; w._rest = false; if (!rest) w._in = 0; const lunch = G.hour >= 12 && G.hour < 12.8 && !(w._ph && w._ph !== 'casa') && !w._rig; if (w._rig && w.owed) dropRig(w); if (w._cg && (rest || w.owed)) dropCargo(w); if (w.owed) { w.st = 'Parado: sem salário'; const [x, z] = home(); walk(w, x + w.id % 4 * .9 - 1, z, dt, 1.6, .5); } else if (rest) { if (B) { const [x, z] = doorOf(B); w.st = 'Dormindo na Casa dos funcionários'; w._rest = w._in || Math.hypot(w.x - x, w.z - z) > 60 || walk(w, x, z, dt, 2.4, .7); if (w._rest) { w._in = 1; w.x = x; w.z = z; } else w.st = 'Indo dormir'; } else { w.st = 'Descansando'; w._rest = true; } } else if (lunch && !w._cg && !w._fr) { w.st = 'Almoçando'; const [x, z] = B ? doorOf(B) : home(); walk(w, x + w.id % 5 * .9 - 1.8, z + 1 + w.id % 2, dt, 2.2, .5); } else geral(w, dt); } }
// o kit da equipe é pintado de azul, para não confundir com as suas ferramentas
const kits = new Map(), kitMat = m => { let c = kits.get(m); if (!c) { c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.color.set('#7fb4ff'); kits.set(m, c); kits.set(c, c); } return c; }, inTool = n => { for (let o = n; o; o = o.parent) if (o.userData.isTool) return true; return false; };
export function updateStaff(dt) {
  simStaff(dt); for (const w of staff) { if (w._log) { w._log.t += dt; w._log.age += dt; if (w._log.t > (w._g === 'bicho' ? 1 : 6) || w._log.age > 40) flush(w); } if (w._up) continue; const o = w._p.obj, far = Math.hypot(w.x - G.px, w.z - G.pz) > (G.low ? 45 : 90); o.visible = !w._rest && !far; if (!o.visible) continue; const y = height(w.x, w.z); o.position.set(w.x, y < -.4 ? -.4 : y, w.z); o.rotation.y = w._ry; const p = w._pose, tool = motor(w, w._job?.k) || w.bag && 'sementes' || { arar: 'enxada', mato: 'foice', lenha: 'machado', pedra: 'picareta', plantar: 'balde', regar: 'balde', milho: 'balde', racao: 'balde', comprada: 'balde', agua: 'balde' }[w._job?.k] || null; if (w._tn !== tool) { w._tn = tool; w._p.setTool(tool); if (['enxada', 'foice', 'machado', 'picareta'].includes(tool)) w._p.obj.traverse(n => { if (n.isMesh && n.parent && inTool(n)) { n.material = kitMat(n.material); } }); } w._ph2 = ((w._ph2 || 0) + dt / .8) % 1; w._p.pose(w._carry && !p ? w._carry : w._sp ? 'walk' : p || 'idle', dt, w._sp, p ? w._ph2 : 0, w._carry === 'push' ? w._cg?.cart?.t : tool); } showRigs(dt);
}
G.armAll = () => staff.forEach(armed);
export const saveStaff = () => ({ conf: { ...conf, sell: { ...conf.sell } }, list: staff.map(w => ({ id: w.id, role: w.role, name: w.name, look: w.look, x: w.x, z: w.z, owed: w.owed, crop: w.crop, can: w.can, tools: w.tools, bag: w.bag, cash: w.cash, seeds: w.seeds, trip: w.trip, res: w.res })) });
export function loadStaff(o) { if (!o) return; Object.assign(conf, o.conf, { sell: { ...conf.sell, ...o.conf.sell } }); for (const w of o.list) { if (w.name === 'Jéssica') { const n = Object.keys(PEOPLE_W).find(n => !PEOPLE_W[n].man && !PEOPLE_W[n].boy && !o.list.some(q => q.name === n)) || 'Zé'; w.name = n; w.look = PEOPLE_W[n] && { ...PEOPLE_W[n] }; } /* a Jéssica agora é da família: o cargo e as tarefas ficam com outra pessoa */ if (w.can?.maquinas) { w.tools ||= Object.fromEntries(Object.keys(GEARS).map(k => [k, true])); delete w.can.maquinas; } if (!o.conf.arar && ['plantador', 'faztudo'].includes(w.role) && w.can) w.can.arar = true; staff.push(w); body(w); uid = Math.max(uid, w.id + 1); } conf.arar = 1; if (conf.campo === 150) conf.campo = 300; for (const w of staff) armed(w); }
G.workerThumbs = () => { for (const n in PEOPLE_W) { const p = G.makePerson(PEOPLE_W[n]); p.pose('idle', .5); G.shotPerson('w_' + n, p.obj); } };

/** chegar perto de um funcionário e conversar */
export function staffAction(x, z) {
  let r = null; for (const w of staff) { if (!w._p.obj.visible) continue; const d = Math.hypot(w.x - x, w.z - z); if (d > 2 || (r && d > r.q)) continue; const st = (w.st || 'Começando').toLowerCase(), last = diary.find(o => o.who === w.name);
    r = { q: d, d: 1.35, label: `Falar com ${w.name}`, act: () => { w._ry = Math.atan2(x - w.x, z - w.z); chatWith(w.name, w.owed ? 'Patrão, meu salário está atrasado. Assim fica difícil trabalhar.' : `Oi, patrão! Agora: ${st}.${last ? ` Há pouco ${last.who === w.name ? 'eu cuidei disto: ' + last.text : ''}.` : ''}`, [['Bom trabalho!', 'Obrigado pelo carinho! Vou caprichar.'], ['Dar uma ordem', '', () => { G.orderFor = w; emit('open', 'ordem'); }]]); } }; } return r;
}
