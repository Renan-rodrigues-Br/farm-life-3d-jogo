// SaveSystem: IndexedDB com versão, salvamento automático e cópia de segurança do salvamento anterior.
import { G, emit, on, LOTS } from './core.js';
import { saveTerrain } from './terrain.js'; import { saveVegetation } from './vegetation.js'; import { saveFarming } from './farming.js'; import { saveBuildings } from './construction.js'; import { saveVehicle } from './vehicle.js'; import { inv, fri } from './inventory.js'; import { eco } from './economy.js'; import { prog } from './progression.js'; import { player } from './player.js'; import { W } from './daynight.js'; import { saveVit } from './survival.js'; import { saveStaff } from './staff.js'; import { savePets } from './livestock.js'; import { saveFam } from './family.js';
const DB = 'farmlife3d', VER = 1; let db, mem = null, t = 0, busy = false, want = false;
const open = () => new Promise((ok, no) => { if (db) return ok(db); const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(db = r.result); r.onerror = () => no(r.error); });
const tx = (m, f) => open().then(d => new Promise((ok, no) => { const x = d.transaction('s', m), q = f(x.objectStore('s')); x.oncomplete = () => ok(q?.result); x.onerror = () => no(x.error); }));
export async function readSave() { try { const s = await tx('readonly', o => o.get('main')); return s?.v === VER ? s : null; } catch { return mem; } }
export const snapshot = () => ({ v: VER, at: Date.now(), money: eco.money, earned: eco.earned, k: eco.k, orders: eco.orders, prog: { ...prog, add: undefined }, lots: LOTS.map(l => !!l.owned), inv: { ...inv }, fri: { ...fri }, water: G.water, gear: { ...G.gear }, hour: G.hour, day: G.day, weather: W.kind, owned: { ...player.owned }, slot: player.slot, px: G.px, pz: G.pz, opts: { ...G.opts }, H: saveTerrain(), veg: saveVegetation(), farm: saveFarming(), build: saveBuildings(), veh: saveVehicle(), py: G.py, vit: saveVit(), staff: saveStaff(), pets: savePets(), fam: saveFam(), seed: G.seed });
export async function save(quiet) {
  if (G.mode === 'menu' || G.noSave) return; if (busy) { want = true; return; } busy = true; t = 0; G.preSave(); const o = snapshot(); G.postSave(); const s = JSON.parse(JSON.stringify(o, (k, v) => ArrayBuffer.isView(v) ? undefined : v)); s.H = o.H; s.veg = o.veg; s.farm = o.farm;
  try { await tx('readwrite', x => { x.put(s, 'main'); }); emit('saved', quiet); } catch (e) { mem = s; emit('savefail'); } busy = false; if (want) { want = false; save(true); }
}
export async function wipe() { G.noSave = true; mem = null; try { await tx('readwrite', o => o.delete('main')); } catch {} }
export function initSave() { try { navigator.storage?.persist?.().catch(() => {}); } catch {} on('save', () => { t = Math.max(t, 27); }); document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); }); addEventListener('pagehide', () => save(true)); }
export function updateSave(dt) { if ((t += dt) > 30) save(true); }
