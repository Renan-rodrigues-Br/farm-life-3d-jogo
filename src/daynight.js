// DayNightSystem + WeatherSystem: céu, sol, sombras, neblina, nuvens e chuva.
import * as THREE from 'three';
import { G, clamp, lerp, smooth, damp, emit } from './core.js';
import { nextWeather, updateSeason } from './season.js';
import { MAT, shopLight, wind, windPower } from './assets.js';
const C = s => new THREE.Color(s).convertSRGBToLinear(); let sun, hemi, sky, U, scene, sw = 0; const dir = new THREE.Vector3(), a = new THREE.Color(), b = new THREE.Color();
export const DAY = 1080; // base do relógio: uns 11 min de claro e 3 de noite (à noite corre em dobro)
const KEY = [ // hora, topo, horizonte, luz, intensidade, ambiente
  [0, '#0a1330', '#2a3c69', '#9db4ee', 1.05, .95], [4.7, '#14204a', '#39406b', '#9db4ee', 1.05, .95], [6, '#4a78b8', '#ffb98a', '#ffb070', 1.5, .62], [7.2, '#2f7fd2', '#d9e6ea', '#ffe6bd', 2.4, .8], [9, '#2a80d8', '#c9e4f4', '#fff0d4', 2.7, .85], [13, '#2f86d8', '#c4e2f3', '#fff8ea', 3, .92], [16.8, '#3d8ad0', '#f1dfc0', '#ffe2ae', 2.7, .84], [18.4, '#3d5fa6', '#ff9d63', '#ff9450', 1.7, .62], [19.6, '#16224f', '#3b4b7c', '#9db4ee', .95, .95], [24, '#0a1330', '#2a3c69', '#9db4ee', 1.05, .95]].map(k => [k[0], C(k[1]), C(k[2]), C(k[3]), k[4], k[5]]);
export const W = { kind: 'sol', next: 170, rain: 0, cloud: .3, fog: 0, t: { rain: 0, cloud: .3, fog: 0 } }; G.weather = W;
const KIND = { sol: { rain: 0, cloud: .28, fog: 0 }, nublado: { rain: 0, cloud: .72, fog: .1 }, chuva: { rain: 1, cloud: .95, fog: .3 }, neblina: { rain: 0, cloud: .5, fog: 1 } }; export const setWeather = k => { W.kind = k; W.t = KIND[k]; emit('weather', k); };
export function initSky(sc) {
  scene = sc; hemi = new THREE.HemisphereLight('#fff', '#fff', 1); sc.add(hemi); sun = new THREE.DirectionalLight('#fff', 2); sun.castShadow = true; const q = G.low ? 1024 : 2048; sun.shadow.mapSize.set(q, q); const s = sun.shadow.camera, r = G.low ? 30 : 42; s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = 190; sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; sc.add(sun, sun.target);
  sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunD: { value: dir }, sunC: { value: new THREE.Color() }, cloud: { value: .3 }, t: { value: 0 }, night: { value: 0 }, haze: { value: 0 } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 top,hor,sunD,sunC;uniform float cloud,t,night,haze;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float f(vec2 p){return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+7.)*.14+n(p*8.7)*.09;}
    void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(y,.55));float s=max(dot(v,sunD),0.);c+=sunC*(pow(s,900.)*7.+pow(s,14.)*.17+pow(s,70.)*.22)*(1.-cloud*.7);
    if(night>.1){vec2 g=v.xz/(abs(v.y)+.25)*70.;vec2 i=floor(g);float r=h(i);if(r>.985)c+=night*(1.-cloud)*smoothstep(.45,.0,length(fract(g)-.5))*(.5+.5*sin(t*2.+r*900.))*smoothstep(.02,.2,v.y);}
    if(v.y>.015){vec2 p=v.xz/(v.y+.12)*1.25+vec2(t*.006,t*.002);float q=f(p),e=mix(.68,.2,cloud),k=smoothstep(e,e+.26,q);float l=clamp((q-f(p+sunD.xz*.12))*3.+.72,0.,1.);vec3 cc=mix(hor*.62+top*.1,hor*.55+sunC*.34+.04,l)*mix(1.,.55,smoothstep(.8,1.,cloud));c=mix(c,cc,k*smoothstep(.015,.2,v.y)*.94);}
    c=mix(c,hor,haze*(1.-y*.6));gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
    }` })); sky.frustumCulled = false; sky.renderOrder = -10; sc.add(sky); sc.fog = new THREE.FogExp2('#fff', .003);
}
export function updateSky(dt, cam, adv = true) {
  updateSeason(dt); if (adv) { const n = G.hour > 20 || G.hour < 4.8 ? 2 : 1; G.hour += dt * 24 / DAY * n; if (G.hour >= 24) { G.hour -= 24; G.day++; emit('midnight'); } if ((W.next -= dt) < 0) { const [k, n] = nextWeather(W.kind); setWeather(k); W.next = n; } }
  for (const k of ['rain', 'cloud', 'fog']) W[k] = damp(W[k], W.t[k], .35, dt); G.wetness.value = damp(G.wetness.value, W.rain, W.rain > .5 ? .25 : .06, dt);
  const h = G.hour; let i = 0; while (KEY[i + 1][0] < h) i++; const A = KEY[i], B = KEY[i + 1], f = (h - A[0]) / (B[0] - A[0]); const dim = 1 - W.cloud * .45 - W.rain * .12; U.top.value.lerpColors(A[1], B[1], f); U.hor.value.lerpColors(A[2], B[2], f); const grey = (U.hor.value.r + U.hor.value.g + U.hor.value.b) / 3, gk = clamp(W.cloud * 1.3 - .55, 0, .85); a.setRGB(grey * .92, grey * .97, grey * 1.02); U.hor.value.lerp(a, gk); b.copy(a).multiplyScalar(.72); U.top.value.lerp(b, gk);
  const day = h > 5.2 && h < 19.1, an = day ? (h - 5.2) / 13.9 * Math.PI : (((h + 24 - 19.1) % 24) / 10.1) * Math.PI; dir.set(Math.cos(an) * .95, Math.max(.16, Math.sin(an)), .42).normalize(); const edge = day ? smooth(0, .3, Math.sin(an)) : smooth(0, .25, Math.sin(an)); sun.color.lerpColors(A[3], B[3], f); sun.intensity = .8 * lerp(A[4], B[4], f) * dim * (.25 + .75 * edge); hemi.intensity = .74 * lerp(A[5], B[5], f) * (1 - W.rain * .1); hemi.color.copy(U.hor.value).lerp(U.top.value, .35).lerp(a.set('#fff'), .25); hemi.groundColor.set('#7d7348'); 
  U.sunC.value.copy(sun.color).multiplyScalar(day ? 1 : .35); U.cloud.value = W.cloud; U.t.value = G.time; const night = 1 - smooth(5, 6.4, h) + smooth(18.8, 20, h); U.night.value = clamp(night, 0, 1); G.night = U.night.value; U.haze.value = clamp(W.fog * .8, 0, 1); MAT.pane.emissiveIntensity = (shopLight.value = .3 + .62 * G.night, G.night * .95); MAT.glow.emissiveIntensity = clamp(smooth(17.6, 19, h) + 1 - smooth(5, 6.5, h), 0, 1) * 1.5;
  const R = 90, st = sun.shadow.camera.right * 2 / sun.shadow.mapSize.x * 6; const tx = Math.round(G.fx / st) * st, tz = Math.round(G.fz / st) * st; sun.target.position.set(tx, 0, tz); sun.position.set(tx + dir.x * R, dir.y * R, tz + dir.z * R); sun.castShadow = true;
  scene.fog.color.copy(U.hor.value); scene.fog.density = .0034 + W.fog * .014 + W.rain * .003; sky.position.copy(cam); wind.value = G.time; windPower.value = damp(windPower.value, .8 + W.rain * 1.6 + W.cloud * .4, 1, dt);
  const w = G.waterU; w.t.value = G.time; w.sun.value.copy(dir); w.sky.value.copy(U.hor.value).lerp(U.top.value, .4); w.fogC.value.copy(U.hor.value); w.light.value = clamp(sun.intensity / 2.6, .12, 1); w.fogD.value = scene.fog.density; G.fxU.L.value = clamp(.25 + sun.intensity / 3, .3, 1);
}
