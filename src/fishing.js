// FishingSystem: pescar no lago do seu terreno, com vara própria e um pequeno desafio de tempo. Só o jogador pesca.
import * as THREE from 'three';
import { G, emit, on, LOTS, clamp, inLake } from './core.js';
import { model } from './assets.js';
import { height } from './terrain.js';
import { give, ITEMS, room } from './inventory.js';
import { input } from './input.js';
import { player } from './player.js';
import { sfx } from './audio.js';
import * as FX from './effects.js';
export const FISH = { tilapia: { w: 62, hits: 2, v: 1.05, zone: .3 }, traira: { w: 30, hits: 3, v: 1.45, zone: .23 }, dourado: { w: 8, hits: 5, v: 1.9, zone: .16 } };
export const lake = { stock: 20, big: 0, total: 0 }; G.saveFish = () => ({ ...lake }); export const loadFishing = o => { if (o) Object.assign(lake, o); }; G.fishing = null;
let scene, bob, line, el; const F = () => G.fishing;
export function initFishing(s) { scene = s; bob = model('pesca', 'boia'); bob.visible = false; s.add(bob); line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .7 })); line.frustumCulled = false; line.visible = false; s.add(line); on('midnight', () => { lake.stock = Math.min(30, lake.stock + 9); }); el = document.querySelector('#fishing'); el.addEventListener('pointerdown', e => { e.preventDefault(); reel(); }); }
export function fishAction(x, z) {
  if (G.mount || G.load) return null; const l = inLake(x, z, 1.32); if (!l) return null; if (!l.owned) return { d: 2.4, info: true, label: `O lago é de ${l.owner.name}. Compre o terreno para pescar` }; if (!G.gear.vara) return { d: 2.2, info: true, label: 'Para pescar, compre uma vara na Agropecuária' }; if (G.wear.vara >= 1) return { d: 2.2, info: true, label: 'A vara quebrou. Conserte na Oficina' };
  return { d: 1.6, label: lake.stock > 0 ? 'Pescar' : 'Pescar (poucos peixes hoje)', act: () => cast(l) };
}
function cast(l) { const [a, b] = l.lake, an = Math.atan2(a - G.px, b - G.pz), d = 4.6; player.ry = an; player.person.setTool('vara'); G.fishing = { l, st: 'espera', t: 2.5 + Math.random() * (lake.stock > 4 ? 5 : 12), x: G.px + Math.sin(an) * d, z: G.pz + Math.cos(an) * d, hint: 'Espere a boia afundar' }; bob.visible = line.visible = true; sfx('swish'); }
const pickFish = () => { let r = Math.random() * 100; for (const k in FISH) if ((r -= FISH[k].w) < 0) return k; return 'tilapia'; };
function end(msg, kind) { G.fishing = null; bob.visible = line.visible = false; el.hidden = true; G.reTool(); if (msg) emit('toast', { t: msg, kind }); }
/** o botão de ação: puxa na hora da fisgada e acerta a faixa verde */
export function reel() {
  const f = F(); if (!f) return false; if (f.st === 'espera') { if (f.age < .4) return true; end('Você puxou cedo demais', ''); return true; }
  if (f.st === 'fisga') { f.st = 'briga'; f.k = pickFish(); f.hit = 0; f.miss = 0; f.p = 0; f.dir = 1; aim(f); f.hint = 'Toque quando o ponto estiver no verde'; sfx('splash'); return true; }
  const D = FISH[f.k]; if (Math.abs(f.p - f.c) < D.zone / 2 + .02) { f.hit++; sfx('stage', .6); FX.splash(f.x, -.5, f.z); if (f.hit >= D.hits) { const n = give(f.k, 1); lake.stock = Math.max(0, lake.stock - 1); lake.total += n; G.wear.vara = Math.min(1, (G.wear.vara || 0) + 1 / 70); if (f.k === 'dourado') lake.big++; G.prog.add({ tilapia: 8, traira: 14, dourado: 45 }[f.k]); emit('fish', f.k); sfx('fanfare'); end(`Você pescou: ${ITEMS[f.k].name.toLowerCase()}!`); if (G.wear.vara >= 1) emit('toast', { t: 'A vara de pescar quebrou. Conserte na Oficina.', kind: 'warn' }); emit('save'); } else aim(f); } else { sfx('error'); if (++f.miss >= 3) end('O peixe escapou', 'warn'); else aim(f); } return true;
}
const aim = f => { f.c = .15 + Math.random() * .7; };
export function updateFishing(dt) {
  const f = F(); if (!f) return; f.age = (f.age || 0) + dt; if (f.age > 1 && (Math.hypot(input.x, input.z) > .5 || G.mode !== 'play')) return end(); f.t -= dt; const dip = f.st === 'fisga' ? .16 + Math.sin(G.time * 22) * .05 : f.st === 'briga' ? .08 : 0; bob.position.set(f.x + (f.st === 'briga' ? Math.sin(G.time * 5) * .5 : 0), -.52 - dip + Math.sin(G.time * 2) * .02, f.z);
  if (f.st === 'espera' && f.t < 0) { f.st = 'fisga'; f.t = 1.5; f.hint = 'Fisgou! Puxe agora'; sfx('bell', .6); FX.splash(f.x, -.5, f.z); } else if (f.st === 'fisga' && f.t < 0) return end('O peixe levou a isca', 'warn');
  if (f.st === 'briga') { f.p += f.dir * FISH[f.k].v * dt; if (f.p > 1) { f.p = 1; f.dir = -1; } if (f.p < 0) { f.p = 0; f.dir = 1; } }
  const s = Math.sin(player.ry), c = Math.cos(player.ry), P = line.geometry.attributes.position; P.setXYZ(0, G.px + s * 2 - c * .2, G.py + 1.9, G.pz + c * 2 + s * .2); P.setXYZ(1, bob.position.x, bob.position.y + .1, bob.position.z); P.needsUpdate = true; el.hidden = false; const D = FISH[f.k]; const h = f.st === 'briga' ? `<b>${f.hit} de ${D.hits}</b><div class="fb"><i style="left:${(f.c - D.zone / 2) * 100}%;width:${D.zone * 100}%"></i><u style="left:${f.p * 100}%"></u></div>` : `<b>${f.st === 'fisga' ? 'Puxe agora!' : 'Esperando o peixe...'}</b>`; el.innerHTML = h; el.classList.toggle('hot', f.st === 'fisga');
}
