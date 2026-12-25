// Marca de obra: contorno e X amarelos no chão, mais uma placa flutuante com a figura do que vai ali.
// Fica visível de longe até a obra acabar (nas mudas, até a árvore crescer). A última marcada também aparece na borda da tela.
import * as THREE from 'three';
import { G, on } from './core.js';
import { model, thumb } from './assets.js';
import { list, def } from './construction.js';
import { ITEMS } from './inventory.js';
const Y = '#ffc400', geo = new THREE.BoxGeometry(1, 1, 1), M = {}, mt = c => M[c] ||= new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: .8, emissive: new THREE.Color(c).convertSRGBToLinear(), emissiveIntensity: .35 });
const bx = (w, h, d, c, x = 0, y = 0, z = 0, r = 0) => { const m = new THREE.Mesh(geo, mt(c)); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.y = r; return m; };
const plates = {}; function plate(src, key) { if (plates[key]) return plates[key]; const c = document.createElement('canvas'); c.width = 160; c.height = 196; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; x.fillStyle = '#ffc62e'; x.strokeStyle = '#5b3b00'; x.lineWidth = 8; x.beginPath(); x.arc(80, 78, 70, .75 * Math.PI, 2.25 * Math.PI); x.lineTo(80, 190); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#fff6dc'; x.beginPath(); x.arc(80, 76, 54, 0, 7); x.fill(); const i = new Image(); i.onload = () => { x.drawImage(i, 30, 26, 100, 100); t.needsUpdate = true; }; i.src = src; return plates[key] = new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false }); }
export const markThumb = b => { const D = def(b); return thumb(D.orchard ? ITEMS[D.orchard].thumb : D.model || b.type); };
export let last = null; on('placed', () => { last = list[list.length - 1]; }); on('built', b => { if (b === last) last = null; }); on('unbuild', b => { if (b === last) last = null; });
export const clearLast = () => { last = null; };
function make(b) {
  const D = def(b), g = b._mk = new THREE.Group(), w = D.w - .1, d = D.d - .1, L = Math.min(Math.hypot(w, d) * .8, 11), a = Math.atan2(w, d); g.X = new THREE.Group(); g.B = new THREE.Group(); const k = D.orchard ? .26 : .42;
  g.X.add(bx(k, .07, L, Y, 0, .12, 0, a), bx(k, .07, L, Y, 0, .13, 0, -a)); g.B.add(bx(w, .09, .2, Y, 0, .12, d / 2), bx(w, .09, .2, Y, 0, .12, -d / 2), bx(.2, .09, d, Y, w / 2, .12, 0), bx(.2, .09, d, Y, -w / 2, .12, 0)); for (const x of [-1, 1]) for (const z of [-1, 1]) g.B.add(bx(.12, 1.1, .12, '#a8743f', x * w / 2, .5, z * d / 2), bx(.16, .2, .16, '#d8342a', x * w / 2, 1, z * d / 2));
  g.add(g.X, g.B); if (D.orchard) { g.S = model('pe_' + D.orchard); g.S.scale.setScalar(.2); const f = g.S.getObjectByName('frutos'); if (f) f.visible = false; g.add(g.S); } g.P = new THREE.Sprite(plate(markThumb(b), D.orchard || D.model || b.type)); g.P.renderOrder = 9; g.add(g.P); b.obj.add(g);
}
export function updateMarks() {
  if (last && (last.done || last.paid || last.stage > 0 || Math.hypot(last.x - G.px, last.z - G.pz) < Math.max(def(last).w, def(last).d) / 2 + 2)) last = null;
  for (const b of list) {
    const D = def(b), grow = D.orchard && b.done && (b.data.g || 0) < 1; if ((b.done && !grow) || b.type === 'cerca') { if (b._mk) { b._mk.parent?.remove(b._mk); b._mk = null; } continue; } if (!b._mk || b._mk.parent !== b.obj) make(b);
    const g = b._mk, e = Math.hypot(b.x - G.px, b.z - G.pz), q = G.near(b.obj.position) * (1 + Math.min(1.4, Math.max(0, e - 12) / 30)), big = D.orchard ? .8 : 1.15; g.X.visible = !b.done && b.stage === 0; g.B.visible = !b.done; if (g.S) g.S.visible = !b.done; const h = b.done ? 1.7 + 1.9 * (b.data.g || 0) : D.orchard ? 1.75 : 1.6 + Math.min(4.5, b.stage * 1.1);
    g.P.scale.set(big * q, big * 1.225 * q, 1); g.P.position.y = h + big * q * .6 + Math.sin(G.time * 3 + b.id) * .1; g.P.visible = !G.indoor && e < 110 && G.mode !== 'build';
  }
}
