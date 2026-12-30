// PlayerSystem: movimento com Rapier, animação procedural do fazendeiro e uso de ferramentas.
import * as THREE from 'three';
import * as H from './horse.js';
import { G, EDGE, emit, clamp, damp, angDiff } from './core.js';
import { model, MAT, skinned, shirtMap, hairMap, trimHead } from './assets.js';
import { RAPIER, world, onStep } from './physics.js';
import { input } from './input.js';
import { dress } from './povo.js';
import { camYaw } from './camera.js';
import { height } from './terrain.js';
import { TOOLS } from './landcleaning.js';
import { sfx } from './audio.js';
import { updateEating } from './eating.js';

// Liga o esqueleto (Mixamo) às juntas calculadas: cada osso segue a rotação da junta, partindo da pose em T.
const BONES = { Hips: 'quadril', Spine: ['tronco', .34], Spine1: ['tronco', .67], Spine2: 'tronco', Neck: ['cabeca', .5], Head: 'cabeca', LeftShoulder: 'tronco', RightShoulder: 'tronco', LeftArm: 'bracoE', LeftForeArm: 'antebracoE', LeftHand: 'antebracoE', RightArm: 'bracoD', RightForeArm: 'antebracoD', RightHand: 'antebracoD', LeftUpLeg: 'coxaE', LeftLeg: 'canelaE', LeftFoot: ['canelaE', .55], RightUpLeg: 'coxaD', RightLeg: 'canelaD', RightFoot: ['canelaD', .55] };
const CHAIN = { quadril: [], tronco: ['quadril'], cabeca: ['quadril', 'tronco'] }; for (const s of 'ED') { CHAIN['braco' + s] = ['quadril', 'tronco']; CHAIN['antebraco' + s] = ['quadril', 'tronco', 'braco' + s]; CHAIN['coxa' + s] = ['quadril']; CHAIN['canela' + s] = ['quadril', 'coxa' + s]; }
function skeleton(obj, j, shirt) {
  let look = typeof shirt === 'object' ? shirt : null; const own = look?.model, dye = own && look.hair2 && look; if (look) shirt = null; if (own) look = null; /* personagens principais têm modelo próprio */ const povo = look?.povo && look; if (povo) look = null; const skin = povo ? dress(povo) : skinned(own || (look && !look.man ? 'familia' : 'fazendeiro_m')), B = [], I = new THREE.Quaternion(); skin.updateMatrixWorld(true); obj.add(skin); const wq = o => o.getWorldQuaternion(new THREE.Quaternion()), wp = o => o.getWorldPosition(new THREE.Vector3()), by = {}; skin.traverse(o => { if (o.isBone) by[o.name.replace(/^mixamorig:?_?/, '')] = o; if (shirt && o.isMesh) { o.material = o.material.clone(); o.material.color.set(shirt); } });
  if (look) { skin.traverse(o => { if (!o.isMesh) return; if (/^(cabelo|chapeu)/.test(o.name)) o.visible = o.name === look.hair; if (look.boy && o.name === 'cilios') o.visible = false; o.material = o.material.clone(); if (o.material.name === 'cabelo') o.material.color.set(look.tint).convertSRGBToLinear(); else if (o.material.map) { o.material.map = shirtMap(o.material.map, look.hue, look.pants); if (look.skin) o.material.color.set(look.skin); } }); if (look.kid) by.Head.scale.setScalar(1.32); }
  if (povo) by.Head.scale.setScalar(povo.kid ? 1.42 : 1.16);
  if (dye) skin.traverse(o => { if (o.isMesh && o.material.map) { o.material = o.material.clone(); o.material.map = hairMap(o.material.map, o.geometry, dye.hair2, dye.hue); } });
  const next = { LeftArm: 'LeftForeArm', RightArm: 'RightForeArm', LeftForeArm: 'LeftHand', RightForeArm: 'RightHand' };
  skin.traverse(o => { if (!o.isBone) return; const n = o.name.replace(/^mixamorig:?_?/, ''), m = BONES[n], e = { o, n, rest: o.quaternion.clone(), rw: wq(o), raw: wq(o) }; if (m) { e.j = Array.isArray(m) ? m[0] : m; e.k = Array.isArray(m) ? m[1] : 1; const a = n.replace('Hand', 'ForeArm'); if (next[a]) { const d = wp(by[next[a]]).sub(wp(by[a])).normalize(), s = n[0] === 'L' ? 1 : -1; e.rw.premultiply(new THREE.Quaternion().setFromUnitVectors(d, new THREE.Vector3(s * (/Fore|Hand/.test(n) ? .02 : .13), -1, 0).normalize())); } } B.push(e); });
  const low = povo ? (wp(by.Hips).y - .6) / .35 : 1, rootQ = wq(by.Hips.parent), hp = by.Hips.position.clone(), sc = by.Hips.parent.getWorldScale(new THREE.Vector3()).y, acc = {}, q = new THREE.Quaternion(), v = new THREE.Vector3(), out = new Map();
  const chain = n => { const r = acc[n].copy(I); for (const c of CHAIN[n]) r.multiply(j[c].quaternion); return r.multiply(j[n].quaternion); }; for (const n in CHAIN) acc[n] = new THREE.Quaternion();
  // braços por cinemática inversa: as mãos vão até o cabo e o cotovelo dobra para baixo
  const E = {}; for (const e of B) E[e.n] = e; const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), arm = {}, inv = Qn(), t1 = V(), t2 = V(), t3 = V(), m4 = new THREE.Matrix4();
  for (const [s, sd] of [['Left', 1], ['Right', -1]]) { const A = E[s + 'Arm'], F = E[s + 'ForeArm'], H = E[s + 'Hand'], pa = wp(A.o), pf = wp(F.o), ph = wp(H.o); arm[s] = { A, F, H, sd, l1: pa.distanceTo(pf), l2: pf.distanceTo(ph), off: new THREE.Vector3(sd * .1, -.045, 0), da: pf.clone().sub(pa).normalize().applyQuaternion(A.raw.clone().invert()), df: ph.clone().sub(pf).normalize().applyQuaternion(F.raw.clone().invert()), hq: Qn(), qa: Qn(), qf: Qn(), g: V(), rawI: H.raw.clone().invert() }; }
  const local = (o, v) => obj.worldToLocal(o.getWorldPosition(v)), set = (e, w, pq) => { e.w.copy(w); e.o.quaternion.copy(inv.copy(pq).invert()).multiply(w); out.set(e.o, e.w); };
  const orient = (a, f, h) => { t3.copy(f).addScaledVector(h, -f.dot(h)).normalize().multiplyScalar(a.sd); m4.makeBasis(t3, t2.crossVectors(h, t3), h); return a.hq.setFromRotationMatrix(m4); }; // dedos em volta do cabo, polegar para a ponta
  const gripOf = s => { const a = arm[s]; a.H.o.updateWorldMatrix(true, false); return local(a.H.o, a.g).add(t1.copy(a.off).applyQuaternion(a.rawI).applyQuaternion(a.H.w)); };
  function solve(s, G, h, w) {
    const a = arm[s]; a.A.o.updateWorldMatrix(true, false); const S = local(a.A.o, V()), f = V().copy(G).sub(S).normalize(); orient(a, f, h); const W = V().copy(a.off).applyQuaternion(a.hq).negate().add(G), d = W.sub(S), L = Math.min(d.length(), a.l1 + a.l2 - .004); d.normalize(); const x = (a.l1 * a.l1 - a.l2 * a.l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, a.l1 * a.l1 - x * x)), pole = V().set(a.sd * .75, -1, -.45); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const el = V().copy(d).multiplyScalar(x).addScaledVector(pole, y), fo = V().copy(d).multiplyScalar(L).sub(el).normalize(), ed = el.normalize(); const turn = (e, dl, to, r) => { r.setFromUnitVectors(t1.copy(dl).applyQuaternion(e.w).normalize(), to).multiply(e.w); return r.slerp(e.w, 1 - w); };
    turn(a.A, a.da, ed, a.qa); turn(a.F, a.df, fo, a.qf); a.hq.multiply(a.H.raw).slerp(a.H.w, 1 - w); set(a.A, a.qa, out.get(a.A.o.parent)); set(a.F, a.qf, a.A.w); set(a.H, a.hq, a.F.w);
  }
  const wrist = (s, h) => { const a = arm[s]; orient(a, t1.copy(a.df).applyQuaternion(a.F.w), h); set(a.H, a.hq.multiply(a.H.raw), a.F.w); };
  return { solve, wrist, gripOf, chest: acc.tronco, arm: acc.antebracoD, update() { for (const n in CHAIN) chain(n); for (const e of B) { const pq = out.get(e.o.parent) || rootQ; let w = e.w ||= new THREE.Quaternion(); if (e.j) { q.copy(acc[e.j]); if (e.k < 1) { const base = e.n === 'Neck' ? acc.tronco : e.n.startsWith('Spine') ? acc.quadril : I; w.copy(base).slerp(q, e.k); } else w.copy(q); w.multiply(e.rw); e.o.quaternion.copy(pq).invert().multiply(w); } else w.copy(pq).multiply(e.rest); out.set(e.o, w); } { const d = j.quadril.position.y - .92; by.Hips.position.copy(hp).add(v.set(0, (d < -.05 ? d * low : d) / sc, 0).applyQuaternion(q.copy(rootQ).invert())); } } };
}
/* gestos do dia a dia: cada um devolve braços (aD/aE), antebraços (fD/fE), tronco e cabeça */
const S_ = Math.sin, SITS = { banco: 1, jornal: 1, cafe: 1, papos: 1 }, ACTS = {
  fala: t => ({ aD: [-.45 - .28 * S_(t * 2.3) - .1 * S_(t * 5.1), 0, -.12 - .14 * S_(t * 1.7)], fD: [-1.15 - .35 * S_(t * 2.9 + 1), 0, 0], aE: [-.22 - .16 * S_(t * 1.9 + 2), 0, .1], fE: [-.85 - .3 * S_(t * 2.1), 0, 0], tr: [.03, .06 * S_(t * 1.3)], hd: [.05 * S_(t * 4.3), .1 * S_(t * 1.1), .04 * S_(t * 1.7)] }),
  ouve: t => ({ aD: [.02, 0, -.06], fD: [-.28, 0, 0], aE: [-.5, 0, -.12], fE: [-1.45, 0, 0], hd: [.07 * Math.max(0, S_(t * 2.6)) * (S_(t * .7) > 0 ? 1 : .2), .05 * S_(t * .8), .05 * S_(t * .5)] }),
  papos: t => ({ aD: [-.6 - .2 * S_(t * 2.1), 0, -.05], fD: [-.95 - .3 * S_(t * 2.7), 0, 0], aE: [-.62, 0, .02], fE: [-.75, 0, 0], tr: [-.06, 0], hd: [.05 * S_(t * 3.7), .22 * S_(t * .4), 0] }),
  acena: t => ({ k: 11, aD: [-2.55, 0, -.32 + .1 * S_(t * 9)], fD: [-.35, 0, .42 * S_(t * 9)], hd: [-.04, 0, .07] }),
  banco: t => ({ aD: [-.62, 0, -.02], fD: [-.72, 0, 0], aE: [-.62, 0, .02], fE: [-.72, 0, 0], tr: [-.1, 0], hd: [.02, .4 * S_(t * .21) * (S_(t * .09) > 0 ? 1 : .3), 0] }),
  jornal: t => ({ aD: [-.72, 0, .1], fD: [-1.25, 0, 0], aE: [-.72, 0, -.1], fE: [-1.25, 0, 0], tr: [-.06, 0], hd: [.3, .12 * S_(t * .5), 0] }),
  cafe: t => { const u = Math.max(0, S_(t * .55)) ** 3; return { aD: [-.7 - .25 * u, 0, .02], fD: [-1.05 - 1.05 * u, 0, 0], aE: [-.66, 0, .05], fE: [-1, 0, 0], tr: [.03, 0], hd: [.08 - .12 * u, .15 * S_(t * .3), 0] }; },
  celular: t => ({ aD: [-.42, 0, .1], fD: [-1.5, 0, 0], aE: [-.3, 0, -.1], fE: [-1.3, 0, 0], hd: [.34, .05 * S_(t * .6), 0] }),
  vitrine: t => ({ aD: [.3, 0, .16], fD: [-.5, 0, 0], aE: [.3, 0, -.16], fE: [-.5, 0, 0], tr: [.1, 0], hd: [.1, .35 * S_(t * .45), .04 * S_(t)] }),
  balcao: t => { const u = S_(t * .5) > .2 ? 1 : 0; return { aD: [-.62 - .12 * S_(t * 3) * u, 0, .1 + .22 * S_(t * 2.6) * u], fD: [-1.0, 0, 0], aE: [-.55, 0, -.05], fE: [-1.05 - .15 * u * S_(t * 2.2), 0, 0], tr: [.06, .08 * S_(t * .6)], hd: [.12 * u, .3 * S_(t * .33) * (1 - u), 0] }; },
  varre: t => ({ k: 10, aD: [-.62, 0, .12], fD: [-.8, 0, 0], aE: [-1.0, 0, -.2], fE: [-.75, 0, 0], tr: [.2, .32 * S_(t * 2.6)], hd: [.12, 0, 0] }),
  sacola: (t, am, s) => ({ k: 14, aD: [.04 + s * am * .22, 0, -.1], fD: [-.12, 0, 0] }), guarda: () => ({ k: 10, aD: [-.62, 0, .06], fD: [-1.55, 0, 0] }), bengala: (t, am, s) => ({ k: 12, aD: [-.32 + s * am * .7, 0, -.1], fD: [-.45, 0, 0] }),
  pula: t => ({ k: 14, hip: .92 + Math.abs(S_(t * 5)) * .16, aD: [-2.5 + .3 * S_(t * 9), 0, -.3], aE: [-2.5 - .3 * S_(t * 9), 0, .3], fD: [-.3, 0, 0], fE: [-.3, 0, 0], hd: [-.15, 0, 0] }), brinca: (t, am, s) => ({ k: 14, aD: [s * am - .2, 0, -.35], aE: [-s * am - .2, 0, .35], fD: [-.7, 0, 0], fE: [-.7, 0, 0] }), agacha: t => ({ hip: .92, aD: [-.9, 0, 0], aE: [-.8, 0, 0], fD: [-.4, 0, 0], fE: [-.4, 0, 0], tr: [.55, 0], hd: [-.2, 0, 0] }) };
export function makePerson(shirt) {
  const obj = new THREE.Group(), rig = model('fazendeiro'), j = {}; rig.traverse(o => { const n = o.name.split('_')[0]; j[n] ||= o; }); const sk = skeleton(obj, j, shirt), hv = new THREE.Vector3(), tv = new THREE.Vector3(), te = new THREE.Quaternion(), eu = new THREE.Euler(), q2 = new THREE.Quaternion();
  const st = { t: 0, r: {} }, vy = { pace: 1, arm: .8, leg: 1, stoop: 0, life: 1, ...(typeof shirt === 'object' && shirt?.jeito) }; if (vy.t0) st.t = vy.t0; const set = (n, x = 0, y = 0, z = 0, k = 16, dt = .016) => { const r = j[n]?.rotation; if (!r) return; r.x = damp(r.x, x, k, dt); r.y = damp(r.y, y, k, dt); r.z = damp(r.z, z, k, dt); };
  /** kind: idle, walk, sit, swing, chop, hold, sow, pour, hammer; sp = velocidade; ph = fase 0..1 do golpe */
  const pose = (kind, dt, sp = 0, ph = 0, tool = null, M = null, RL = null) => {
    /* a passada acompanha a velocidade: o pé apoiado fica parado no chão */ const am = sp > .1 ? clamp(.2 + .115 * sp, .22, .8) * vy.pace : 0, stride = 3.55 * vy.leg * Math.sin(am) * (1 + Math.max(0, sp - 2.6) * .19); st.t += dt * (sp > .1 ? Math.min(15, 6.283 * sp / Math.max(.3, stride)) / 1.35 : 1); const s = Math.sin(st.t * 1.35), c = Math.cos(st.t * 1.35), w = clamp(sp / 5.5, 0, 1); let hip = .92 + (sp > .1 ? Math.abs(c) * .05 * (1 + w) - .02 : 0);
    let aD = [s * am * vy.arm + .03, 0, -.06], fD = [-.16 - w * .9 * (am ? 1 : 0) - Math.max(0, -s) * am * .5, 0, 0], aE = [-s * am * vy.arm + .03, 0, .06], fE = [-.16 - w * .9 * (am ? 1 : 0) - Math.max(0, s) * am * .5, 0, 0], tr = [w * .16 + vy.stoop + (am ? 0 : Math.sin(st.t * 1.1) * .008), am ? s * .13 * Math.min(1, am * 2) : Math.sin(st.t * .37) * .03 * vy.life, am ? 0 : Math.sin(st.t * .43) * .014 * vy.life], sit = SITS[kind], tp = .25, k = 16;
    set('quadril', 0, am ? -s * .1 * Math.min(1, am * 2) : 0, am ? c * .035 : sit ? 0 : Math.sin(st.t * .43) * .022 * vy.life, 14, dt);
    if (sit) { hip = .57; for (const n of ['E', 'D']) { set('coxa' + n, -1.5, n === 'E' ? .1 : -.1, n === 'E' ? .1 : -.1, 9, dt); set('canela' + n, 1.45, 0, 0, 9, dt); } }
    else if (kind === 'sit') { hip = .92; for (const n of ['E', 'D']) { set('coxa' + n, -1.45, 0, n === 'E' ? .12 : -.12, 20, dt); set('canela' + n, 1.2, 0, 0, 20, dt); } const b = Math.sin(st.t) * .0; aD = [-1.05, 0, .1]; aE = [-1.05, 0, -.1]; fD = [-.35, 0, 0]; fE = [-.35, 0, 0]; tr = [.02 + b, ph * -.12, 0]; }
    else if (kind === 'ride') { const l = RL?.lean || 0, A = RL?.post, rk = A ? Math.sin(A.ph * 6.283 + .6) * A.m : 0; hip = .92; for (const n of ['E', 'D']) { set('coxa' + n, -1.0 - l * .12, 0, n === 'E' ? .6 : -.6, 20, dt); set('canela' + n, 1.12 + l * .2, 0, n === 'E' ? -.42 : .42, 20, dt); } aD = [-.75, 0, .12]; aE = [-.75, 0, -.12]; fD = [-.75, 0, 0]; fE = [-.75, 0, 0]; tr = [.04 + l * .4 + (A?.g > 1 ? rk * .06 : 0), clamp((RL?.turn || 0) * .16, -.2, .2), 0]; }
    else { set('coxaE', -s * am, 0, 0, 20, dt); set('coxaD', s * am, 0, 0, 20, dt); set('canelaE', am ? Math.max(0, c) * am * 1.5 + .06 : .03, 0, 0, 20, dt); set('canelaD', am ? Math.max(0, -c) * am * 1.5 + .06 : .03, 0, 0, 20, dt); }
    if (kind === 'eat') { k = 11; if (M.seat) { hip = .57; for (const n of ['E', 'D']) { set('coxa' + n, -1.5, 0, n === 'E' ? .1 : -.1, 12, dt); set('canela' + n, 1.45, 0, 0, 12, dt); } } tr = [M.seat ? .2 - M.lift * .06 : .04, 0, 0]; aD = [-.7, 0, -.1]; fD = [-1.1, 0, 0]; if (M.seat) { aE = [-.7, 0, .1]; fE = [-1, 0, 0]; } }
    const act = ACTS[kind]; if (act) { const o = act(st.t, am, s, vy); k = o.k || 7; if (o.aD) aD = o.aD; if (o.fD) fD = o.fD; if (o.aE) aE = o.aE; if (o.fE) fE = o.fE; if (o.tr) tr = [o.tr[0] + vy.stoop, tr[1] + (o.tr[1] || 0), tr[2]]; if (o.hip) hip = o.hip; st.hd = o.hd; } else st.hd = null;
    const hit = ph < .45 ? ph / .45 : 1 - (ph - .45) / .55;
    if (kind === 'swing') { k = 26; const u = ph < .5 ? -1 + ph * 4 : 1 - (ph - .5) * 1.2; tr = [.18, clamp(u, -1, 1) * .75, 0]; aD = [-.75, 0, -.15]; fD = [-.5, 0, 0]; aE = [-.8, 0, -.35]; fE = [-.8, 0, 0]; tp = .42; }
    else if (kind === 'chop' || kind === 'hammer') { if (kind === 'hammer') ph = st.t * 1.7 % 1; k = 30; const up = ph < .4 ? ph / .4 : ph < .55 ? 1 - (ph - .4) / .15 * 1.25 : -.25 + (ph - .55) * .55; aD = [-1 - up * 1.35, 0, .1]; aE = [-1 - up * 1.35, 0, -.25]; fD = [-.4, 0, 0]; fE = [-.5, 0, 0]; tr = [.22 - up * .3, 0, 0]; tp = .5 - up * 1.5; }
    else if (kind === 'hold') { aD = [-.45, 0, -.05]; fD = [-.75, 0, 0]; aE = [-.75, 0, -.4]; fE = [-.7, 0, 0]; tr = [.14, tool === 'rocadeira' ? Math.sin(st.t * 3.2) * .5 : 0, 0]; tp = tool === 'rocadeira' ? .5 : .1; }
    else if (kind === 'sow') { k = 24; aD = [-.9 - hit * .5, 0, .1 - hit * .5]; fD = [-.8 + hit * .6, 0, 0]; tp = 0; }
    else if (kind === 'pour') { aD = [-1.1, 0, .05]; fD = [-.3, 0, 0]; tp = .75; tr = [.12, 0, 0]; }
    else if (kind === 'push' || kind === 'carry') { tr = kind === 'push' ? [.2 + w * .1, 0, 0] : [-.05, 0, 0]; aD = [-.5, 0, -.05]; aE = [-.5, 0, .05]; fD = [-.4, 0, 0]; fE = [-.4, 0, 0]; }
    else if (tool && kind !== 'sit') { aD = [s * am * .35 - .28, 0, -.1]; fD = [-.55, 0, 0]; tp = { foice: .3, regador: 0, sementes: 0, rocadeira: .42 }[tool] ?? .15; if (tool === 'rocadeira') { aE = [-.7, 0, -.4]; fE = [-.7, 0, 0]; } }
    set('tronco', ...tr, k, dt); set('bracoD', ...aD, k, dt); set('bracoE', ...aE, k, dt); set('antebracoD', ...fD, k, dt); set('antebracoE', ...fE, k, dt); set('cabeca', -tr[0] * .5 + Math.sin(st.t * .5) * .02 + (st.hd?.[0] || 0), -tr[1] * .6 + (st.hd?.[1] || 0), st.hd?.[2] || 0, st.hd ? 6 : 10, dt); if (M) j.cabeca.rotation.x += M.chew * .012 - (M.cup ? M.lift * .02 : 0); j.quadril.position.y = damp(j.quadril.position.y, hip, 20, dt);
    if (st.tool) { st.tp = damp(st.tp ?? tp, tp, k, dt); st.tool.rx = -(j.bracoD.rotation.x + j.antebracoD.rotation.x + j.tronco.rotation.x) + st.tp; }
    sk.update(); obj.updateMatrixWorld(true); st.ew = damp(st.ew || 0, kind === 'eat' ? 1 : 0, 14, dt);
    if (kind === 'eat' && st.held) { // mão direita entre o prato e a boca; a esquerda apoia na mesa
      const m = M.lift, head = j.cabeca.getWorldPosition(new THREE.Vector3()), fork = !M.cup && st.held.children.length > 2, reach = fork ? .19 : .06;
      const mouth = hv.set(head.x, head.y - .09, head.z + .2).clone(), low = M.seat ? new THREE.Vector3(fork ? -.05 : -.06, .93, .42) : new THREE.Vector3(-.17, 1.12, .3), dir = fork ? new THREE.Vector3(.12, -.75, .55).lerp(new THREE.Vector3(.8, .22, -.35), m).normalize() : new THREE.Vector3(.75, .1, .5).lerp(new THREE.Vector3(.8, .15, -.3), m).normalize();
      const tip = low.clone().addScaledVector(dir, fork ? -.05 : 0).lerp(mouth.addScaledVector(dir, -reach), m); tip.y += Math.sin(m * Math.PI) * .03; sk.solve('Right', tip, dir, st.ew);
      if (M.seat) sk.solve('Left', tv.set(.2, .84, .36), hv.set(-.8, .05, .5).normalize(), st.ew);
      st.held.position.copy(sk.gripOf('Right')); if (M.cup) st.held.quaternion.setFromEuler(eu.set(-m * .5, 0, 0)); else { q2.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir); st.held.quaternion.copy(q2); } return;
    }
    if (kind === 'push' || kind === 'carry') { // as duas mãos no cabo, na barra ou nos lados da caixa
      const G2 = kind === 'carry' ? [.255, 1.0, .4, 0, .15, 1] : tool === 'plat' ? [.3, 1.03, .39, 1, 0, 0] : [.235, .74, .36, 0, -.2, 1]; for (const [s, k] of [['Right', -1], ['Left', 1]]) sk.solve(s, tv.set(G2[0] * k, G2[1], G2[2]).clone(), new THREE.Vector3(G2[3] ? -k : 0, G2[4], G2[5]).normalize(), 1); if (st.held) { st.held.position.set(0, .87, .42); st.held.rotation.set(0, 0, 0); } return;
    }
    if (kind === 'ride' && RL) { const A = RL.post, nod = A ? Math.sin(A.ph * 6.283 * (A.g ? 1 : 2) + .4) * .03 * A.m : 0, z = .25 + RL.lean * .16 + nod, y = 1.0 + RL.lean * .04; player.hands ||= [new THREE.Vector3(), new THREE.Vector3()]; [['Left', 1], ['Right', -1]].forEach(([n, k], i) => { sk.solve(n, tv.set(k * .085, y, z + (RL.turn || 0) * k * -.03).clone(), hv.set(-k * .25, .1, 1).normalize().clone(), 1); player.hands[i].copy(sk.gripOf(n)); }); return; }
    if (!st.tool) return;
    if (st.spin) { const run = kind === 'hold' || kind === 'swing'; st.sv = damp(st.sv || 0, run ? 1 : 0, run ? 6 : 2.2, dt); st.spin.rotation.y += st.sv * dt * 47; st.blur.material.opacity = st.sv * .34; st.blur.visible = st.sv > .05; }
    // duas mãos: posição do cabo em relação ao peito (x: direita é negativo), inclinação, giro e onde a outra mão segura
    let two = null; const long = tool === 'vara' || tool === 'foice' || tool === 'rocadeira' || tool === 'motosserra';
    if (long && kind !== 'pour' && kind !== 'sow') { const sw = kind === 'walk' ? s * am * .05 : 0; two = tool === 'motosserra' ? { p: [-.15, .98 + sw, .13], x: kind === 'hold' ? .02 : .35, y: .3, g: .2, u: .1 } : { p: [-.15, .99 + sw, .1], x: .5, y: .38, g: .2, u: 0 }; if (tool === 'rocadeira') { const run = kind === 'hold' || kind === 'swing'; st.sw = damp(st.sw || 0, run ? Math.sin(st.t * 3.1) * .42 : 0, 9, dt); two = { p: [-.22, .97 + sw, .16], x: .505, y: .26 + st.sw, g: .245, u: .135 }; } }
    if (kind === 'chop') { const up = ph < .4 ? ph / .4 : ph < .55 ? 1 - (ph - .4) / .15 * 1.25 : -.25 + (ph - .55) * .55, u = clamp(up, 0, 1); two = { p: [-.1, .98 + .36 * u, .34 - .1 * u], x: .55 - 1.75 * up, y: .1, g: -.17, u: 0 }; }
    if (two) st.two = two; st.ik = damp(st.ik ?? 0, two ? 1 : 0, 18, dt); const ik = st.ik, tq = st.tool.quaternion; tq.copy(sk.arm).multiply(te.setFromEuler(eu.set(st.tool.rx, 0, 0)));
    if (ik > .01) { const T = st.two; st.sx = damp(st.sx ?? T.x, T.x, 34, dt); tq.slerp(q2.copy(sk.chest).multiply(te.setFromEuler(eu.set(st.sx, T.y, 0, "YXZ"))), ik); eu.order = 'XYZ'; hv.set(0, 0, 1).applyQuaternion(tq); tv.set(...T.p); tv.y -= 1; tv.applyQuaternion(sk.chest); tv.y += 1 + j.quadril.position.y - .92; sk.solve("Right", tv, hv, ik); } else sk.wrist('Right', hv.set(0, 0, 1).applyQuaternion(tq));
    st.tool.position.copy(sk.gripOf('Right')); if (ik > .01) { tv.set(0, st.two.u, st.two.g).applyQuaternion(tq).add(st.tool.position); if (st.two.u) hv.set(1, 0, .2).normalize().applyQuaternion(tq); sk.solve("Left", tv, hv, ik); }
  };
  return { obj, j, pose, get held() { return st.held; }, hold(o) { if (st.held) obj.remove(st.held); st.held = o; if (o) obj.add(o); }, setTool(n) { if (st.tool) obj.remove(st.tool); st.tool = null; st.sx = undefined; if (n) { st.tool = n === 'vara' ? model('pesca', 'vara') : model('ferramentas', n); st.spin = null; if (n === 'rocadeira') { const [o, a, b] = trimHead(); st.tool.add(o); st.spin = a; st.blur = b; } st.tool.userData.isTool = 1; st.tool.position.set(0, 0, 0); st.tool.traverse(o => { o.castShadow = true; }); obj.add(st.tool); } }, get step() { return Math.sin(st.t * 1.35); } };
}
G.makePerson = makePerson;
export const player = { owned: { foice: 1, machado: 1, picareta: 1, enxada: 1, sementes: 1, regador: 1, rastelo: 1 }, slot: 0, ry: Math.PI, swing: 0, person: null, body: null, vy: 0, speed: 0 };
G.player = player; G.warp = (x, z, y) => warp(x, z, y); let cc, col, ring, lastStep = 0, vel = { x: 0, z: 0 }, ground = false, cool = 0;
/** ferramentas inteiras da fatia: a do pacote inicial primeiro, depois a comprada */
export const toolsAt = s => Object.keys(TOOLS).filter(k => TOOLS[k].slot === s && player.owned[k] && !(G.wear?.[k] >= 1)).sort((a, b) => (TOOLS[a].price || 0) - (TOOLS[b].price || 0));
export const toolOf = s => { const o = toolsAt(s); return player.basic?.[s] ? o[0] : o[o.length - 1]; };
export function swapTool(s) { if (toolsAt(s).length < 2) return false; player.basic = { ...player.basic, [s]: !player.basic?.[s] }; G.reTool(); emit('tool'); emit('save'); return true; }
export const curTool = () => toolOf(player.slot);
/** escolhe direto, sem alternar (roda de ferramentas) */
export function setSlot(i) { if (G.vehicle?.driving) return; if (i !== player.slot) { player.slot = i; G.hands = i < 0; player.swing = 0; G.reTool(); } sfx('tick'); emit('tool'); }
export function selectTool(i) { if (i === 4 && player.slot === 4 && G.cycleSeed) G.cycleSeed(); if (i < -1 || i > 6 || G.vehicle?.driving) return; if (i === player.slot && i !== 4) i = -1; player.slot = i; G.hands = i < 0; player.swing = 0; G.reTool(); sfx('tick'); emit('tool'); }
export function initPlayer(scene) {
  player.person = makePerson({ model: 'heroi' }); scene.add(player.person.obj); player.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()); col = world.createCollider(RAPIER.ColliderDesc.capsule(.52, .32), player.body); cc = world.createCharacterController(.02); cc.enableAutostep(.52, .15, false); cc.enableSnapToGround(.45); cc.setMaxSlopeClimbAngle(.95); cc.setApplyImpulsesToDynamicBodies(false);
  ring = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: .5, depthWrite: false, depthTest: true })); ring.renderOrder = 2; scene.add(ring); warp(0, 23.5); player.person.setTool('foice');
  onStep(step);
  G.camRay = (o, x, y, z, L) => { const h = world.castRay(new RAPIER.Ray({ x: o.x, y: o.y, z: o.z }, { x, y, z }), L, true, undefined, undefined, undefined, undefined, c => c !== col && c.parent()?.handle !== G.vehicle?.body?.handle && c.shapeType() === RAPIER.ShapeType.Cuboid && c.halfExtents().y > 1.2); return h ? Math.max(1.6, (h.timeOfImpact ?? h.toi) - .3) : L; };
}
export function warp(x, z, fy) { const y = (fy ?? height(x, z)) + .9; player.body.setTranslation({ x, y, z }, true); player.body.setNextKinematicTranslation({ x, y, z }); player.vy = 0; G.px = x; G.pz = z; G.py = y - .86; }
/* preso dentro de uma parede (uma obra que subiu em cima, por exemplo): empurra para o chão livre mais perto */
let jam = 0; const wallHit = (x, y, z, h, r) => !!world.intersectionWithShape({ x, y, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(h, r), undefined, undefined, undefined, player.body, c => c !== G.ground && !c.isSensor() && c.parent()?.handle !== player.body.handle);
export function unstick() {
  const t = player.body.translation(); for (let r = .4; r < 16; r += .35) for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283, x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r, y = height(x, z) + .95; if (Math.abs(x) > EDGE - 1 || Math.abs(z) > EDGE - 1 || y < 0 || G.blockedAt(x, z) || wallHit(x, y + .1, z, .4, .42)) continue; warp(x, z); vel.x = vel.z = 0; return true; } return false;
}
G.unstick = unstick; G.wallHit = wallHit;
function checkJam(p, dt) { if (G.mode !== 'play' || G.mount || G.load?.cart) { jam = 0; return; } if (!wallHit(p.x, p.y + .12, p.z, .3, .2)) { jam = 0; return; } if ((jam += dt) > .3) { jam = 0; if (unstick()) { sfx('place'); emit('toast', { t: 'Você estava preso na parede e foi para o lado de fora' }); } } }
export const setSolid = on => col.setEnabled(on);
function step(dt) {
  if (G.vehicle?.driving || G.eating?.b || G.fishing) return; const play = G.mode === 'play'; let mx = 0, mz = 0; if (play) { const y = camYaw(), s = Math.sin(y), c = Math.cos(y); mx = input.x * c + input.z * s; mz = -input.x * s + input.z * c; }
  const busy = player.swing > 0 && !TOOLS[curTool()]?.motor; const M = G.mount && G.ride, HS = M ? H.step(dt, ground) : null; const sp = (input.run ? 7.2 : 4.3) * (busy ? .35 : 1) * (G.slow || 1) * (G.load?.cart ? G.load.cart.T.v * (input.run ? .75 : 1) : G.load ? .9 : 1); if (HS) { vel.x = HS.x; vel.z = HS.z; } else { vel.x = damp(vel.x, mx * sp, 12, dt); vel.z = damp(vel.z, mz * sp, 12, dt); } player.vy -= 18 * dt; if (ground && player.vy < 0) player.vy = -2; if (HS) { if (HS.jump) { player.vy = HS.jump; ground = false; } H.ride.vy = player.vy; } else if (play && input.jump && ground) { player.vy = 6.2; ground = false; }
  checkJam(player.body.translation(), dt); const p = player.body.translation(), lim = EDGE; let dx = vel.x * dt, dz = vel.z * dt; if (Math.abs(p.x + dx) > lim) dx = 0; if (Math.abs(p.z + dz) > lim) dz = 0; if (height(p.x + dx * 6, p.z + dz * 6) < -1.15 && height(p.x + dx * 6, p.z + dz * 6) < height(p.x, p.z)) { dx = dz = 0; }
  if (G.load?.cart && (dx || dz)) { const s = Math.sin(player.ry), c = Math.cos(player.ry), f = dx * s + dz * c; if (f > 0 && G.pushTest(p.x + s * f * 2, p.z + c * f * 2, player.ry) && !G.pushTest(p.x - s * .3, p.z - c * .3, player.ry)) { dx -= s * f; dz -= c * f; } }
  cc.computeColliderMovement(col, { x: dx, y: player.vy * dt, z: dz }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS); const m = cc.computedMovement(); ground = cc.computedGrounded(); let ny = p.y + m.y; const g = height(p.x, p.z) + .84; if (ny < g - .6) ny = g + .1;
  player.body.setNextKinematicTranslation({ x: p.x + m.x, y: ny, z: p.z + m.z }); player.speed = damp(player.speed, Math.hypot(m.x, m.z) / dt, 14, dt); if (HS && ground) H.bumped(Math.hypot(m.x, m.z) / dt); G.groundUp = ground ? p.y - .86 - height(p.x, p.z) : 0;
}
export function updatePlayer(dt) {
  const V = G.vehicle?.driving, P = player.person; ring.visible = false; if (V) return; if (G.eating && updateEating(G.mode === 'play' ? dt : 0)) return;
  const t = player.body.translation(); const k = 1 - Math.exp(-28 * dt); G.px += (t.x - G.px) * k; G.pz += (t.z - G.pz) * k; G.py += (t.y - .86 - G.py) * k; P.obj.position.set(G.px, G.py + (G.mount ? G.ride.y : 0), G.pz);
  const name = curTool(), T = TOOLS[name], play = G.mode === 'play'; const using = play && input.use && T && !G.load && !G.holding && !G.inside && !G.cooking && !G.eating && !G.mount; cool -= dt; const aim = camYaw() + Math.PI;
  if (!G.mount && Math.hypot(vel.x, vel.z) > .4 && !(using && input.touch === false && T)) { const r = player.ry + angDiff(player.ry, Math.atan2(vel.x, vel.z)) * (1 - Math.exp(-(G.mount ? 5 : G.load?.cart ? 4.5 : 12) * dt)); if (!G.load?.cart || !G.pushTest(G.px, G.pz, r) || G.pushTest(G.px, G.pz, player.ry)) player.ry = r; } else if (using && !input.touch) player.ry += angDiff(player.ry, aim) * (1 - Math.exp(-14 * dt));
  P.obj.rotation.y = player.ry; const tx = G.px + Math.sin(player.ry) * (T?.range || 1), tz = G.pz + Math.cos(player.ry) * (T?.range || 1); let kind = player.speed > .3 ? 'walk' : 'idle'; G.motor = null;
  if (T && play && !G.inside && !G.eating && !G.mount && !G.load) {
    ring.visible = true; ring.position.set(tx, height(tx, tz) + .09, tz); ring.scale.setScalar(T.r); ring.material.opacity = using ? .6 : .2;
    if (T.anim === 'hold' || T.anim === 'pour') { if (using) { kind = T.anim; G.motor = T.motor; player.swing = 1; if (cool <= 0) { cool = T.time; G.byMe = true; T.use(tx, tz, { x: G.px, z: G.pz }); G.byMe = false; G.wearTool(name, T.time); } } else player.swing = 0; }
    else { if (player.swing <= 0 && using) { player.swing = .0001; player.hit = false; } if (player.swing > 0) { player.swing += dt / T.time; kind = T.anim; if (!player.hit && player.swing > (T.at || .48)) { player.hit = true; G.byMe = true; T.use(tx, tz, { x: G.px, z: G.pz }); G.byMe = false; G.wearTool(name, T.time); } if (player.swing >= 1) player.swing = 0; } }
  }
  if (G.holding) { kind = G.holdAnim || 'hammer'; if (G.holding.x !== undefined) player.ry += angDiff(player.ry, Math.atan2(G.holding.x - G.px, G.holding.z - G.pz)) * (1 - Math.exp(-9 * dt)); }
  if (G.cooking && kind === 'idle') kind = 'sow'; if (G.fishing) { P.pose('hold', dt, 0, 0, 'vara'); return; }
  if (G.mount) { const L = H.rideLook(); P.pose(L.seat > .35 ? 'ride' : 'idle', dt, player.speed, 0, null, null, L); return; }
  if (G.eating) P.pose('eat', dt, player.speed, 0, null, G.eating.pose); else if (G.load && !G.holding) P.pose(G.load.cart ? 'push' : 'carry', dt, player.speed, 0, G.load.cart?.t); else P.pose(kind, dt, player.speed, player.swing, G.load ? null : name); if (player.speed > 1 && ground) { const s = P.step; if (s * lastStep < 0) sfx('step', player.speed / 6); lastStep = s; }
}
