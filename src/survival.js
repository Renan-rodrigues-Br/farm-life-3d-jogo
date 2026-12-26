// SurvivalSystem: vida, fome e sono; cozinha; e a vista "em corte" ao entrar na casa e no celeiro.
import * as THREE from 'three';
import { G, emit, on, clamp, damp } from './core.js';
import { inv, give, ITEMS, foodQty, takeFood } from './inventory.js';
import { list, def, bestHome } from './construction.js';
import { input } from './input.js';
import { height } from './terrain.js';
import * as FX from './effects.js';
import { sfx } from './audio.js';

export const vit = { hp: 100, food: 100, rest: 100 }; G.vit = vit;
// o que cada comida repõe
export const FOODS = { peixe_frito: { food: 60, hp: 8 }, pao: { food: 25 }, laranja: { food: 10, hp: 2 }, goiaba: { food: 10, hp: 2 }, manga: { food: 13, hp: 2 }, banana: { food: 14, hp: 2 }, banana_frita: { food: 40, rest: 4 }, bolo_banana: { food: 84, hp: 16, rest: 12 }, milho_cozido: { food: 30 }, omelete: { food: 38, hp: 5 }, pamonha: { food: 55, rest: 5 }, bolo: { food: 80, hp: 20, rest: 12 }, cafe: { food: 3, rest: 35 }, leite: { food: 16, hp: 6 }, queijo: { food: 45, hp: 10 }, cenoura: { food: 8, hp: 1 }, tomate: { food: 9, hp: 1 }, salada: { food: 42, hp: 10 }, sopa: { food: 58, rest: 6 }, suco: { food: 14, rest: 12 }, vitamina: { food: 34, rest: 10, hp: 4 }, salada_frutas: { food: 38, hp: 8 }, goiabada: { food: 36, rest: 6 }, doce_leite: { food: 34, rest: 8 }, prato_feito: { food: 76, hp: 6 }, frango_assado: { food: 72, hp: 8 }, churrasco: { food: 88, hp: 10 }, galinhada: { food: 92, hp: 10 }, feijoada: { food: 100, hp: 12 }, hamburguer: { food: 82, hp: 4 }, pizza: { food: 90, rest: 6 }, bife: { food: 64, hp: 6 }, linguica_frita: { food: 56, hp: 3 }, ovo_cozido: { food: 34, hp: 6 }, coalhada: { food: 32, hp: 8, rest: 6 }, semente_torrada: { food: 20, hp: 4 } };
export const RECIPES = { banana_frita: { banana: 2, madeira: 1 }, bolo_banana: { banana: 3, farinha: 1, ovo: 2, madeira: 1 }, peixe_frito: { tilapia: 1, madeira: 1 }, po_cafe: { cafe_grao: 2, madeira: 1 }, acucar: { cana: 2, madeira: 1 }, bife: { carne: 1, madeira: 1 }, linguica_frita: { linguica: 1, madeira: 1 }, ovo_cozido: { ovo_pato: 1, madeira: 1 }, coalhada: { leite_cabra: 1 }, semente_torrada: { girassol: 2, madeira: 1 }, farinha: { trigo: 3 }, pao: { farinha: 1, madeira: 1 }, milho_cozido: { milho: 2, madeira: 1 }, omelete: { ovo: 2, madeira: 1 }, cafe: { po_cafe: 1, madeira: 1 }, pamonha: { milho: 4, madeira: 1 }, bolo: { milho: 3, ovo: 2, madeira: 1 }, queijo: { leite: 3, madeira: 1 }, salada: { tomate: 2, cenoura: 2 }, sopa: { abobora: 1, cenoura: 1, madeira: 1 }, suco: { laranja: 3 }, vitamina: { manga: 2, leite: 1 }, salada_frutas: { laranja: 1, manga: 1, goiaba: 1 }, goiabada: { goiaba: 4, acucar: 1, madeira: 1 }, doce_leite: { leite: 3, acucar: 1, madeira: 1 }, prato_feito: { arroz: 1, feijao: 1, ovo: 1, madeira: 1 }, frango_assado: { frango: 1, madeira: 1 }, churrasco: { carne: 2, madeira: 2 }, galinhada: { frango: 1, arroz: 1, tomate: 1, madeira: 1 }, feijoada: { feijao: 2, linguica: 1, arroz: 1, madeira: 1 }, hamburguer: { carne: 1, pao: 1, queijo: 1 }, pizza: { farinha: 2, queijo: 1, tomate: 1, madeira: 1 } };
export const gains = f => [f.food && `fome +${f.food}`, f.rest && `sono +${f.rest}`, f.hp && `vida +${f.hp}`].filter(Boolean).join(', ');
export const canCook = k => Object.entries(RECIPES[k]).every(([i, n]) => foodQty(i) >= n);
export function cook(k) { if (G.cooking || G.eating || !canCook(k)) return sfx('error'); for (const [i, n] of Object.entries(RECIPES[k])) takeFood(i, n); G.cooking = { k, t: 0, dur: 3.2, b: G.inside }; emit('cookstart'); }
let warn = {};
const say = (k, t) => { if (!warn[k]) { warn[k] = 1; sfx('error'); emit('toast', { t, kind: 'warn' }); } };
let still = 0;
/** parado sem mexer em nada por mais de um minuto e meio: a fome espera, para ninguém morrer com o jogo largado */
const away = dt => { still = input.x || input.z || input.use || input.act || input.lookAge < 1 || G.holding ? 0 : still + dt; return still > 90; };
export function updateVitals(dt) {
  if (away(dt)) { G.away = true; return; } G.away = false;
  const V = G.vehicle.driving, act = (V ? .85 : 1) * (G.player.speed > 5.4 ? 1.5 : 1) * (G.player.swing > 0 ? 1.35 : 1);
  vit.food = Math.max(0, vit.food - dt / 7.6 * act); vit.rest = Math.max(0, vit.rest - dt / 8.2 * act);
  if (vit.food <= 0 && !G.eating) vit.hp -= dt * .3; else if (vit.food > 25) vit.hp += dt * .35; vit.hp = clamp(vit.hp, 0, 100);
  if (vit.food < 25) say('f1', 'Você está com fome. Coma algo ou cozinhe em casa.'); else if (vit.food > 40) warn.f1 = 0; if (vit.food <= 0) say('f0', 'Você está sem comer. Se a vida acabar, você perde a fazenda.'); else if (vit.food > 5) warn.f0 = 0;
  if (vit.rest < 25) say('r1', 'Você está com sono. Durma na cama de casa.'); else if (vit.rest > 40) warn.r1 = 0; if (vit.rest <= 0) say('r0', 'Você está exausto e anda devagar. Durma na cama de casa.'); else if (vit.rest > 5) warn.r0 = 0;
  G.slow = vit.hp < 25 || vit.food <= 0 || vit.rest <= 0 ? .7 : 1;
  const c = G.cooking; if (c) { c.t += dt; if (Math.random() < dt * 9) { const [x, z] = at(c.b, 3.1, -3.1); FX.smoke(x, c.b.y + 1.7, z, .2); } if ((c.s = (c.s || 0) - dt) < 0) { c.s = .5; sfx('sizzle'); } if (c.t >= c.dur || !c.b) { G.cooking = null; if (!give(c.k, 1, [G.px, G.pz])) inv[c.k]++; sfx('stage'); emit('cooked', c.k); emit('toast', { t: `${ITEMS[c.k].name} no ponto!` }); } }
  // só a fome mata: avisos em 60, 25 e 10 de vida antes do fim
  if (vit.food <= 0) { let hit = 0; for (const n of [60, 25, 10]) if (vit.hp <= n && !warn['h' + n]) hit = warn['h' + n] = 1; if (hit && vit.hp > 0) { sfx('error'); emit('open', 'perigo'); } } else if (vit.food > 10) warn.h60 = warn.h25 = warn.h10 = 0;
  if (vit.hp <= 0 && G.mode === 'play' && !G.eating) G.die();
}
export const at = (b, x, z) => { const c = Math.cos(b.ry), s = Math.sin(b.ry); return [b.x + x * c + z * s, b.z - x * s + z * c]; };
export const homeSpot = () => { const b = bestHome(); if (!b) return null; const [x, z] = at(b, -1.5, -1.6); return { b, x, z, y: b.y + .47 }; };
/** em que cômodo o jogador está */
function whichRoom(b, x, z) { const D = def(b); for (const k in D.rooms) { const q = D.rooms[k], r = q.r; if (!!q.f === !!G.up && x >= r[0] && x < r[2] && z >= r[1] && z < r[3]) return k; } return null; }
/** o que dá para usar em casa: onde o fazendeiro fica (at), onde o rótulo aparece (top) e o que faz */
export function roomSpots(b) {
  const D = def(b), up = !!D.fh, W = up ? D.inside[0] : 4, big = b.type === 'mansao', cx = big ? 3.6 : 2.4, bw = big ? 1 : .85, night = G.hour > 18 || G.hour < 5, no = !night && vit.rest >= 85, bed = (k, at, r, top, room) => ({ k, room, at, r, top, short: night ? 'Dormir' : 'Cochilar', label: night ? 'Dormir até amanhecer' : no ? 'Você não está com sono' : 'Tirar um cochilo', info: no, act: () => night ? emit('open', 'cama') : G.sleep(true) });
  const L = [up ? bed('cama', [cx - bw - .75, -2.2], 1.3, [cx, 1.4, -2.5], 'quarto') : bed('cama', [-1.75, -2], 1.7, [-3, 1.5, -2.6], 'quarto'),
    { k: 'gel', room: 'cozinha', at: [.55, -2.5], r: 1, top: [.72, 2, -3.3], short: 'Geladeira', label: 'Abrir a geladeira', act: () => emit('open', 'geladeira') },
    { k: 'fogao', room: 'cozinha', at: [2.75, -2.2], r: 1.1, top: [2.8, 1.45, -3.1], short: 'Cozinhar', label: 'Cozinhar no fogão a lenha', act: () => { G.cookWith = null; emit('open', 'cozinha'); } },
    { k: 'mesa', room: 'cozinha', at: [1.05, -.35], r: 1.2, top: [1.95, 1.3, -.4], short: 'Sentar e comer', label: 'Sentar à mesa e comer', act: () => emit('open', 'comida') }];
  if (D.rooms) { const did = G.time < (G.sofaT || 0); L.push({ k: 'sofa', room: 'sala', at: [-2.65, .75], r: 1, top: [-3.4, 1.2, .75], short: 'Descansar', label: did ? 'Você já descansou no sofá' : 'Descansar no sofá', info: did, act: () => { G.sofaT = G.time + 150; vit.rest = Math.min(100, vit.rest + 10); sfx('stage', .5); emit('vit'); emit('toast', { t: 'Uns minutos no sofá e você se sente melhor' }); } }); }
  if (up) L.push({ k: 'sobe', room: 'sala', at: [-1.85, -2.1], r: 1, top: [-2.9, 1.7, -3.1], short: 'Subir aos quartos', label: 'Subir aos quartos', act: () => goRoom(b, 'quarto') }, { k: 'desce', room: 'alto', at: [-1.7, -2.6], r: 1.3, top: [-2.7, 1.3, -3], short: 'Descer', label: 'Descer para a sala', act: () => goRoom(b, 'sala') }, bed('cama2', [-W + 2.6, .6], 1.4, [-W + 1.1, 1.2, -.2], 'quarto2'));
  if (big) L.push({ k: 'piano', room: 'jantar', at: [5.6, -1.6], r: 1.6, top: [6.6, 1.6, -2.7], short: 'Tocar piano', label: 'Tocar piano', act: () => { sfx('piano'); vit.rest = Math.min(100, vit.rest + 2); emit('vit'); } });
  const now = D.rooms ? G.room || (G.up ? 'alto' : 'sala') : null; for (const o of L) o.spot = 1; return now ? L.filter(o => o.room === now) : L;
}
/** troca de cômodo: a tela escurece por um instante e você já aparece lá; 'fora' leva ao quintal */
export function goRoom(b, k) {
  const D = def(b), q = D.rooms?.[k]; if (G.mode !== 'play' || G.eating || G.cooking || (!q && k !== 'fora')) return; const e = document.querySelector('#fade'); e.classList.add('on', 'fast'); G.mode = 'sleep'; emit('mode'); sfx('creakdoor');
  setTimeout(() => { if (q) { const [x, z] = at(b, ...q.go); G.warp(x, z, b.y + .5 + (q.f ? D.fh : 0)); } else { const [x, z] = G.homeXZ(); G.warp(x, z); } G.mode = 'play'; emit('mode'); updateInside(0); e.classList.remove('on'); setTimeout(() => e.classList.remove('fast'), 320); }, 260);
}
G.roomAction = (b, x, z) => {
  if (b !== G.inside) return null; 
  if (G.eating) return { label: `Comendo ${ITEMS[G.eating.k].name.toLowerCase()}`, info: true, prog: G.eating.f || 0 };
  if (G.cooking) return { label: `Cozinhando ${ITEMS[G.cooking.k].name.toLowerCase()}`, info: true, prog: G.cooking.t / G.cooking.dur };
  let r = null, m = 9; for (const o of roomSpots(b)) { const d = Math.hypot(x - o.at[0], z - o.at[1]) / o.r; if (d < 1 && d < m) { m = d; r = o; } } return r;
};

/* ---- vista em corte: sem telhado e com paredes baixas enquanto o jogador está dentro ---- */
const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), clones = new Map(); let lamp, cur = null;
const cutMat = m => { let c = clones.get(m); if (!c) { c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.clippingPlanes = [plane]; c.side = THREE.DoubleSide; clones.set(m, c); } return c; };
export function initSurvival(scene) { G.R.localClippingEnabled = true; lamp = new THREE.PointLight('#ffb765', 0, 11, 1.6); scene.add(lamp); on('unbuild', b => { if (b === cur) { cur = G.inside = null; } }); on('upgraded', () => { cur = null; }); }
function cut(b, on) {
  b.nodes.forEach((n, i) => { if (i === 0) return; if (i === 3) { n.visible = on ? false : b.stage > 3; return; } n.traverse(o => { if (!o.isMesh) return; if (on) { o.userData.m = o.material; o.userData.cs = o.castShadow; o.material = cutMat(o.material); o.castShadow = false; } else if (o.userData.m) { o.material = o.userData.m; o.castShadow = o.userData.cs; o.userData.m = null; } }); });
  if (b.nodes[2]) b.nodes[2].traverse(o => { if (o.isMesh && on) o.castShadow = false; });
}
let cutB = null;
export function updateInside(dt) {
  let f = null, po = null; for (const b of list) { const D = def(b); if (D.inside && b.done) { const dx = G.px - b.x, dz = G.pz - b.z, c = Math.cos(b.ry), s = Math.sin(b.ry), x = dx * c - dz * s, z = dx * s + dz * c, m = b === cur ? .25 : 0, I = D.inside; if (Math.abs(x) < I[0] + m && z > I[1] - m && z < I[2] + m && G.py > b.y - .3) f = b; if (D.room && !G.vehicle.driving && z > 0 && Math.hypot(x - .2, z - (D.doorZ ?? 1.9)) < (b === G.porch ? 3.4 : 2.9)) po = b; if (b.door) { const near = Math.hypot(x - .2, z - (D.doorZ ?? 1.9)) < 1.9; if (near !== b._op) { b._op = near; sfx('creakdoor', Math.hypot(dx, dz) < 8 ? 1 : 0); } b.door.rotation.y = damp(b.door.rotation.y, near ? -1.75 : 0, 7, dt); } } if (b.room) b.room.visible = b.done && Math.hypot(b.x - G.fx, b.z - G.fz) < 26; }
  if (f !== cur) { cur = G.inside = f; if (f && def(f).room && G.mount) G.dismount(); if (!G.vehicle.driving) { if (f && def(f).room) G.player.person.setTool(null); else G.reTool(); } if (f) { if (def(f).room && !G.tipIn) { G.tipIn = 1; emit('toast', { t: 'Aqui tem cama, fogão, mesa e a geladeira com a sua comida.' }); } } }
  { const D = f && def(f); G.up = !!(D?.fh && G.py > f.y + D.fh - .4); if (D?.rooms) { const dx = G.px - f.x, dz = G.pz - f.z, c = Math.cos(f.ry), s = Math.sin(f.ry); G.room = whichRoom(f, dx * c - dz * s, dx * s + dz * c); } else G.room = null; if (cutB && f === cutB) plane.constant = f.y + D.inside[3] + (G.up ? D.fh : 0); for (const b of list) if (b.room2) { const on = b === f && G.up; b.room2.visible = on; if (on) b.room.visible = false; } }
  G.porch = f ? null : po; const T = f || po; if (T !== cutB) { if (cutB && list.includes(cutB)) cut(cutB, false); cutB = T; if (T) { plane.constant = T.y + def(T).inside[3]; cut(T, true); } }
  if (cur?.room) { const g = cur._gel ??= cur.room.getObjectByName('gel') || 0; if (g) g.rotation.y = damp(g.rotation.y, G.fridge ? -1.9 : 0, 8, dt || .016); }
  if (f) { const [x, z] = at(f, 0, f.type === 'celeiro' ? 0 : -1); lamp.position.set(x, f.y + 2.5 + (G.up ? def(f).fh : 0), z); lamp.distance = def(f).tier > 2 ? 22 : def(f).tier > 1 ? 15 : 11; } lamp.intensity = damp(lamp.intensity, f ? .35 + 1.5 * clamp(G.night || 0, 0, 1) : 0, 6, dt);
}
export const saveVit = () => ({ ...vit }); export const loadVit = o => { if (o) Object.assign(vit, o); };

/** quanto o sono repõe em h horas de cama; oito horas bastam para quem está exausto */
export const restFor = h => Math.round(h * 12.5);
