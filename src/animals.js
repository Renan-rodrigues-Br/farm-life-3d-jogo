// AnimalSystem: galinhas com fome, sede, bem-estar, ovos, pintinhos e capacidade do abrigo.
import * as THREE from 'three';
import { G, emit, on, clamp, angDiff, damp } from './core.js';
import { model, MAT } from './assets.js';
import { height } from './terrain.js';
import { inv, take, give, henFeed } from './inventory.js';
import { list, def } from './construction.js';
import { sfx, sfxAt, voice } from './audio.js';
import * as FX from './effects.js';
export const PRICE = 65, ROOSTER = 90, cap = b => def(b).cap; let scene, seq = 0; const GALOS = ['Garnizé', 'Barítono', 'Coronel', 'Alvorada', 'Maestro', 'Topete']; const NAMES = ['Pipoca', 'Farofa', 'Canjica', 'Jurema', 'Pitanga', 'Cocada', 'Polenta', 'Paçoca', 'Rapadura', 'Fubá', 'Quirera', 'Jabuticaba'];
const tint = {}; const mats = c => tint[c] ||= (() => { const m = MAT.matte.clone(); m.color.set(c); return m; })();
export const initAnimals = s => { scene = s; };
const toWorld = (b, x, z) => { const c = Math.cos(b.ry), s = Math.sin(b.ry); return [b.x + x * c + z * s, b.z - x * s + z * c]; };
const spot = b => { const f = def(b).fence; if (f < 3) { const a = Math.random() * 6.28, r = Math.random() * 1.7; return [clamp(Math.cos(a) * r, -2.2, 2.2), 1.15 + Math.sin(a) * .95 * Math.min(r, 1.3)]; } return [(Math.random() - .5) * 2 * (f - .5), .35 + Math.random() * (f - .8)]; };
function view(b, h) {
  const kd = h.age < .55 ? 'pintinho' : h.sex === 'm' ? 'galo' : 'galinha', o = model(kd); h._kd = kd; h._o = o; h._p = {}; o.traverse(n => { h._p[n.name.split('_')[0]] ||= n; if (kd === 'galinha' && n.isMesh && n.material === MAT.matte) n.material = mats(h.c); }); h._x ??= spot(b); h._t = spot(b); h._st = 'idle'; h._w = Math.random() * 3; h._a = 0; h._ry = Math.random() * 6; scene.add(o);
}
export function addBird(b, o) { b.data.birds ||= []; const h = { id: ++seq, name: NAMES[Math.random() * NAMES.length | 0], c: ['#ffffff', '#d99a5b', '#8f6a4e', '#f0cf9a'][Math.random() * 4 | 0], food: 55 + Math.random() * 45, water: 80, mood: 70, egg: Math.random() * .4, age: 1, ...o }; b.data.birds.push(h); view(b, h); return h; }
export const coopWithRoom = () => list.find(b => b.type === 'galinheiro' && b.done && (b.data.birds?.length || 0) < cap(b));
export const birds = () => list.reduce((n, b) => n + (b.data.birds?.length || 0), 0);
export function sellBird(b, h) { b.data.birds.splice(b.data.birds.indexOf(h), 1); scene.remove(h._o); if (h._tag) scene.remove(h._tag); G.eco.earn(Math.round(PRICE * (h.age >= 1 ? .8 : .4) * (.5 + h.mood / 200))); sfx('cluck'); }
G.roo = b => rooster(b); export const rooster = b => (b.data.birds || []).find(h => h.sex === 'm' && h.age >= 1); const grown = h => h.age < .55 ? 'pintinho' : h.sex === 'm' ? 'galo' : 'galinha';
const ini = b => { b.data.feed ??= 0; b.data.drink ??= 40; b.data.eggs ||= []; b.data.birds ||= []; b._eg ||= []; };
on('moved', b => { if (b.type === 'galinheiro') loadBirds(b); });
on('unbuild', b => { (b.data.birds || []).forEach(h => { h._o && scene.remove(h._o); if (h._tag) { scene.remove(h._tag); h._tag = null; } }); (b._eg || []).forEach(o => scene.remove(o)); });
export function loadBirds(b) { ini(b); for (const h of b.data.birds) { h._o && scene.remove(h._o); seq = Math.max(seq, h.id); h._x = null; view(b, h); } }
G.coopAction = b => {
  ini(b); if (Math.abs(G.px - b.x) < def(b).fence + 1.4) { let q = null, m = 1.15; for (const h of b.data.birds) { if (h._in) continue; const [x, z] = toWorld(b, ...h._x), d = Math.hypot(x - G.px, z - G.pz); if (d < m) { m = d; q = h; } }
    if (q && !b.data.eggs.length && (q.pet !== G.day || (q.food < 60 && henFeed()))) { const h = q, f = h.food < 60 && henFeed(); return { label: f ? `Dar comida na mão: ${h.name}` : `Fazer carinho: ${h.name}`, act: () => { h._st = 'peck'; h._w = 2; if (f) { take(f[0], 1); h.food = Math.min(100, h.food + 40); sfx('sow'); emit('feed'); } else { h.pet = G.day; h.mood = Math.min(100, h.mood + 18); h.egg += .25; G.prog.add(2); } h._love = 1.8; sfx('cluck'); } }; } } const n = b.data.eggs.length, d = b.data;
  if (n) return { label: `Recolher ${n} ${n > 1 ? 'ovos' : 'ovo'}`, act: () => { const g = give('ovo', n, [b.x, b.z]); d.eggs.splice(0, g); sfx('pop'); emit('egg', g); } };
  if (d.feed < 60 && henFeed() && d.birds.length) return { label: `Pôr ${henFeed()[0] === 'milho' ? 'milho' : 'ração'} no comedouro das galinhas`, act: () => { const [q, v] = henFeed(), k = Math.min(Math.ceil((100 - d.feed) / v), inv[q]); take(q, k); d.feed = Math.min(100, d.feed + k * v); sfx('sow'); emit('feed'); } };
  if (d.drink < 60 && G.water > 3 && d.birds.length) return { label: 'Encher bebedouro', act: () => { G.water = Math.max(0, G.water - 8); d.drink = 100; sfx('water'); emit('inv'); } };
  return { label: d.birds.length ? (d.feed < 40 && !henFeed() ? 'Sem milho: ver opções' : 'Cuidar das galinhas') : 'Galinheiro vazio: compre no mercado', act: () => { G.coopSel = b; emit('open', 'coop'); } };
};
const UP = 1 / 480;
/** sem comida ou água o animal enfraquece devagar (cerca de 2 dias e meio de jogo) e só então morre; comendo, ele se recupera */
export const DIE = 1500; export function starve(b, h, dt) {
  const bad = h.food <= 0 || h.water <= 0; h.sick = clamp((h.sick || 0) + (bad ? dt / DIE : -dt / 240), 0, 1); const what = h.food <= 0 && h.water <= 0 ? 'comida e água' : h.food <= 0 ? 'comida' : 'água';
  if (!h.sick) h.w1 = h.w2 = 0; if (bad && h.sick > .05 && !h.w1) { h.w1 = 1; sfx('error'); emit('toast', { t: `${h.name} está enfraquecendo sem ${what}`, kind: 'warn' }); } if (bad && h.sick > .65 && !h.w2) { h.w2 = 1; sfx('error'); emit('toast', { t: `${h.name} pode morrer! Leve ${what} logo.`, kind: 'warn' }); }
  if (h.sick >= 1) { const A = b.data.birds?.includes(h) ? b.data.birds : b.data.an; if (h === G.mount) G.dismount(); A.splice(A.indexOf(h), 1); h._o && scene.remove(h._o); if (h._tag) scene.remove(h._tag); emit('toast', { t: `${h.name} morreu de fome ou sede`, kind: 'warn' }); emit('died'); emit('save'); }
}
export const slaughter = (b, h) => { b.data.birds.splice(b.data.birds.indexOf(h), 1); scene.remove(h._o); if (h._tag) scene.remove(h._tag); G.giveMeat('frango', 2, [b.x, b.z]); sfx('chop'); emit('save'); };
/** cada galinha tem o seu apetite: umas ficam com fome bem antes das outras */
export const appetite = h => .62 + Math.abs(Math.sin(h.id * 78.233) * 43758.5453 % 1) * .85;
/** lógica de vida, também usada ao dormir (dt grande em passos) */
export function simAnimals(dt) {
  for (const b of list) {
    if (b.type !== 'galinheiro' || !b.done) continue; ini(b); const d = b.data; if (G.weather.rain > .3) d.drink = Math.min(100, d.drink + dt * .5); if (d.autoW) d.drink = 100;
    for (const h of [...d.birds]) {
      const ap = appetite(h); h.food = Math.max(0, h.food - dt * UP * 118 * ap); h.water = Math.max(0, h.water - dt * UP * 110);
      if ((h.food < 40 + 22 * (ap % .37) / .37 || h._eat) && d.feed > 0) { const q = Math.min(d.feed, 7, dt * 4); d.feed -= q * (G.petSave?.() || 1) * (d.autoF ? .62 : 1); h.food = Math.min(100, h.food + q * 4.5); h._eat = h.food < 88; } else h._eat = false; if (h.water < 65 && d.drink > 0) { const q = Math.min(d.drink, 5, dt * 4); d.drink -= q; h.water = Math.min(100, h.water + q * 7); }
      const good = h.food > 25 && h.water > 25; h.hp = Math.min(100, (h.hp ?? 100) + (good ? dt * .09 : 0)); h.mood = clamp(h.mood + dt * (good ? .09 : -.16), 0, 100); starve(b, h, dt); if (h.age < 1) h.age = Math.min(1, h.age + dt / 420 * (good ? 1 : .3));
      if (h.age >= 1 && good && h.sex !== 'm') { h.egg += dt / 195 * (G.petBoost?.() || 1) * (d.sup >= G.day ? 1.25 : 1) * (.4 + h.mood / 125); if (h.egg >= 1) { h.egg = 0; if (d.eggs.length < 24 + 10 * ((d.lvl || 1) - 1)) { d.eggs.push(spot(b)); emit('laid'); h._cack = 1; } } }
    }
    const ro = rooster(b), ok = ro && ro.mood > 45 ? d.birds.filter(h => h.sex !== 'm' && h.age >= 1 && h.mood > 72).length : 0; if (ok && d.birds.length < cap(b)) { d.hatch = (d.hatch || 0) + dt / 620 * Math.min(1.8, .7 + ok * .15); if (d.hatch >= 1) { d.hatch = 0; const h = addBird(b, { age: .05, mood: 80, ...(Math.random() < .25 ? { sex: 'm', name: GALOS[Math.random() * GALOS.length | 0] } : {}) }); emit('toast', { t: `Nasceu um pintinho: ${h.name}` }); emit('hatch'); } }
  }
}
/* barrinha em cima de cada galinha: o tempo que falta para a fome chegar (verde, amarela, vermelha) */
const bars = []; let nb = 0; const BW = .5, BM = c => new THREE.SpriteMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), depthTest: false, transparent: true, toneMapped: false, fog: false }), COL = { bg: '#17392c', ok: '#5fd04a', md: '#ffc62e', lo: '#ff4a3a' }, BMT = {};
function bar(x, y, z, f) {
  let o = bars[nb++]; if (!o) { for (const k in COL) BMT[k] ||= BM(COL[k]); o = { a: new THREE.Sprite(BMT.bg), b: new THREE.Sprite(BMT.ok) }; o.a.renderOrder = 7; o.b.renderOrder = 8; scene.add(o.a, o.b); bars.push(o); }
  o.a.visible = true; o.a.position.set(x, y, z); const q = G.near(o.a.position) * 1.15, w = BW * q * f; o.a.scale.set((BW + .06) * q, .17 * q, 1); o.b.visible = f > .02; o.b.position.set(x, y, z); o.b.scale.set(Math.max(w, .001), .11 * q, 1); o.b.center.set(w > .001 ? BW * q / 2 / w : .5, .5); o.b.material = f > .5 ? BMT.ok : f > .22 ? BMT.md : BMT.lo;
}
/** quanto do burburinho das galinhas chega até você */
export function flockNear() { if (G.hour > 19.3 || G.hour < 5.4) return 0; let m = 0; for (const b of list) if (b.type === 'galinheiro' && b.done && b.data.birds?.length) m = Math.max(m, clamp(1 - Math.hypot(b.x - G.px, b.z - G.pz) / 16, 0, 1) * Math.min(1, .35 + b.data.birds.length * .1)); return m * (G.indoor ? .3 : 1); }
export function updateAnimals(dt) {
  nb = 0; birdsUpdate(dt); for (let i = nb; i < bars.length; i++) bars[i].a.visible = bars[i].b.visible = false;
}
function birdsUpdate(dt) {
  simAnimals(dt); const night = G.hour > 19.3 || G.hour < 5.4;
  for (const b of list) {
    if (b.type !== 'galinheiro' || !b.done) continue; ini(b); const M = [0, 0]; { const dx = G.px - b.x, dz = G.pz - b.z, c = Math.cos(b.ry), s = Math.sin(b.ry); M[0] = dx * c - dz * s; M[1] = dx * s + dz * c; }
    while (b._eg.length < b.data.eggs.length) { const o = model('ovo'); o.scale.setScalar(1.5); const [x, z] = toWorld(b, ...b.data.eggs[b._eg.length]); o.position.set(x, height(x, z), z); o.rotation.z = 1.1; scene.add(o); b._eg.push(o); if (b._eg.length > 60) break; } while (b._eg.length > b.data.eggs.length) scene.remove(b._eg.pop());
    const far = Math.hypot(b.x - G.px, b.z - G.pz) > 70; const near = Math.hypot(b.x - G.px, b.z - G.pz) < 14;
    for (const h of b.data.birds) {
      if (h._o && h._kd !== grown(h)) { const p = h._x; scene.remove(h._o); view(b, h); h._x = p; } const o = h._o; if (!o) continue; o.visible = !far && !(night && h._in); if (h._tag && (far || (night && h._in))) h._tag.visible = false; if (far) continue; h._w -= dt; let mv = 0;
      if (night) { if (!h._in) { h._t = Math.hypot(h._x[0] + .45, h._x[1] - 1.3) < .35 || h._ramp ? (h._ramp = true, [-.45, -.3]) : [-.45, 1.3]; h._st = 'walk'; if (h._ramp && h._x[1] < -.1) h._in = true; } } else if (h._in) { h._in = h._ramp = false; h._x = [-.45, .4]; h._t = spot(b); h._st = 'walk'; }
      if (h._st === 'walk') { const dx = h._t[0] - h._x[0], dz = h._t[1] - h._x[1], l = Math.hypot(dx, dz); if (l < .08 && !night) { h._st = Math.random() < .65 ? 'peck' : 'idle'; h._w = 1 + Math.random() * 3; } else if (l > .01) { const v = Math.min(l, dt * (night ? .9 : .55) * (h.age < 1 ? 1.2 : 1)); h._x[0] += dx / l * v; h._x[1] += dz / l * v; mv = 1; h._ry += angDiff(h._ry, Math.atan2(dx, dz)) * Math.min(1, dt * 8); } }
      else if (h._w < 0) { h._st = 'walk'; h._t = Math.random() < .25 ? [1.2 + Math.random(), .75] : Math.random() < .2 ? [-1.5, .9] : spot(b); if (near && Math.random() < .4 && h.age >= .55) voice('cluck', o.position.x, o.position.z, .7, h.sex === 'm' ? .82 : 1, 16); }
      if (h._cack) { h._cack = 0; if (Math.random() < .6) voice('cackle', o.position.x, o.position.z, .7, 1, 28); }
      // o galo canta: três vezes ao amanhecer e de vez em quando durante o dia
      if (h.sex === 'm' && h.age >= 1 && !h._in) { const dawn = G.hour > 5.2 && G.hour < 7; h._cr = (h._cr ?? 6 + Math.random() * 30) - dt * (dawn ? 5 : 1); if (h._cr < 0 && h._st !== 'peck') { h._cr = 40 + Math.random() * 60; if (voice('crow', o.position.x, o.position.z, .85, .96 + Math.random() * .08, 60)) { h._sing = 2.3; h._w = Math.max(h._w, 2.4); h._st = 'idle'; emit('crow', h); } } if (h._sing > 0) h._sing -= dt; }
      if (!night && !G.vehicle.driving) { const ex = h._x[0] - M[0], ez = h._x[1] - M[1], e = Math.hypot(ex, ez) || .01; if (e < .5) { const F = def(b).fence - .3; h._x[0] = clamp(h._x[0] + ex / e * dt * 2.2, -F, F); h._x[1] = clamp(h._x[1] + ez / e * dt * 2.2, .3, F); mv = 1; } else if (G.player.speed < 3 && e < 4.5 && h.food < 60 && inv.milho > 0 && Math.abs(M[0]) < def(b).fence && Math.abs(M[1]) < def(b).fence) { h._t = [M[0] + ex / e * .7, Math.max(.4, M[1] + ez / e * .7)]; h._st = 'walk'; } } if (h._love > 0) h._love -= dt; G.tag?.(h, .7, near);
      const [x, z] = toWorld(b, h._x[0], h._x[1]); const ramp = Math.abs(h._x[0] + .45) < .35 && h._x[1] < 1.25 ? clamp((1.25 - h._x[1]) / 1.5, 0, 1) * .75 : 0; o.position.set(x, height(x, z) + ramp, z); if (near && h.food > 25 && !h._in && !G.indoor && G.mode !== 'build') bar(x, height(x, z) + ramp + .3 + .72 * (.4 + .6 * h.age), z, clamp((h.food - 25) / 75, 0, 1)); o.rotation.y = h._ry + b.ry; o.scale.setScalar(h._kd === 'pintinho' ? 1.15 + h.age * .9 : 1.35 * (h.age >= 1 ? 1 : .55 + .45 * h.age) * (h.sex === 'm' ? 1.06 : 1)); h._a += dt * 13;
      const p = h._p, w = Math.sin(h._a) * mv; p.pernaE.rotation.x = w * .7; p.pernaD.rotation.x = -w * .7; const pk = h._st === 'peck' ? Math.max(0, Math.sin(h._a * .55)) : 0; p.corpo.rotation.x = damp(p.corpo.rotation.x, pk * .5, 14, dt); const sg = h._sing > 0 ? Math.min(1, h._sing * 3, (2.3 - h._sing) * 4) : 0; p.corpo.rotation.x = sg ? damp(p.corpo.rotation.x, -.32 * sg, 12, dt) : p.corpo.rotation.x; p.cabeca.rotation.x = pk * 1.1 - sg * .7; p.cabeca.position.z = p.cabeca.userData.z ??= p.cabeca.position.z; p.cabeca.position.z += mv * Math.sin(h._a * 2) * .018; const fl = mv && h.mood > 85 ? Math.abs(w) * .25 : 0; p.asaE.rotation.z = fl + sg * .5 * Math.abs(Math.sin(h._sing * 8)); p.asaD.rotation.z = -p.asaE.rotation.z;
    }
  }
}
