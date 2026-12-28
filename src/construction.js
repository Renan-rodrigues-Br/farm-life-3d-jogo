// ConstructionSystem: posicionamento livre, validação, obra por etapas, trabalhadores, mover e demolir.
import * as THREE from 'three';
import { G, emit, cell, cellsIn, cellsRect, cellX, cellZ, ownedAt, clamp, damp, HALF, money, gateway, inLake } from './core.js';
import { model, MAT } from './assets.js';
import { height, paintCell, flattenRect } from './terrain.js';
import { veg, setBare, items, cutWeed } from './vegetation.js'; import { breakItem } from './landcleaning.js';
import { soil, crops, blocked, untill, water } from './farming.js';
import { fixedBox, fixedRamp, fixedCyl, drop } from './physics.js';
import { inv, take, give, waterCap, STORES } from './inventory.js';
import * as FX from './effects.js';
import { sfx } from './audio.js';

const S = (name, madeira, pedra, rs = 0) => ({ name, madeira, pedra, rs });
export const BUILDINGS = {
  galinheiro: { name: 'Galinheiro', w: 5.8, d: 5.8, xp: 90, desc: 'Abriga até 8 galinhas', stages: [S('Fundação', 0, 6), S('Estrutura', 8, 0), S('Paredes', 10, 0), S('Telhado', 6, 4), S('Acabamento', 8, 0, 40)], solid: [[0, 1.5, -1.2, 1.3, 1.5, 1]], fence: 2.7 },
  celeiro: { name: 'Celeiro', w: 9.8, d: 12.4, xp: 260, desc: 'Guarda mais 900 itens', stages: [S('Fundação', 0, 30), S('Estrutura', 30, 0), S('Paredes', 40, 0), S('Telhado', 20, 10, 150), S('Acabamento', 15, 0, 200)], solid: [[0, 3, 0, 4.6, 3, 5.7]] },
  casa: { name: 'Casa', w: 9, d: 9.4, xp: 400, desc: 'Dormir em casa, 2 encomendas a mais por dia', stages: [S('Fundação', 0, 40), S('Estrutura', 35, 0), S('Paredes', 25, 25, 200), S('Telhado', 25, 20, 250), S('Acabamento', 20, 0, 350)], solid: [[0, 2, -.9, 4.1, 2, 2.9], [-3.9, 1.5, 3.75, .1, 1.5, .1], [3.9, 1.5, 3.75, .1, 1.5, .1]], floor: [0, .22, 0, 4.2, .24, 4] },
  poco: { name: 'Poço', w: 2.6, d: 2.6, xp: 40, desc: 'Enche o regador perto da plantação', stages: [S('Fundação', 0, 6), S('Estrutura', 0, 6), S('Paredes', 0, 4), S('Telhado', 6, 2), S('Acabamento', 3, 0, 20)], solid: [[0, .6, 0, .9, .6, .9]] },
  cerca: { name: 'Cerca', w: 3, d: .4, xp: 4, desc: 'Módulo de 3 metros', stages: [S('Mourões', 2, 0), S('Tábuas', 2, 0)], solid: [[0, .6, 0, 1.5, .6, .1]], quick: true },
  carroca: { name: 'Carroça de feno', w: 3.4, d: 2.4, hidden: true, desc: '', quick: true, stages: [S('', 20, 0)], solid: [[0, 1, 0, 1.6, 1, 1]] },
  casa_velha: { name: 'Casa antiga', w: 9, d: 9.4, hidden: true, desc: '', stages: [S('', 40, 30), S('', 0, 0), S('', 0, 0), S('', 0, 0), S('', 0, 0)], solid: [[0, 2, -.9, 4.1, 2, 2.9]], floor: [0, .22, 0, 4.2, .24, 4] },
};
// galinheiro cresce em níveis; as medidas usadas em todo o código vêm de def(b)
const GA = BUILDINGS.galinheiro; GA.levels = [{ ...GA, cap: 8 }, { ...GA, model: 'galinheiro2', cap: 14, w: 8.2, d: 8.2, fence: 3.9, solid: [[.1, 1.6, -1.5, 2.1, 1.6, 1.3]], up: { madeira: 30, pedra: 12, rs: 180 } }, { ...GA, model: 'galinheiro3', cap: 22, w: 10.6, d: 10.6, fence: 5.1, solid: [[.15, 1.7, -1.8, 2.95, 1.7, 1.6]], up: { madeira: 50, pedra: 24, rs: 420 } }];
export const def = b => { const D = BUILDINGS[b.type]; return D.levels ? D.levels[(b.data?.lvl || 1) - 1] : D; };
const HOUSE = { flat: [4.6, 5], floor: [0, .22, 0, 4.2, .24, 4], steps: [0, .1, 4.3, .85, .13, .32], inside: [3.95, -3.68, 1.92, 1.75], solid: [[-2.22, 1.8, 1.9, 1.78, 1.35, .1], [2.42, 1.8, 1.9, 1.58, 1.35, .1], [0, 1.8, -3.7, 4, 1.35, .1], [-4, 1.8, -.9, .1, 1.35, 2.8], [4, 1.8, -.9, .1, 1.35, 2.8], [2.9, .9, -3.1, .85, .45, .42], [1.95, .85, -.4, .55, .4, .45], [1.5, .9, -3.35, .25, .5, .25], [.72, 1.1, -3.32, .36, .7, .32], ...[-3.9, -1.3, 1.3, 3.9].map(x => [x, 1.5, 3.75, .1, 1.1, .1])] };
const iw = (y, L) => L.map(([x, z, hx, hz]) => [x, y + 1.1, z, hx, .62, hz]);
Object.assign(BUILDINGS.casa, HOUSE, { solid: [...HOUSE.solid, ...iw(0, [[-1.45, -2.17, .06, 1.48], [-3.15, -.7, .8, .06], [-1.46, -.7, .04, .06]]), [-3.1, .8, -2.6, .76, .3, 1], [-3.4, .8, .75, .45, .35, .9]], room: 'interior_nova', rooms: { quarto: { n: 'Quarto', f: 0, r: [-4, -3.7, -1.45, -.7], go: [-1.9, -1.5] }, cozinha: { n: 'Cozinha', f: 0, r: [-1.45, -3.7, 4, .6], go: [.9, -1.6] }, sala: { n: 'Sala', f: 0, r: [-4, -3.7, 4, 1.9], go: [-1.9, .9] } } }); Object.assign(BUILDINGS.casa_velha, HOUSE, { solid: [...HOUSE.solid, [-3.3, .8, -2.6, .55, .3, 1], [-3.5, .75, .9, .3, .3, .45], [3.4, .75, 1.3, .35, .25, .35]], room: 'interior_velha' });
Object.assign(BUILDINGS.celeiro, { desc: 'Guarda mais 900 itens e o trator', flat: [5.3, 8.6], floor: [0, .16, 0, 4.6, .18, 5.6], ramp: [0, .1, 6.25, 1.9, .06, .78, .236], inside: [4.45, -5.45, 5.7, 2.5], solid: [[-4.5, 2.1, 0, .1, 1.8, 5.5], [4.5, 2.1, 0, .1, 1.8, 5.5], [0, 2.1, -5.5, 4.5, 1.8, .1], [-3.1, 2.1, 5.5, 1.4, 1.8, .1], [3.1, 2.1, 5.5, 1.4, 1.8, .1], [0, .9, -4.75, 4.3, .65, .5], [-3.95, .75, -1.2, .4, .45, 1.3]] });
for (const [k, name] of [['laranja', 'Laranjeira'], ['manga', 'Mangueira'], ['goiaba', 'Goiabeira'], ['banana', 'Bananeira']]) BUILDINGS['pe_' + k] = { name, w: 2.8, d: 2.8, xp: 20, desc: `Dá ${name === 'Mangueira' ? 'manga' : k} de tempos em tempos`, orchard: k, quick: true, stages: [S('Muda', 0, 0, { laranja: 90, manga: 130, goiaba: 100, banana: 80 }[k])], solid: [[0, .9, 0, .22, .9, .22]] };
// casas em ordem de evolução; todas usam os mesmos pontos de cama, fogão e mesa
/* andar de cima: piso, paredes externas, patamar, quarto do casal e quarto das crianças; fh = altura entre os andares */
const upper = (W, fz, o) => { const h = o.fh, w = W / 2 - .08, zc = (fz - 3.7) / 2, d = (fz + 3.7) / 2, B = o.big, cx = B ? 3.6 : 2.4, bw = B ? 1 : .85, f = (x, z, hx, hz) => [x, h + 1, z, hx, .5, hz];
  return [[0, h + .36, zc, w, .1, d], ...[[-w, zc, .08, d], [w, zc, .08, d], [0, -3.7, w, .08], [0, fz - .08, w, .08], [-.5, -2.93, .06, .75], [-.5, (-1.1 + fz) / 2, .06, (fz + 1.1) / 2], [(-w - 2.15) / 2, -.9, (w - 2.15) / 2, .06], [-.8, -.9, .28, .06], [-3.5, -3.1, 1.3, .6]].map(([x, z, a, b]) => [x, h + 1.2, z, a, .8, b]), f(cx, -2.5, bw, 1.05), f(cx - bw - .38, -3.38, .24, .22), f(cx + bw + .38, -3.38, .24, .22), B ? f(w - .3, -1.2, .32, 1.3) : f(w - .3, .5, .32, 1), f(1.3, fz - .32, .75, .25), f(-w + 1.05, -.2, 1, .5), f(-w + 1.05, fz - .62, 1, .5), f(-1.35, fz - .3, .45, .25), ...(B ? [f(6.3, 3.6, 1, .45), f(-6.7, -3.45, 1.3, .2), f(-6.7, -1.75, .55, .43), f(6.3, 2.3, .4, .4)] : [])]; };
/** cômodos: nome, andar, retângulo [x0, z0, x1, z1] e onde o fazendeiro fica ao entrar */
const casal = (w, fz) => ({ quarto: { n: 'Quarto', f: 1, r: [-.5, -3.7, w, fz], go: [.6, -.6] }, quarto2: { n: 'Quarto 2', f: 1, r: [-w, -.9, -.5, fz], go: [-2.3, .35] } });
const big = (W, fz, pz, pw, o) => ({ flat: [W / 2 + .8, o.dd], doorZ: fz, floor: [0, .22, (pz - 3.8) / 2, W / 2 + .2, .24, (pz + 3.8) / 2], steps: [0, .1, pz + .42, 1.1, .13, .4], inside: [W / 2 - .05, -3.68, fz + .02, 1.75], solid: [[(-W / 2 - .38) / 2, 1.8, fz, (W / 2 - .38) / 2, 1.35, .1], [(W / 2 + .78) / 2, 1.8, fz, (W / 2 - .78) / 2, 1.35, .1], [0, 1.8, -3.7, W / 2, 1.35, .1], [-W / 2, 1.8, (fz - 3.7) / 2, .1, 1.35, (fz + 3.7) / 2], [W / 2, 1.8, (fz - 3.7) / 2, .1, 1.35, (fz + 3.7) / 2], [2.9, .9, -3.1, .85, .45, .42], [1.95, .85, -.4, .55, .4, .45], [1.5, .9, -3.35, .25, .5, .25], [.72, 1.1, -3.32, .36, .7, .32], [-3.4, .8, .75, .45, .35, .9], [-3.45, 1.1, -3.12, 1.25, .62, .52], [-1.66, .95, .1, .18, .5, .65], [o.cx, .95, -1.7, .4, .48, .98], ...iw(0, [[-1.4, -1.3, .06, 2.35], [-.75, 1.05, .65, .06], [(1.2 + o.kx) / 2, 1.05, (o.kx - 1.2) / 2, .06], ...(o.wall || [])]), ...upper(W, fz, o), ...o.solid], ...(({ solid, ...r }) => r)(o) });
BUILDINGS.sobrado = { name: 'Sobrado', w: 11, d: 10.8, tier: 2, level: 3, xp: 700, desc: 'Dois andares, 1 vaga a mais de funcionário e mais encomendas', stages: [S('Fundação', 0, 60), S('Estrutura', 60, 0, 300), S('Paredes', 50, 50, 700), S('Telhado', 40, 30, 800), S('Acabamento', 30, 10, 1200)], ...big(10, 3.1, 5, 6, { fh: 2.7, cx: 4.5, kx: 4.95, room2: 'quartos_sobrado', rooms: { cozinha: { n: 'Cozinha', f: 0, r: [-1.4, -3.7, 5, 1.05], go: [.9, -1.7] }, sala: { n: 'Sala', f: 0, r: [-5, -3.7, 5, 3.1], go: [-2.2, 1.9] }, ...casal(5, 3.1) }, dd: 5.8, room: 'interior_sobrado', solid: [[-2.7, 1.5, 4.8, .1, 1.1, .1], [-1, 1.5, 4.8, .1, 1.1, .1], [1.4, 1.5, 4.8, .1, 1.1, .1], [2.7, 1.5, 4.8, .1, 1.1, .1], [3.9, .8, 1.9, .45, .35, .8], [-4.75, .9, .9, .2, .8, .85]] }) };
BUILDINGS.mansao = { name: 'Mansão', w: 18.2, d: 16, tier: 3, level: 5, xp: 2500, desc: 'O sonho: piscina, piano, lareira e 3 vagas a mais de funcionário', stages: [S('Fundação', 0, 140, 2000), S('Estrutura', 120, 40, 4000), S('Paredes', 90, 130, 8000), S('Telhado', 80, 60, 7000), S('Acabamento', 50, 40, 12000)], ...big(17, 4.3, 6.6, 9, { fh: 3.1, big: 1, cx: 4.02, kx: 4.5, wall: [[4.5, -2.5, .06, 1.15], [4.5, .5, .06, .55]], room2: 'quartos_mansao', rooms: { cozinha: { n: 'Cozinha', f: 0, r: [-1.4, -3.7, 4.5, 1.05], go: [.9, -1.7] }, jantar: { n: 'Jantar', f: 0, r: [4.5, -3.7, 8.5, 4.3], go: [5, .1] }, sala: { n: 'Sala', f: 0, r: [-8.5, -3.7, 8.5, 4.3], go: [-2.3, 2.2] }, ...casal(8.5, 4.3) }, dd: 8.6, room: 'interior_mansao', solid: [...[-4, -1.45, 1.85, 4].map(x => [x, 1.6, 6.25, .24, 1.4, .24]), ...[-4.5, 4.5].flatMap(x => [-3.2, .4, 3.8].map(z => [x, 1, z, .2, .6, .2])), [6.6, .85, 1.4, .65, .4, 1.7], [6.6, .8, -2.7, .75, .4, .75], [-5.6, .8, 2.6, 1, .35, .42], [-5.6, .8, -1.4, 1, .35, .42], [-8, 1, .6, .35, .8, 1]] }) };
BUILDINGS.casa_velha.tier = 0; BUILDINGS.casa.tier = 1; BUILDINGS.casa.desc = 'Casa nova: 2 encomendas a mais por dia';
BUILDINGS.aspersor = { name: 'Aspersor', w: .8, d: .8, xp: 25, level: 2, quick: true, desc: 'Rega sozinho tudo a até 5 metros', stages: [S('Montagem', 0, 3, 240)], solid: [[0, .5, 0, .12, .5, .12]], sprinkler: 5.4 };
// armazéns de um produto só
const store = (k, name, w, level, xp, st, solid) => { BUILDINGS[k] = { name, w, d: w - (w > 5 ? 1.4 : 0), xp, level, desc: `Guarda ${STORES[k].cap} de ${STORES[k].txt}, fora do estoque geral`, stages: ['Fundação', 'Estrutura', 'Paredes', 'Telhado', 'Acabamento'].map((n, i) => S(n, ...st[i])), solid, store: 1 }; };
store('paiol', 'Paiol de palha', 6.8, 2, 200, [[0, 14], [26, 0], [24, 0], [18, 0, 80], [10, 0, 120]], [[0, 1.5, -1.15, 3.1, 1.5, 1.15], [-2.1, .7, 1.1, .5, .7, .6], [1.9, .7, 1, .5, .7, .6]]);
store('silo_milho', 'Silo de milho', 4.6, 2, 260, [[0, 26], [14, 0, 150], [0, 10, 500], [0, 0, 350], [0, 0, 300]], [[0, 3, 0, 1.6, 3, 1.6]]);
store('silo_trigo', 'Silo de trigo', 4.6, 3, 320, [[0, 28], [16, 0, 200], [0, 12, 700], [0, 0, 450], [0, 0, 350]], [[0, 3, 0, 1.6, 3, 1.6]]);
store('galpao', 'Galpão de materiais', 7.6, 1, 180, [[0, 12], [18, 0], [16, 0], [12, 0, 60], [8, 0, 90]], [[-1.4, .8, -.4, 2.15, .8, 1.75], [2.1, .7, -.6, 1.4, .7, 1.7]]);
store('camara', 'Câmara fria', 5.8, 2, 280, [[0, 22], [10, 0, 300], [0, 0, 700], [0, 0, 400], [0, 0, 400]], [[0, 1.6, 0, 2.7, 1.6, 2.1]]);
store('deposito', 'Depósito da colheita', 6.4, 4, 420, [[0, 30], [30, 0, 200], [36, 0, 400], [20, 14, 400], [12, 0, 500]], [[0, 1.6, 0, 2.85, 1.6, 2.25], [1.8, .5, 2.75, .9, .5, .3]]);
/* a casa da equipe: cada uma tem 4 camas e abre 2 vagas */
BUILDINGS.alojamento = { name: 'Casa dos funcionários', w: 10.8, d: 9, xp: 650, level: 3, beds: 4, desc: '4 camas para a equipe morar na fazenda e 2 vagas a mais', stages: [S('Fundação', 0, 50, 200), S('Estrutura', 50, 0, 400), S('Paredes', 60, 10, 600), S('Telhado', 30, 20, 700), S('Acabamento', 20, 0, 900)], solid: [[0, 1.6, -1.1, 5.05, 1.5, 2.55], ...[-4.95, -1.65, 1.65, 4.95].map(x => [x, 1.3, 3.35, .1, 1.1, .1]), [0, .7, 1.95, .95, .4, .25]], floor: [0, .1, 2.45, 5, .15, 1.05] };
export const HOMES = ['casa_velha', 'casa', 'sobrado', 'mansao'];
/** a melhor casa pronta (é onde a família mora) e o nível dela: 0 antiga, 1 casa, 2 sobrado, 3 mansão */
export const bestHome = () => list.reduce((a, b) => b.done && def(b).tier !== undefined && (!a || def(b).tier > def(a).tier) ? b : a, null); export const homeTier = () => { const h = bestHome(); return h ? def(h).tier : 0; }; G.homeTier = homeTier;
export const priceOf = (d, from = 0) => d.stages.slice(from).reduce((a, s) => { a.madeira += s.madeira; a.pedra += s.pedra; a.rs += s.rs; return a; }, { madeira: 0, pedra: 0, rs: 0 });
export const hireCost = b => { const p = priceOf(def(b), b.stage); return Math.round(p.madeira * 7 + p.pedra * 8 + p.rs * 1.1 + 30); };
export const list = []; let scene, uid = 1; G.buildings = list;
G.count = t => list.reduce((n, b) => n + (b.type === t && b.done ? 1 : 0), 0);

function mount(b) {
  const D = def(b); b.obj = new THREE.Group(); b.model = model(D.model || b.type); b.obj.add(b.model); b.door = b.model.getObjectByName('porta'); b.room = null; if (D.room) { b.room = model(D.room); b.obj.add(b.room); } b.room2 = null; if (D.room2) { b.room2 = model(D.room2); b.room2.position.y = D.fh; b.room2.visible = false; b.obj.add(b.room2); } b.nodes = D.stages.map((_, i) => b.model.children.find(c => c.name.startsWith('s' + (i + 1)))).filter(Boolean);
  b.obj.position.set(b.x, b.y, b.z); b.obj.rotation.y = b.ry; b.obj.userData.b = b; scene.add(b.obj);
  b.scaf = new THREE.Group(); if (!D.quick) for (const [x, z, r] of [[-D.w / 2 - .5, 0, Math.PI / 2], [D.w / 2 + .5, 0, -Math.PI / 2]]) { const s = model('andaime'); s.position.set(x, 0, z); s.rotation.y = -r; s.scale.set(clamp(D.d / 7, .45, 1.3), clamp(D.w / 9, .3, 1.25), 1); b.scaf.add(s); }
  b.pile = model('toras'); b.pile.position.set(D.w / 2 + .3, 0, D.d / 2 + .4); if (!D.quick) b.scaf.add(b.pile); b.obj.add(b.scaf); refresh(b);
}
function refresh(b) {
  const D = def(b); b.done = b.stage >= D.stages.length; b.nodes.forEach((n, i) => { n.visible = i < b.stage; n.scale.y = 1; n.position.y = 0; }); b.scaf.visible = !b.done || !!b.data.up; (b.cols || []).forEach(drop); b.cols = [];
  const co = Math.cos(b.ry), si = Math.sin(b.ry), add = ([x, y, z, hx, hy, hz]) => b.cols.push(fixedBox(b.x + x * co + z * si, b.y + y, b.z - x * si + z * co, hx, hy, hz, b.ry));
  if (D.floor && b.stage > 0) add(D.floor); if (b.stage > (D.quick ? 0 : 2)) D.solid.forEach(add);
  if (D.steps && b.stage > 0) add(D.steps); if (D.ramp && b.done) { const [x, y, z, hx, hy, hz, rx] = D.ramp; b.cols.push(fixedRamp(b.x + x * co + z * si, b.y + y, b.z - x * si + z * co, hx, hy, hz, b.ry, rx)); } if (b.room) b.room.visible = b.done; if (b.room2) b.room2.visible = false;
  if (D.fence && b.done) { const f = D.fence; const h = (f - 1) / 2; for (const q of [[-f, .5, 0, .08, .6, f], [f, .5, 0, .08, .6, f], [0, .5, -f, f, .6, .08], [-1 - h, .5, f, h, .6, .08], [1 + h, .5, f, h, .6, .08]]) add(q); }
}
const footprint = (d, x, z, ry, on) => cellsRect(x, z, ry, d.w / 2 + .15, d.d / 2 + .15, c => { blocked[c] = on ? 1 : 0; if (on) untill(c); setBare(c, on); });
export function addBuilding(type, x, z, ry, stage = 0, o = {}) {
  const D = def({ type, data: o.data }); let y = o.y; if (y === undefined) { y = -9; cellsRect(x, z, ry, D.w / 2, D.d / 2, (c, u, v) => { y = Math.max(y, height(u, v)); }); if (y < -5) y = height(x, z); y -= .06; }
  const b = { id: o.id || uid, type, x, y, z, ry, stage, prog: o.prog || 0, paid: !!o.paid, hired: !!o.hired, data: o.data || {} }; uid = Math.max(uid, b.id) + 1; list.push(b); if (D.flat) flattenRect(x, z, ry, ...D.flat, y + .02); if (b.data.up) footprint(GA.levels[b.data.lvl || 1], x, z, ry, true); footprint(D, x, z, ry, true); mount(b); return b;
}
export function removeBuilding(b) { scene.remove(b.obj); b.cols.forEach(drop); list.splice(list.indexOf(b), 1); footprint(def(b), b.x, b.z, b.ry, false); for (const o of list) footprint(def(o), o.x, o.z, o.ry, true); emit('unbuild', b); }

// colisão entre retângulos orientados
const corners = (d, x, z, ry) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => { const u = a * d.w / 2, v = b * d.d / 2, c = Math.cos(ry), s = Math.sin(ry); return [x + u * c + v * s, z - u * s + v * c]; });
function overlap(A, B) { for (const P of [A, B]) for (let i = 0; i < 2; i++) { const nx = P[i + 1][1] - P[i][1], nz = P[i][0] - P[i + 1][0]; const pr = Q => Q.map(q => q[0] * nx + q[1] * nz); const a = pr(A), b = pr(B); if (Math.max(...a) <= Math.min(...b) + 1e-3 || Math.max(...b) <= Math.min(...a) + 1e-3) return false; } return true; }
export function validate(type, x, z, ry, ignore, D = ignore ? def(ignore) : BUILDINGS[type], soft = false, lax = false) {
  const C = corners(D, x, z, ry), l = ownedAt(x, z); if (!l || C.some(([u, v]) => !ownedAt(u, v))) return soft ? 'Não cabe: passa da divisa do terreno' : 'Fora do seu terreno'; if (C.concat([[x, z]]).some(([u, v]) => inLake(u, v, 1.15))) return 'Aqui é o lago'; if (type === 'celeiro' && list.filter(b => b !== ignore && b.type === type && ownedAt(b.x, b.z) === l).length >= 2) return 'Este terreno já tem 2 celeiros. Use outro terreno';
  for (const b of list) if (b !== ignore && overlap(corners({ w: D.w - (D.quick ? .3 : 0), d: D.d }, x, z, ry), corners(def(b), b.x, b.z, b.ry))) return soft ? `Encosta em outra construção: ${def(b).name.toLowerCase()}` : 'Em cima de outra construção';
  for (const it of items) if (it.alive && it.lot >= 0 && !(soft && ['bush', 'stump'].includes(it.type))) { const dx = it.x - x, dz = it.z - z, u = dx * Math.cos(ry) - dz * Math.sin(ry), v = dx * Math.sin(ry) + dz * Math.cos(ry); if (Math.abs(u) < D.w / 2 + .4 && Math.abs(v) < D.d / 2 + .4) return { tree: 'Há uma árvore no caminho', rock: 'Há uma pedra no caminho', bush: 'Há um arbusto no caminho', stump: 'Há um toco no caminho' }[it.type]; }
  let w = 0, cr = false, lo = 99, hi = -99, road = false; cellsRect(x, z, ry, D.w / 2, D.d / 2, (c, u, v) => { if (veg[c]) w++; if (crops.has(c)) cr = true; const h = height(u, v); lo = Math.min(lo, h); hi = Math.max(hi, h); const q = ownedAt(u, v); if (q && gateway(q, u, v, 2.5, 6)) road = true; });
  if (soft) return road ? 'Tapa a entrada do terreno' : ''; build.weed = w; if (w && !(lax && w <= Math.max(6, D.w * D.d * .35))) return `Corte o mato primeiro (faltam ${w} m²)`; if (cr) return 'Há plantação aqui'; if (road) return 'Deixe a entrada livre'; if (hi - lo > .55) return 'Terreno irregular: use a grade niveladora'; return '';
}
// modo construção
let ghost = null; export const build = { ghost: null, sel: null, err: '' }; let okM, badM;
export function initConstruction(sc) {
  scene = sc; okM = new THREE.MeshBasicMaterial({ color: '#5ef08a', transparent: true, opacity: .42, depthWrite: false }); badM = new THREE.MeshBasicMaterial({ color: '#ff5a48', transparent: true, opacity: .42, depthWrite: false });
}
// seta amarela no chão: aponta a frente (a porta) da construção
const arrow = (() => { const s = new THREE.Shape(); s.moveTo(-.35, 0); s.lineTo(-.35, -1.1); s.lineTo(-.95, -1.1); s.lineTo(0, -2.2); s.lineTo(.95, -1.1); s.lineTo(.35, -1.1); s.lineTo(.35, 0); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; })(), frontM = new THREE.MeshBasicMaterial({ color: '#ffb400', side: THREE.DoubleSide, depthTest: false, transparent: true, toneMapped: false });
export function startGhost(type, x, z, moving, big) { cancelGhost(); const D = big || (moving ? def(moving) : BUILDINGS[type]), o = model(D.model || type); o.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } }); const pl = new THREE.Mesh(new THREE.BoxGeometry(D.w, .06, D.d), okM); pl.position.y = .1; o.add(pl); if (!D.orchard && type !== 'cerca') { const A = new THREE.Mesh(arrow, frontM); A.position.set(0, .22, D.d / 2 + .5); A.renderOrder = 9; A.userData.keep = 1; o.add(A); } o.rotation.y = moving ? moving.ry : 0; scene.add(o); G.viewAt?.(x, z); ghost = build.ghost = { type, o, x, z, ry: moving ? moving.ry : 0, moving, big }; if (moving) moving.obj.visible = false; moveGhost(x, z); }
/** objetos soltos do sítio: cada sistema registra os seus em G.things, com nome, lugar, tamanho e o que fazer ao mudar */
G.things ||= []; export const things = () => G.things.flatMap(f => f());
export function startThing(t) { cancelGhost(); const o = t.make(); o.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } }); const pl = new THREE.Mesh(new THREE.BoxGeometry(t.w, .05, t.d), okM); pl.position.y = .06; o.add(pl); const A = new THREE.Mesh(arrow, frontM); A.scale.setScalar(.55); A.position.set(0, .16, t.d / 2 + 1.5); A.renderOrder = 9; A.userData.keep = 1; o.add(A); o.rotation.y = t.ry; scene.add(o); G.viewAt?.(t.x, t.z); ghost = build.ghost = { thing: t, type: '', o, x: t.x, z: t.z, ry: t.ry }; t.hide(true); build.sel = build.thing = null; moveGhost(t.x, t.z); }
const thingErr = (t, x, z, ry) => { const C = corners({ w: t.w, d: t.d }, x, z, ry); if (C.some(([u, v]) => !ownedAt(u, v))) return 'Fora do seu terreno'; if (inLake(x, z, 1.1)) return 'Aqui é o lago'; for (const b of list) if (overlap(C, corners(def(b), b.x, b.z, b.ry))) return `Encosta em: ${def(b).name.toLowerCase()}`; for (const q of things()) if (q.id !== t.id && Math.hypot(q.x - x, q.z - z) < (q.w + t.w) * .45) return `Muito perto de: ${q.name.toLowerCase()}`; for (const it of items) if (it.alive && it.type !== 'bush' && Math.hypot(it.x - x, it.z - z) < .9 + t.w / 2) return it.type === 'rock' ? 'Há uma pedra no caminho' : 'Há uma árvore no caminho'; let cr = false, road = false; cellsRect(x, z, ry, t.w / 2, t.d / 2, (c, u, v) => { if (crops.has(c)) cr = true; const q = ownedAt(u, v); if (q && gateway(q, u, v, 2.5, 6)) road = true; }); return cr ? 'Há plantação aqui' : road ? 'Deixe a entrada livre' : ''; };
export function pickThing(x, z) { let r = null, m = 1.5; for (const t of things()) { const d = Math.hypot(t.x - x, t.z - z); if (d < m) { m = d; r = t; } } build.thing = r; if (r) build.sel = null; emit('buildui'); return r; }
export function cancelGhost() { if (!ghost) return; scene.remove(ghost.o); if (ghost.thing) { ghost.thing.hide(false); ghost = build.ghost = null; emit('buildui'); return; } if (ghost.moving) ghost.moving.obj.visible = true; ghost = build.ghost = null; emit('buildui'); }
export function moveGhost(x, z) { if (!ghost) return; if (G.opts.snap) { x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2; } ghost.x = clamp(x, -HALF, HALF); ghost.z = clamp(z, -HALF, HALF); checkGhost(); }
/** medidas do que está na mira */
const sizeOf = g => g.thing || g.big || def(g.moving || { type: g.type });
/** retângulo que toca alguma construção, para as áreas encostarem nela */
G.footHit = r => { const C = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; return list.filter(b => overlap(C, corners(def(b), b.x, b.z, b.ry))).map(b => b.id); };
export const onGhost = (x, z, tol) => { const g = ghost; if (!g) return false; const D = sizeOf(g), dx = x - g.x, dz = z - g.z, u = dx * Math.cos(g.ry) - dz * Math.sin(g.ry), v = dx * Math.sin(g.ry) + dz * Math.cos(g.ry); return Math.abs(u) < D.w / 2 + tol && Math.abs(v) < D.d / 2 + tol; };
/** ajuste fino pelas setas: um passo, ou até encostar no que houver naquela direção */
export function nudgeGhost(dx, dz, step) {
  const g = ghost; if (!g) return; if (step) { g.x = Math.round((g.x + dx * step) * 20) / 20; g.z = Math.round((g.z + dz * step) * 20) / 20; checkGhost(); return sfx('tick'); }
  const test = (x, z) => { const e = g.thing ? thingErr(g.thing, x, z, g.ry) : validate(g.type, x, z, g.ry, g.moving, g.big, !!g.big, true); if (e && !/mato|irregular/.test(e)) return e; const D = sizeOf(g), C = corners(D, x, z, g.ry); return (G.zoneRects?.() || []).find(q => overlap(C, [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]]) && !(g._in ||= new Set()).has(q[4])) ? 'área' : ''; };
  g._in = new Set((G.zoneRects?.() || []).filter(q => overlap(corners(sizeOf(g), g.x, g.z, g.ry), [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]])).map(q => q[4])); let bad = !!test(g.x, g.z), x = g.x, z = g.z, ok = false; for (let i = 1; i <= 600; i++) { const u = g.x + dx * i * .05, v = g.z + dz * i * .05, e = test(u, v); if (bad) { if (!e) { x = u; z = v; ok = true; break; } continue; } if (e) { ok = true; break; } x = u; z = v; }
  if (!ok) { sfx('error'); return emit('toast', { t: 'Nada para encostar nesta direção', kind: 'warn' }); } g.x = Math.round(x * 100) / 100; g.z = Math.round(z * 100) / 100; checkGhost(); sfx('place');
}
export function rotateGhost(d = 1) { if (ghost) { ghost.ry = (ghost.ry + d * Math.PI / (G.opts.snap ? 4 : 12)) % (Math.PI * 2); checkGhost(); sfx('tick'); } }
function checkGhost() { const g = ghost; build.err = g.thing ? thingErr(g.thing, g.x, g.z, g.ry) : g.big ? validate(g.type, g.x, g.z, g.ry, g.moving, g.big, true) : validate(g.type, g.x, g.z, g.ry, g.moving, undefined, false, true); g.o.position.set(g.x, height(g.x, g.z), g.z); const m = build.err ? badM : okM; g.o.traverse(o => { if (o.isMesh && !o.userData.keep) o.material = m; }); emit('buildui'); }
export function confirmGhost() {
  if (!ghost) return; checkGhost(); if (build.err) { sfx('error'); emit('toast', { t: build.err, kind: 'warn' }); return; }
  if (ghost.thing) { const g = ghost; scene.remove(g.o); ghost = build.ghost = null; cellsRect(g.x, g.z, g.ry, g.thing.w / 2, g.thing.d / 2, c => { cutWeed(c); untill(c); }); g.thing.place(g.x, g.z, g.ry); sfx('place'); FX.dust(g.x, height(g.x, g.z) + .2, g.z, 5); emit('buildui'); return emit('save'); } const { type, x, z, ry, moving, big } = ghost; if (!big) { const D = def(moving || { type }); cellsRect(x, z, ry, D.w / 2, D.d / 2, c => cutWeed(c)); } scene.remove(ghost.o); ghost = build.ghost = null; sfx('place');
  if (moving) { const s = { ...moving }; removeBuilding(moving); const b = addBuilding(type, x, z, ry, s.stage, { id: s.id, prog: s.prog, paid: s.paid, hired: s.hired, data: s.data }); emit('moved', b); if (big) { build.sel = null; emit('leavebuild'); upgradeCoop(b); return; } }
  else { addBuilding(type, x, z, ry, 0); emit('placed', type); emit('toast', { t: BUILDINGS[type].orchard ? 'Siga a placa amarela até o X para plantar a muda.' : `Obra de ${BUILDINGS[type].name.toLowerCase()} marcada. Siga a placa amarela e leve os materiais até o X.` }); if (type === 'cerca') startGhost(type, x + 3 * Math.cos(ry), z - 3 * Math.sin(ry)), ghost && (ghost.ry = ry, checkGhost()); }
  emit('buildui'); emit('save');
}
export function pick(x, z) { build.thing = null; let r = null; for (const b of list) { const dx = x - b.x, dz = z - b.z, D = def(b), u = dx * Math.cos(b.ry) - dz * Math.sin(b.ry), v = dx * Math.sin(b.ry) + dz * Math.cos(b.ry); if (Math.abs(u) < D.w / 2 + .3 && Math.abs(v) < D.d / 2 + .6) r = b; } build.sel = r; emit('buildui'); return r; }
/** motivo que impede demolir, ou vazio */
export const noDemolish = b => b.type === 'galinheiro' && b.data.birds?.length ? 'Venda as galinhas antes' : b.data.an?.length ? 'Venda os animais antes' : b === G.inside ? 'Saia da construção antes' : def(b).tier !== undefined && b.done && !list.some(o => o !== b && def(o).tier !== undefined && o.done) ? 'É a sua única casa' : '';
export const refund = b => def(b).stages.slice(0, b.stage).reduce((a, s) => [a[0] + s.madeira / 2, a[1] + s.pedra / 2], [0, 0]).map(Math.floor);
export function demolish(b) {
  const no = noDemolish(b); if (no) { sfx('error'); return emit('toast', { t: `Não dá para demolir. ${no}.`, kind: 'warn' }); }
  const D = def(b); let m = 0, p = 0; D.stages.slice(0, b.stage).forEach(s => { m += s.madeira; p += s.pedra; }); removeBuilding(b); m = Math.floor(m / 2); p = Math.floor(p / 2); if (m) give('madeira', m, [b.x, b.z]); if (p) give('pedra', p, [b.x, b.z]);
  for (let i = 0; i < 24; i++) FX.dust(b.x + (Math.random() - .5) * D.w, b.y + Math.random() * 2, b.z + (Math.random() - .5) * D.d, 1); sfx('crumble'); build.sel = null; emit('buildui'); emit('save');
}
export function hire(b) { const c = hireCost(b); if (!G.eco.spend(c)) return; b.hired = true; b.paid = true; sfx('coin'); emit('hired', b); emit('buildui'); }
const need = b => def(b).stages[b.stage];
export function deliver(b) {
  const s = need(b), f = []; if (inv.madeira < s.madeira) f.push(`${s.madeira - inv.madeira} madeira`); if (inv.pedra < s.pedra) f.push(`${s.pedra - inv.pedra} pedra`); if (G.eco.money < s.rs) f.push(money(s.rs - G.eco.money));
  if (G.offerLack(`${def(b).name}: ${s.name.toLowerCase()}`, s, s.rs, () => { if (list.includes(b) && !b.paid && !b.done) deliver(b); })) return false; if (f.length) { sfx('error'); emit('toast', { t: 'Falta ' + f.join(' e '), kind: 'warn' }); return false; }
  take('madeira', s.madeira); take('pedra', s.pedra); if (s.rs) G.eco.spend(s.rs); b.paid = true; sfx('place'); return true;
}
let hamT = 0;
/** avança a obra; quem martela é o jogador ou o trabalhador contratado */
export function work(b, dt) {
  if (b.done || !b.paid) return; const D = def(b); b.prog += dt / (D.quick ? .9 : 3.2); const n = b.nodes[b.stage];
  if (n) { n.visible = true; const k = clamp(b.prog, 0.02, 1); n.scale.y = k; } if ((hamT -= dt) < 0) { hamT = .34; sfx('hammer', clamp(1 - Math.hypot(b.x - G.px, b.z - G.pz) / 40, 0, 1)); FX.dust(b.x + (Math.random() - .5) * D.w, b.y + .4 + b.stage * .5, b.z + D.d / 2 * (Math.random() - .5), 2); }
  if (b.prog >= 1) {
    b.stage++; b.prog = 0; b.paid = b.hired; refresh(b); sfx('stage'); emit('stage', b);
    if (b.done) { if (D.tier > 0 && list.some(o => o !== b && o.done && def(o).tier !== undefined && def(o).tier < D.tier)) { G.newHome = b; setTimeout(() => emit('open', 'novacasa'), 1600); } b.hired = false; FX.confetti(b.x, b.y + 3, b.z); sfx('fanfare'); emit('built', b); emit('save'); } else if (b === build.sel) emit('buildui');
  }
}
/** o que impede ampliar onde está, ou vazio. Mato, plantas, tocos e desnível não impedem: a obra limpa e nivela */
export const coopBlock = b => { const L = GA.levels[b.data.lvl || 1]; return L ? validate(b.type, b.x, b.z, b.ry, b, L, true) : ''; };
/** leva o galinheiro para um lugar onde o tamanho novo cabe e já começa a ampliar */
export const moveBigger = b => startGhost(b.type, b.x, b.z, b, GA.levels[b.data.lvl || 1]);
function clearFor(L, b) {
  cellsRect(b.x, b.z, b.ry, L.w / 2 + .3, L.d / 2 + .3, c => { cutWeed(c); untill(c); }); for (const it of items) if (it.alive && ['bush', 'stump'].includes(it.type)) { const dx = it.x - b.x, dz = it.z - b.z, u = dx * Math.cos(b.ry) - dz * Math.sin(b.ry), v = dx * Math.sin(b.ry) + dz * Math.cos(b.ry); if (Math.abs(u) < L.w / 2 + .5 && Math.abs(v) < L.d / 2 + .5) { for (let i = 0; i < 40 && it.alive; i++) breakItem(it, 1, b.x, b.z); } }
  flattenRect(b.x, b.z, b.ry, L.w / 2 + .2, L.d / 2 + .2, b.y + .06);
}
/** ampliação do galinheiro: paga, reserva a área e o jogador martela até ficar pronta */
export function upgradeCoop(b) {
  const L = GA.levels[b.data.lvl || 1]; if (!L || b.data.up) return; const err = coopBlock(b); if (err) { sfx('error'); return emit('toast', { t: `Não dá para ampliar aqui. ${err}. Escolha outro lugar.`, kind: 'warn' }); }
  const f = []; if (inv.madeira < L.up.madeira) f.push(`${L.up.madeira - inv.madeira} madeira`); if (inv.pedra < L.up.pedra) f.push(`${L.up.pedra - inv.pedra} pedra`); if (G.eco.money < L.up.rs) f.push(money(L.up.rs - G.eco.money)); if (G.offerLack('Ampliar galinheiro', L.up, L.up.rs, () => upgradeCoop(b))) return; if (f.length) { sfx('error'); return emit('toast', { t: 'Falta ' + f.join(' e '), kind: 'warn' }); }
  take('madeira', L.up.madeira); take('pedra', L.up.pedra); G.eco.spend(L.up.rs); b.data.up = .001; clearFor(L, b); footprint(L, b.x, b.z, b.ry, true); b.scaf.visible = true; sfx('place'); emit('toast', { t: 'Materiais entregues. Martele no galinheiro para ampliar.' }); emit('save');
}
function workUp(b, dt) {
  b.data.up += dt / 9; if ((hamT -= dt) < 0) { hamT = .34; sfx('hammer'); FX.dust(b.x + (Math.random() - .5) * 6, b.y + 1, b.z + (Math.random() - .5) * 6, 2); }
  if (b.data.up >= 1) { b.data.up = 0; b.data.lvl = (b.data.lvl || 1) + 1; scene.remove(b.obj); mount(b); FX.confetti(b.x, b.y + 3, b.z); sfx('fanfare'); emit('upgraded', b); emit('toast', { t: `Galinheiro ampliado: cabem ${def(b).cap} galinhas` }); emit('save'); }
}
let workers = new Map(), sprT = 0;
export function updateConstruction(dt) {
  if (ghost) { const o = ghost.o, a = Math.atan2(Math.sin(ghost.ry - o.rotation.y), Math.cos(ghost.ry - o.rotation.y)); o.rotation.y += a * (1 - Math.exp(-14 * dt)); }
  if ((sprT += dt) > 1.4) { sprT = 0; for (const b of list) { const D = def(b); if (!D.sprinkler || !b.done) continue; let n = 0; cellsIn(b.x, b.z, D.sprinkler, c => { if (water(c, true)) n++; }); if (Math.hypot(b.x - G.px, b.z - G.pz) < 26) for (let i = 0; i < 6; i++) { const a = Math.random() * 6.3, r = 1 + Math.random() * 3.6; FX.splash(b.x + Math.cos(a) * r, b.y + .9, b.z + Math.sin(a) * r); } } }
  for (const b of list) if (b.hired && !b.done) {
    work(b, dt * .55); let w = workers.get(b); const D = def(b); if (!w) { w = G.makePerson({ man: 1, hue: 30, pants: 1 }); scene.add(w.obj); workers.set(b, w); w.a = 0; }
    w.a += dt * .12; const f = b.stage * 1.3 + 2.4, x = (D.w / 2 + .75) * Math.cos(f), z = (D.d / 2 + .75) * Math.sin(f), c = Math.cos(b.ry), s = Math.sin(b.ry), wx = b.x + x * c + z * s, wz = b.z - x * s + z * c; w.obj.position.set(wx, height(wx, wz), wz); w.obj.rotation.y = Math.atan2(b.x - wx, b.z - wz); w.pose('hammer', dt);
  }
  for (const [b, w] of workers) if (b.done || !list.includes(b)) { scene.remove(w.obj); workers.delete(b); }
}
export function interactBuildings(x, z) {
  let r = null; for (const b of list) {
    const D = def(b), dx = x - b.x, dz = z - b.z, u = Math.abs(dx * Math.cos(b.ry) - dz * Math.sin(b.ry)) - D.w / 2, v = Math.abs(dx * Math.sin(b.ry) + dz * Math.cos(b.ry)) - D.d / 2, d = Math.max(u, v); if (d > (D.orchard ? 1.2 : b.data.up ? 2.8 : 1.7)) continue; let o = null; const lx = dx * Math.cos(b.ry) - dz * Math.sin(b.ry), lz = dx * Math.sin(b.ry) + dz * Math.cos(b.ry);
    if (!b.done && D.orchard) o = b.paid ? { label: `Plantar ${D.name.toLowerCase()} (segure)`, hold: dt => work(b, dt), prog: b.prog } : { label: `Comprar muda de ${D.name.toLowerCase()}`, cost: need(b), act: () => deliver(b) }; else if (!b.done) { const s = need(b); o = b.hired ? { label: `${D.name}: trabalhador na etapa ${s.name.toLowerCase()}`, info: true } : b.paid ? { label: `Construir ${s.name.toLowerCase()} (segure)`, hold: dt => work(b, dt), anim: 'hammer', prog: b.prog } : { label: `Entregar materiais: ${s.name.toLowerCase()}`, cost: s, act: () => deliver(b) }; }
    else if (b.type === 'carroca') o = { label: 'Retirar a carroça (segure)', far: 1.3, prog: (b._rm || 0) / 1.2, hold: dt => { b._rm = (b._rm || 0) + dt; if ((hamT -= dt) < 0) { hamT = .34; sfx('hammer'); } if (b._rm > 1.2) demolish(b); } };
    else if (b.type === 'poco') o = { label: 'Encher regador', act: () => { G.water = waterCap(); sfx('water'); emit('inv'); emit('toast', { t: 'Regador cheio' }); }, skip: G.water >= waterCap() };
    else if (D.room) o = G.roomAction(b, lx, lz);
    else if (D.orchard) o = G.orchardAction(b); else if (D.pen) o = G.penAction(b, lx, lz);
    else if (D.store) o = { label: `Ver ${D.name.toLowerCase()}`, act: () => emit('open', 'inv') };
    else if (b.type === 'celeiro') o = b === G.inside ? { label: G.vehicle.owned ? 'Garagem e estoque' : 'Ver estoque', far: 1.1, act: () => emit('open', G.vehicle.owned ? 'garagem' : 'inv') } : null;
    else if (b.type === 'banca') { const n = Object.values(b.data.st || {}).reduce((a, q) => a + q, 0); o = { label: n ? `Vendinha: ${n} ${n > 1 ? 'itens' : 'item'} à venda` : 'Pôr produtos na vendinha', act: () => { G.stallSel = b; emit('open', 'vendinha'); } }; }
    else if (b.type === 'galinheiro') o = b.data.up ? { label: 'Ampliar galinheiro (segure)', hold: dt => workUp(b, dt), prog: b.data.up } : G.coopAction(b);
    if (o && !o.skip && (!r || d < r.d)) r = { ...o, d: Math.max(d, o.far || .2), b };
  } return r;
}
// só dados: ignora campos internos (_...) antes de chamar qualquer toJSON do Three
const plain = v => Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k[0] !== '_').map(([k, q]) => [k, plain(q)])) : v;
export const saveBuildings = () => list.map(b => ({ id: b.id, type: b.type, x: b.x, y: b.y, z: b.z, ry: b.ry, stage: b.stage, prog: b.prog, paid: b.paid, hired: b.hired, data: plain(b.data) }));
