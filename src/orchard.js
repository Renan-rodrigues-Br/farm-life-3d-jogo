// OrchardSystem: árvores frutíferas crescem, dão fruto e voltam a carregar depois da colheita.
import { G, emit, clamp } from './core.js';
import { list, def } from './construction.js';
import { ITEMS, give } from './inventory.js';
import { sfx } from './audio.js';
import * as FX from './effects.js';
const GROW = 620, FRUIT = 300, YIELD = 9; let t = 0;
export const ready = b => b.done && b.data.g >= 1 && b.data.f >= 1;
export function simOrchard(dt) { for (const b of list) { if (!b.done || !def(b).orchard) continue; const d = b.data; d.g ??= .12; d.f ??= 0; const k = G.weather.rain > .3 ? 1.6 : 1; if (d.g < 1) d.g = Math.min(1, d.g + dt / GROW * k); else if (d.f < 1) { d.f = Math.min(1, d.f + dt / FRUIT * k); } } }
export function updateOrchard(dt) { simOrchard(dt); if ((t -= dt) > 0) return; t = .5; for (const b of list) if (def(b).orchard && b.done) { const s = .3 + .7 * (b.data.g || 0); b.model.scale.setScalar(s); b.fr ??= b.model.getObjectByName('frutos'); if (b.fr) { const f = b.data.f || 0; b.fr.visible = b.data.g >= 1 && f > .35; b.fr.traverse(o => { if (o.isMesh) o.material.color.set(f >= 1 ? '#ffffff' : '#9fd06a'); }); } } }
export function pickFruit(b) { if (!ready(b)) return 0; const k = def(b).orchard, n = give(k, YIELD, [b.x, b.z]); if (!n) return 0; b.data.f = 0; t = 0; sfx('leaf'); FX.debris(b.x, b.y + 2.2, b.z, '#6fa53a', 9); emit('fruit', n); return n; }
G.orchardAction = b => { const k = def(b).orchard, n = ITEMS[k].name.toLowerCase(); if (ready(b)) return { label: `Colher ${YIELD} ${n}s`, act: () => pickFruit(b) }; const d = b.data; return { label: d.g < 1 ? `Muda crescendo: ${Math.floor((d.g || 0) * 100)}%` : `Frutos amadurecendo: ${Math.floor((d.f || 0) * 100)}%`, info: true, far: 1 }; };
