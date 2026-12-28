// LunchSystem: na hora do almoço a equipe larga as ferramentas, senta em volta da mesa e come. A mesa só existe nesse horário.
import * as THREE from 'three';
import { G, angDiff } from './core.js'; import { height } from './terrain.js'; import { foodModel } from './assets.js'; import { prop } from './eating.js'; import { items } from './vegetation.js';
const T = {}, MENU = ['prato_feito', 'feijoada', 'galinhada']; let scene; export const initLunch = s => { scene = s; };
const lin = c => new THREE.Color(c).convertSRGBToLinear(), mat = c => new THREE.MeshStandardMaterial({ color: lin(c), roughness: .8 }), cyl = (r, h, c, y) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .94, h, 20), mat(c)); m.position.y = y; m.castShadow = m.receiveShadow = true; return m; };
/** lugar aberto mais perto da porta, sem obra, árvore, pedra nem ladeira */
function clear(x, z, R) { const y = height(x, z); for (let i = 0; i < 12; i++) for (const r of [R * .5, R]) { const a = i * .524, u = x + Math.sin(a) * r, v = z + Math.cos(a) * r; if (G.blockedAt(u, v) || Math.abs(height(u, v) - y) > .3) return false; } return !items.some(i => i.alive && !i.fall && Math.hypot(i.x - x, i.z - z) < R + .3) && !(G.trucks || []).some(t => Math.hypot(t.x - x, t.z - z) < R + 2.4); }
function table(key, x0, z0, W) {
  const n = W.length, R = Math.max(1.22, n * .92 / 6.283), id = W.map(w => w.id).join() + G.day; let t = T[key]; if (t && t.id === id) return t; if (t) scene.remove(t.o);
  let c = [x0, z0]; find: for (let r = 1.5; r < 11; r += 1) for (let i = 0; i < 12; i++) { const a = i * .5236, p = [x0 + Math.sin(a) * r, z0 + Math.cos(a) * r]; if (clear(...p, R + .7)) { c = p; break find; } }
  const o = new THREE.Group(), rt = R - .52, y = height(...c); o.position.set(c[0], y, c[1]); o.add(cyl(rt, .07, '#b67a42', .7), cyl(.13, .68, '#7d4f2a', .34), cyl(rt * .5, .07, '#7d4f2a', .04));
  const seats = W.map((w, i) => { const a = i / n * 6.283 + .4, s = Math.sin(a), k = Math.cos(a), sx = c[0] + s * R, sz = c[1] + k * R, st = cyl(.21, .47, '#9a6236', height(sx, sz) - y + .235); st.position.x = s * R; st.position.z = k * R; const f = foodModel(MENU[(G.day + i) % 3]); f.scale.setScalar(.52); f.position.set(s * (rt - .19), .735, k * (rt - .19)); f.rotation.y = a; o.add(st, f); return [sx, sz, a + Math.PI]; });
  const jug = foodModel('suco'); jug.scale.setScalar(.7); jug.position.y = .735; o.add(jug); o.traverse(m => { if (m.isMesh) m.castShadow = true; }); scene.add(o); return T[key] = { id, o, seats, W, R, c };
}
/** um passo do almoço: anda até o lugar, senta e come. go é o andar da equipe */
export function lunch(w, key, x, z, W, dt, go) {
  const t = table(key, x, z, W), s = t.seats[W.indexOf(w)]; t.used = G.time; w.st = 'Almoçando'; if (!s) return; const k = [t.c[0] - Math.sin(s[2]) * (t.R + .75), t.c[1] - Math.cos(s[2]) * (t.R + .75)];
  if (!w._eat) { w.st = 'Indo almoçar'; if (!go(w, ...k, dt, 2.6, .45)) return; w._eat = { t: Math.random() * 2, n: 0 }; }
  w._eat.t += dt; w.x += (s[0] - w.x) * Math.min(1, dt * 5); w.z += (s[1] - w.z) * Math.min(1, dt * 5); w._ry = (w._ry || 0) + angDiff(w._ry || 0, s[2]) * Math.min(1, dt * 7); w._wp = null;
}
/** pose de quem está sentado; devolve true se cuidou da pessoa */
export function lunchPose(w, dt) {
  const e = w._eat; if (!e) { if (w._fork) { w._fork = 0; w._p.hold(null); } return false; } if (!w._fork) { w._fork = 1; w._p.setTool(null); w._tn = null; w._p.hold(prop('prato_feito')); }
  const u = e.t / 2.1 % 1, sm = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, lift = sm((u - .2) / .25) * (1 - sm((u - .6) / .3)), b = w._p.held?.userData.bite; if (b) b.visible = u > .14 && u < .52; w._p.pose('eat', dt, 0, 0, null, { lift, chew: u > .5 || u < .15 ? Math.sin(e.t * 17) : 0, seat: 1, cup: false, up: 0 }); return true;
}
export function tidyLunch() { for (const k in T) if (G.time - T[k].used > .6) { scene.remove(T[k].o); delete T[k]; } }
