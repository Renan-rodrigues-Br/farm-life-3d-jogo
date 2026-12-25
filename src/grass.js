// Tapete de grama: tufos na GPU que acompanham a câmera e respeitam estrada, arado, obras e rio.
import * as THREE from 'three';
import { G, N, HALF, rng } from './core.js';
import { grass as uSea } from './season.js';
import { ground } from './terrain.js';
import { bare } from './vegetation.js';
import { wind, windPower } from './assets.js';
let U, mesh, lawnT, wait = 0; const lawn = new Uint8Array(N * N);
export function initGrass(scene) {
  const S = G.low ? 26 : 46, n = G.low ? 6500 : 26000, r = rng(77), P = [], Y = [], I = [];
  for (let b = 0; b < 5; b++) { const a = b * 1.257 + r() * .7, x = Math.cos(a), z = Math.sin(a), ox = x * .06 * r() + (r() - .5) * .12, oz = z * .06 * r() + (r() - .5) * .12, h = .7 + r() * .45, w = .024 + r() * .012, be = .16 + r() * .2, k = P.length / 3; for (const [t, ww] of [[0, 1], [.55, .8], [1, 0]]) for (const s of t === 1 ? [0] : [-1, 1]) { P.push(ox + x * be * t * t - z * w * ww * s, h * t, oz + z * be * t * t + x * w * ww * s); Y.push(t); } I.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4); }
  const g = new THREE.InstancedBufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('ht', new THREE.Float32BufferAttribute(Y, 1));
  const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) o.set([r() * S, r() * S, r(), r()], i * 4); g.setAttribute('off', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
  lawnT = new THREE.DataTexture(lawn, N, N, THREE.LuminanceFormat, THREE.UnsignedByteType); lawnT.magFilter = lawnT.minFilter = THREE.LinearFilter; refreshLawn();
  U = { C: { value: new THREE.Vector2() }, tH: { value: ground.tH }, tM: { value: ground.tM }, tL: { value: lawnT }, uT: wind, uW: windPower, uP: { value: new THREE.Vector3() }, uSea };
  const m = new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.vertexShader = `attribute vec4 off;attribute float ht;uniform vec2 C;uniform vec3 uP;uniform sampler2D tH,tM,tL;uniform float uT,uW;uniform vec3 uSea;varying vec3 vG;
      float h2(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      float hg(vec2 p){p=clamp(p+${HALF}.,0.,${N - .01});vec2 i=floor(p),f=p-i;
        #define T(a,b) texture2D(tH,(i+vec2(a,b)+.5)/${N + 1}.).r
        return mix(mix(T(0.,0.),T(1.,0.),f.x),mix(T(0.,1.),T(1.,1.),f.x),f.y);}\n` + s.vertexShader.replace('#include <begin_vertex>', `
      vec2 w=off.xy+floor((C-off.xy)/${S}.+.5)*${S}.;float d=length(w-C),R=${S / 2}.;vec2 mu=(w+${HALF}.)/${N}.;vec4 m=texture2D(tM,mu);float y=hg(w);
      float ok=(1.-smoothstep(.2,.42,m.r))*(1.-smoothstep(.22,.5,m.b+(off.z-.5)*.25))*(1.-.75*smoothstep(.25,.6,m.a))*(1.-smoothstep(.2,.5,m.g))*smoothstep(.45,.6,texture2D(tL,mu).r)*smoothstep(-.3,-.12,y);
      float big=n2(w*.045)*.6+n2(w*.17)*.4,k=ok*(1.-smoothstep(R*.72,R,d))*(.75+.6*off.w)*(.72+.6*n2(w*.5+7.));float a=off.z*6.283,c=cos(a),q=sin(a);
      vec3 b=position;vec3 transformed=vec3(b.x*c-b.z*q,b.y*.3,b.x*q+b.z*c);transformed.xz*=.6+.5*k;transformed*=step(.05,k);transformed.y*=k;
      float sw=sin(uT*1.6+w.x*.32+w.y*.24)+.5*sin(uT*2.9+w.x*.9);transformed.xz+=vec2(sw,sw*.6)*uW*.045*ht*ht*k;vec2 pd=w-uP.xz;float pl=length(pd);transformed.xz+=pd/max(pl,.05)*(1.-smoothstep(.25,.75,pl))*.22*ht;transformed.y*=1.-.45*(1.-smoothstep(.2,.6,pl));
      transformed+=vec3(w.x,y-.02,w.y);vec3 gr=vec3(.125,.265,.026)*mix(vec3(.78,.9,.7),vec3(1.32,1.12,.95),big)*uSea;vG=mix(gr*.42,gr*vec3(1.55,1.42,1.2),ht)*(.85+.3*off.w);`);
    s.fragmentShader = 'varying vec3 vG;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);');
  }; mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
}
export function refreshLawn() { for (let c = 0; c < lawn.length; c++) lawn[c] = bare[c] ? 0 : 255; lawnT.needsUpdate = true; bare.dirty = false; }
export function updateGrass(dt, x, z) { if (G.low && mesh.geometry.instanceCount > 9000) mesh.geometry.instanceCount = 9000; U.C.value.set(x, z); U.uP.value.set(G.px, G.py, G.pz); if (bare.dirty && (wait -= dt) < 0) { wait = .2; refreshLawn(); } }
