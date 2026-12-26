// FARM LIFE 3D: inicialização, laço principal e ligação entre os sistemas.
import * as THREE from 'three';
import { ownedAt, G, on, emit, LOTS, MARKET, clamp, cellX, cellZ, damp, money } from './core.js';
G.wetness = { value: 0 }; G.hour = 7.2; G.day = 1; G.water = 40; G.gear = { agua: 0, saco: 0 }; G.px = 0; G.pz = 23.5; G.py = 0; G.fx = 0; G.fz = 10;
import { loadAssets, makeThumbs, model, MAT, parts, instanced } from './assets.js';
import { initPhysics, stepPhysics, fixedBox, world } from './physics.js';
import { initTerrain, updateTerrain, height, riverZ, loadTerrain, setGraded } from './terrain.js';
import { initVegetation, startVegetation, updateVegetation, regrow } from './vegetation.js';
import { initFarming, updateFarming, loadFarming, crops, CROPS, soil } from './farming.js';
import { initConstruction, updateConstruction, interactBuildings, addBuilding, build, moveGhost, confirmGhost, rotateGhost, pick, BUILDINGS, list, def, upgradeCoop } from './construction.js';
import { initAnimals, updateAnimals, simAnimals, loadBirds } from './animals.js';
import { initEffects, updateEffects } from './effects.js';
import { initVehicle, updateVehicle, V, enter, exit, vpos, mountImpl, loadVehicle, storeAll, toggleAttach, toggleDown, SPAWN, setPose } from './vehicle.js';
import { initDog, updateDog, command, whistle } from './dog.js';
import { crewTalk } from './citymarket.js'; import { initGuide, updateGuide, giftTarget, target } from './guide.js'; import { updateTown, townDoor, loadTown } from './town.js'; import { mission } from './progression.js';
import { initPlates, endPlates } from './plates.js';
import { loadRep } from './reputation.js';
import { crewHouses, doorOf } from './staff.js';
import { player, initPlayer, updatePlayer, warp, selectTool, curTool } from './player.js';
import { cam, updateCamera, enterBuildCam, groundAt, setYaw, focus, camYaw } from './camera.js';
import { input, initInput, pollInput, endFrame } from './input.js';
import { initMarkers, updateMarkers } from './markers.js';
import { inv, fri, take, ITEMS, waterCap } from './inventory.js';
import { updateMarks } from './sitemarks.js';
import { updateTrips } from './trips.js';
import { loadLock, updateLock, initZones, updateZones, loadZones, moveZone, pickZone, Z, zones } from './zones.js';
import { initCrew, loadFleet, recall, lentTo } from './crew.js';
import { updateWheel, initWheel } from './wheel.js';
import { updateSupply, askFeed, reply } from './supply.js';
import { eco, newDay, refuel, buyLot, buyTractor } from './economy.js';
import { prog, initProgression, updateProgression } from './progression.js';
import { initSky, updateSky, setWeather, W } from './daynight.js';
import { initAudio, updateAudio, sfx, setVolume, suspend } from './audio.js';
import { initDriveHud, updateDriveHud, command as vehCmd } from './drivehud.js'; import { updateVehCam } from './vehcam.js'; import { D as DR, horn, setGear, setEngine } from './drive.js';
import { initMining, updateMining } from './mining.js';
import { S, isSat, satPick, satLight, updateSat } from './satellite.js';
import { initMenu, updateMenu, endMenu, menuLight, menuSpot } from './menu.js';
import { initSave, updateSave, save, readSave, wipe, backups, restoreSave, exportSave, importSave } from './save.js';
import { initSurvival, updateVitals, updateInside, vit, loadVit, homeSpot, restFor } from './survival.js';
import { initEating } from './eating.js';
import { initLivestock, updateLivestock, simLivestock, loadPen, loadPets, rideAction, petAction, dismount, callHorse, pets, animals, addAnimal, buyAnimal, adopt, mount, horses } from './livestock.js';
import { initVisitors, updateVisitors, visitAction, spawnVisitor } from './visitors.js';
import { initTraffic, updateTraffic, clientAction, spawnClient, townAction } from './traffic.js';
import { initFamily, updateFamily, loadFam, famAction, fam } from './family.js';
import { updateOrchard, simOrchard } from './orchard.js';
import { home, initStaff, updateStaff, simStaff, loadStaff, staff, hireStaff, conf, staffAction } from './staff.js';
import { initLogistics, updateLogistics, loadLog, loadActions, freeActions, driveAction, release, carts, addCart } from './logistics.js'; import { cur as curTruck, trucks, addTruck, board, leave } from './trucks.js'; import * as CT from './citymarket.js'; import * as GD from './guard.js'; import { box } from './cargo.js';
import { blocked } from './farming.js'; import { cell, inLake, BRIDGE } from './core.js'; import * as QS from './quests.js'; import * as FS from './fishing.js'; import * as NB from './neighbors.js';
import * as UI from './ui.js';
import * as PF from './platform.js';
import { initPost, renderFrame } from './post.js';
import { initGrass, updateGrass } from './grass.js';

const zoneAt = (x, z) => zones.some(o => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1);
const $ = s => document.querySelector(s), scene = new THREE.Scene(); let R, rotor;
G.inv = { take }; G.homeXZ = home; G.dismount = dismount; G.hasPet = () => pets.length > 0; G.vehicle.pos = vpos; G.mountImpl = mountImpl; G.buyLot = buyLot; G.save = q => save(q); G.wipe = wipe; G.exportSave = exportSave; G.enterBuildCam = enterBuildCam; G.xpOf = t => BUILDINGS[t].xp || 0; G.blockedAt = (x, z) => !!blocked[cell(x, z)]; G.reTool = () => player.person.setTool(G.eating || G.mount || G.load || (G.inside && def(G.inside).room) ? null : curTool());
G.setQuality = () => { G.low = G.opts.quality === 'low' || (G.opts.quality === 'auto' && (G.autoLow || matchMedia('(pointer:coarse)').matches)); G.pr = Math.min(devicePixelRatio, G.low ? 1.25 : 1.75); if (R) { R.setPixelRatio(G.pr); resize(); } };
function resize() { const w = innerWidth, h = innerHeight; R.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 68 : 55; cam.updateProjectionMatrix(); if (G.fxU) G.fxU.H.value = h * R.getPixelRatio() * .95; }

function sign(l) {
  const o = model('placa'), c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); const paint = () => { x.fillStyle = '#fff6dc'; x.fillRect(0, 0, 512, 256); x.strokeStyle = '#2f9e8f'; x.lineWidth = 14; x.strokeRect(12, 12, 488, 232); x.fillStyle = '#43301c'; x.textAlign = 'center'; x.font = '800 46px "Baloo 2", sans-serif'; x.fillText(l.name, 256, 100, 450); x.font = '800 58px "Baloo 2", sans-serif'; x.fillStyle = l.owned || !l.price ? '#2f7d4a' : '#c4391f'; x.fillText(l.owned || !l.price ? 'Sua terra' : money(l.price), 256, 185); t.needsUpdate = true; };
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; paint(); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.75, .82), new THREE.MeshStandardMaterial({ map: t, roughness: .8 })); m.position.set(0, 1.4, .075); o.add(m); const X = l.gateX + (l.id === 5 ? -4 : 4), Z = l.signZ ?? (l.south ? 41.9 : 28); o.position.set(X, height(X, Z), Z); if (l.south) o.rotation.y = Math.PI; scene.add(o); l.sign = [X, Z]; on('lot', q => { if (q === l) paint(); });
}
function scenery() {
  const put = (k, x, z, ry = 0, s = 1) => { const o = model(k); o.position.set(x, height(x, z), z); o.rotation.y = ry; o.scale.setScalar(s); scene.add(o); return o; };
  put('mercado', MARKET.x, MARKET.z, Math.PI); fixedBox(MARKET.x, 2, MARKET.z + .7, 5.7, 2.5, 2.5); fixedBox(MARKET.x, .1, MARKET.z, 6, .3, 3.5); put('bomba', 6, 46.5, Math.PI); fixedBox(6, 1, 46.5, .7, 1.2, .5); const w = put('moinho', -5, 51); fixedBox(-5, 1.5, 51, .9, 3, .9); w.traverse(o => { if (o.name === 'rotor') rotor = o; });
  { const b = put('ponte', 0, (BRIDGE.z0 + BRIDGE.z1) / 2); b.position.y = .16; for (const s of [-1, 1]) fixedBox(s * 2.75, .7, (BRIDGE.z0 + BRIDGE.z1) / 2, .12, .6, 14); } for (const l of LOTS) if (l.lake) { const p = put('pier', l.lake[0], l.lake[1] - l.lake[3] - 1.2); p.position.y = .1; fixedBox(l.lake[0], .1, l.lake[1] - l.lake[3] + 1.6, .95, .12, 2.9); }
  put('toras', 24.5, 52, .3); put('toras', 26.4, 52.4, .1);
  const b = document.createElement('canvas'); b.width = 1024; b.height = 160; const x = b.getContext('2d'); x.fillStyle = '#2f9e8f'; x.fillRect(0, 0, 1024, 160); x.fillStyle = '#fff6dc'; x.font = '800 108px "Baloo 2", sans-serif'; x.textAlign = 'center'; x.fillText('MERCADO DA VILA', 512, 118); const t = new THREE.CanvasTexture(b); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; const s = new THREE.Mesh(new THREE.BoxGeometry(5.6, .88, .1), new THREE.MeshStandardMaterial({ map: t })); s.position.set(MARKET.x - 2, height(MARKET.x, MARKET.z) + 4.35, MARKET.z - 2.4); s.rotation.y = Math.PI; s.castShadow = true; scene.add(s);
  const F = []; for (const l of LOTS) if (!l.south && !l.far) for (let x = l.x0 + 1.5; x < l.x1; x += 3) if (Math.abs(x - l.gateX) > 4.2) F.push([x, 27.2]); for (let x = -112; x < 112; x += 3) if ((x < -9 || x > 42) && !LOTS.some(l => l.south && Math.abs(x - l.gateX) < 5.4)) F.push([x, 41.2]);
  for (const o of parts('cerca')) { const M = instanced(o.geo, o.mat, F.length), m = new THREE.Matrix4(); F.forEach(([x, z], i) => { m.makeTranslation(x, height(x, z) - .02, z); M.setMatrixAt(i, m); }); M.castShadow = M.receiveShadow = true; M.frustumCulled = false; scene.add(M); } for (const [x, z] of F) fixedBox(x, height(x, z) + .7, z, 1.5, .7, .1);
  for (const [x, z, r] of [[33.5, 52, .3], [35.2, 53.2, 1.4], [-14, 47, .8], [-16.2, 48.4, 2], [-15, 50.5, .1], [49.5, 47, 1.2], [-18.5, 53, 1], [-17, 57, .4], [-9.5, 44.5, 1.9]]) { put('fardo', x, z, r); fixedBox(x, height(x, z) + .7, z, .65, .7, .65, r); }
  put('barris', 9.2, 46.6, Math.PI - .2, .9); fixedBox(9.2, .7, 46.6, .9, .7, .5); put('carroca', -11.5, 45.8, -.3); fixedBox(-11.5, 1, 45.8, 1.6, 1, 1, -.3);
  { const o = parts('pedra_m')[0], n = 260, M = instanced(o.geo, o.mat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(); for (let i = 0; i < n; i++) { const a = Math.sin(i * 91.7) * 43758.5, r1 = a - Math.floor(a), r2 = (a * 7.3) % 1, x = i < 40 ? (r1 - .5) * 4.4 : (r1 - .5) * 220, z = i < 40 ? 22 + Math.abs(r2) * 11 : 36.5 + (Math.sin(i * 3.1) > 0 ? 1 : -1) * (2.4 + Math.abs(r2) * 1.3); m.compose(P.set(x, height(x, z) - .03, z), q.setFromEuler(e.set(r1, i, r2)), S.setScalar(.05 + Math.abs(r2) * .11)); M.setMatrixAt(i, m); } M.receiveShadow = M.castShadow = true; M.frustumCulled = false; scene.add(M); }
  for (const l of LOTS) { sign(l); const pts = []; for (let x = l.x0; x <= l.x1; x += 4) pts.push([x, l.z0]); for (let z = l.z0 + 4; z < l.z1; z += 4) pts.push([l.x0, z], [l.x1, z]); const o = parts('marco')[0], M = instanced(o.geo, o.mat, pts.length), m4 = new THREE.Matrix4(); pts.forEach(([x, z], i) => { m4.makeTranslation(x, height(x, z), z); M.setMatrixAt(i, m4); }); M.castShadow = M.receiveShadow = true; M.frustumCulled = false; scene.add(M); on('joined', () => { pts.forEach(([x, z], i) => { if ([[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => ownedAt(x + a, z + b))) M.setMatrixAt(i, m4.makeScale(0, 0, 0)); }); M.instanceMatrix.needsUpdate = true; }); }
}
/* interação: escolhe a ação mais próxima */
let cur = null; G.holding = null;
G.cycleSeed = () => { const k = Object.keys(CROPS), i = k.indexOf(G.seed); const own = k.filter(q => inv[CROPS[q].item] > 0), L = own.length ? own : k, i2 = L.indexOf(G.seed); G.seed = L[(i2 + 1) % L.length]; emit('toast', { t: `Plantar: ${CROPS[G.seed].name.toLowerCase()} (${inv[CROPS[G.seed].item]} no estoque)` }); emit('tool'); };
/** guarda o trator no celeiro: sozinho, de frente para a porta */
function barnFor() { const p = vpos(); for (const b of list) if (b.type === 'celeiro' && b.done) { const dx = p.x - b.x, dz = p.z - b.z, x = dx * Math.cos(b.ry) - dz * Math.sin(b.ry), z = dx * Math.sin(b.ry) + dz * Math.cos(b.ry); if (Math.abs(x) < 5.5 && z > 5.4 && z < 15) return b; } return null; }
function park(b) { const f = $('#fade'); f.classList.add('on'); G.mode = 'sleep'; emit('mode'); setTimeout(() => { if (V.down) toggleDown(); setPose(b.x + Math.sin(b.ry) * .9, b.z + Math.cos(b.ry) * .9, b.ry, b.y + .34); exit(); const n = storeAll(b); G.mode = 'play'; emit('mode'); f.classList.remove('on'); sfx('place'); emit('parked'); emit('toast', { t: n ? `Trator e ${n > 1 ? `mais ${n} implementos guardados` : 'mais 1 implemento guardado'} no celeiro` : 'Trator guardado no celeiro' }); emit('save'); }, 700); }
function interactions() {
  if (G.fishing) return { info: true, label: G.fishing.hint }; if (curTruck()) return driveAction(); if (G.load) return loadActions(G.px, G.pz).sort((a, b) => a.d - b.d)[0] || null;
  if (V.driving) { const p = vpos(); if (Math.hypot(p.x - 6, p.z - 46.5) < 5.5 && V.fuel < V.tank - 1) return { label: `Abastecer (${money(Math.ceil(V.tank - V.fuel) * 3)})`, act: refuel }; const bn = Math.abs(V.speed) < 2.5 && barnFor(); if (bn) return { label: Object.keys(V.impl).length > 1 ? 'Guardar trator e implementos' : 'Guardar trator no celeiro', act: () => park(bn) }; return Math.abs(V.speed) < 1.5 ? { label: 'Descer do trator', act: exit } : null; }
  const x = G.px, z = G.pz, c = []; if (G.eating) return interactBuildings(x, z); { const h = crewHouses().find(b => Math.hypot(b.x - x, b.z - z) < 7.5 && Math.hypot(doorOf(b)[0] - x, doorOf(b)[1] - z) < 4.6); if (h) c.push({ d: 1.6, label: 'Casa dos funcionários: ver quem mora aqui', act: () => { G.houseSel = h; UI.openPanel('moradia'); } }); } const fa = famAction(x, z), va = visitAction(x, z), ca = clientAction(x, z); if (ca) c.push(ca); { const sa = staffAction(x, z), ta = townAction(x, z); if (sa) c.push(sa); if (ta) c.push(ta); } if (fa) c.push(fa); if (va) c.push(va);
  if (G.mount) { c.push({ d: 2, label: `Descer: ${G.mount.name}`, act: dismount }); const mz = z - (MARKET.z - 3.4); if (Math.abs(x - MARKET.x) < 6 && mz > -3 && mz < 1.6) c.push({ d: .5, label: 'Comprar e vender com Dona Neusa', act: () => UI.openPanel('market') }); return c.sort((a, b) => a.d - b.d)[0]; }
  { const t = townDoor(x, z), k = crewTalk(x, z); if (t) c.push(t); if (k) c.push(k); } c.push(...freeActions(x, z)); { const f = GD.foxAction(x, z), a = GD.agroAction(x, z); if (f) return f; if (a) c.push(a); const p = FS.fishAction(x, z); if (p) c.push(p); } const ra = rideAction(x, z), pa = petAction(x, z); if (ra) c.push(ra); if (pa) c.push(pa); const b = interactBuildings(x, z); if (b) c.push(b); const p = vpos(), d = Math.hypot(p.x - x, p.z - z); if (d < 2.9) c.push(lentTo() ? { d: d - 1.6, label: `Pedir o trator de volta: ${lentTo().name}`, act: recall } : V.owned ? { d: d - 1.6, label: 'Dirigir trator', act: () => { enter(); if (V.driving) UI.openPanel('trator'); } } : { d: d - 1.6, label: `Comprar trator usado (${money(V.price)})`, act: () => { if (eco.spend(V.price)) { buyTractor(); emit('save'); } } });
  const mz = z - (MARKET.z - 3.4), mxd = Math.abs(x - MARKET.x); if (mxd < 6 && mz > -3 && mz < 1.6) c.push({ d: .5, label: 'Comprar e vender com Dona Neusa', act: () => UI.openPanel('market') });
  for (const l of LOTS) if (!l.owned) { const q = Math.hypot(x - l.sign[0], z - l.sign[1]); if (q < (l.owner ? 3.8 : 3)) c.push({ d: q - 1, label: l.owner ? `${l.name}: falar com ${l.owner.name}` : `${l.name}: ver terreno`, act: () => { G.lotSel = l; UI.openPanel(l.owner ? 'vizinho' : 'lot'); } }); }
  if (G.water < waterCap() && (Math.abs(z - riverZ(x)) < 26 || inLake(x, z, 1.2)) && height(x, z) < -.2) c.push({ d: 1.2, label: 'Encher regador no rio', act: () => { G.water = waterCap(); sfx('water'); emit('inv'); } }); return c.sort((a, b) => a.d - b.d)[0] || null;
}
on('act', () => { if (FS.reel() || command()) return; if (G.mode === 'play' && cur?.act) { G.byMe = true; try { cur.act(); } finally { G.byMe = false; } } });
on('key', k => {
  if (G.mode === 'menu') return; if (k === 'Escape') { if (G.mode === 'build') build.ghost ? (build.ghost && UI.leaveBuild()) : UI.leaveBuild(); else if (UI.panelOpen()) UI.closePanel(); else UI.openPanel('menu'); }
  if (k === 'KeyP') UI.panelOpen() ? UI.closePanel() : UI.openPanel('menu'); if (k === 'KeyB') G.mode === 'build' ? UI.leaveBuild() : G.mode === 'play' && UI.openPanel('build'); if (k === 'Tab' && UI.panelOpen()) UI.closePanel(); if (k === 'KeyV' && G.mode === 'play') G.vehicle.driving ? vehCmd('cam') : UI.nextView(); if (G.vehicle.driving && G.mode === 'play') { if (k === 'KeyF') horn(); if (k === 'KeyN') setGear('N'); if (k === 'KeyM') setEngine(); } if (k === 'KeyI') UI.panelOpen() ? UI.closePanel() : G.mode === 'play' && UI.openPanel('inv');
  if (G.mode === 'build') { if (k === 'KeyR') rotateGhost(input.run ? -1 : 1); if (k === 'KeyT') focus.low = !focus.low; } if (G.mode === 'play') { const n = /^Digit([1-7])$/.exec(k); if (n) selectTool(n[1] - 1); if ((k === 'Digit0' || k === 'KeyX') && player.slot >= 0) selectTool(-1); if (k === 'KeyG') G.load?.cart ? release() : V.driving && UI.openPanel('trator'); if (k === 'KeyJ' && pets.some(p => p.k === 'cachorro')) whistle(); if (k === 'KeyC') UI.openPanel('comida'); if (k === 'KeyU') UI.openPanel('equipe'); if (k === 'KeyQ') toggleDown(); if (k === 'KeyH') callHorse(); }
});
on('midnight', () => { newDay(); emit('toast', { t: 'Novo dia: preços e encomendas atualizados' }); if (G.opts.wild !== false) regrow((x, z, r) => { for (const [a, b] of r ? [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]] : [[0, 0]]) { const c = cell(x + a, z + b); if (c < 0 || blocked[c] || soil[c] || crops.has(c)) return false; } return !zoneAt(x, z) && !(r && (Math.hypot(x - G.px, z - G.pz) < 5 || trucks.some(t => Math.hypot(x - t.x, z - t.z) < 5) || list.some(b => Math.hypot(b.x - x, b.z - z) < def(b).w / 2 + 2.5))); }); emit('save'); });
const pass = (s, night) => { for (; s > 0; s -= 1) { updateFarming(1); simAnimals(1); simLivestock(1); simOrchard(1); if (!night && s % 3 < 1) simStaff(1); } };
const fade = f => { const e = $('#fade'); e.classList.add('on'); G.mode = 'sleep'; emit('mode'); setTimeout(() => { f(); G.mode = 'play'; emit('mode'); emit('vit'); e.classList.remove('on'); save(true); }, 900); };
G.viewAt = (x, z) => { focus.x = x; focus.z = z; focus.h = Math.min(focus.h, 19); };
G.sleep = nap => fade(() => {
  if (nap) { G.hour = Math.min(19, G.hour + 2.5); pass(45); vit.rest = Math.min(100, vit.rest + 45); vit.food = Math.max(5, vit.food - 6); emit('toast', { t: 'Um cochilo e já dá para continuar' }); return; }
  const al = G.opts.alarm || 0, w = al || 6; if (!GD.fox) G.nightRaid(); const late = G.hour > 12, h = late ? 24 - G.hour + w : Math.max(.2, w - G.hour), am = Math.max(0, w - 5.2), nt = Math.max(0, h - am); if (late) { G.day++; emit('midnight'); } if (nt) { G.hour = Math.min(5.2, w); pass(nt / 24 * 450, true); } if (am) { G.hour = 5.2; const T = Math.min(am, h) / 24 * 450; for (let i = 0; i < T; i += 3) { G.hour = 5.2 + Math.min(am, h) * i / T; pass(3); } } G.hour = w; vit.rest = al ? Math.min(100, vit.rest + restFor(h)) : 100; vit.food = Math.max(8, vit.food - 2 * h); vit.hp = Math.min(100, vit.hp + 30); G.weather.next = 60 + Math.random() * 120; if (Math.random() < .7) setWeather('sol'); if (al) sfx('alarm'); emit('toast', { t: al ? `O despertador tocou: ${w}h do dia ${G.day}` : `Bom dia! Dia ${G.day}` });
});
G.wed = f => { sfx('fanfare'); fade(f); };
/** morrer de fome apaga a fazenda: o salvamento some na hora e só resta começar de novo */
G.die = () => { if (G.dead) return; G.dead = { day: G.day, money: Math.floor(eco.money), earned: Math.floor(eco.earned) }; if (V.driving) exit(); if (curTruck()) leave(); if (G.mount) dismount(); sfx('thud'); wipe(); UI.openPanel('morte'); };
on('hired', b => { if (b) emit('toast', { t: 'Trabalhador contratado: ele termina a obra sozinho' }); });

let lastT = 0, fpsT = 0, fpsN = 0;
function frame(t) { requestAnimationFrame(frame); if (G.manual) return; const dt = Math.min(.05, (t - lastT) / 1000 || .016); lastT = t; tick(dt); renderFrame(scene, cam); if (G.mode === 'play' && G.opts.quality === 'auto' && !G.low && !document.hidden) { fpsT += dt; if (++fpsN >= 150) { if (fpsN / fpsT < 34) { G.autoLow = true; G.setQuality(); } fpsT = fpsN = 0; } } }
// toque numa opção dentro de casa: o fazendeiro vai até lá e então faz
let dest = null; G.goTo = (b, x, z, f) => { const c = Math.cos(b.ry), s = Math.sin(b.ry); dest = { x: b.x + x * c + z * s, z: b.z - x * s + z * c, f, t: 0 }; };
function walkTo(dt) { if (!dest) return; if (G.mode !== 'play' || Math.hypot(input.x, input.z) > .2) { dest = null; return; } const dx = dest.x - G.px, dz = dest.z - G.pz, l = Math.hypot(dx, dz); if (l < .35 || (dest.t += dt) > 2.2) { const f = dest.f; dest = null; input.x = input.z = 0; f(); return; } const y = camYaw(), c = Math.cos(y), s = Math.sin(y), k = Math.min(1, l * 1.2) / l; input.x = (dx * c - dz * s) * k; input.z = (dx * s + dz * c) * k; }
export function tick(dt) {
  pollInput(); walkTo(dt); updateWheel(); if (G.wheel) dt *= .15; const pause = G.mode === 'panel' && ['menu', 'reset'].includes(document.querySelector('#panel h2')?.textContent === 'Pausa' ? 'menu' : ''); const live = G.mode !== 'menu' && !pause && G.mode !== 'sleep'; if (!pause) G.time += dt;
  if (live) { stepPhysics(dt); updatePlayer(dt); updateVehicle(dt); updateLogistics(dt); GD.updateGuard(dt); FS.updateFishing(dt); NB.updateNeighbors(dt); QS.updateQuests(dt); updateFarming(dt); updateAnimals(dt); updateConstruction(dt); updateOrchard(dt); updateStaff(dt); updateSupply(dt); updateLivestock(dt); updateDog(dt); updateTown(dt); updateFamily(dt); endPlates(); updateLock(dt); updateTrips(dt); updateVisitors(dt); updateTraffic(dt); updateProgression(); updateSave(dt); }
  if (G.mode === 'play') updateVitals(dt); updateInside(dt);
  if (G.mode === 'play') { cur = interactions(); UI.setPrompt(G.eating || G.cooking ? null : cur); G.holding = null; if (cur?.hold && input.act) { G.holding = cur.at || cur.b || {}; G.holdAnim = cur.anim || 'hammer'; G.byMe = true; cur.hold(dt); G.byMe = false; } } else { cur = null; G.holding = null; UI.setPrompt(null); }
  if (G.mode === 'build') { if (input.tap) { const g = groundAt(input.tap[0], input.tap[1]); if (g) { if (build.ghost) { moveGhost(...g); if (input.tap[3] !== 'touch' && input.tap[2] === 0) confirmGhost(); } else if (Z.sel) moveZone(...g); else { pick(...g); if (!build.sel && !pickZone(...g) && focus.sat) satPick(...g); else S.lot = null; } } } else if (build.ghost && input.hover && !input.touch) { const g = groundAt(...input.hover); if (g) moveGhost(...g); } }
  if (G.mode === 'menu') updateMenu(dt); else if (!(G.mode === 'play' || G.mode === 'panel') || !updateVehCam(cam, dt)) updateCamera(dt);
  G.fx = G.mode === 'build' ? focus.x : G.mode === 'menu' ? menuSpot()?.x ?? -5 : G.px; G.fz = G.mode === 'build' ? focus.z : G.mode === 'menu' ? menuSpot()?.z ?? 4 : G.pz;
  updateGuide(dt, G.way); updateMarkers(dt); updateMarks(); updateZones(); { const sky = () => updateSky(dt, cam.position, live); G.mode === 'menu' ? menuLight(sky) : sky(); if (isSat()) satLight(W, () => updateSky(0, cam.position, false), scene); updateSat(); } updateGrass(dt, G.mode === 'play' || G.mode === 'panel' ? G.px : G.fx, G.mode === 'play' || G.mode === 'panel' ? G.pz : G.fz); updateVegetation(dt, { x: G.fx, z: G.fz }); updateTerrain(dt); updateEffects(dt, cam.position, W.rain); updateMining(dt); if (rotor) rotor.rotation.z -= dt * (1 + W.rain * 4);
  if (G.mode !== 'menu') { UI.updateUI(dt); updateDriveHud(dt); } const ry = riverZ(G.px); updateAudio(dt, { motor: live && G.vehicle.driving ? DR.on ? 'tractor' : null : live && G.mode === 'play' ? G.motor : null, on: true, rpm: G.vehicle.rpm || V.rpm, rain: W.rain, storm: W.rain, river: Math.abs(G.pz - ry), night: G.hour > 19 || G.hour < 5.5 }); endFrame();
}
function begin(sv) {
  LOTS.forEach((l, i) => { l.owned = sv ? sv.lots[i] : i === 0; }); for (const l of LOTS) if (l.owned && l.id) emit('lot', l);
  if (sv) { loadTerrain(sv.H, sv.lots.length); for (const c of sv.graded || []) setGraded(c, 1); loadRep(sv.rep); loadTown(sv.town); startVegetation(sv.veg, sv.lots.length); eco.money = sv.money; eco.earned = sv.earned; eco.k = sv.k; eco.sold = sv.sold || {}; eco.orders = sv.orders; delete sv.prog.add; Object.assign(prog, sv.prog); Object.assign(inv, sv.inv); if (sv.fri) Object.assign(fri, sv.fri); if (sv.fri && !sv.desp) for (const k of ['carne', 'frango', 'linguica', 'arroz', 'feijao']) inv[k] = 0; G.share = sv.share || 0; if (sv.kept) G.kept = sv.kept; G.water = sv.water; Object.assign(G.gear, sv.gear); Object.assign(G.wear, sv.wear); Object.assign(G.friends, sv.friends); G.hour = sv.hour; G.day = sv.day; Object.assign(player.owned, sv.owned); player.basic = sv.basic || {}; player.slot = sv.slot; G.hands = sv.slot < 0; for (const b of sv.build) { const o = addBuilding(b.type, b.x, b.z, b.ry, b.stage, b); if (b.type === 'galinheiro' && o.done) loadBirds(o); if (def(o).pen && o.done) loadPen(o); } loadFarming(sv.farm); loadVehicle(sv.veh); setWeather(sv.weather); warp(sv.px, sv.pz, sv.py); loadVit(sv.vit); if (!sv.vit) inv.pao += 3; loadStaff(sv.staff); loadLog(sv.log); loadFleet(sv.fleet); loadZones(sv.zones); loadLock(sv.lock); loadPets(sv.pets); GD.loadGuard(sv.guard); G.rush = sv.rush || 0; QS.loadQuests(sv.quests); FS.loadFishing(sv.fish); NB.loadNeighbors(sv.nb); loadFam(sv.fam); G.seed = sv.seed || 'milho'; G.reTool(); }
  else { startVegetation(null); inv.pao = 3; addBuilding('casa_velha', -9, 2, 0, 5); addBuilding('poco', 1, 3, .4, 5); addBuilding('carroca', -3.2, 10.6, .5, 1); newDay(); }
}
/** tela inicial: cópias guardadas, abrir arquivo e aviso quando o navegador não deixou ler a fazenda */
async function rescue(sv) {
  const box = $('#recs'), err = $('#err'), use = async p => { try { await p; location.reload(); } catch { err.textContent = 'Não consegui abrir essa cópia.'; } };
  if (G.readFail) { err.textContent = 'O navegador não deixou ler a sua fazenda agora. Ela não foi apagada.'; $('#info').textContent = 'Sua fazenda está guardada'; $('#playt').textContent = 'Tentar de novo'; $('#play').dataset.retry = 1; return; }
  const L = (await backups()).filter(b => !sv || b.at !== sv.at), add = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; box.append(b); };
  for (const b of L) add(`Dia ${b.day}, ${money(b.money)}`, () => use(restoreSave(b.k))); add('Abrir arquivo', () => $('#recfile').click()); $('#recfile').onchange = e => { const f = e.target.files[0]; if (f) use(importSave(f)); };
  const t = $('#rect'); t.hidden = false; t.textContent = !sv && L.length ? 'Recuperar uma fazenda' : 'Cópias guardadas'; const show = v => { box.hidden = !v; t.setAttribute('aria-expanded', v); }; show(!sv && L.length); t.onclick = () => show(box.hidden);
}
async function boot() {
  const pr = v => { $('#load i').style.width = v * 100 + '%'; }; await PF.initPlatform();
  R = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance', alpha: true }); R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.CustomToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; G.R = R; G.scene = scene; G.cam = cam; G.frame = () => renderFrame(scene, cam); initPost(R);
  const sv = await readSave(); if (sv?.opts) Object.assign(G.opts, sv.opts); G.setQuality(); await Promise.all([loadAssets(p => pr(p * .8)), initPhysics(), document.fonts?.load?.('800 40px "Baloo 2"').catch(() => {})]);
  makeThumbs(R); R.setClearColor(0, 1); pr(.86); initSky(scene); initTerrain(scene); initEffects(scene); initVegetation(scene); initMining(scene); initGrass(scene); initFarming(scene); initMarkers(scene); initConstruction(scene); initAnimals(scene); initSurvival(scene); initEating(scene); initStaff(scene); initCrew(scene); initZones(scene); initLivestock(scene); initDog(); initGuide(scene); initPlates(scene); G.giftAt = giftTarget; initFamily(scene); initVisitors(scene); initTraffic(scene); initVehicle(scene); initPlayer(scene); initLogistics(scene); GD.initGuard(scene); FS.initFishing(scene); NB.initNeighbors(scene); QS.initQuests(); scenery(); begin(sv); pr(.94);
  { const s = new THREE.Scene(); const g = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){vec3 v=normalize(d);vec3 c=v.y>0.?mix(vec3(.85,.92,.95),vec3(.2,.42,.75),pow(max(v.y,0.),.6)):vec3(.2,.2,.1);c+=vec3(5.,4.4,3.4)*pow(max(dot(v,normalize(vec3(.4,.7,.3))),0.),60.);gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n}' })); s.add(g); const p = new THREE.PMREMGenerator(R), e = p.fromScene(s).texture; MAT.metal.envMap = MAT.glass.envMap = e; MAT.metal.needsUpdate = MAT.glass.needsUpdate = true; p.dispose(); }
  initInput($('#c')); UI.initTouch(); initDriveHud(); initWheel(); initSave(); initProgression(); UI.initUI(); resize(); addEventListener('resize', resize); emit('mode'); initMenu(scene); player.person.obj.visible = false; updateMenu(.016); menuLight(() => updateSky(.016, cam.position, false)); R.compile(scene, cam); pr(1); PF.loaded();
  document.body.classList.add('ready'); $('#playt').textContent = sv ? 'Continuar' : 'Começar'; $('#play').hidden = false; $('#new').hidden = !sv; $('#info').textContent = sv ? `Dia ${sv.day}, ${money(sv.money)}` : 'Um sítio abandonado espera por você'; await rescue(sv);
  const go = () => { try { sessionStorage.removeItem('fresco'); } catch {} endMenu(); player.person.obj.visible = true; initAudio(); G.mode = 'play'; emit('mode'); setYaw(sv ? 0 : -.28, .24); document.body.classList.add('playing'); sfx('stage'); PF.playing(true); UI.hotbar(); }; $('#play').onclick = () => $('#play').dataset.retry ? location.reload() : go(); $('#new').onclick = () => { go(); UI.openPanel('reset'); };
  on('mode', () => PF.playing(G.mode === 'play' || G.mode === 'build')); on('built', () => PF.happy()); requestAnimationFrame(frame);
}
boot().catch(e => { console.error(e); if (window.refresco?.()) return; $('#err').textContent = 'Não foi possível abrir o jogo neste navegador: ' + e.message; });
document.addEventListener('visibilitychange', () => suspend(document.hidden)); G.tick = tick; G.upgradeCoop = upgradeCoop; G.api = { GD, QS, FS, NB, carts, trucks, addCart, addTruck, board, leave, CT, box, fri, reply, conf, spawnVisitor, spawnClient, pets, animals, addAnimal, buyAnimal, adopt, mount, dismount, horses, callHorse, fam, vit, staff, hireStaff, conf, list, def, V, eco, inv, prog, player, crops, list, input, warp, enter, exit, setYaw, UI, addBuilding, updateFarming, simAnimals, readSave, setWeather, cam, world: () => world };
if (new URLSearchParams(location.search).has('debug')) window.FL = G;
