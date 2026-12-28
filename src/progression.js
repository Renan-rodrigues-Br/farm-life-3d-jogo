// ProgressionSystem: experiência, níveis e a sequência de missões (com destino marcado no mapa).
import { G, emit, on, LOTS, MARKET } from './core.js';
import { items } from './vegetation.js';
import { inv } from './inventory.js';
import { list } from './construction.js';
import { birds } from './animals.js';
import { sfx } from './audio.js';
export const LEVELS = [['Pequeno agricultor', 0], ['Produtor rural', 450], ['Grande produtor', 1500], ['Empresário agrícola', 3800], ['Império agrícola', 8000]];
export const prog = { xp: 0, level: 1, mission: 0, n: 0, tot: {} }; G.prog = prog;
/* mudar de fase pede três coisas: experiência, missões do caminho da fazenda e desafios do quadro */
export const PATH = [0, 10, 16, 22, 26], DARES = [0, 1, 4, 8, 12]; export const dares = () => G.dares?.() || 0;
export const needs = L => [['Missões do caminho da fazenda', Math.min(prog.mission, PATH[L - 1]), PATH[L - 1]], ['Desafios do quadro de missões', Math.min(dares(), DARES[L - 1]), DARES[L - 1]], ['Experiência (XP)', Math.min(prog.xp, LEVELS[L - 1][1]), LEVELS[L - 1][1]]];
const ready = L => needs(L).every(([, a, b]) => a >= b);
prog.add = v => { const old = prog.xp; prog.xp += v; const X = LEVELS[prog.level]?.[1]; if (X && old < X && prog.xp >= X && !ready(prog.level + 1)) { const [m, d] = needs(prog.level + 1), f = [m[2] - m[1] && `${m[2] - m[1]} do caminho da fazenda`, d[2] - d[1] && `${d[2] - d[1]} do quadro de desafios`].filter(Boolean).join(' e '); emit('toast', { t: `Você já tem experiência para ser ${LEVELS[prog.level][0]}. Faltam missões: ${f}.` }); } while (prog.level < 5 && ready(prog.level + 1)) { prog.level++; sfx('fanfare'); emit('level', prog.level); } emit('xp'); };
const near = t => () => { let b = null, d = 1e9; for (const i of items) if (i.alive && !i.fall && i.type === t && LOTS[i.lot]?.owned) { const l = Math.hypot(i.x - G.px, i.z - G.pz); if (l < d) { d = l; b = i; } } return b && [b.x, b.z, 2, t === 'tree' ? 'Árvore' : 'Pedra']; };
const mk = () => [MARKET.x - 3, MARKET.z - 5, 3, 'Mercado da vila'], gate = () => [LOTS[0].gateX + .6, 25, 3, 'Portão'], bld = t => () => { const b = list.find(b => b.type === t && !b.done) || list.find(b => b.type === t); return b && [b.x, b.z, 4, 'Construção']; }, tr = () => { const p = G.vehicle.pos(); return G.vehicle.driving ? null : [p.x, p.z, 3, 'Trator']; };
const BIG = /cercadinho|chiqueiro|curral|aprisco/;
export const MISSIONS = [
  { t: 'Chegada ao sítio', d: 'Vá até a casa antiga', n: 1, at: () => [-9, 7.5, 3, 'Casa antiga'], reach: true, rs: 20, xp: 20 },
  { t: 'Abrindo caminho', d: 'Corte o mato alto com a foice', n: 60, ev: 'cut', by: v => v, rs: 60, xp: 40 },
  { t: 'Lenha e madeira', d: 'Derrube árvores com o machado', n: 3, ev: 'clear', by: v => v === 'tree', at: near('tree'), rs: 80, xp: 50 },
  { t: 'Pedra no caminho', d: 'Quebre pedras com a picareta', n: 4, ev: 'clear', by: v => v === 'rock', at: near('rock'), rs: 80, xp: 50 },
  { t: 'Terra pronta', d: 'Prepare o solo com a enxada', n: 24, ev: 'till', by: () => 1, done: () => G.did.crops() >= 24, rs: 60, xp: 40, give: ['semente', 24], gd: '24 sementes' },
  { t: 'Primeira plantação', d: 'Plante o milho no solo arado', n: 24, ev: 'plant', by: () => 1, done: () => G.did.crops() >= 24, rs: 40, xp: 40 },
  { t: 'Água é vida', d: 'Regue a plantação (encha o regador no poço)', n: 20, ev: 'water', by: () => 1, rs: 40, xp: 40, at: () => G.water < 1 ? [1, 3, 2, 'Poço'] : null },
  { t: 'Primeira construção', d: 'Construa um galinheiro (menu Construir)', n: 1, ev: 'built', by: b => b.type === 'galinheiro', done: () => G.count('galinheiro') > 0, at: bld('galinheiro'), rs: 150, xp: 80 },
  { t: 'Boa colheita', d: 'Colha o milho maduro com a foice', n: 40, ev: 'harvest', by: v => v, rs: 60, xp: 60 },
  { t: 'Dia de feira', d: 'Venda produtos no mercado', n: 200, ev: 'sold', by: o => o.v, at: mk, rs: 80, xp: 50, unit: 'R$', done: () => G.eco.earned >= 1500 },
  { t: 'Novas moradoras', d: 'Compre galinhas no mercado', n: 2, ev: 'bird', by: () => 1, at: mk, rs: 80, xp: 60, done: () => birds() >= 2 },
  { t: 'Café da manhã', d: 'Alimente as galinhas e recolha ovos', n: 4, ev: 'egg', by: v => v, at: bld('galinheiro'), rs: 220, xp: 60 },
  { t: 'Meu primeiro trator', d: 'Junte dinheiro e compre o trator', n: 1, ev: 'tractor', by: () => 1, at: () => [29.5, 45.5, 3, 'Trator'], rs: 60, xp: 120, done: () => G.vehicle.owned },
  { t: 'Força bruta', d: 'Limpe mato com o triturador abaixado', n: 300, ev: 'cut', by: v => G.vehicle.driving ? v : 0, at: tr, rs: 200, xp: 100 },
  { t: 'Celeiro vermelho', d: 'Construa o celeiro', n: 1, ev: 'built', by: b => b.type === 'celeiro', done: () => G.count('celeiro') > 0, at: bld('celeiro'), rs: 500, xp: 160 },
  { t: 'Terras vizinhas', d: 'Compre a Várzea do Riacho', n: 1, ev: 'lot', by: () => 1, at: () => [59, 28, 3, 'Várzea do Riacho'], rs: 200, xp: 150, done: () => LOTS.some(l => l.id && l.owned) },
  { t: 'Casa nova', d: 'Construa a sua casa', n: 1, ev: 'built', by: b => /^(casa|sobrado|mansao)$/.test(b.type), done: () => G.homeTier() > 0, at: bld('casa'), rs: 1000, xp: 400 },
  { t: 'Mão na massa', d: 'Entre em casa e cozinhe 2 pratos no fogão', n: 2, ev: 'cooked', by: () => 1, rs: 150, xp: 100 },
  { t: 'Pomar da fazenda', d: 'Colha frutas das suas árvores (menu Construir)', n: 18, ev: 'fruit', by: v => v, rs: 250, xp: 150 },
  { t: 'Gente boa de serviço', d: 'Contrate um funcionário', n: 1, ev: 'hiredStaff', by: () => 1, done: () => G.did.staff() > 0, rs: 200, xp: 150 },
  { t: 'Galinheiro grande', d: 'Amplie o galinheiro', n: 1, ev: 'upgraded', by: () => 1, at: bld('galinheiro'), rs: 400, xp: 200, done: () => list.some(b => b.type === 'galinheiro' && b.data.lvl > 1) },
  { t: 'Clientes na porteira', d: 'Atenda quem chamar no portão (com a Vendinha vem mais gente)', n: 3, ev: 'client', by: () => 1, at: gate, rs: 200, xp: 120 },
  { t: 'Amigo fiel', d: 'Adote um cachorro ou gato no mercado', n: 1, ev: 'pet', by: () => 1, at: mk, done: () => G.hasPet?.(), rs: 80, xp: 60 },
  { t: 'Bicho novo no sítio', d: 'Construa um cercado e compre 2 animais no mercado da vila', n: 2, ev: 'animal', by: () => 1, done: () => G.did.animals() >= 2, at: () => list.some(b => b.done && BIG.test(b.type)) ? mk() : null, rs: 250, xp: 150 },
  { t: 'Pé no estribo', d: 'Construa o estábulo, compre um cavalo e monte', n: 1, ev: 'mount', by: () => 1, done: () => G.did.horse(), at: () => list.some(b => b.done && /estabulo|haras/.test(b.type)) ? mk() : null, rs: 400, xp: 250 },
  { t: 'Coração do campo', d: 'Dê 3 presentes para Jéssica, Helena ou Marina, na vila. Elas têm um coração em cima. Vale flor, fruta, bolo, pamonha ou queijo', n: 3, ev: 'gift', by: () => 1, done: () => G.did.love() >= 35 || G.did.married(), at: () => G.giftAt?.(), rs: 200, xp: 150 },
  { t: 'Família', d: 'Chegue a 100% de afeto com uma delas, compre a aliança e case', n: 1, at: () => G.giftAt?.(), ev: 'married', by: () => 1, done: () => G.did.married(), rs: 1000, xp: 500 },
  { t: 'Casa de dois andares', d: 'Construa o sobrado', n: 1, ev: 'built', by: b => b.type === 'sobrado', done: () => G.homeTier() > 1, at: bld('sobrado'), rs: 1500, xp: 500 },
  { t: 'Rei do campo', d: 'Construa a sua mansão', n: 1, ev: 'built', by: b => b.type === 'mansao', done: () => G.homeTier() > 2, at: bld('mansao'), rs: 10000, xp: 2000 },
];
export const mission = () => MISSIONS[prog.mission];
/* tudo o que você faz conta desde já, mesmo antes de a missão chegar: tot guarda quanto já foi feito de cada uma */
const tally = (e, v) => { MISSIONS.forEach((m, i) => { if (m.ev !== e || i <= prog.mission || (prog.tot[i] || 0) >= m.n) return; const k = Number(m.by(v)) || 0; if (k) prog.tot[i] = Math.min(m.n, (prog.tot[i] || 0) + k); }); };
export const already = i => i > prog.mission && ((prog.tot[i] || 0) >= MISSIONS[i].n || !!MISSIONS[i].done?.());
export function advance(v) { const m = mission(); if (!m) return; prog.n = Math.min(m.n, prog.n + Number(v || 0)); emit('mission'); if (prog.n >= m.n) finish(m); }
function finish(m) { prog.mission++; prog.n = prog.tot[prog.mission] || 0; delete prog.tot[prog.mission]; wait = 2.4; G.eco.earn(m.rs); prog.add(m.xp); if (m.give) { inv[m.give[0]] += m.give[1]; emit('inv'); } emit('missionDone', m); emit('mission'); emit('save'); }
export function initProgression() {
  for (const e of new Set(MISSIONS.map(m => m.ev).filter(Boolean))) on(e, v => { tally(e, v); const m = mission(); if (m?.ev === e) advance(m.by(v)); });
  on('cut', n => { cx += n; if (cx > 12) { prog.add(Math.floor(cx / 12)); cx %= 12; } }); on('clear', t => prog.add({ tree: 6, rock: 5, stump: 3, bush: 2 }[t])); on('harvest', () => prog.add(2)); on('egg', n => prog.add(3 * n)); on('fruit', n => prog.add(n)); on('goods', n => prog.add(3 * n)); on('animal', () => prog.add(25)); on('cooked', () => prog.add(4)); on('built', b => prog.add(G.xpOf(b.type)));
} let cx = 0;
let wait = 2; export function updateProgression(dt = 0) { const m = mission(); if (m && G.mode === 'play' && (wait -= dt) < 0) { wait = 1; if (prog.n >= m.n || m.done?.()) { emit('toast', { t: `${m.t}: você já tinha feito. Missão cumprida!` }); advance(m.n); return; } } if (m?.reach && G.mode === 'play') { const [x, z, r] = m.at(); if (Math.hypot(G.px - x, G.pz - z) < r) advance(1); } }
