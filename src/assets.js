// Carrega os GLB feitos no Blender, unifica materiais e gera miniaturas para a interface.
import { sheet, outline, packs } from './icons.js';
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { SkeletonUtils } from '../vendor/SkeletonUtils.js';
import { G } from './core.js';
import { leaf as seaL, blade as seaB } from './season.js';

const NAMES = ['porteira_simples', 'porteira_haras', 'porteira_colonial', 'porteira_ferro', 'cavalo', 'galo', 'pintinho', 'pedraC', 'pedraD', 'bananeira', 'frutos_banana', 'comidas3', 'cam_c', 'carro_s', 'cam_h', 'quartos_sobrado', 'quartos_mansao', 'casa', 'casa_velha', 'celeiro', 'galinheiro', 'poco', 'cerca', 'fazendeiro', 'ferramentas', 'trator', 'implementos', 'galinha', 'ovo', 'mangueira', 'ipe', 'eucalipto', 'arbusto', 'pedraA', 'pedraB', 'toco', 'mato', 'capim', 'flores', 'milho0', 'milho1', 'milho2', 'milho3', 'mercado', 'bomba', 'moinho', 'placa', 'marco', 'andaime', 'toras', 'fardo', 'copa_manga', 'copa_ipe', 'tronco', 'tronco_l', 'pedra_m', 'carroca', 'barris', 'fazendeiro_m', 'heroi', 'esposa', 'filho', 'galinheiro2', 'galinheiro3', 'interior_velha', 'interior_nova', 'comidas', 'girassol2', 'girassol3', 'rosa1', 'rosa2', 'rosa3', 'frutos_laranja', 'frutos_manga', 'frutos_goiaba', 'familia', 'berco', 'carro_a', 'carro_b', 'carro_c', 'carro_d', 'picape', 'caminhao', 'banca', 'sobrado', 'mansao', 'interior_sobrado', 'interior_mansao', 'comidas2', 'implementos2', 'aspersor', 'cenoura2', 'cenoura3', 'tomate2', 'tomate3', 'abobora2', 'abobora3', 'produtos', 'cercadinho', 'chiqueiro', 'aprisco', 'curral', 'estabulo', 'haras', 'cochos', 'silo_milho', 'silo_trigo', 'paiol', 'deposito', 'trigo2', 'trigo3', 'feijao2', 'feijao3', 'arroz2', 'arroz3', 'cafe2', 'cafe3', 'cana2', 'cana3', 'aveia2', 'aveia3', 'alfafa2', 'alfafa3', 'couve2', 'couve3', 'volumes', 'carrinho', 'plataforma', 'cam_c', 'carro_b', 'carro_s', 'cam_h', 'cam_p', 'cam_m', 'cam_g', 'mercado_cidade', 'agropecuaria', 'petcoisas', 'bicho_raposa', 'ponte', 'pier', 'pesca', 'alojamento', 'cidade', ...['vaca', 'cavalo', 'burro', 'porco', 'ovelha', 'cabra', 'pato', 'coelho', 'cachorro', 'gato'].map(k => 'bicho_' + k)];
// hospedagens que não servem .glb usam a versão glTF em JSON (blender/glb2json.py)
const EXT = document.querySelector('meta[name=models]')?.content || 'glb';
export const wind = { value: 0 }, windPower = { value: 1 };

function leafTexture() {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d');
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 88, l = 150 + i * 2.1 + Math.random() * 14, L = 30 + Math.random() * 9;
    x.save(); x.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); x.rotate(a + (Math.random() - .5) * 1.6);
    x.fillStyle = `rgb(${l * .55},${l * .55},${l * .55})`; const leaf = (k, dy) => { x.beginPath(); x.moveTo(-L * k, dy); x.quadraticCurveTo(-L * .2, -15 * k + dy, L * k, dy); x.quadraticCurveTo(-L * .2, 15 * k + dy, -L * k, dy); x.fill(); }; leaf(1.06, 2); x.fillStyle = `rgb(${l},${l},${l})`; leaf(1, 0);
    x.strokeStyle = `rgba(${l * .7},${l * .7},${l * .7},.9)`; x.lineWidth = 1.8; x.beginPath(); x.moveTo(-L * .95, 0); x.lineTo(L * .9, 0); x.stroke(); x.restore();
  }
  const d = x.getImageData(0, 0, s, s), p = d.data;
  for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 128) p[i] = p[i + 1] = p[i + 2] = 190;
  const t = new THREE.DataTexture(new Uint8Array(p.buffer), s, s, THREE.RGBAFormat);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// balanço do vento para folhas e capim (funciona com instâncias)
function sway(m, amp, key) {
  m.onBeforeCompile = s => {
    s.uniforms.uT = wind; s.uniforms.uW = windPower;
    s.vertexShader = 'uniform float uT,uW;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 wp = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
      #else
        vec2 wp = modelMatrix[3].xz;
      #endif
      float sw = sin(uT*1.7 + wp.x*.35 + wp.y*.27 + position.x*1.3) + .5*sin(uT*3.1 + wp.x*.8 + position.z*2.);
      transformed.xz += sw * uW * ${amp} * max(position.y, 0.);`);
  };
  m.customProgramCacheKey = () => key; return m;
}
// texturas pintadas por código; a cor continua vindo dos vértices, a textura dá veio, lasca e relevo
function detail(draw, ru, rv, bump) { const s = 512, c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); draw(x, s, Math.random); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(ru, rv); t.anisotropy = 8; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84, map: t, bumpMap: t, bumpScale: bump }); return m; }
const wrap = (s, px, f) => { for (const o of [0, -s, s]) f(px + o); };
const wood = () => detail((x, s, R) => { x.fillStyle = '#dcdcdc'; x.fillRect(0, 0, s, s); for (let i = 0; i < 150; i++) { const y = R() * s, g = 120 + R() * 135, a = 2 + R() * 7, f = 1 + (R() * 2 | 0), p = R() * 6; x.strokeStyle = `rgba(${g},${g},${g},.5)`; x.lineWidth = 1 + R() * 5; x.beginPath(); for (let k = 0; k <= s; k += 16) x.lineTo(k, y + Math.sin(k / s * 6.283 * f + p) * a); x.stroke(); } for (let i = 0; i < 9; i++) { const X = R() * s, y = R() * s; for (let r = 15; r > 2; r -= 3.4) wrap(s, X, q => { x.strokeStyle = 'rgba(85,85,85,.6)'; x.lineWidth = 1.6; x.beginPath(); x.ellipse(q, y, r * 1.9, r * .75, 0, 0, 7); x.stroke(); }); } for (let i = 0; i < 16; i++) { let X = R() * s, y = R() * s; x.strokeStyle = 'rgba(45,45,45,.75)'; x.lineWidth = 1 + R() * 2; x.beginPath(); x.moveTo(X, y); for (let k = 0; k < 6; k++) x.lineTo(X += 12 + R() * 20, y += (R() - .5) * 5); x.stroke(); } }, .8, 1.5, .012);
const stone = () => detail((x, s, R) => { x.fillStyle = '#d0d0d0'; x.fillRect(0, 0, s, s); for (let i = 0; i < 900; i++) { const g = 130 + R() * 125, r = 4 + R() * 26; x.fillStyle = `rgba(${g},${g},${g},.22)`; x.beginPath(); x.ellipse(R() * s, R() * s, r, r * (.4 + R() * .6), R() * 3, 0, 7); x.fill(); } for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(60,60,60,${R() * .5})`; x.fillRect(R() * s, R() * s, 1 + R() * 3, 1 + R() * 3); } }, .9, .9, .02);
const plaster = () => detail((x, s, R) => { x.fillStyle = '#ececec'; x.fillRect(0, 0, s, s); for (let i = 0; i < 500; i++) { const g = 195 + R() * 60, r = 12 + R() * 46; x.fillStyle = `rgba(${g},${g},${g},.16)`; x.beginPath(); x.ellipse(R() * s, R() * s, r, r * .4, R() * 3, 0, 7); x.fill(); } for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(120,110,95,${R() * .16})`; x.beginPath(); x.ellipse(R() * s, R() * s, 3 + R() * 9, 2 + R() * 5, R() * 3, 0, 7); x.fill(); } }, .5, .5, .006);
const tile = () => detail((x, s, R) => { x.fillStyle = '#d6d6d6'; x.fillRect(0, 0, s, s); for (let i = 0; i < 1100; i++) { const g = 110 + R() * 145; x.fillStyle = `rgba(${g},${g},${g},.24)`; x.beginPath(); x.ellipse(R() * s, R() * s, 3 + R() * 22, 2 + R() * 9, R() * 3, 0, 7); x.fill(); } }, 1.1, 1.1, .01);
const tex = leafTexture(), std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
export const MAT = {
  matte: std({ roughness: .86 }), metal: std({ roughness: .4, metalness: .25, envMapIntensity: .8 }), glass: std({ name: 'glass', roughness: .1, metalness: .2, envMapIntensity: 1 }),
  wood: wood(), stone: stone(), plaster: plaster(), tile: tile(),
  glow: std({ roughness: .5, emissive: '#ffb347', emissiveIntensity: 0 }),
  leaf: sway(std({ roughness: .95, map: tex, alphaTest: .45, side: THREE.DoubleSide }), .012, 'leaf'),
  blade: sway(std({ roughness: .9, side: THREE.DoubleSide }), .085, 'blade'),
};
// normais das folhas não devem inverter no verso: mantém a copa com volume
for (const k of ['leaf', 'blade']) { const f = MAT[k].onBeforeCompile; MAT[k].onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n diffuseColor.a = 1.;'); { s.uniforms.uSea = k === 'leaf' ? seaL : seaB; s.fragmentShader = 'uniform vec3 uSea;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= uSea;'); } }; }
export const leafDepth = sway(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .45 }), .012, 'leafd');

const lib = {}, thumbs = {}, PLAIN = { cabelo: '#5a3018', cilio: '#17110d', boca: '#a83a3a' };
/** troca a cor da camisa xadrez (tons vermelhos da textura) por outro matiz; guarda em cache */
/** troca a cor do cabelo de quem tem textura única: só pinta os triângulos altos do corpo, na cor de cabelo, e poupa pele, chapéu e fivelas */
const hairs = {}; export function hairMap(tex, geo, color, hue) {
  const id = tex.uuid + color + hue; if (hairs[id]) return hairs[id]; const im = tex.image, w = Math.min(1024, im.width), mk = () => { const c = document.createElement('canvas'); c.width = c.height = w; return [c, c.getContext('2d')]; }, [m, a] = mk(), [c, x] = mk(), P = geo.attributes.position, U = geo.attributes.uv, I = geo.index, y0 = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox), H = y0.max.y - y0.min.y; a.fillStyle = a.strokeStyle = '#fff'; a.lineWidth = 3;
  for (let i = 0; i < (I ? I.count : P.count); i += 3) { const v = [0, 1, 2].map(k => I ? I.getX(i + k) : i + k), y = Math.max(...v.map(k => (P.getY(k) - y0.min.y) / H)), sx = Math.max(...v.map(k => Math.abs(P.getX(k)))) / H; if (y < .5 || y > .9 || sx > .2) continue; a.beginPath(); v.forEach((k, j) => a[j ? 'lineTo' : 'moveTo'](U.getX(k) * w, U.getY(k) * w)); a.closePath(); a.fill(); a.stroke(); }
  x.drawImage(hue ? shirtMap(tex, hue, 0, w).image : im, 0, 0, w, w); const M = a.getImageData(0, 0, w, w).data, D = x.getImageData(0, 0, w, w), p = D.data, k = new THREE.Color(color), T = [k.r * 255, k.g * 255, k.b * 255];
  for (let i = 0; i < p.length; i += 4) { if (!M[i + 3]) continue; const r = p[i], g = p[i + 1], b = p[i + 2], d1 = r - g, d2 = g - b; if (d1 < 6 || d2 < 6) continue; const t = d2 / d1, s = Math.min(1, Math.max(0, (t - .68) / .16)) * (t > 2.1 ? 0 : 1); if (!s) continue; const l = (r * .3 + g * .59 + b * .11) / 150; for (let j = 0; j < 3; j++) p[i + j] += (Math.min(255, T[j] * l * 1.15) - p[i + j]) * s; }
  x.putImageData(D, 0, 0); const t = new THREE.CanvasTexture(c); t.encoding = tex.encoding; t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 4; return hairs[id] = t;
}
const shirts = {}; export function shirtMap(tex, hue = 0, pants = 0, size = 512) { const id = `${tex.uuid}_${hue}_${pants}_${size}`; if (shirts[id]) return shirts[id]; const im = tex.image, w = Math.min(size, im.width), c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d'); x.drawImage(im, 0, 0, w, w); const d = x.getImageData(0, 0, w, w), p = d.data, k = new THREE.Color(), q = { h: 0, s: 0, l: 0 }; for (let i = 0; i < p.length; i += 4) { const r = p[i], g = p[i + 1], b = p[i + 2]; if (pants && b > 30 && b > r * 1.35 && b > g * 1.06) { k.setRGB(r / 255, g / 255, b / 255).getHSL(q); k.setHSL(pants / 360, pants === 1 ? .08 : q.s * .75, q.l * (pants === 1 ? .55 : 1)); p[i] = k.r * 255; p[i + 1] = k.g * 255; p[i + 2] = k.b * 255; } if (hue && r > 40 && r > g * 2.1 && r > b * 1.7) { k.setRGB(r / 255, g / 255, b / 255).getHSL(q); k.setHSL(hue / 360, q.s * .8, q.l * (hue > 30 && hue < 190 ? .9 : 1.05)); p[i] = k.r * 255; p[i + 1] = k.g * 255; p[i + 2] = k.b * 255; } } x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.encoding = tex.encoding; t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 4; return shirts[id] = t; }
export async function loadAssets(progress) {
  const L = new GLTFLoader(); let n = 0;
  await Promise.all(NAMES.map(async k => {
    const g = await L.loadAsync(new URL(`../models/${k}.${EXT}`, import.meta.url).href);
    g.scene.traverse(o => {
      if (!o.isMesh) return; if (/^pintura/.test(o.material.name)) { const m = o.material; m.map.anisotropy = 8; m.envMapIntensity = 1.15; m.side = THREE.FrontSide; m.name = 'pintura'; o.castShadow = o.receiveShadow = true; return; } if (/^foto/.test(o.material.name)) { const t = o.material.map; t.anisotropy = 8; o.material = new THREE.MeshStandardMaterial({ map: t, roughness: .78, metalness: 0, skinning: !!o.isSkinnedMesh }); o.castShadow = o.receiveShadow = true; o.frustumCulled = !o.isSkinnedMesh; return; } const m = o.material.name.split('.')[0]; if (PLAIN[m]) { o.material = new THREE.MeshStandardMaterial({ color: PLAIN[m], roughness: .7, skinning: true }); o.material.color.convertSRGBToLinear(); o.material.name = m; o.castShadow = m === 'cabelo'; o.frustumCulled = false; return; } o.material = MAT[m] || MAT.matte; o.castShadow = m !== 'blade' && m !== 'glass'; o.receiveShadow = true;
      if (m === 'leaf') o.customDepthMaterial = leafDepth;
    });
    lib[k] = g.scene; progress(++n / NAMES.length);
  }));
  // árvores próximas: tronco texturizado com copa de folhas; as distantes seguem com o modelo leve
  for (const [k, c] of [['mangueira', 'copa_manga'], ['ipe', 'copa_ipe']]) { if (G.low) lib[k + '_f'] = lib[k]; else { const f = new THREE.Group(); f.add(lib.tronco_l.clone(true), lib[c].clone(true)); lib[k + '_f'] = f; } const g = new THREE.Group(); g.add(lib.tronco.clone(true), lib[c]); lib[k] = g; } lib.eucalipto_f = lib.eucalipto; lib.pedraA = lib.pedraB = lib.pedra_m;
  for (const f of ['laranja', 'manga', 'goiaba']) { const g = new THREE.Group(), a = new THREE.Group(); a.name = 's1_arvore'; const fr = lib['frutos_' + f]; fr.name = 'frutos'; fr.traverse(o => { if (o.isMesh) o.material = MAT.matte.clone(); }); a.add(lib.tronco_l.clone(true), lib.copa_manga.clone(true), fr); a.scale.setScalar(.62); g.add(a); lib['pe_' + f] = g; } { const g = new THREE.Group(), a = new THREE.Group(); a.name = 's1_arvore'; const fr = lib.frutos_banana; fr.name = 'frutos'; fr.traverse(o => { if (o.isMesh) o.material = MAT.matte.clone(); }); a.add(lib.bananeira.clone(true), fr); g.add(a); lib.pe_banana = g; }
  { const b = lib.barris.clone(true); b.position.set(3.05, .45, 3.05); b.scale.setScalar(.62); b.rotation.y = -.25; lib.casa_velha.children.find(c => c.name.startsWith('s5')).add(b); }
}
export const FOODS2 = ['suco', 'vitamina', 'salada_frutas', 'goiabada', 'doce_leite', 'pizza', 'prato_feito', 'salada', 'sopa', 'farinha', 'acucar', 'arroz', 'feijao', 'cenoura', 'tomate', 'abobora', 'trigo', 'sem_trigo', 'cafe_grao', 'cana', 'aveia', 'alfafa', 'couve', 'sem_aveia', 'sem_alfafa', 'sem_couve', 'sem_feijao', 'sem_arroz', 'sem_cafe', 'sem_cana', 'sem_cenoura', 'sem_tomate', 'sem_abobora', 'carne', 'frango', 'linguica', 'frango_assado', 'churrasco', 'bife', 'linguica_frita', 'ovo_cozido', 'coalhada', 'semente_torrada', 'galinhada', 'feijoada', 'hamburguer']; const FOODS3 = ['banana', 'banana_frita', 'bolo_banana']; export const foodModel = k => model(FOODS3.includes(k) ? 'comidas3' : FOODS2.includes(k) ? 'comidas2' : k === 'queijo' ? 'produtos' : 'comidas', k); const IMP2 = ['semeadeira', 'pulverizador', 'colheitadeira', 'reboque']; export const implModel = k => model(IMP2.includes(k) ? 'implementos2' : 'implementos', k);
export const skinned = k => SkeletonUtils.clone(lib[k]);
export const model = (k, node) => { const o = lib[k]; return (node ? o.getObjectByName(node) : o).clone(true); };
// materiais próprios para instâncias: evita recompilar shader ao alternar com malhas comuns
const inst = {}; const instMat = m => { if (inst[m.uuid]) return inst[m.uuid]; const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; const k = m.customProgramCacheKey(); c.customProgramCacheKey = () => k + '-i'; return inst[m.uuid] = c; };
/** InstancedMesh sempre com cor por instância (o r128 exige isso ao compartilhar material) */
export function instanced(geo, mat, n) { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); return m; }
/** malhas simples de um modelo (para instanciar) */
export const parts = k => { const r = []; lib[k].updateMatrixWorld(true); lib[k].traverse(o => { if (o.isMesh) r.push({ geo: o.geometry, mat: instMat(o.material), depth: o.customDepthMaterial, shadow: o.castShadow }); }); return r; };

/** malhas de um nó do modelo, prontas para instanciar */
export const piece = (k, node) => { const r = []; lib[k].getObjectByName(node).traverse(o => { if (o.isMesh) r.push({ geo: o.geometry, mat: instMat(o.material) }); }); return r; };
/* ferramenta para o ícone: cabeça maior e cabo curto e grosso, para dar para reconhecer num quadradinho */
const CHUNK = { machado: [.38, 1.75, 1.7, .72], picareta: [.5, 1.5, 1.9, .72], picareta_aco: [.5, 1.5, 1.9, .72], picareta_ouro: [.5, 1.5, 1.9, .72], enxada: [.76, 2.5, 1.9, .55], rastelo: [.78, 2.1, 1.9, .55], foice: [.72, 1.25, 1.9, .6], rocadeira: [1.02, 1.5, 1.7, .5] };
function chunky(k, o) { const C = CHUNK[k]; if (!C) return o; const [z0, hs, ht, hl] = C; o.traverse(m => { if (!m.isMesh) return; const g = m.geometry = m.geometry.clone(), p = g.attributes.position, q = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = z > z0, s = h ? hs : ht; q[i * 3] = x * s; q[i * 3 + 1] = y * s; q[i * 3 + 2] = h ? z0 * hl + (z - z0) * hs : z * hl; } g.setAttribute('position', new THREE.BufferAttribute(q, 3)); }); return o; }
export function makeThumbs(renderer) {
  const S = 160, sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .01, 200); sc.add(new THREE.HemisphereLight('#eaf4ff', '#a08a60', .85)); const d = new THREE.DirectionalLight('#fff3dd', 1.75); d.position.set(4, 7, 6); sc.add(d);
  const rt = renderer.getPixelRatio(), sz = renderer.getSize(new THREE.Vector2()); renderer.setPixelRatio(1); renderer.setSize(S, S, false); renderer.setClearColor(0, 0);
  const I = {}, WANT = new Set(['milho', 'girassol', 'rosa', 'cenoura', 'tomate', 'abobora', 'trigo', 'aveia', 'alfafa', 'couve', 'cafe_grao', 'cafe_pe', 'cana', 'galinha', 'vaca', 'cavalo', 'porco', 'coelho', 'ovelha', 'cachorro', 'gato']), v = new THREE.Vector3(), rt3 = new THREE.Vector3(), up3 = new THREE.Vector3();
  /* enquadra pela figura inteira: centraliza e aproxima até quase encostar na borda */
  const fit = o => { const at = cam.userData.at; for (let n = 0; n < 3; n++) { cam.updateMatrixWorld(true); o.updateMatrixWorld(true); let a = 9, b = 9, c = -9, d = -9; o.traverse(m => { if (!m.isMesh || !m.visible) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += p.count > 4000 ? 3 : 1) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).project(cam); a = Math.min(a, v.x); c = Math.max(c, v.x); b = Math.min(b, v.y); d = Math.max(d, v.y); } }); if (a > 8) return; const D = cam.position.distanceTo(at), t = Math.tan(cam.fov * Math.PI / 360) * D; rt3.setFromMatrixColumn(cam.matrixWorld, 0); up3.setFromMatrixColumn(cam.matrixWorld, 1); const q = rt3.multiplyScalar((a + c) / 2 * t).add(up3.multiplyScalar((b + d) / 2 * t)); at.add(q); cam.position.add(q); cam.position.sub(at).multiplyScalar(Math.max(c - a, d - b) / 1.86).add(at); } };
  const shot = (key, o, dir = [.6, .4, .85], tool, bust) => {
    sc.add(o); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), S3 = b.getSize(new THREE.Vector3()); let R = S3.length() / 2;
    cam.up.set(0, 1, 0); if (bust) { c.y += .56; R *= .3; } if (tool) cam.up.set(0, .72, .7); cam.position.set(...dir).normalize().multiplyScalar(R * 3.7).add(c); cam.lookAt(c); (cam.userData.at ||= new THREE.Vector3()).copy(c); if (!bust) fit(o); renderer.clear(); renderer.render(sc, cam); const cv = sheet(); cv.getContext('2d').drawImage(renderer.domElement, 0, 0); if (WANT.has(key)) I[key] = cv; thumbs[key] = (bust ? cv : outline(cv, tool ? 3.4 : 2.6)).toDataURL('image/png'); sc.remove(o);
  };
  for (const k of ['casa_velha', 'carroca', 'galinheiro2', 'galinheiro3', 'casa', 'celeiro', 'galinheiro', 'poco', 'cerca', 'trator', 'galinha', 'ovo', 'toras', 'pedraA']) shot(k, model(k));
  for (const k of ['foice', 'machado', 'picareta', 'picareta_aco', 'picareta_ouro', 'enxada', 'sementes', 'regador', 'rocadeira', 'motosserra', 'rastelo', 'kit']) shot(k, chunky(k, model('ferramentas', k)), ...(k === 'regador' || k === 'sementes' || k === 'kit' ? [[.9, .35, .4]] : [k === 'foice' ? [.3, 1, 0] : k === 'rastelo' ? [.55, -.7, .4] : k === 'enxada' ? [.8, .75, .25] : k === 'rocadeira' ? [.75, .75, .1] : k === 'machado' || k.startsWith('pic') ? [1, .12, .22] : [1, .35, -.1], true]));
  for (const k of [...FOODS2, ...FOODS3]) shot(k, foodModel(k), [.35, .55, .9]); for (const k of ['sobrado', 'mansao', 'aspersor', 'banca']) shot(k, model(k)); for (const k of ['triturador', 'arado', 'niveladora', 'carregadeira', ...IMP2]) shot(k, implModel(k), k === 'carregadeira' ? undefined : [.6, .5, -.8]); { const t = model('trator'); tintTractor(t, 205); shot('trator_novo', t); } { const t = model('trator'); tintTractor(t, 48); shot('trator_eq', t); }
  for (const k of ['pe_laranja', 'pe_manga', 'pe_goiaba', 'pe_banana']) shot(k, model(k)); for (const k of ['milho_cozido', 'omelete', 'pamonha', 'bolo', 'cafe', 'po_cafe', 'pao', 'laranja', 'manga', 'goiaba', 'girassol', 'rosa', 'sem_girassol', 'sem_rosa']) shot(k, model('comidas', k), [.35, .55, .9]); { const p = skinned('heroi'); shot('pessoa', p, [.35, .08, 1], false, true); }
  for (const k of ['cercadinho', 'chiqueiro', 'aprisco', 'curral', 'estabulo', 'haras', 'silo_milho', 'silo_trigo', 'paiol', 'deposito', 'alojamento']) shot(k, model(k)); for (const k of ['galo', 'pintinho']) shot(k, model(k)); G.gateThumbs?.((key, o) => shot(key, o, [.42, .2, .9])); G.horseThumbs?.((key, o) => shot(key, o, [.8, .22, .75])); for (const k of ['vaca', 'burro', 'porco', 'ovelha', 'cabra', 'pato', 'coelho', 'cachorro', 'gato']) { const o = model('bicho_' + k); o.traverse(n => { if (n.name.startsWith('sela')) n.visible = false; }); shot(k, o, [.7, .35, .9]); } for (const k of ['leite', 'leite_cabra', 'la', 'ovo_pato', 'adubo', 'queijo', 'alianca']) shot(k, model('produtos', k), [.35, .4, .9]); shot('berco', model('berco')); G.shotPerson = (key, o) => shot(key, o, [.3, .06, 1], false, true); G.peopleThumbs?.(); G.workerThumbs?.();
  for (const k of ['carrinho', 'plataforma', 'cam_c', 'carro_b', 'carro_s', 'cam_h', 'cam_p', 'cam_m', 'cam_g', 'mercado_cidade']) shot(k, model(k), k === 'carrinho' ? [.8, .55, .7] : undefined); for (const [k, c] of [['racao_aves', '#ffd23f'], ['racao_gado', '#5fb04a'], ['racao_cavalo', '#a8743f'], ['racao_suina', '#f09ab0'], ['racao_coelho', '#d9d2c4'], ['racao_ovinos', '#4fb0a0'], ['racao_cao', '#e2382a'], ['racao_gato', '#8d5cd0'], ['suplemento', '#59b9e6'], ['remedio', '#ffffff']]) { const o = model('volumes', 'saco'); o.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.set(c).convertSRGBToLinear(); } }); shot(k, o); } for (const k of ['casinha', 'casinha_gato', 'cama', 'tigelao']) shot(k, model('petcoisas', k)); for (const k of ['vara', 'tilapia', 'traira', 'dourado', 'peixe_frito']) shot(k, model('pesca', k), k === 'peixe_frito' ? [.35, .55, .9] : [1, .3, .15]); shot('raposa', model('bicho_raposa'), [.7, .35, .9]); for (const k of ['caixa_mad', 'caixa_pla', 'saco', 'palete']) { const o = model('volumes', k); if (k === 'saco') o.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.set('#d9bf8c').convertSRGBToLinear(); } }); shot(k === 'saco' ? 'saco_graos' : k, o); } shot('milho', model('produtos', 'espigas'), [.15, .3, 1]); shot('palha', model('fardo')); shot('cafe_pe', model('cafe3')); packs(I, (k, c) => { thumbs[k] = outline(c, 2.6).toDataURL('image/png'); });
  renderer.setPixelRatio(rt); renderer.setSize(sz.x, sz.y, false);
}
export const tintTractor = (o, hue) => o.traverse(m => { if (m.isMesh && m.material.map) { m.material = m.material.clone(); m.material.map = shirtMap(m.userData.m0 ||= m.material.map, hue); } });
export const addThumb = (k, f) => { thumbs[k] ||= f(); };
export const thumb = k => thumbs[k] || '';
