// Partículas (um único lote), textos flutuantes e chuva.
import * as THREE from 'three';
import { G } from './core.js';
const CAP = 700, P = []; let geo, pos, col, siz, head = 0, rain, rp; const c = new THREE.Color(), R = Math.random;
export function initEffects(scene) {
  geo = new THREE.BufferGeometry(); pos = new Float32Array(CAP * 3); col = new Float32Array(CAP * 4); siz = new Float32Array(CAP);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('c', new THREE.BufferAttribute(col, 4)); geo.setAttribute('s', new THREE.BufferAttribute(siz, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: G.fxU = { L: { value: 1 }, H: { value: 600 } }, vertexShader: 'attribute vec4 c;attribute float s;varying vec4 v;uniform float H;void main(){v=c;vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=s*H/-q.z;}', fragmentShader: 'varying vec4 v;uniform float L;void main(){float d=length(gl_PointCoord-.5);float a=v.a>1.?step(d,.42):smoothstep(.5,.1,d)*v.a;if(a<.02)discard;gl_FragColor=vec4(v.rgb*L,min(a,1.));\n#include <encodings_fragment>\n}' });
  const o = new THREE.Points(geo, m); o.frustumCulled = false; scene.add(o); for (let i = 0; i < CAP; i++) P.push({ l: 0 });
  rp = new Float32Array(1000 * 6); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#c4dcea', transparent: true, opacity: .42 })); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  for (let i = 0; i < 1000; i++) { const x = (R() - .5) * 36, y = R() * 18, z = (R() - .5) * 36; rp.set([x, y, z, x + .06, y + .55, z], i * 6); }
}
function emitP(x, y, z, vx, vy, vz, l, s, color, a, grav, drag = 0, gr = 0) { const p = P[head]; Object.assign(p, { x, y, z, vx, vy, vz, l, m: l, s, a, g: grav, d: drag, gr }); c.set(color); p.r = c.r; p.gg = c.g; p.b = c.b; p.fy = y; head = (head + 1) % CAP; }
export const clippings = (x, y, z) => { for (let i = 0; i < 3; i++) emitP(x + (R() - .5), y + R() * .4, z + (R() - .5), (R() - .5) * 3, 1.5 + R() * 2.2, (R() - .5) * 3, .6 + R() * .3, .07 + R() * .06, R() < .7 ? '#8fb544' : '#d8c36a', 2, -9); };
export const debris = (x, y, z, color, n) => { for (let i = 0; i < n; i++) emitP(x + (R() - .5) * .7, y + R() * .5, z + (R() - .5) * .7, (R() - .5) * 5, 1.5 + R() * 3, (R() - .5) * 5, .5 + R() * .5, .06 + R() * .08, color, 2, -11); };
export const dust = (x, y, z, n, color = '#c9a57a') => { for (let i = 0; i < n; i++) emitP(x + (R() - .5) * .9, y, z + (R() - .5) * .9, (R() - .5) * 1.4, .4 + R() * .8, (R() - .5) * 1.4, .8 + R() * .7, .4 + R() * .5, color, .34, 0, 1.2, 1); };
export const sparks = (x, y, z, n) => { for (let i = 0; i < n; i++) emitP(x, y, z, (R() - .5) * 5, 1 + R() * 3, (R() - .5) * 5, .16 + R() * .14, .045, R() < .5 ? '#fff2b0' : '#ffb84a', 2, -6); };
export const splash = (x, y, z) => { for (let i = 0; i < 9; i++) emitP(x + (R() - .5) * 1.8, y + R() * .5, z + (R() - .5) * 1.8, 0, -.5, 0, .45, .05, '#9fdcf5', 2, -8); };
export const smoke = (x, y, z, k) => emitP(x, y, z, (R() - .5) * .3, 1.3 + R(), (R() - .5) * .3, .9, .14 + .1 * k, '#55585b', .3 * k + .1, 0, .5, 1);
export const confetti = (x, y, z) => { for (let i = 0; i < 90; i++) emitP(x + (R() - .5) * 5, y + R() * 2, z + (R() - .5) * 5, (R() - .5) * 7, 4 + R() * 6, (R() - .5) * 7, 1.6 + R(), .1 + R() * .08, ['#ffc62e', '#d0402b', '#2f9e8f', '#fff6e2', '#2f77b5'][i % 5], 2, -7, .8); };
export function updateEffects(dt, cam, rainK) {
  for (let i = 0; i < CAP; i++) {
    const p = P[i]; if (p.l <= 0) { siz[i] = 0; continue; } p.l -= dt; p.vy += p.g * dt; const k = 1 - p.d * dt; p.vx *= k; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const t = Math.max(0, p.l / p.m);
    pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; col[i * 4] = p.r; col[i * 4 + 1] = p.gg; col[i * 4 + 2] = p.b; col[i * 4 + 3] = p.a > 1 ? p.a : p.a * t; siz[i] = p.s * (p.gr ? 1 + (1 - t) * 1.5 : Math.min(1, t * 3));
  }
  for (const a of ['position', 'c', 's']) geo.attributes[a].needsUpdate = true;
  rain.visible = rainK > .05; if (rain.visible) { const n = Math.floor(1000 * rainK); rain.geometry.setDrawRange(0, n * 2); for (let i = 0; i < n; i++) { let y = rp[i * 6 + 1] - dt * 17; if (y < 0) y += 18; rp[i * 6 + 1] = y; rp[i * 6 + 4] = y + .55; } rain.geometry.attributes.position.needsUpdate = true; rain.position.set(cam.x, cam.y - 8, cam.z); }
}
