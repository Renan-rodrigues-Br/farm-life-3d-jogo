// Acabamento de imagem: oclusão de contato (SSAO), brilho suave, correção de cor e antisserrilhado.
// No modo leve só a correção de cor continua, dentro dos próprios materiais.
import * as THREE from 'three';
import { G } from './core.js';
const GRADE = `vec3 farmGrade(vec3 c){c*=1.0;c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);float l=dot(c,vec3(.25,.65,.1));c=mix(vec3(l),c,1.16);c+=(1.-l)*l*vec3(.035,.012,-.03);c=mix(c,c*c*(3.-2.*c),.22);return clamp(c,0.,1.);}`;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', GRADE + '\nvec3 CustomToneMapping( vec3 color ) { return farmGrade(color); }');
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
let R, quad, qs, qc, rt, ao, ldr, B = [], M = {}, W = 0, H = 0;
const mk = (fs, un) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + fs, uniforms: un, depthTest: false, depthWrite: false, toneMapped: false });
const target = (w, h, type, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
export function initPost(r) {
  R = r; qs = new THREE.Scene(); qc = new THREE.Camera(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad); const v = x => ({ value: x });
  M.ao = mk(`uniform sampler2D D;uniform vec2 px;uniform vec4 P;uniform float n,f;
    float z(vec2 c){float d=texture2D(D,c).x*2.-1.;return 2.*n*f/(f+n-d*(f-n));} vec3 pos(vec2 c){float d=z(c);return vec3((c*2.-1.)*P.xy*d,-d);}
    void main(){vec3 p=pos(u);float d=-p.z;if(d>70.){gl_FragColor=vec4(1.);return;}
      vec2 e=px;vec3 a=pos(u+vec2(e.x,0.))-p,b=p-pos(u-vec2(e.x,0.)),c=pos(u+vec2(0.,e.y))-p,g=p-pos(u-vec2(0.,e.y));vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(g.z)?c:g));
      vec2 q=floor(mod(gl_FragCoord.xy,4.));float r=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5)*6.283;float rad=.75,o=0.;vec2 sc=rad/(P.xy*d)*.5;sc=min(sc,vec2(.12));
      for(int i=0;i<12;i++){float t=(float(i)+.5)/12.;float w=r+float(i)*2.4;vec3 s=pos(u+vec2(cos(w),sin(w))*sc*t)-p;float l=length(s);o+=max(0.,dot(N,s/max(l,.001))-.12)*smoothstep(rad*1.6,rad*.3,l);}
      gl_FragColor=vec4(vec3(1.-clamp(o/12.*2.1,0.,1.)*(1.-smoothstep(35.,70.,d))),1.);}`, { D: v(null), px: v(new THREE.Vector2()), P: v(new THREE.Vector4()), n: v(.1), f: v(900) });
  M.bright = mk('uniform sampler2D T;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=-1;i<=1;i+=2)for(int j=-1;j<=1;j+=2)c+=min(texture2D(T,u+vec2(float(i),float(j))*px).rgb,vec3(6.));c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.85,1.9,l),1.);}', { T: v(null), px: v(new THREE.Vector2()) });
  M.blur = mk('uniform sampler2D T;uniform vec2 px;void main(){vec3 c=texture2D(T,u).rgb*.227;c+=(texture2D(T,u+px*1.385).rgb+texture2D(T,u-px*1.385).rgb)*.316;c+=(texture2D(T,u+px*3.23).rgb+texture2D(T,u-px*3.23).rgb)*.07;gl_FragColor=vec4(c,1.);}', { T: v(null), px: v(new THREE.Vector2()) });
  M.mix = mk(`uniform sampler2D T,A,B1,B2;uniform vec2 px;${GRADE}
    void main(){vec3 c=texture2D(T,u).rgb;float a=0.;for(int i=0;i<4;i++)for(int j=0;j<4;j++)a+=texture2D(A,u+(vec2(float(i),float(j))-1.5)*px).r;a/=16.;
      c*=mix(vec3(.30,.34,.46),vec3(1.),a);c+=texture2D(B1,u).rgb*.28+texture2D(B2,u).rgb*.34;c=farmGrade(c);vec2 q=u-.5;c*=1.-dot(q,q)*.38;gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.);}`, { T: v(null), A: v(null), B1: v(null), B2: v(null), px: v(new THREE.Vector2()) });
  M.fx = mk(`uniform sampler2D T;uniform vec2 px;float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
    void main(){vec3 m=texture2D(T,u).rgb;float a=L(texture2D(T,u+vec2(-1.,-1.)*px).rgb),b=L(texture2D(T,u+vec2(1.,-1.)*px).rgb),c=L(texture2D(T,u+vec2(-1.,1.)*px).rgb),d=L(texture2D(T,u+px).rgb),e=L(m);float lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d)));
      vec2 D=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float k=max((a+b+c+d)*.03,.0078);D=clamp(D/(min(abs(D.x),abs(D.y))+k),-8.,8.)*px;vec3 A=.5*(texture2D(T,u-D*.1667).rgb+texture2D(T,u+D*.1667).rgb),Bb=A*.5+.25*(texture2D(T,u-D*.5).rgb+texture2D(T,u+D*.5).rgb);float l=L(Bb);gl_FragColor=vec4(l<lo||l>hi?A:Bb,1.);}`, { T: v(null), px: v(new THREE.Vector2()) });
}
function size(w, h) {
  if (w === W && h === H) return; W = w; H = h; for (const t of [rt, ao, ldr, ...B]) t?.dispose(); const HF = THREE.HalfFloatType, U = THREE.UnsignedByteType;
  rt = target(w, h, HF, { depthBuffer: true }); rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); ao = target(w / 2, h / 2, U); ldr = target(w, h, U); B = [4, 4, 8, 8].map(k => target(w / k, h / k, HF));
}
function pass(m, to, set) { for (const k in set) { const x = m.uniforms[k]; if (x.value?.isVector2) x.value.set(...set[k]); else x.value = set[k]; } quad.material = m; R.setRenderTarget(to); R.render(qs, qc); }
const V2 = new THREE.Vector2();
export function renderFrame(scene, cam) {
  if (G.low) { R.toneMapping = THREE.CustomToneMapping; R.setRenderTarget(null); R.render(scene, cam); return; }
  R.getDrawingBufferSize(V2); size(V2.x, V2.y); R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(rt); R.render(scene, cam); G.info = { ...R.info.render }; const auto = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false;
  const t = Math.tan(cam.fov * Math.PI / 360); M.ao.uniforms.P.value.set(t * cam.aspect, t, 0, 0); M.ao.uniforms.n.value = cam.near; M.ao.uniforms.f.value = cam.far;
  pass(M.ao, ao, { D: rt.depthTexture, px: [2 / W, 2 / H] }); pass(M.bright, B[0], { T: rt.texture, px: [1 / W, 1 / H] });
  pass(M.blur, B[1], { T: B[0].texture, px: [4 / W, 0] }); pass(M.blur, B[0], { T: B[1].texture, px: [0, 4 / H] }); pass(M.blur, B[2], { T: B[0].texture, px: [8 / W, 0] }); pass(M.blur, B[3], { T: B[2].texture, px: [0, 8 / H] }); pass(M.blur, B[2], { T: B[3].texture, px: [14 / W, 0] }); pass(M.blur, B[3], { T: B[2].texture, px: [0, 14 / H] });
  pass(M.mix, ldr, { T: rt.texture, A: ao.texture, B1: B[0].texture, B2: B[3].texture, px: [2 / W, 2 / H] }); pass(M.fx, null, { T: ldr.texture, px: [1 / W, 1 / H] }); R.shadowMap.autoUpdate = auto;
}
