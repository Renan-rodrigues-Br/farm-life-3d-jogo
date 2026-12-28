// Caminho a pé em volta de construções, árvores, pedras e veículos (A* numa grade de 1 m).
import { G, clamp, angDiff, cell, cellX, cellZ, N, HALF } from './core.js';
import { blocked } from './farming.js';
import { items } from './vegetation.js';
export const SOLID = [];   // retângulos fixos fora dos terrenos: [x0, z0, x1, z1]
const rects = () => { const L = []; for (const t of G.trucks || []) if (!t.hide) L.push([t.x, t.z, t.ry, t.T.W / 2 + .45, (t.T.front - t.T.back) / 2 + .4, (t.T.front + t.T.back) / 2]); const V = G.tractor?.(); if (V) L.push([V.x, V.z, V.ry, 1.1, 1.9, 0]); return L; };
/** grade de obstáculos ao redor de dois pontos */
function grid(x0, z0, x1, z1, pad, skip) {
  const a = Math.max(0, Math.floor(Math.min(x0, x1) + HALF - pad)), b = Math.min(N - 1, Math.floor(Math.max(x0, x1) + HALF + pad)), c = Math.max(0, Math.floor(Math.min(z0, z1) + HALF - pad)), d = Math.min(N - 1, Math.floor(Math.max(z0, z1) + HALF + pad)), w = b - a + 1, h = d - c + 1, g = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (blocked[a + i + (c + j) * N]) g[i + j * w] = 1; const mark = (x, z) => { const i = Math.floor(x + HALF) - a, j = Math.floor(z + HALF) - c; if (i >= 0 && j >= 0 && i < w && j < h) g[i + j * w] = 1; };
  for (const i of items) if (i.alive && i.type !== 'bush') { mark(i.x, i.z); if (i.c > 1) { const r = .62 * i.s + .25; for (let v = -r; v <= r; v += .5) for (let u = -r; u <= r; u += .5) if (u * u + v * v < r * r) mark(i.x + u, i.z + v); } } for (const [u, v, r, t] of SOLID) for (let z = v + .5; z < t; z++) for (let x = u + .5; x < r; x++) mark(x, z);
  for (const [x, z, ry, hw, hd, o] of rects()) { const s = Math.sin(ry), k = Math.cos(ry); for (let v = -hd; v <= hd + .01; v += .5) for (let u = -hw; u <= hw + .01; u += .45) mark(x + u * k + (v + o) * s, z - u * s + (v + o) * k); }
  return { g, w, h, a, c };
}
export function route(x0, z0, x1, z1) {
  const { g, w, h, a, c } = grid(x0, z0, x1, z1, 12), I = (x, z) => clamp(Math.floor(x + HALF) - a, 0, w - 1) + clamp(Math.floor(z + HALF) - c, 0, h - 1) * w, S = I(x0, z0), E = I(x1, z1), cost = new Float32Array(w * h).fill(1e9), from = new Int32Array(w * h).fill(-1), H = [[0, S]]; cost[S] = 0; const ex = E % w, ez = E / w | 0;
  const push = (f, n) => { let i = H.push([f, n]) - 1; while (i) { const p = i - 1 >> 1; if (H[p][0] <= f) break; H[i] = H[p]; i = p; } H[i] = [f, n]; }, pop = () => { const r = H[0], l = H.pop(); if (H.length) { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= H.length) break; if (k + 1 < H.length && H[k + 1][0] < H[k][0]) k++; if (H[k][0] >= l[0]) break; H[i] = H[k]; i = k; } H[i] = l; } return r; };
  const free = i => !g[i] || i === E || i === S; let ok = false; while (H.length) { const [, n] = pop(); if (n === E) { ok = true; break; } const x = n % w, z = n / w | 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const u = x + i, v = z + j; if (u < 0 || v < 0 || u >= w || v >= h) continue; const m = u + v * w; if (!free(m) || (i && j && (!free(x + i + z * w) || !free(x + (z + j) * w)))) continue; let near = 0; if (u && g[m - 1] || u < w - 1 && g[m + 1] || v && g[m - w] || v < h - 1 && g[m + w]) near = .7; const q = cost[n] + (i && j ? 1.414 : 1) + near; if (q < cost[m]) { cost[m] = q; from[m] = n; push(q + Math.hypot(ex - u, ez - v), m); } } }
  if (!ok) return [[x1, z1]]; const P = []; for (let n = E; n !== S && n >= 0; n = from[n]) P.push([a + n % w - HALF + .5, c + (n / w | 0) - HALF + .5]); P.reverse(); P[Math.max(0, P.length - 1)] = [x1, z1];
  const clear = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.ceil(l / .4); for (let i = 1; i < k; i++) { const x = p[0] + (q[0] - p[0]) * i / k, z = p[1] + (q[1] - p[1]) * i / k, dx = (q[1] - p[1]) / l * .4, dz = -(q[0] - p[0]) / l * .4; if (!free(I(x + dx, z + dz)) || !free(I(x - dx, z - dz))) return false; } return true; };
  const out = []; let cur = [x0, z0], i = 0; while (i < P.length) { let j = Math.min(P.length - 1, i + 14); while (j > i && !clear(cur, P[j])) j--; out.push(P[j]); cur = P[j]; i = j + 1; } return out;
}
/** anda pelo caminho; quem encontra outra pessoa pela frente passa ao lado */
export function follow(o, path, dt, v, crowd = []) {
  if (!path?.length) return true; const [tx, tz] = path[0], dx = tx - o.x, dz = tz - o.z, l = Math.hypot(dx, dz), last = path.length === 1; if (l < (last ? .3 : .55)) { path.shift(); return !path.length; } let a = Math.atan2(dx, dz), k = 1;
  for (const c of crowd) { if (c === o) continue; const u = c.x - o.x, w = c.z - o.z, d = Math.hypot(u, w); if (d > 1.7 || d < .01) continue; const f = angDiff(a, Math.atan2(u, w)); if (Math.abs(f) < 1.1) { a -= Math.sign(f || .1) * (1.7 - d) * .7; if (d < .8) k = .45; } }
  const s = Math.min(v * k * dt, l), x = o.x + Math.sin(a) * s, z = o.z + Math.cos(a) * s; if (!blocked[cell(x, z)] || blocked[cell(o.x, o.z)]) { o.x = x; o.z = z; } else { o.x += dx / l * s; o.z += dz / l * s; } o._ry += angDiff(o._ry || 0, a) * Math.min(1, dt * 7); o._sp = v * k; return false;
}
/* ---- andar até um ponto com o caminho calculado: usado por funcionários, família e visitas ---- */
const shut = (x, z) => { const c = cell(x, z); return c < 0 || !!blocked[c]; };
/** ponto livre mais perto de (x, z), de preferência do lado de quem vem */
function freeNear(x, z, fx, fz) { let b = null, m = 1e9; for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) { const u = Math.floor(x) + i + .5, v = Math.floor(z) + j + .5; if (shut(u, v)) continue; const d = Math.hypot(u - x, v - z) + .12 * Math.hypot(u - fx, v - fz); if (d < m) { m = d; b = [u, v]; } } return b; }
export function planTo(x0, z0, x1, z1) {
  const P = []; let a = [x0, z0], b = [x1, z1], tail = null; if (shut(x0, z0)) { const q = freeNear(x0, z0, x1, z1); if (q) { if (Math.hypot(x1 - x0, z1 - z0) < Math.hypot(q[0] - x0, q[1] - z0)) return [[x1, z1]]; P.push(q); a = q; } } if (shut(x1, z1)) { const q = freeNear(x1, z1, a[0], a[1]); if (q) { b = q; tail = [x1, z1]; } }
  P.push(...route(a[0], a[1], b[0], b[1])); if (tail) P.push(tail); return P;
}
/** um passo até (x, z); devolve true quando chegou a menos de r. Refaz o caminho se o destino muda ou se empacar */
export function stepTo(o, x, z, dt, v, r = .35, crowd = []) {
  const l = Math.hypot(x - o.x, z - o.z); if (l < r) { o._wp = null; o._stuck = 0; return true; } const W = o._wp, now = G.time;
  if (!W || (Math.hypot(W.x - x, W.z - z) > Math.min(1.5, .4 + l * .15) && now - W.t > .45) || !W.p.length || W.jam > 1.4) { const jam = W?.jam > 1.4; o._wp = { x, z, t: now, p: jam && Math.random() < .35 ? [[o.x + (Math.random() - .5) * 3, o.z + (Math.random() - .5) * 3]] : planTo(o.x, o.z, x, z), jam: 0 }; }
  const P = o._wp, ox = o.x, oz = o.z; follow(o, P.p, dt, v, crowd); const mv = Math.hypot(o.x - ox, o.z - oz); if (mv < v * dt * .25) { P.jam += dt; o._stuck = (o._stuck || 0) + dt; } else if (o._stuck > 0) o._stuck = Math.max(0, o._stuck - dt); return false;
}
