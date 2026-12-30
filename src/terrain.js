// TerrainSystem: relevo, solo pintável (arado, molhado, estrada, pneus), rio e montanhas.
import * as THREE from 'three';
import { G, HALF, N, clamp, lerp, smooth, noise, fbm, cell, LOTS, MARKET, CITY, BRIDGE, NORTH, lotAt, ownedAt } from './core.js';
import { grass as seaG } from './season.js';
import { setGround } from './physics.js';

const V = N + 1, M = N * 2; export const H = new Float32Array(V * V);
export const riverZ = x => -64 + 8 * Math.sin(x * .025); const riverW = x => 6 + 15 * Math.exp(-(((x - 45) / 26) ** 2));
const lotEdge = (x, z) => { let d = 99; for (const l of LOTS) d = Math.min(d, Math.max(l.x0 - x, x - l.x1, l.z0 - z, z - l.z1)); return d; };
export function baseHeight(x, z) {
  const e = Math.max(Math.abs(x), Math.abs(z)), ld = lotEdge(x, z);
  let h = .1 + fbm(x * .035 + 40, z * .035 + 12) * 1.3;
  h = lerp(.25 + (noise(x * .16 + 5, z * .16) - .5) * .62 + (noise(x * .05, z * .05 + 3) - .5) * .4, h, smooth(0, 7, ld));
  h += smooth(146, 195, e) * smooth(0, 22, ld) * 15 * (.35 + fbm(x * .02, z * .02)) + smooth(190, 390, e) * 75 * Math.pow(fbm(x * .008 + 3, z * .008), 1.3);
  h = lerp(h, .2, (1 - smooth(4.5, 9, Math.abs(z - 36.5))) * (1 - smooth(144, 172, Math.abs(x))));                                         // estrada
  h = lerp(h, .2, (1 - smooth(17, 25, Math.abs(x - 17))) * (1 - smooth(9, 14, Math.abs(z - 49))));  // pátio do mercado
  h = lerp(h, .2, (1 - smooth(0, 4, CITY.x0 - x)) * (1 - smooth(0, 60, x - CITY.x1)) * (1 - smooth(0, 7, CITY.z0 - z)) * (1 - smooth(0, z > 34 ? 14 : 6, z - CITY.z1)));  // pátio da cidade
  for (const l of LOTS) if (l.id === 5) { if (z > 36 && z < 72) h = lerp(h, .2, (1 - smooth(3, 6, Math.abs(x - l.gateX))) * (1 - smooth(68, 72, z))); } else if (l.far) h = lerp(h, .2, (1 - smooth(2.5, 5, Math.abs(z - NORTH))) * (1 - smooth(2, 8, Math.max(-82 - x, x - 112)))); else if (l.south) { if (z > 36 && z < 54) h = lerp(h, .2, (1 - smooth(2.5, 5, Math.abs(x - l.gateX))) * (1 - smooth(46, 51, z))); } else if (z > 20 && z < 38) h = lerp(h, .2, (1 - smooth(2.5, 5, Math.abs(x - l.gateX))) * smooth(20, 25, z));
  const rd = Math.abs(z - riverZ(x)) - riverW(x); h = lerp(-2.2, h, smooth(-3.5, 5, rd));
  h = lerp(h, .12, (1 - smooth(2.3, 3.4, Math.abs(x - BRIDGE.x))) * (1 - smooth(0, 4, Math.max(BRIDGE.z0 - z, z - BRIDGE.z1))));
  for (const l of LOTS) if (l.lake) { const [a, b, r, s] = l.lake, k = Math.hypot((x - a) / r, (z - b) / s); if (k < 1.35) h = lerp(-2, h, smooth(.72, 1.12, k)); } return h;
}
export function height(x, z) {
  if (Math.abs(x) > HALF || Math.abs(z) > HALF) return baseHeight(x, z);
  const u = clamp(x + HALF, 0, N - .001), v = clamp(z + HALF, 0, N - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = i + j * V;
  return lerp(lerp(H[k], H[k + 1], a), lerp(H[k + V], H[k + V + 1], a), b);
}

// máscara: R arado, G molhado, B terra/estrada, A gasto (pneus, pisoteio)
const mask = new Uint8Array(M * M * 4); let maskT, maskDirty = true, maskWait = 0;
export function paint(x, z, r, ch, val, add) {
  const u = (x + HALF) * 2, v = (z + HALF) * 2, R = r * 2;
  for (let j = Math.max(0, Math.ceil(v - R - .5)); j <= Math.min(M - 1, v + R - .5); j++) for (let i = Math.max(0, Math.ceil(u - R - .5)); i <= Math.min(M - 1, u + R - .5); i++) {
    if ((i + .5 - u) ** 2 + (j + .5 - v) ** 2 > R * R) continue; const k = (i + j * M) * 4 + ch; mask[k] = add ? Math.min(val, mask[k] + add) : val;
  }
  maskDirty = true;
}
/** piso sob os pneus: 'terra' (arada), 'rua' (estrada e calçamento) ou 'grama' */
export const groundKind = (x, z) => { const i = Math.round((x + HALF) * 2 - .5), j = Math.round((z + HALF) * 2 - .5); if (i < 0 || j < 0 || i >= M || j >= M) return 'grama'; const k = (i + j * M) * 4; return mask[k + 2] > 120 ? 'rua' : mask[k] > 110 ? 'terra' : 'grama'; };
export function paintCell(c, ch, val) { const i = (c % N) * 2, j = Math.floor(c / N) * 2; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) mask[(i + a + (j + b) * M) * 4 + ch] = val; maskDirty = true; }
/* chão nivelado: fica como terra lisa e clara até arar, construir ou o mato voltar */
export const graded = new Uint8Array(N * N); export function setGraded(c, on) { if (c < 0 || graded[c] === on) return; graded[c] = on; paintCell(c, 1, on ? 255 : 0); }
export const saveGraded = () => { const a = []; for (let c = 0; c < graded.length; c++) if (graded[c]) a.push(c); return a; };
/** desnível em volta de um ponto, em metros */
export const bump = (x, z, r = 1) => { let a = 1e9, b = -1e9; for (const [i, j] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) { const h = height(x + i, z + j); a = Math.min(a, h); b = Math.max(b, h); } return b - a; };
export const maskAt = (x, z, ch) => { const i = clamp((x + HALF) * 2 | 0, 0, M - 1), j = clamp((z + HALF) * 2 | 0, 0, M - 1); return mask[(i + j * M) * 4 + ch]; };

function tex(draw, s = 512) { const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d'), s); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.encoding = THREE.sRGBEncoding; return t; }
const R = Math.random;
const grassTex = () => tex((x, s) => {
  x.fillStyle = '#5f9430'; x.fillRect(0, 0, s, s);
  for (let i = 0; i < 15000; i++) { const px = R() * s, py = R() * s, a = R() * 6.28, l = 5 + R() * 11, g = R(); x.strokeStyle = `rgba(${52 + g * 88},${104 + g * 84},${26 + g * 40},.5)`; x.lineWidth = 1 + R() * 1.6; for (const ox of [0, px > s - 16 ? -s : 0]) for (const oy of [0, py > s - 16 ? -s : 0]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l); x.stroke(); } }
});
const dirtTex = () => tex((x, s) => {
  x.fillStyle = '#a8693f'; x.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const g = R(); x.fillStyle = `rgba(${118 + g * 88},${70 + g * 72},${42 + g * 54},.35)`; x.beginPath(); x.ellipse(R() * s, R() * s, 1 + R() * 5, 1 + R() * 3, R() * 3, 0, 7); x.fill(); }
  for (let i = 0; i < 260; i++) { const g = 150 + R() * 60, px = R() * s, py = R() * s, r = 1.5 + R() * 3; x.fillStyle = 'rgba(60,35,20,.45)'; x.beginPath(); x.arc(px + 1, py + 1.5, r, 0, 7); x.fill(); x.fillStyle = `rgb(${g},${g * .9},${g * .76})`; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); }
});
export const ground = {}; let mat, tH; const chunks = [], CH = 30, C = N / CH;
function material() {
  maskT = new THREE.DataTexture(mask, M, M, THREE.RGBAFormat); maskT.magFilter = maskT.minFilter = THREE.LinearFilter; maskT.needsUpdate = true; ground.tM = maskT; tH = ground.tH = new THREE.DataTexture(H, V, V, THREE.RedFormat, THREE.FloatType); tH.needsUpdate = true;
  mat = new THREE.MeshStandardMaterial({ roughness: .97 });
  const g = grassTex(), d = dirtTex();
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uSea: seaG, tG: { value: g }, tD: { value: d }, tM: { value: maskT }, uRain: G.wetness });
    s.vertexShader = 'varying vec3 vW;varying float vNy;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=(modelMatrix*vec4(position,1.)).xyz; vNy=normal.y;');
    s.fragmentShader = `varying vec3 vW;varying float vNy;uniform sampler2D tG,tD,tM;uniform float uRain;uniform vec3 uSea;
      float h2(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      vec3 lin(vec3 c){return pow(c,vec3(2.2));} float wetG=0.;\n` + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 p=vW.xz; vec4 m=texture2D(tM,(p+${HALF}.)/${N}.); if(max(abs(p.x),abs(p.y))>${HALF - .5}) m=vec4(0.);
      float big=n2(p*.045)*.6+n2(p*.17)*.4, det=n2(p*2.3);
      vec3 gr=lin(texture2D(tG,p*.23).rgb)*.6+lin(texture2D(tG,p.yx*.061).rgb)*.5;
      gr*=mix(vec3(.72,.86,.55),vec3(1.28,1.13,.8),big)*uSea;
      vec3 di=lin(texture2D(tD,p*.21).rgb)*(.75+.5*big);
      vec3 rock=vec3(.27,.25,.22)*(.7+.6*n2(p*.4));
      float hi=smoothstep(26.,60.,vW.y+n2(p*.05)*12.); vec3 col=mix(gr,mix(gr*vec3(.7,.85,.8),rock,.55),hi);
      col=mix(col,rock,smoothstep(.86,.7,vNy)*smoothstep(${HALF - 8}.,${HALF - 40}.,max(abs(p.x),abs(p.y)))+smoothstep(.8,.55,vNy)*.5*smoothstep(${HALF + 6}.,${HALF + 30}.,max(abs(p.x),abs(p.y))));
      float shore=smoothstep(-.2,-.5,vW.y+det*.12); col=mix(col,vec3(.52,.42,.26)*(.8+.3*det),shore);
      float wear=smoothstep(.25,.75,m.a+(det-.5)*.35)*.75; col=mix(col,di*.92,wear);
      float road=smoothstep(.35,.62,m.b+(det-.5)*.4); col=mix(col,di*vec3(1.,1.03,1.05),road);
      float till=smoothstep(.36,.6,m.r+(det-.5)*.14); float gd=smoothstep(.4,.6,m.g+(det-.5)*.12)*(1.-till); col=mix(col,mix(di,vec3(.46,.27,.115),.7)*(.93+.1*sin(p.y*18.)+.06*det),gd*.92); float fur=.5+.5*sin(p.x*12.566);
      vec3 so=di*vec3(.52,.44,.4)*(.55+.75*fur)*(.85+.3*det); col=mix(col,so,till);
      wetG=max(m.g*till,uRain*.55); col*=1.-.48*wetG; diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness-.42*wetG;');
  };
}
const vh = (i, j) => H[clamp(i, 0, N) + clamp(j, 0, N) * V];
function fillChunk(c) {
  const p = c.geometry.attributes.position, n = c.geometry.attributes.normal; let k = 0;
  for (let j = 0; j <= CH; j++) for (let i = 0; i <= CH; i++, k++) {
    const a = c.ci * CH + i, b = c.cj * CH + j; p.setXYZ(k, a - HALF, vh(a, b), b - HALF);
    const nx = vh(a - 1, b) - vh(a + 1, b), nz = vh(a, b - 1) - vh(a, b + 1), l = Math.hypot(nx, 2, nz); n.setXYZ(k, nx / l, 2 / l, nz / l);
  }
  p.needsUpdate = n.needsUpdate = true; c.geometry.computeBoundingSphere();
}
export function initTerrain(scene) {
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) H[i + j * V] = baseHeight(i - HALF, j - HALF);
  material();
  const idx = []; for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) { const a = i + j * (CH + 1), b = a + CH + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const g = new THREE.BufferGeometry(), n = (CH + 1) ** 2; g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const m = new THREE.Mesh(g, mat); m.ci = i; m.cj = j; m.receiveShadow = true; fillChunk(m); chunks.push(m); scene.add(m);
  }
  // relevo distante
  const S = 12, K = 78, P = [], I = []; const o = -S * K / 2;
  for (let j = 0; j <= K; j++) for (let i = 0; i <= K; i++) { const x = o + i * S, z = o + j * S, e = Math.max(Math.abs(x), Math.abs(z)); P.push(x, baseHeight(x, z) - (e < HALF + 1 ? 1 : 0), z); }
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const x = o + (i + .5) * S, z = o + (j + .5) * S; if (Math.max(Math.abs(x), Math.abs(z)) < HALF) continue; const a = i + j * (K + 1), b = a + K + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, mat));
  // estradas e pátio
  for (let x = -HALF; x <= HALF; x += 1) paint(x, 36.5 + Math.sin(x * .05) * .4, 3.3, 2, 255);
  for (let z = -82; z <= -27; z++) paint(0, z, 1.7, 2, 255); for (let x = -80; x <= 110; x++) paint(x, NORTH, 1.8, 2, 245); for (let z = 38; z <= 70; z++) paint(43, z, 1.8, 2, 245); for (const l of LOTS) if (l.far && l.id > 5) for (let z = -91; z <= -83; z++) paint(l.gateX, z, 1.7, 2, 245);
  for (const l of LOTS) if (!l.far) for (let z = l.south ? 37 : 22; z <= (l.south ? 49 : 36); z++) paint(l.gateX, z, 1.9, 2, 255);
  for (let x = 1; x <= 38; x++) for (let z = 40; z <= 52; z += 1) paint(x, z, 1.6, 2, 235);
  for (let x = CITY.x0 + 2; x <= CITY.x1; x++) for (let z = 13; z <= CITY.z1; z++) paint(x, z, 1.6, 2, 235); for (let z = 30; z <= 37; z++) for (let x = CITY.gate - 3; x <= CITY.gate + 3; x++) paint(x, z, 1.4, 2, 255);
  for (let x = CITY.x0; x <= CITY.x1; x++) for (let z = -46; z <= -9; z++) paint(x, z, 1.1, 2, 255); for (let z = -10; z <= 13; z++) for (let x = CITY.x0; x <= CITY.x0 + 3; x++) paint(x, z, 1, 2, 255);
  // água
  const wm = new THREE.ShaderMaterial({
    transparent: true, fog: false, uniforms: G.waterU = { t: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, sky: { value: new THREE.Color() }, fogC: { value: new THREE.Color() }, light: { value: 1 }, fogD: { value: .004 } },
    vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec3 w;uniform float t,light,fogD;uniform vec3 sun,sky,fogC;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float s(vec2 p){return n(p*.9+vec2(t*.6,t*.12))*.6+n(p*2.3-vec2(-t*.8,t*.2))*.4;}
      void main(){vec3 v=normalize(cameraPosition-w);float e=.12,a=s(w.xz);vec3 q=normalize(vec3((a-s(w.xz+vec2(e,0)))*1.3,1.,(a-s(w.xz+vec2(0,e)))*1.3));
      float f=.06+.94*pow(1.-max(dot(v,q),0.),4.);vec3 c=mix(vec3(.03,.2,.21)*light,sky,f);vec3 r=reflect(-v,q);c+=vec3(1.,.85,.6)*pow(max(dot(r,sun),0.),160.)*2.*light;
      c+=smoothstep(.76,.9,a)*.1*light;float d=length(cameraPosition-w);c=mix(c,fogC,1.-exp(-pow(d*fogD,2.)));gl_FragColor=vec4(c,.86);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }` });
  const wg = new THREE.PlaneGeometry(700, 74); wg.rotateX(-Math.PI / 2); const wa = new THREE.Mesh(wg, wm); wa.position.set(0, -.6, -64); scene.add(wa); for (const l of LOTS) if (l.lake) { const g = new THREE.CircleGeometry(1, 40); g.rotateX(-Math.PI / 2); g.scale(l.lake[2] * 1.16, 1, l.lake[3] * 1.16); const o = new THREE.Mesh(g, wm); o.position.set(l.lake[0], -.55, l.lake[1]); scene.add(o); }
  setGround(H);
}
/** nivela o solo numa faixa, aproximando cada vértice da média local; devolve quanto mudou */
let physDirty = false, physWait = 0, box = null; const touchBox = (x, z, r) => { box ||= [1e9, 1e9, -1e9, -1e9]; box = [Math.min(box[0], x - r), Math.min(box[1], z - r), Math.max(box[2], x + r), Math.max(box[3], z + r)]; };
export function level(x, z, r, k, target) {
  let s = 0, n = 0, ch = 0; const lo = Math.floor;
  const each = f => { for (let j = lo(z - r); j <= z + r + 1; j++) for (let i = lo(x - r); i <= x + r + 1; i++) if (Math.hypot(i - x, j - z) <= r && ownedAt(i, j, 1)) f(i + HALF + (j + HALF) * V); };
  if (target === undefined) { each(q => { s += H[q]; n++; }); if (!n) return 0; target = lerp(s / n, .25, .25); }
  each(q => { const d = (target - H[q]) * k; H[q] += d; ch += Math.abs(d); });
  if (ch > .001) { const a = lo((x - r - 2 + HALF) / CH), b = lo((x + r + 2 + HALF) / CH), c = lo((z - r - 2 + HALF) / CH), d = lo((z + r + 2 + HALF) / CH); for (const m of chunks) if (m.ci >= a && m.ci <= b && m.cj >= c && m.cj <= d) m.dirty = true; physDirty = true; touchBox(x, z, r + 2); }
  return ch;
}
/** aplaina um retângulo orientado (base de casa e celeiro), com borda suave */
export function flattenRect(x, z, ry, hw, hd, target, fe = 2) {
  const s = Math.sin(ry), c = Math.cos(ry), r = Math.hypot(hw, hd) + fe, lo = Math.floor;
  for (let j = lo(z - r); j <= z + r + 1; j++) for (let i = lo(x - r); i <= x + r + 1; i++) { if (Math.abs(i) > HALF || Math.abs(j) > HALF) continue; const dx = i - x, dz = j - z, d = Math.max(Math.abs(dx * c - dz * s) - hw, Math.abs(dx * s + dz * c) - hd, 0); if (d < fe) { const q = i + HALF + (j + HALF) * V; H[q] = lerp(H[q], target, 1 - smooth(0, fe, d)); } }
  const a = lo((x - r - 2 + HALF) / CH), b = lo((x + r + 2 + HALF) / CH), e = lo((z - r - 2 + HALF) / CH), f = lo((z + r + 2 + HALF) / CH); for (const m of chunks) if (m.ci >= a && m.ci <= b && m.cj >= e && m.cj <= f) m.dirty = true; physDirty = true; physWait = 0; touchBox(x, z, r + 2);
}
export function updateTerrain(dt) {
  if (maskDirty && (maskWait -= dt) <= 0) { maskT.needsUpdate = true; maskDirty = false; maskWait = .12; }
  if (physDirty && (physWait -= dt) <= 0) { for (const m of chunks) if (m.dirty) { fillChunk(m); m.dirty = false; } setGround(H); tH.needsUpdate = true; physDirty = false; physWait = .35; G.veg?.relift(box); box = null; }
}
export const saveTerrain = () => Float32Array.from(H);
const resetH = (x0, x1, z0, z1) => { for (let z = Math.max(-HALF, z0); z <= Math.min(HALF, z1); z++) for (let x = Math.max(-HALF, x0); x <= Math.min(HALF, x1); x++) if (!lotAt(x, z, -1)?.owned) H[x + HALF + (z + HALF) * V] = baseHeight(x, z); };
export function loadTerrain(h, lots = 9) { if (h.length !== H.length) { /* mapa antigo, menor: só o chão das suas terras vem junto, o resto nasce de novo */ const W = Math.sqrt(h.length), o = (W - 1) / 2; for (let z = -o; z <= o; z++) for (let x = -o; x <= o; x++) if (lotAt(x, z, -1)?.owned) H[x + HALF + (z + HALF) * V] = h[x + o + (z + o) * W]; chunks.forEach(fillChunk); setGround(H); tH.needsUpdate = true; return; } H.set(h); if (lots < 9) { resetH(-HALF, HALF, -HALF, -40); resetH(-42, 70, 41, HALF); } if (lots < 5) for (const l of LOTS) if (l.south) for (let z = 40; z <= l.z1 + 24; z++) for (let x = l.x0 - 24; x <= l.x1 + 24; x++) if (Math.abs(x) <= HALF && z <= HALF) H[x + HALF + (z + HALF) * V] = baseHeight(x, z); for (let z = CITY.z0 - 9; z <= CITY.z1 + 15; z++) for (let x = CITY.x0 - 3; x <= HALF; x++) H[x + HALF + (z + HALF) * V] = baseHeight(x, z); /* a cidade nasceu depois dos primeiros salvamentos */ chunks.forEach(fillChunk); setGround(H); tH.needsUpdate = true; }
export const mapColor = (x, z) => { const h = height(x, z); if (h < -.5) return [70, 150, 175]; if (maskAt(x, z, 2) > 120) return [205, 160, 110]; if (maskAt(x, z, 0) > 120) return [120, 76, 48]; if (maskAt(x, z, 1) > 120) return [226, 178, 112]; const s = clamp(h * 5, -5, 60); return [112 - s * .4, 150 - s * .5, 62]; };
