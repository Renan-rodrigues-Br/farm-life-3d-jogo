// LivestockSystem: animais de cercado (patos, coelhos, porcos, cabras, ovelhas, vacas, cavalos e burros),
// montaria e bichos de estimação. Tudo é liberado conforme o nível da fazenda.
import * as THREE from 'three';
import { G, emit, on, clamp, damp, angDiff, cell } from './core.js';
import { model, thumb } from './assets.js';
import { height } from './terrain.js';
import { inv, take, give, ITEMS, henFeed } from './inventory.js'; import { fitPet } from './guard.js'; import { dietFor, lover, treatOf, happyFood, putIn, RATION } from './diet.js';
import { list, def, BUILDINGS } from './construction.js';
import { blocked } from './farming.js';
import { input } from './input.js';
import { starve } from './animals.js';
import { sfx, sfxAt, voice } from './audio.js'; import { stepTo } from './route.js';
import * as FX from './effects.js'; import * as H from './horse.js'; import { player } from './player.js';

export const SPECIES = {
  pato: { name: 'Pato', pen: 'cercadinho', price: 80, level: 2, prod: 'ovo_pato', every: 170, eat: .5, v: .5, size: 1.3, snd: 'quack', baby: 'patinho', desc: 'Bota ovos de pato' },
  coelho: { name: 'Coelho', pen: 'cercadinho', price: 60, level: 2, eat: .4, v: 1, size: 1.25, breed: 260, baby: 'filhote', desc: 'Tem filhotes rápido, bom para vender' },
  porco: { name: 'Porco', pen: 'chiqueiro', price: 220, level: 2, prod: 'adubo', every: 150, eat: 1, v: .5, size: 1, grow: 1, snd: 'oink', baby: 'leitão', desc: 'Rende adubo e engorda: vale até o dobro' },
  cabra: { name: 'Cabra', pen: 'aprisco', price: 300, level: 3, prod: 'leite_cabra', every: 190, eat: .8, v: .75, size: 1, snd: 'baa', baby: 'cabrito', desc: 'Dá leite de cabra' },
  ovelha: { name: 'Ovelha', pen: 'aprisco', price: 320, level: 3, prod: 'la', every: 300, eat: .8, v: .55, size: 1, snd: 'baa', baby: 'cordeiro', desc: 'Dá lã' },
  vaca: { name: 'Vaca', pen: 'curral', price: 650, level: 3, prod: 'leite', every: 95, eat: 1.4, v: .5, size: 1.08, snd: 'moo', baby: 'bezerro', desc: 'Dá leite, que também vira queijo' },
  cavalo: { name: 'Cavalo', pen: 'estabulo', price: 1500, level: 3, eat: 1.1, v: .9, size: 1, ride: { v: 5.6, run: 12.5, y: .74, s: 1 }, snd: 'neigh', baby: 'potro', desc: 'Para montar: muito mais rápido que a pé' },
  burro: { name: 'Burro', pen: 'estabulo', price: 900, level: 4, eat: .8, v: .7, size: 1, ride: { v: 4.6, run: 8.2, y: .43, s: .78 }, snd: 'neigh', baby: 'burrico', desc: 'Leva carga: mais 60 itens de estoque' },
};
export const PETS = { cachorro: { name: 'Cachorro', price: 120, desc: 'Vem quando você chama e pode ser treinado para guardar as galinhas', snd: 'bark' }, gato: { name: 'Gato', price: 90, desc: 'Espanta os ratos: a comida dos cochos dura 25% mais', snd: 'meow' } };
const NAMES = { pato: ['Pingo', 'Lagoa', 'Biriba', 'Sereno'], coelho: ['Algodão', 'Pulinho', 'Cenoura', 'Bento'], porco: ['Torresmo', 'Barão', 'Rosinha', 'Chico'], cabra: ['Serelepe', 'Jurema', 'Bodinha', 'Aroeira'], ovelha: ['Nuvem', 'Lãzinha', 'Neve', 'Flor'], vaca: ['Mimosa', 'Estrela', 'Malhada', 'Boneca', 'Princesa'], cavalo: ['Trovão', 'Alazão', 'Faísca', 'Vento'], burro: ['Jumentinho', 'Teimoso', 'Sabiá', 'Zeca'], cachorro: ['Caramelo', 'Pipoca', 'Thor', 'Pretinha', 'Bidu'], gato: ['Mingau', 'Frajola', 'Fumaça'] };
const PENS = {
  cercadinho: { name: 'Cercadinho', N: 3.2, cap: 6, level: 2, W: 2.4, dp: 1.3, desc: 'Lago para até 6 patos e coelhos', st: [[0, 6], [14, 0], [10, 0], [6, 4], [6, 4, 60]], xp: 110 },
  chiqueiro: { name: 'Chiqueiro', N: 3.8, cap: 5, level: 2, W: 4.6, dp: 2.2, desc: 'Abrigo para até 5 porcos', st: [[0, 14], [20, 0], [18, 0], [10, 8], [8, 0, 100]], xp: 150 },
  aprisco: { name: 'Aprisco', N: 4.8, cap: 6, level: 3, W: 6, dp: 2.6, desc: 'Abrigo para até 6 cabras e ovelhas', st: [[0, 20], [30, 0], [24, 0], [16, 8], [10, 0, 180]], xp: 220 },
  curral: { name: 'Curral', N: 5.8, cap: 5, level: 3, W: 8.4, dp: 3.4, desc: 'Abrigo para até 5 vacas', st: [[0, 26], [40, 0], [34, 0], [20, 14, 100], [12, 0, 250]], xp: 300 },
  estabulo: { name: 'Estábulo', N: 5.8, cap: 4, level: 3, W: 9.6, dp: 4.2, desc: 'Baias para até 4 cavalos e burros', st: [[0, 34], [46, 0], [44, 0], [24, 18, 200], [16, 0, 350]], xp: 380 },
  haras: { name: 'Haras', N: 9, cap: 12, level: 4, W: 15, dp: 4.6, desc: 'Até 12 cavalos e burros. Eles valem 35% mais e têm potros mais rápido', st: [[0, 60, 600], [80, 0, 900], [90, 0, 1200], [50, 40, 1500], [30, 0, 1800]], xp: 900 },
};
const STN = ['Fundação', 'Cercado', 'Paredes', 'Telhado', 'Acabamento'];
for (const [k, p] of Object.entries(PENS)) { const b = -p.N + .35, h = p.W / 2; BUILDINGS[k] = { name: p.name, w: 2 * p.N + .4, d: 2 * p.N + .4, xp: p.xp, level: p.level, desc: p.desc, pen: p, cap: p.cap, fence: p.N, stages: p.st.map(([madeira, pedra, rs = 0], i) => ({ name: STN[i], madeira, pedra, rs })), solid: [[0, 1.2, b, h, 1.2, .08], [-h, 1.2, b + p.dp / 2, .08, 1.2, p.dp / 2], [h, 1.2, b + p.dp / 2, .08, 1.2, p.dp / 2], [p.N - 1.4, .4, .4, .3, .4, p.N < 4 ? .65 : 1.2], ...(k === 'haras' ? [[p.N - 1.4, .4, 4, .3, .4, 1.2]] : []), ...(k === 'cercadinho' ? [] : [[-(p.N - 1.3), .3, .6, .45, .3, .45]])] }; }
export const pens = () => list.filter(b => def(b).pen); export const herd = b => (b.data.an ||= []);
export const animals = () => pens().flatMap(b => b.data.an || []);
/** abrigos que servem para a espécie; cavalos e burros também moram no haras */
export const homesOf = k => SPECIES[k].ride ? ['haras', 'estabulo'] : [SPECIES[k].pen];
export const penFor = (k, not) => homesOf(k).map(t => list.find(b => b !== not && b.type === t && b.done && herd(b).length < def(b).cap)).find(Boolean);
export function movePen(b, h) { const q = penFor(h.k, b); if (!q || h === G.mount) return; herd(b).splice(herd(b).indexOf(h), 1); h.out = null; herd(q).push(h); h._x = spot(q, h.k); h._t = spot(q, h.k); h._st = 'idle'; q.data.feed ||= 40; q.data.drink ??= 60; sfx(SPECIES[h.k].snd || 'pop'); emit('toast', { t: `${h.name} foi para: ${def(q).name.toLowerCase()}` }); emit('save'); }
/* cada bicho com o seu cocho; a ração dentro dele sobe e desce com o nível */
export const TROUGH = { galinheiro: ['galinha', 'comedouro das galinhas'], cercadinho: ['pato', 'comedouro dos patos e coelhos'], chiqueiro: ['porco', 'cocho dos porcos'], aprisco: ['ovelha', 'cocho das ovelhas e cabras'], curral: ['vaca', 'cocho das vacas'], estabulo: ['cavalo', 'cocho dos cavalos'], haras: ['cavalo', 'cocho dos cavalos'] };
export const troughAt = b => { const N = def(b).pen?.N; return N ? [N - 1.4, .4] : [1.7, 1.2]; };
function trough(b) { const [k] = TROUGH[b.type], [x, z] = troughAt(b), n = b.type === 'haras' ? 2 : b.type === 'galinheiro' ? b.data.lvl || 1 : 1; b._fill = []; b._tr = b.obj; for (let i = 0; i < n; i++) { const zz = z + i * (b.type === 'haras' ? 3.6 : 1.15); for (const m of ['cocho_', 'racao_']) { const o = model('cochos', m + k); o.position.set(x, 0, zz); b.obj.add(o); if (m === 'racao_') b._fill.push(o); } } }
function troughs() { for (const b of list) { if (!TROUGH[b.type] || !b.done) continue; if (b._tr !== b.obj) trough(b); const f = clamp((b.data.feed || 0) / 100, 0, 1); for (const o of b._fill) { o.visible = f > .03; o.scale.y = .45 + .55 * f; } } }
let scene, uid = 1; export const pets = [];
const toW = (b, x, z) => { const c = Math.cos(b.ry), s = Math.sin(b.ry); return [b.x + x * c + z * s, b.z - x * s + z * c]; };
const toL = (b, wx, wz) => { const dx = wx - b.x, dz = wz - b.z, c = Math.cos(b.ry), s = Math.sin(b.ry); return [dx * c - dz * s, dx * s + dz * c]; };
const spot = (b, k) => { const P = def(b).pen, n = P.N; if (k === 'pato' && Math.random() < .5) { const a = Math.random() * 6.3, r = Math.random() * .85; return [-1.35 + Math.cos(a) * r, 1 + Math.sin(a) * r]; } const z0 = -n + P.dp + .8; return [(Math.random() - .5) * 2 * (n - 2.1), z0 + Math.random() * (n - 1 - z0)]; };
const bed = (b, i) => { const P = def(b).pen, m = P.W > 12 ? 6 : P.W > 5 ? 4 : 3; return [-P.W / 2 + P.W * (i % m + .5) / m, -P.N + .35 + P.dp * (i < m ? .5 : .85)]; };
function mesh(h) { if (h.k === 'cavalo') H.build(h); else { const o = model('bicho_' + h.k), p = {}; o.traverse(n => { if (n.name) p[n.name.replace(/_.*/, '')] ||= n; }); h._o = o; h._p = p; } const o = h._o, p = h._p; if (h._tag) untag(h); h._a = Math.random() * 6; h._ry ??= Math.random() * 6; h._st = 'idle'; h._w = Math.random() * 3; h._sp = 0; H.dress(h); scene.add(o); return o; }
export function initLivestock(s) { scene = s; }
export function addAnimal(b, k, o) { const used = herd(b).map(h => h.name), h = { id: uid++, k, name: NAMES[k].find(n => !used.includes(n)) || `${NAMES[k][0]} ${used.length}`, food: 80, water: 80, mood: 70, prod: Math.random() * .3, age: 1, fat: 0, ...o }; herd(b).push(h); h._x = spot(b, k); h._t = spot(b, k); mesh(h); return h; }
export function buyAnimal(k, br) { const b = penFor(k); if (!b) return false; const h = addAnimal(b, k, k === 'cavalo' ? { sela: 1, br: br || 'mangalarga', bond: 10, clean: 90, stm: 1 } : SPECIES[k].ride ? { sela: 1 } : {}); b.data.feed ||= 40; b.data.drink ??= 60; sfx(SPECIES[k].snd || 'pop'); emit('animal', k); emit('toast', { t: `${h.name} já está no ${def(b).name.toLowerCase()}` }); }
export const worth = h => { const S = SPECIES[h.k]; return Math.round((h.k === 'cavalo' ? H.breed(h).price * (1 + (h.bond || 0) * .003) : S.price) * (h.age >= 1 ? .8 : .4) * (.55 + h.mood / 220) * (list.some(b => b.type === 'haras' && herd(b).includes(h)) ? 1.35 : 1) * (S.grow ? 1 + h.fat * 1.2 : 1)); };
export function sellAnimal(b, h) { if (h === G.mount) return; herd(b).splice(herd(b).indexOf(h), 1); scene.remove(h._o); untag(h); G.eco.earn(worth(h)); }
export function loadPen(b) { for (const h of herd(b)) { h._o && scene.remove(h._o); uid = Math.max(uid, h.id + 1); h._x = spot(b, h.k); h._t = spot(b, h.k); mesh(h); } }
on('moved', b => { if (def(b).pen) loadPen(b); }); on('unbuild', b => { for (const h of b.data.an || []) { h._o && scene.remove(h._o); untag(h); } });
G.extraCap = () => animals().filter(h => h.k === 'burro').length * 60 + (G.vehicle.impl.reboque ? 250 : 0);
export const MEAT = { porco: ['linguica', 5], vaca: ['carne', 10], ovelha: ['carne', 4], cabra: ['carne', 4], pato: ['frango', 2], coelho: ['carne', 1] };
export function slaughterAnimal(b, h) { const [k, n] = MEAT[h.k]; herd(b).splice(herd(b).indexOf(h), 1); scene.remove(h._o); untag(h); G.giveMeat(k, n, [b.x, b.z]); sfx('chop'); emit('save'); }
/** abrigos com bicho passando fome ou sede agora */
export function hungry() { const r = []; for (const b of list) { const A = b.data.birds || b.data.an; if (!A?.length) continue; const f = A.filter(h => h.food < 25).length, w = A.filter(h => h.water < 25).length; if (f || w) r.push({ b, n: Math.max(f, w), f, w, s: Math.max(...A.map(h => h.sick || 0)) }); } return r.sort((a, b) => b.s - a.s); }

/* ---- cuidados ---- */
/** um toque: enche cocho e água e recolhe tudo (vale para galinheiro e cercados) */
export function careAll(b) {
  const d = b.data, t = []; if (d.birds) { if (d.eggs?.length) { const g = give('ovo', d.eggs.length, [b.x, b.z]); d.eggs.splice(0, g); if (g) { emit('egg', g); t.push(`${g} ${g > 1 ? 'ovos' : 'ovo'}`); } } const [q, v] = henFeed() || ['milho', 14], n = Math.min(inv[q], Math.ceil((100 - (d.feed || 0)) / v)); if (n > 0) { take(q, n); d.feed = Math.min(100, (d.feed || 0) + n * v); t.push('cocho cheio'); emit('feed'); } }
  else { const n = collect(b); if (n) t.push(`${n} ${n > 1 ? 'produtos' : 'produto'}`); let f = 0; while ((d.feed || 0) < 95 && feedPen(b)) f = 1; if (f) t.push('cocho cheio'); }
  if ((d.drink || 0) < 95) { if (G.water > 3) { G.water = Math.max(0, G.water - 10); d.drink = 100; emit('inv'); t.push('água trocada'); } else t.push('regador vazio'); } sfx(t.length ? 'pop' : 'tick'); emit('toast', { t: t.length ? `Pronto: ${t.join(', ')}` : (d.feed || 0) < 60 ? 'Falta comida no estoque para o cocho' : 'Está tudo em ordem por aqui' });
}
/* ---- balõezinhos em cima do animal: fome, sede, produto pronto e carinho ---- */
const tags = {}; function tagMat(k) { if (tags[k]) return tags[k]; const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; const bg = { fome: '#ffe2b8', sede: '#cfeaf8', amor: '#ffd9e2' }[k] || '#e3f4d8'; x.fillStyle = bg; x.strokeStyle = '#fffaf0'; x.lineWidth = 6; x.beginPath(); x.arc(48, 48, 42, 0, 7); x.fill(); x.stroke(); if (k === 'amor') { x.fillStyle = '#ff5e7a'; x.beginPath(); x.moveTo(48, 74); x.bezierCurveTo(10, 46, 26, 20, 48, 38); x.bezierCurveTo(70, 20, 86, 46, 48, 74); x.fill(); } else if (k === 'sede') { x.fillStyle = '#3f9fd8'; x.beginPath(); x.moveTo(48, 20); x.bezierCurveTo(76, 54, 66, 76, 48, 76); x.bezierCurveTo(30, 76, 20, 54, 48, 20); x.fill(); } else { const im = new Image(); im.onload = () => { x.drawImage(im, 14, 14, 68, 68); t.needsUpdate = true; }; im.src = thumb(k === 'fome' ? 'milho' : ITEMS[k].thumb); } return tags[k] = new THREE.SpriteMaterial({ map: t, depthTest: false }); }
export function tag(h, y, near) { const k = h._love > 0 ? 'amor' : !near ? null : h.water < 25 ? 'sede' : h.food < 25 ? 'fome' : h.ready ? SPECIES[h.k].prod : null; if (!k) { if (h._tag) h._tag.visible = false; return; } if (!h._tag) { h._tag = new THREE.Sprite(tagMat(k)); h._tag.renderOrder = 8; scene.add(h._tag); } h._tag.material = tagMat(k); h._tag.visible = !G.indoor; const s = (k === 'amor' ? .42 + Math.sin(h._love * 9) * .05 : .36) * G.near(h._o.position); h._tag.scale.setScalar(s); h._tag.position.set(h._o.position.x, h._o.position.y + y + .25 + (k === 'amor' ? (2 - h._love) * .18 : 0), h._o.position.z); }
G.tag = tag; export const untag = h => { if (h._tag) { scene.remove(h._tag); h._tag = null; } };
const TALL = { vaca: 1.75, cavalo: 2.35, burro: 1.8, porco: .95, ovelha: 1.25, cabra: 1.35, pato: .65, coelho: .6 }, HALF_L = { vaca: .85, cavalo: .85, burro: .7, porco: .5, ovelha: .5, cabra: .45, pato: .2, coelho: .2 };
/** o que dá para fazer com o animal mais perto: ordenhar, dar comida na mão ou carinho */
G.nearAnimal = (b, x, z) => {
  let q = null, m = 9; for (const h of herd(b)) { if (h.out || h === G.mount) continue; const [ax, az] = toW(b, ...h._x), d = Math.hypot(ax - x, az - z) - HALF_L[h.k]; if (d < 1.15 && d < m) { m = d; q = h; } } if (!q) return null; const h = q, S = SPECIES[h.k], stop = () => { h._st = 'look'; h._w = 2.5; }; 
  if (h.ready) return { d: m, label: `${MILK[h.k]} ${h.name} (segure)`, prog: h._mk || 0, anim: 'sow', at: { x: h._o.position.x, z: h._o.position.z }, hold: dt => { stop(); h._mk = (h._mk || 0) + dt / 1.5; if ((h._ms = (h._ms || 0) - dt) < 0) { h._ms = .32; sfx(h.k === 'ovelha' ? 'cut' : 'water', .5); } if (h._mk >= 1) { h._mk = 0; const g = give(S.prod, h.ready, [G.px, G.pz]); h.ready -= g; if (g) { h.mood = Math.min(100, h.mood + 4); sfx('pop'); emit('goods', g); } } } };
  if (S.ride && (h.clean ?? 80) < 75) return { d: m, label: `Escovar: ${h.name} (segure)`, prog: h._bk || 0, anim: 'sow', at: { x: h._o.position.x, z: h._o.position.z }, hold: dt => { stop(); h._bk = (h._bk || 0) + dt / 2; if ((h._bs = (h._bs || 0) - dt) < 0) { h._bs = .36; sfx('couro', .9); FX.dust(h._o.position.x, h._o.position.y + 1.1, h._o.position.z, 2, '#b8a07a'); } if (h._bk >= 1) { h._bk = 0; brush(h); } } };
  const tr = treatOf(h.k); if (tr && h.tr !== G.day) return { d: m, label: `Dar petisco (${ITEMS[tr].name.toLowerCase()}): ${h.name}`, act: () => { stop(); giveTreat(h); } };
  const f = foodOf(b); if (h.food < 70 && f) return { d: m, label: `Dar ${ITEMS[f].name.toLowerCase()} na mão: ${h.name}`, act: () => { stop(); if (!take(f, f === 'palha' ? 2 : 1)) return; h.food = Math.min(100, h.food + 35); h.mood = Math.min(100, h.mood + 6); h._love = 1.4; h._st = 'eat'; h._w = 1.6; sfx('eat'); emit('feed'); } };
  if (h.pet !== G.day) return { d: m, label: `Fazer carinho: ${h.name}`, act: () => { stop(); h.pet = G.day; h.mood = Math.min(100, h.mood + 18); if (S.ride) h.bond = Math.min(100, (h.bond || 0) + 3); h.prod = Math.min(1, h.prod + .2); h._love = 2; if (S.snd) sfx(S.snd, .6); G.prog.add(2); } }; return null;
};
const kinds = b => { const L = [...new Set(herd(b).map(h => h.k))]; return L.length ? L : Object.keys(SPECIES).filter(k => homesOf(k).includes(b.type)); };
export const dietOf = b => dietFor(kinds(b)), lovers = (b, k) => lover(k, kinds(b)); const has = k => inv[k] > (k === 'palha' ? 3 : 0);
/** a última comida que você escolheu vem primeiro; sem ela, a equipe usa a ordem de cada bicho */
export const foodOf = b => { const L = dietOf(b), p = b.data.pref; return p && L.includes(p) && has(p) ? p : L.find(has); };
/** petisco na mão, um por dia: deixa o bicho feliz */
export function brush(h) { h.clean = 100; h.mood = Math.min(100, h.mood + 12); if (h.br_ !== G.day) { h.br_ = G.day; h.bond = Math.min(100, (h.bond || 0) + 6); G.prog.add(3); } h._love = 2; sfxAt('ronco', h._o.position.x, h._o.position.z, .6); emit('brush', h); emit('save'); }
export function giveTreat(h) { const k = treatOf(h.k); if (!k || h.tr === G.day || !take(k, 1)) return; h.tr = G.day; h.food = Math.min(100, h.food + 20); h.mood = Math.min(100, h.mood + 14); if (SPECIES[h.k].ride) h.bond = Math.min(100, (h.bond || 0) + 4); h._love = 2; h._st = 'eat'; h._w = 1.6; sfx('eat'); G.prog.add(2); emit('treat', h.k); }
export const goods = b => Object.values(b.data.goods || {}).reduce((a, n) => a + n, 0) + (b.data.an || []).reduce((a, h) => a + (h.ready || 0), 0);
// leite e lã ficam no animal até você (ou o tratador) tirar
const MILK = { vaca: 'Ordenhar', cabra: 'Ordenhar', ovelha: 'Tosquiar' };
export function collect(b) { let n = 0; for (const h of herd(b)) if (h.ready) { const g = give(SPECIES[h.k].prod, h.ready, [b.x, b.z]); h.ready -= g; n += g; } for (const k in b.data.goods || {}) { const g = give(k, b.data.goods[k], [b.x, b.z]); b.data.goods[k] -= g; n += g; if (b.data.goods[k] <= 0) delete b.data.goods[k]; } if (n) { sfx('pop'); emit('goods', n); } return n; }
export function feedPen(b, want) { const k = want || foodOf(b); if (!k || !inv[k]) return false; if (want) b.data.pref = want; const n = Math.min(inv[k], Math.ceil((100 - (b.data.feed || 0)) / RATION[k]), k === 'palha' ? 20 : 10); if (n <= 0) return false; take(k, n); putIn(b.data, k, n * RATION[k]); emit('feed'); return true; }
export const penJob = b => { if (!herd(b).length) return null; const d = b.data; return goods(b) ? 'produtos' : (d.feed || 0) < 50 && foodOf(b) ? 'racao' : (d.drink || 0) < 50 ? 'agua' : null; };
G.penAction = (b, lx, lz) => {
  const na = lx !== undefined && G.nearAnimal(b, G.px, G.pz); if (na) return na;
  const d = b.data, n = goods(b), D = def(b); if (n) { const k = Object.keys(d.goods || {})[0] || SPECIES[herd(b).find(h => h.ready).k].prod; return { label: `Recolher ${ITEMS[k].name.toLowerCase()} (${n})`, act: () => collect(b) }; }
  if (herd(b).length && (d.feed || 0) < 60 && foodOf(b)) return { label: `Pôr ${ITEMS[foodOf(b)].name.toLowerCase()} no ${TROUGH[b.type][1]}`, act: () => { feedPen(b); sfx('sow'); } };
  if (herd(b).length && (d.drink || 0) < 60 && G.water > 3) return { label: 'Encher bebedouro', act: () => { G.water = Math.max(0, G.water - 12); d.drink = 100; sfx('water'); emit('inv'); } };
  return { label: herd(b).length ? ((d.feed || 0) < 40 && !foodOf(b) ? 'Sem ração: ver opções' : 'Cuidar dos animais') : `${D.name} vazio: compre animais no mercado`, act: () => { G.penSel = b; emit('open', 'pen'); } };
};
const UP = 1 / 480, dog = () => pets.some(p => p.k === 'cachorro' && fitPet(p)) ? 1.1 : 1, cat = () => pets.some(p => p.k === 'gato' && fitPet(p)) ? .8 : 1; G.petBoost = dog; G.petSave = cat;
export function simLivestock(dt) {
  G.simPets?.(dt);
  for (const b of list) {
    if (!def(b).pen || !b.done) continue; const d = b.data, A = herd(b); d.feed ??= 0; d.drink ??= 60; if (G.weather.rain > .3) d.drink = Math.min(100, d.drink + dt * .5); if (d.autoW) d.drink = 100; if (d.fav) d.fav = Math.min(d.fav, d.feed);
    for (const h of [...A]) {
      const S = SPECIES[h.k], w = h === G.mount && G.player.speed > 6 ? 2 : 1; h.food = Math.max(0, h.food - dt * UP * 85 * w); h.water = Math.max(0, h.water - dt * UP * 95 * w);
      if (!h.out && h !== G.mount) { if (h.food < 70 && d.feed > 0) { const q = Math.min(d.feed, 6, dt * 4); d.feed -= q * S.eat * cat() * (d.autoF ? .62 : 1); d.feed = Math.max(0, d.feed); h.food = Math.min(100, h.food + q * 5); } if (h.water < 70 && d.drink > 0) { const q = Math.min(d.drink, 6, dt * 4); d.drink = Math.max(0, d.drink - q * S.eat * .8); h.water = Math.min(100, h.water + q * 6); } } else h.food = Math.min(100, h.food + dt * UP * 70);
      const good = h.food > 25 && h.water > 25, yum = happyFood(d, h.k); h.mood = clamp(h.mood + dt * (good ? yum ? .16 : .08 : -.14), 0, 100); starve(b, h, dt); if (S.ride) { h.clean = Math.max(0, (h.clean ?? 80) - dt / 40); if (h !== G.mount) h.stm = Math.min(1, (h.stm ?? 1) + dt / (h.out ? 14 : 8)); } if (h.age < 1) h.age = Math.min(1, h.age + dt / 520 * (good ? 1 : .3)); else if (S.grow && good) h.fat = Math.min(1, h.fat + dt / 1300);
      if (S.prod && h.age >= 1 && good) { h.prod += dt / S.every * (.45 + h.mood / 130) * dog() * (d.sup >= G.day ? 1.25 : 1) * (yum ? 1.15 : 1); if (h.prod >= 1 && MILK[h.k]) { if ((h.ready || 0) < 4) { h.prod = 0; h.ready = (h.ready || 0) + 1; } else h.prod = 1; } else if (h.prod >= 1) { h.prod = 0; d.goods ||= {}; if (goods(b) < 30) d.goods[S.prod] = (d.goods[S.prod] || 0) + 1; } }
    }
    if (A.length < def(b).cap) for (const k in SPECIES) { const S = SPECIES[k]; if (!homesOf(k).includes(b.type) || A.filter(h => h.k === k && h.age >= 1 && h.mood > 72).length < 2) continue; d.br ||= {}; d.br[k] = (d.br[k] || 0) + dt / (S.breed || (b.type === 'haras' ? 650 : 1100)); if (d.br[k] >= 1) { d.br[k] = 0; const pa = A.filter(q => q.k === k && q.age >= 1 && q.br), h = addAnimal(b, k, { age: .05, mood: 80, ...(pa.length ? { br: pa[Math.random() * pa.length | 0].br } : {}) }); emit('toast', { t: `Nasceu um ${S.baby}: ${h.name}` }); emit('born', k); break; } }
  }
}
/* ---- movimento e animação ---- */
function anim(h, dt, sp, peck) {
  if (h._p.legs) { h._pk = damp(h._pk || 0, peck ? 1 : 0, 3.4, dt); const ry = h._o.rotation.y, yw = clamp(angDiff(h._yr ?? ry, ry) / Math.max(dt, .001), -2.5, 2.5); h._yr = ry; h._yw = damp(h._yw || 0, yw, 6, dt); if (h._call2 > 0) h._call2 -= dt; else if (Math.random() < dt * .012 && !peck) { if (voice('neigh', h._o.position.x, h._o.position.z, .6, h.age < 1 ? 1.35 : 1, 30)) h._call2 = 1.6; } if (peck && (h._ms = (h._ms || 0) - dt) < 0) { h._ms = 1.1 + Math.random(); sfxAt('mastiga', h._o.position.x, h._o.position.z, .3, 1, 6); } const near = Math.hypot(h._o.position.x - G.px, h._o.position.z - G.pz) < 22; H.pose(h, dt, { v: sp, yaw: h._yw, graze: h._pk, call: clamp((h._call2 || 0) * 1.5, 0, 1), sc: h._o.scale.x, idle: !peck, foot: near ? H.footOf(h, h._o.position.x, h._o.position.z) : null }); return; }
  const p = h._p, S = SPECIES[h.k], len = { cavalo: 1.5, vaca: 1.1, burro: 1.1 }[h.k] || .75; h._a += dt * (sp > .05 ? 3 + sp * 2.9 / len : 0); const a = Math.min(.75, .18 + sp * .13) * (sp > .05 ? 1 : 0), run = sp > 7; h._m = damp(h._m || 0, a, 9, dt); const m = h._m, L = [0, Math.PI, run ? Math.PI * .8 : Math.PI, run ? -.5 : 0];
  for (let i = 1; i < 5; i++) if (p['pata' + i]) p['pata' + i].rotation.x = Math.sin(h._a + L[i - 1]) * m; h._t2 = (h._t2 || 0) + dt; h._pk = damp(h._pk || 0, peck ? 1 : 0, 5, dt);
  if (p.cabeca) { p.cabeca.rotation.x = h._pk * ({ cavalo: 1.25, burro: 1.25, vaca: .75, cabra: .95, ovelha: .8 }[h.k] ?? .7) + Math.sin(h._a * 2) * m * .1 + Math.sin(h._t2 * 5) * .06 * h._pk + (run ? .22 : 0); p.cabeca.rotation.y = Math.sin(h._t2 * .6 + h.id) * .22 * (1 - h._pk) * (sp > .3 ? 0 : 1); }
  if (p.rabo) p.rabo.rotation.z = Math.sin(h._t2 * (h.k === 'cachorro' ? 13 : 1.9) + h.id) * (h.k === 'cachorro' ? .45 : .2), p.rabo.rotation.x = run ? -.7 : 0; if (p.corpo) { p.corpo.userData.y ??= p.corpo.position.y; const hop = h.k === 'coelho' ? Math.abs(Math.sin(h._a * .5)) * m * .28 : Math.abs(Math.sin(h._a)) * m * (run ? .16 : .04); p.corpo.position.y = p.corpo.userData.y + hop; p.corpo.rotation.x = run ? Math.sin(h._a + .6) * .07 : 0; }
}
export function updateLivestock(dt) {
  simLivestock(dt); troughs(); const night = G.hour > 19.5 || G.hour < 5.3;
  for (const b of list) {
    const P = def(b).pen; if (!P || !b.done) continue; const dd = Math.hypot(b.x - G.px, b.z - G.pz), far = dd > (G.low ? 48 : 80); herd(b).forEach((h, i) => {
      const o = h._o; if (!o) return; if (h === G.mount) { untag(h); return; } const S = SPECIES[h.k], sc = S.size * (h._p.legs ? H.breed(h).s : 1) * (.42 + .58 * h.age) * (1 + h.fat * .16); if (h.age >= 1 && h._ad === false && h._p.manta) { h._ad = true; H.dress(h); } else h._ad ??= h.age >= 1;
      if (h.out) { outside(h, dt, S, sc); untag(h); return; } o.visible = !far; if (far) { untag(h); return; } h._w -= dt; let sp = 0, peck = false;
      if (night && h._st !== 'bed') { h._st = 'bed'; h._t = bed(b, i); } else if (!night && h._st === 'bed') { h._st = 'walk'; h._t = spot(b, h.k); }
      const me = toL(b, G.px, G.pz), pd = Math.hypot(me[0] - h._x[0], me[1] - h._x[1]), inPen = Math.abs(me[0]) < P.N + .8 && Math.abs(me[1]) < P.N + .8 && !G.vehicle.driving, R = HALF_L[h.k] * sc;
      // curiosidade: com fome, vem até você se houver comida; satisfeito, às vezes só olha
      if (inPen && !night && !['look', 'eat'].includes(h._st) && pd < 7 && pd > R + 1.1 && h.food < 70 && foodOf(b)) { h._st = 'walk'; h._t = [me[0], me[1]]; h._go = 'look'; h._come = 1; } else if (h._come) { h._come = 0; h._st = 'look'; h._w = 2; }
      const dx = h._t[0] - h._x[0], dz = h._t[1] - h._x[1], l = Math.hypot(dx, dz); let want = 0; const reach = h._come ? R + 1 : .15;
      if (h._st === 'walk' || h._st === 'bed') { if (l > reach) { const a = Math.atan2(dx, dz), off = Math.abs(angDiff(h._ry, a)); h._ry += angDiff(h._ry, a) * Math.min(1, dt * (R > .5 ? 2.6 : 5)); want = S.v * (h.k === 'coelho' ? 1.2 : 1) * (h._come ? 1.7 : 1) * (off > 1.2 ? .25 : 1); if ((h._lt = (h._lt || 0) + dt) > 16) { h._lt = 0; h._t = night ? bed(b, i) : spot(b, h.k); } } else if (h._st === 'walk') { h._lt = 0; h._st = h._go || (Math.random() < .6 ? 'peck' : 'idle'); h._go = null; h._w = 2 + Math.random() * 5; } }
      else if (h._w < 0) { h._st = 'walk'; const n = P.N; if (Math.random() < (h.food < 70 ? .7 : .22) && b.data.feed > 0) { h._t = [n - 2.0 - (S.size > .9 && n > 4 ? .75 : 0), .4 + (b.type === 'haras' && Math.random() < .5 ? 3.6 : 0) + (Math.random() - .5) * (n < 4 ? .8 : 1.9)]; h._go = 'trough'; } else h._t = spot(b, h.k); if (dd < 16 && S.snd && Math.random() < .3) voice(S.snd, G.px + dd, G.pz, .7, 1, 18); }
      h._v = damp(h._v || 0, want, 4, dt); if (h._v > .03) { const s = Math.min(h._v * dt, Math.max(.001, l)); h._x[0] += Math.sin(h._ry) * s; h._x[1] += Math.cos(h._ry) * s; sp = h._v; }
      if (h._st === 'look' || h._st === 'eat') h._ry += angDiff(h._ry, Math.atan2(me[0] - h._x[0], me[1] - h._x[1])) * Math.min(1, dt * 4);
      // não atravessa cocho, bebedouro, você nem os outros
      const push = (ox, oz, r, k = 1) => { const ex = h._x[0] - ox, ez = h._x[1] - oz, e = Math.hypot(ex, ez) || .01; if (e < r) { const q = (r - e) * Math.min(1, k); h._x[0] += ex / e * q; h._x[1] += ez / e * q; } }; if (!night) { const n = P.N; for (const u of n < 4 ? [.4] : [-.4, 1.2]) push(n - 1.4, u, .45 + R); if (h.k !== 'pato') push(n < 3.5 ? -1.35 : -(n - 1.3), n < 3.5 ? 1 : .6, (n < 3.5 ? 1.25 : .5) + R * .8); if (inPen) push(me[0], me[1], .42 + R * .8, dt * 7); for (const o of herd(b)) if (o !== h && !o.out && o !== G.mount) push(o._x[0], o._x[1], (R + HALF_L[o.k]) * .85, dt * 2.5); const lim = n - .45 - R * .5; h._x[0] = clamp(h._x[0], -lim, lim); h._x[1] = Math.min(lim, h._x[1]); }
      if (h._st === 'trough') h._ry += angDiff(h._ry, Math.PI / 2) * Math.min(1, dt * 4); peck = h._st === 'peck' || h._st === 'trough' || h._st === 'eat'; if (h._love > 0) h._love -= dt;
      const [x, z] = toW(b, h._x[0], h._x[1]), wet = h.k === 'pato' && Math.hypot(h._x[0] + 1.35, h._x[1] - 1) < 1.05; o.position.set(x, height(x, z) + (wet ? .02 : 0), z); o.rotation.y = h._ry + b.ry; o.scale.setScalar(sc); if (h._p.sela && !h._p.manta) h._p.sela.visible = !!h.sela && h.age >= 1; anim(h, dt, sp, peck && !wet); tag(h, TALL[h.k] * sc, dd < 24);
    });
  }
  updatePets(dt, night); if (G.mount) ride(dt);
}
function outside(h, dt, S, sc) {
  const o = h._o, u = h.out, d = Math.hypot(G.px - u.x, G.pz - u.z); let sp = 0; if (h._call) { if (d < 2.4) { h._call = false; } else { sp = Math.min(h._p.legs ? 10.5 : 7, 1.5 + d * .8); const a = Math.atan2(G.px - u.x, G.pz - u.z); let go = a; for (const q of [0, .6, -.6, 1.2, -1.2]) { const c = cell(u.x + Math.sin(a + q) * 1.6, u.z + Math.cos(a + q) * 1.6); if (c < 0 || !blocked[c]) { go = a + q; break; } } u.x += Math.sin(go) * sp * dt; u.z += Math.cos(go) * sp * dt; u.ry += angDiff(u.ry, go) * Math.min(1, dt * 7); } }
  o.visible = d < 90; o.position.set(u.x, u.y && Math.abs(u.y - height(u.x, u.z)) < 1 && !h._call ? u.y : height(u.x, u.z), u.z); o.rotation.y = u.ry; o.scale.setScalar(sc); if (h._p.legs) { h._sl = damp(h._sl || 0, H.slope(u.x, u.z, u.ry), 6, dt); o.rotation.order = 'YXZ'; o.rotation.x = -h._sl; } else if (h._p.sela) h._p.sela.visible = true; h._w -= dt; if (h._w < -6) h._w = 5; anim(h, dt, sp, !sp && h._w < 0);
}
/* ---- montaria ---- */
G.mount = null; const riders = () => pens().flatMap(b => herd(b).filter(h => SPECIES[h.k].ride && h.age >= 1).map(h => [b, h])); export const horses = riders;
const posOf = (b, h) => h.out ? [h.out.x, h.out.z] : toW(b, ...h._x);
export function rideAction(x, z) { let r = null; for (const [b, h] of riders()) { const p = posOf(b, h), d = Math.hypot(p[0] - x, p[1] - z) - 1.7; if (d < .7 && (!r || d < r.d)) r = { d: Math.min(d, .1), label: `Montar: ${h.name}`, act: () => mount(b, h) }; } return r; }
export function mount(b, h) {
  if (G.mount || G.vehicle.driving || G.eating) return; const [x, z] = posOf(b, h), S = SPECIES[h.k], y = h.out ? h.out.ry : h._ry + b.ry; if (h.food < 12) return emit('toast', { t: `${h.name} está com fome e não quer sair`, kind: 'warn' });
  const from = [G.px, G.pz]; h.sela = 1; h.out = null; h._pen = b; h._call = false; H.startRide(h, from); H.dress(h); G.mount = h; G.ride = S.ride; if (h._p.sela) h._p.sela.visible = true; G.warp(x, z, Math.max(height(x, z), h._o.position.y)); G.player.ry = y; G.reTool(); h._call2 = 1.1; sfxAt('ronco', x, z, .8); sfx('couro'); emit('mount', h); if (!G.tipRide || G.tipRide < 3) { G.tipRide = (G.tipRide || 0) + 1; emit('toast', { t: input.touch ? 'Empurre o analógico para trotar. O botão da ferradura acelera até a corrida.' : 'W anda, A e D viram, Shift passa para trote, galope e corrida. S freia, Espaço salta e E desce.' }); }
}
/** desce com calma: primeiro para o cavalo, depois passa a perna */
export function getDown() { if (!G.mount || H.ride.dir) return; if (Math.abs(H.ride.v) > 2.4) return emit('toast', { t: 'Pare o cavalo antes de descer', kind: 'warn' }); H.ride.v = 0; H.ride.yaw = 0; H.ride.dir = -1; H.ride.t = 0; sfx('couro'); }
export function dismount() {
  const h = G.mount; if (!h) return; const b = h._pen, ry = G.player.ry, [lx, lz] = toL(b, G.px, G.pz), n = def(b).pen.N; G.mount = null; H.ride.dir = 0; H.dropReins(); G.player.seat = 0; player.person.obj.rotation.set(0, ry, 0, 'XYZ'); h._o.rotation.z = 0; const c = Math.cos(ry), s = Math.sin(ry); let side = [G.px + c * 1.25, G.pz - s * 1.25]; const q = cell(...side); if (q >= 0 && blocked[q] && !blocked[cell(G.px, G.pz)]) side = [G.px - c * 1.25, G.pz + s * 1.25];
  if (list.includes(b) && Math.abs(lx) < n && Math.abs(lz) < n) { h._x = [lx, lz]; h._ry = ry - b.ry; h._t = [lx, lz]; h._st = 'idle'; h._w = 2; emit('toast', { t: `${h.name} está de volta ao estábulo` }); } else h.out = { x: G.px, z: G.pz, ry, y: G.py }; G.warp(side[0], side[1], G.py); G.reTool(); emit('save');
}
function ride(dt) { const h = G.mount; if (H.mounted(dt)) return dismount(); if (h._p.legs) return; anim(h, dt, Math.abs(H.ride.v) > .3 ? Math.abs(H.ride.v) : 0, h._dk > 0); const sp = Math.abs(H.ride.v); if (sp > .6) { h._gg = (h._gg || 0) + dt * sp; if (h._gg > .85) { h._gg = 0; H.footOf(h, G.px, G.pz, false)({ u: { position: { x: 0 } }, tz: 0 }, sp > 6 ? 2 : sp > 3 ? 1 : 0); } } }
export function callHorse(id) { const r = riders().filter(([, h]) => h !== G.mount && (!id || h.id === id)); if (!r.length) return emit('toast', { t: 'Você ainda não tem cavalo', kind: 'warn' }); const [b, h] = r.sort((p, q) => { const a = posOf(...p), c = posOf(...q); return Math.hypot(a[0] - G.px, a[1] - G.pz) - Math.hypot(c[0] - G.px, c[1] - G.pz); })[0]; if (!h.out) { const n = def(b).pen.N, [x, z] = toW(b, 0, n + 1.2); h.out = { x, z, ry: b.ry }; } h._call = true; h.sela = 1; sfx('whistle'); h._call2 = 1.6; const p0 = posOf(b, h); setTimeout(() => sfxAt('neigh', ...p0, .9, 1, 90), 500); emit('toast', { t: `${h.name} está vindo` }); }
export function stable(id) { for (const [b, h] of riders()) if (h.id === id && h !== G.mount) { h.out = null; h._call = false; h._x = spot(b, h.k); h._st = 'idle'; } }
G.preSave = () => { if (G.mount) G.mount.out = { x: G.px, z: G.pz, ry: G.player.ry }; }; G.postSave = () => { if (G.mount) G.mount.out = null; };
/* ---- bichos de estimação ---- */
export function adopt(k, o) { const p = { id: uid++, k, name: NAMES[k].find(n => !pets.some(p => p.name === n)) || NAMES[k][0] + ' ' + (pets.length + 1), x: G.homeXZ()[0], z: G.homeXZ()[1], day: 0, ...(o || { tr: 0 }) }; pets.push(p); p._ry = 0; mesh(p); if (!o) { p.x = G.px + 1.5; p.z = G.pz + 1; sfx(PETS[k].snd); emit('pet', k); emit('toast', { t: `${p.name} agora mora no seu sítio` }); } return p; }
export function petAction(x, z) { for (const p of pets) { if (Math.hypot(p.x - x, p.z - z) < 1.5 && p.day === G.day && p._o.visible) return { d: 1.4, label: p.k === 'cachorro' ? `Treinar e cuidar: ${p.name}` : `Ver como está: ${p.name}`, act: () => { G.petSel = p; emit('open', 'pet'); } }; if (Math.hypot(p.x - x, p.z - z) < 1.5 && p.day !== G.day && p._o.visible) return { d: 1.35, label: `Fazer carinho: ${p.name}`, act: () => { p.day = G.day; G.vit.rest = Math.min(100, G.vit.rest + 10); emit('vit'); G.prog.add(4); sfx(PETS[p.k].snd); p._happy = 2.5; FX.confetti(p.x, height(p.x, p.z) + .6, p.z); emit('toast', { t: `${p.name} adorou! Seu ânimo melhorou.` }); } }; } return null; }
function updatePets(dt, night) {
  const H = G.homeXZ(); for (const p of pets) { const o = p._o, dg = p.k === 'cachorro', d = Math.hypot(G.px - p.x, G.pz - p.z), follow = dg && p.mode === 'segue' && d < 60 && !(G.inside && def(G.inside).room), far = G.vehicle.driving || G.mount ? 7 : 4, me = G.training?.p === p; p._w -= dt; let tx, tz, r = .4, v = dg ? 1.2 : .9; const goal = me ? [G.px + Math.sin(G.player.ry) * 2, G.pz + Math.cos(G.player.ry) * 2, .35, 3.2] : p._happy ? null : G.petGoal?.(p, night); if (goal) [tx, tz, r, v] = goal; else if (follow) { if (d > far || (d > far - .9 && p._sp > .1)) { tx = G.px; tz = G.pz; r = far - .9; v = d > 14 ? 13 : clamp(G.player.speed + (d - far + 1) * 1.2, 1.4, 12.5); } else if (d < 1.3 && G.player.speed > .5) { /* sai da frente */ tx = p.x + (p.x - G.px) * 2; tz = p.z + (p.z - G.pz) * 2; v = 4; } else { tx = p.x; tz = p.z; } } else { if (!p._g || p._w < 0) { p._w = 4 + Math.random() * 7; const c = follow ? [G.px, G.pz] : H, R = follow ? 3 : 5; p._g = [c[0] + (Math.random() - .5) * 2 * R, c[1] + (Math.random() - .4) * R]; } [tx, tz] = p._g; }
    const dx = tx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz); let sp = 0; if (l > r && !p._happy) { if (!goal && !follow && blocked[cell(tx, tz)]) p._w = -1; else if (!stepTo(p, tx, tz, dt, v, r)) sp = v; } if (p._happy) { p._happy = Math.max(0, p._happy - dt); p._ry += angDiff(p._ry, Math.atan2(G.px - p.x, G.pz - p.z)) * Math.min(1, dt * 6); }
    p._sp = sp; p._still = dg && sp < .05 && !p._happy && (follow || p.mode === 'fica') ? (p._still || 0) + dt : 0; if (me && sp < .05) p._ry += angDiff(p._ry, Math.atan2(G.px - p.x, G.pz - p.z)) * Math.min(1, dt * 7);
    o.visible = Math.hypot(G.px - p.x, G.pz - p.z) < 60 && !(night && !dg); const nap = G.petNap?.(p), y = nap ? nap[3] + .06 : height(p.x, p.z); o.position.set(p.x, y + (p._happy ? Math.abs(Math.sin(p._happy * 9)) * .16 : 0), p.z); o.rotation.y = p._ry; o.scale.setScalar(1.12); anim(p, dt, sp, false); if (dg && Math.random() < dt * .012 && d < 12) voice('bark', p.x, p.z, .5, 1, 14); }
}
export const savePets = () => pets.map(({ id, k, name, x, z, day, food, water, hp, ill, mode, tr, td, tn, fx, fz }) => ({ id, k, name, x, z, day, food, water, hp, ill, mode, tr, td, tn, fx, fz })); export const loadPets = a => { for (const p of a || []) { uid = Math.max(uid, p.id + 1); adopt(p.k, p); } };
