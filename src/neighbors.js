// NeighborSystem: donos dos terrenos distantes. Conversa e presentes criam amizade; cada um decide se vende, conforme o que valoriza.
import { G, emit, LOTS, clamp, money, angDiff } from './core.js';
import { height } from './terrain.js';
import { inv, take, ITEMS } from './inventory.js';
import { eco } from './economy.js';
import { GIFTS } from './family.js';
import { sfx } from './audio.js';
import * as FX from './effects.js';
let S = {}; G.saveNb = () => S; export const loadNeighbors = o => { if (o) S = o; }; export const nb = l => { const s = S[l.id] ||= { day: 0, talk: 0, gifts: 0, offer: 0, say: '' }; if (s.day !== G.day) { s.day = G.day; s.talk = s.gifts = s.offer = 0; s.say = ''; } return s; };
export const heartOf = l => Math.round(G.friends[l.owner.name] || 0); const warm = (l, v) => { G.friends[l.owner.name] = clamp(heartOf(l) + v, 0, 100); emit('friend', heartOf(l)); };
export const WANT = { apego: 'Só vende para amigo de verdade. O dinheiro vem depois.', dinheiro: 'Quer uma boa oferta. Amizade ajuda pouco.', troca: 'Prefere produto a dinheiro.' };
export function talk(l) { const s = nb(l); if (s.talk) return; s.talk = 1; const L = l.owner.say; s.say = L[Math.random() * L.length | 0]; warm(l, 7); sfx('pop'); emit('save'); }
export const giftsFor = () => GIFTS.filter(k => inv[k] > 0);
export function giftTo(l, k) { const s = nb(l); if (s.gifts >= 2 || !take(k, 1)) return sfx('error'); s.gifts++; const like = l.owner.likes.includes(k); warm(l, like ? 16 : 7); s.say = like ? 'Mas que beleza! Como você sabia que eu gosto?' : 'Obrigado, muito gentil da sua parte.'; sfx('stage'); emit('save'); }
/** chance de aceitar: amizade, valor da oferta e a ambição do dono */
export function odds(l, r) { const f = heartOf(l), w = l.owner.want; if (w === 'dinheiro') return r >= 1.5 ? .97 : r >= 1.2 ? .45 + f / 180 : r >= 1 ? f / 170 : 0; if (w === 'apego') return f < 60 ? 0 : r >= .9 ? clamp(.35 + (f - 60) / 60 + (r - 1) * .5, .1, .97) : f > 90 && r >= .8 ? .3 : 0; const [k, n] = l.owner.give; return inv[k] < n ? 0 : clamp(.25 + f / 120 + (r - .8), 0, .97); }
export const hope = p => p <= 0 ? 'Nem pensar' : p < .3 ? 'Difícil' : p < .6 ? 'Talvez' : p < .85 ? 'Boa chance' : 'Quase certo';
export function propose(l, r) {
  const s = nb(l), v = Math.round(l.price * r), o = l.owner; if (s.offer || l.owned || eco.money < v) return sfx('error'); if (l.level > G.prog.level) return sfx('error'); s.offer = 1; const p = odds(l, r);
  if (Math.random() < p) { if (o.want === 'troca') take(...o.give); eco.money -= v; emit('money', -v); l.owned = true; s.say = 'Fechado! Cuide bem desta terra.'; sfx('fanfare'); G.prog.add(400); FX.confetti(G.px, G.py + 2, G.pz); emit('lot', l); emit('toast', { t: `${o.name} aceitou! ${l.name} agora é seu.` }); emit('save'); return; }
  const f = heartOf(l); s.say = r < .85 ? 'Isso é uma ofensa! Assim não tem conversa.' : o.want === 'apego' && f < 60 ? 'Agradeço, mas mal nos conhecemos. Esta terra não vai para estranho.' : o.want === 'troca' && inv[o.give[0]] < o.give[1] ? `Sem ${o.give[1]} de ${ITEMS[o.give[0]].name.toLowerCase()} não tem negócio.` : 'Pensei bem e hoje não vou vender. Volte outro dia.'; warm(l, r < .85 ? -8 : 1); sfx('error'); emit('save');
}
let scene; const P = {}; export const initNeighbors = s => { scene = s; };
export function updateNeighbors(dt) { for (const l of LOTS) { if (!l.owner) continue; const x = l.gateX + (l.id === 5 ? -2.2 : 2.2), z = l.signZ + (l.id === 5 ? -.6 : 1), d = Math.hypot(x - G.px, z - G.pz), on = !l.owned && d < 70 && G.hour > 6 && G.hour < 20; let p = P[l.id]; if (!on) { if (p) p.obj.visible = false; continue; } if (!p) { p = P[l.id] = G.makePerson(l.owner.look); p.ry = l.id === 5 ? Math.PI : 0; scene.add(p.obj); } p.obj.visible = true; p.ry += angDiff(p.ry, d < 8 ? Math.atan2(G.px - x, G.pz - z) : l.id === 5 ? Math.PI : 0) * Math.min(1, dt * 4); p.obj.position.set(x, height(x, z), z); p.obj.rotation.y = p.ry; p.pose('idle', dt); } }
