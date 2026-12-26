// Abertura: fim de tarde na sua fazenda, com o fazendeiro e os bichos na frente da casa. Nada daqui vai para o salvamento.
import { G, clamp, damp } from './core.js';
import { height } from './terrain.js'; import { model } from './assets.js'; import { list, bestHome, def } from './construction.js'; import { items, trimView } from './vegetation.js'; import { fam, PEOPLE } from './family.js'; import { pets } from './livestock.js'; import { W } from './daynight.js'; import { cam } from './camera.js';
let sc, cast = [], S = null, best = 0, mx = 0, my = 0, ox = 0, oy = 0, t = 0;
const FAIR = { x: 0, z: 0 }, wall = (x, z) => list.some(b => { const D = def(b), c = Math.cos(b.ry), s = Math.sin(b.ry), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < D.w / 2 + .6 && Math.abs(dx * s + dz * c) < D.d / 2 + .6; });
/** escolhe de que lado a câmera olha: o ângulo com menos árvore, pedra e obra na frente */
function angle(R) { let m = 1e9, a = .5; for (const da of [.42, .2, .65, -.1, .9, -.4, 1.2, -.75]) { const A = S.ry + da, s = Math.sin(A), c = Math.cos(A); let k = Math.abs(da - .42); for (let r = 1.6; r <= R + 1; r += .8) if (wall(S.x + s * r, S.z + c * r)) k += 4; for (const i of items) { if (!i.alive || i.fall) continue; const dx = i.x - S.x, dz = i.z - S.z, f = dx * s + dz * c, l = Math.abs(dx * c - dz * s); if (f > .5 && f < R + 1.5 && l < (i.type === 'tree' ? 2.6 : 1)) k += i.type === 'tree' ? 3 : .8; } if (k < m) { m = k; a = A; } } return a; }
export function initMenu(scene) {
  sc = scene; const h = bestHome() || list[0]; if (!h) return; const D = def(h), c = Math.cos(h.ry), s = Math.sin(h.ry), at = (x, z) => [h.x + x * c + z * s, h.z - x * s + z * c], fz = D.d / 2 + 1.5; const [x, z] = at(1.1, fz); S = { x, z, ry: h.ry }; best = angle(7.2);
  const F = [Math.sin(best), Math.cos(best)], put = (o, r, f, turn = 0) => { const px = S.x + F[1] * r + F[0] * f, pz = S.z - F[0] * r + F[1] * f; o.position.set(px, Math.max(height(px, pz), wall(px, pz) ? h.y + .1 : -9), pz); o.rotation.y = best + turn; sc.add(o); return o; };
  const me = G.makePerson({ model: 'heroi' }); put(me.obj, .15, 0, -.12); me.setTool('enxada'); cast.push({ o: me.obj, f: dt => me.pose('idle', dt, 0, 0, 'enxada') });
  const w = PEOPLE[fam.spouse]; if (w) { const p = G.makePerson(w.look); put(p.obj, -1.05, -.25, .3); cast.push({ o: p.obj, f: dt => p.pose('idle', dt) }); }
  const dg = pets.find(p => p.k === 'cachorro'), dog = model('bicho_cachorro'), P = {}; dog.traverse(n => { if (n.name) P[n.name.replace(/_.*/, '')] ||= n; }); put(dog, 1.25, .35, -.5); if (P.sela) P.sela.visible = false; cast.push({ o: dog, f: () => { if (P.rabo) P.rabo.rotation.z = Math.sin(t * 9) * .45; if (P.cabeca) P.cabeca.rotation.y = Math.sin(t * .6) * .3; } });
  for (const [r, f, a] of [[-2.3, 1.1, 1.2], [2.6, 1.5, -1.9], [-1.7, 2.1, 2.4]]) { const o = model('galinha'), q = {}; o.traverse(n => { q[n.name.split('_')[0]] ||= n; }); put(o, r, f, a); const o0 = r * 3; cast.push({ o, f: () => { const u = Math.sin(t * .7 + o0); if (q.cabeca) q.cabeca.rotation.x = u > .2 ? .75 + Math.sin(t * 11) * .25 : Math.sin(t * 2 + o0) * .08; } }); }
  // gramado baixo entre a câmera e os personagens
  S.trim = () => trimView((x, z) => { const dx = x - S.x, dz = z - S.z, f = dx * F[0] + dz * F[1], r = Math.abs(dx * F[1] - dz * F[0]); return f > -2.5 && f < 9 && r < 3.6 + Math.sin(x * 2.1 + z * 1.7) * .7; }); S.trim();
  addEventListener('pointermove', move);
}
const move = e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; };
/** luz de fim de tarde só para esta tela: devolve a hora de verdade depois de desenhar o céu */
export function menuLight(f) { const h = G.hour, k = { ...W.t }, r = W.rain; G.hour = 17.25; W.rain = 0; W.t = { rain: 0, cloud: .22, fog: 0 }; f(); G.hour = h; W.t = k; W.rain = r; }
export function updateMenu(dt) {
  if (!S) return; if (t < .4) S.trim(); t += dt; for (const c of cast) c.f(dt); ox = damp(ox, mx, 2, dt); oy = damp(oy, my, 2, dt);
  const tall = cam.aspect < .85, R = tall ? 5.4 : 6.6, a = best + Math.sin(t * .11) * .06 + ox * .1, s = Math.sin(a), c = Math.cos(a), sh = tall ? 0 : clamp(cam.aspect * .92, 1, 2.1), x = S.x + s * R, z = S.z + c * R, g = height(x, z);
  cam.position.set(x - c * sh * .35, Math.max(g + .9, S.y0 ??= height(S.x, S.z) + 1.55) + Math.sin(t * .23) * .05 - oy * .3, z + s * sh * .35); cam.lookAt(S.x - c * sh, height(S.x, S.z) + (tall ? 1.15 : 1.65), S.z + s * sh); return S;
}
export function endMenu() { removeEventListener('pointermove', move); for (const c of cast) sc.remove(c.o); cast = []; S = null; trimView(); }
export const menuSpot = () => S;
