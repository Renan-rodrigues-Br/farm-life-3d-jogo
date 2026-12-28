// Roda de ferramentas: segure Tab (ou toque no botão da ferramenta), aponte e solte. O jogo fica em câmera lenta enquanto ela está aberta.
import { G, on, emit } from './core.js';
import { thumb } from './assets.js';
import { input } from './input.js';
import { inv, ITEMS, seedTotal, seedCap, waterCap } from './inventory.js';
import { TOOLS } from './landcleaning.js';
import { CROPS } from './farming.js';
import { player, toolOf, toolsAt, swapTool, setSlot } from './player.js';
import { sfx } from './audio.js';
const $ = s => document.querySelector(s), SL = [-1, 0, 1, 2, 3, 4, 5, 6], R0 = 58, R1 = 150, HAND = '<path d="M8 12V5.5a1.5 1.5 0 013 0V11m0-6.5a1.5 1.5 0 013 0V11m0-5a1.5 1.5 0 013 0v8a6 6 0 01-6 6c-3 0-4.500-1.500-6-4l-1.700-3a1.500 1.500 0 012.600-1.500L8 13" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linejoin="round"/>';
let open = false, sel = -1, cx = 0, cy = 0, held = false, wasTab = false, moved = 0, born = 0, sk = '', slid = false;
const face = i => { const k = i < 0 ? null : toolOf(i); return k === 'sementes' ? ITEMS[CROPS[G.seed].item].thumb : k; }, count = i => i === 4 ? inv[CROPS[G.seed].item] : i === 5 ? Math.ceil(G.water) : null;
const SHORT = { machado_aco: 'Mach. de aço', machado_ouro: 'Mach. mestre', picareta_aco: 'Pic. de aço', picareta_ouro: 'Pic. mestre' }, name = i => { const k = i < 0 ? null : toolOf(i); return !k ? 'Mãos' : SHORT[k] || TOOLS[k].name; };
const pt = (a, r) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
function paint() {
  const w = Math.PI / 4, n = $('#wheel'), i = sel, k = i < 0 ? null : toolOf(i), c = count(i);
  n.querySelector('.ring').innerHTML = `<svg viewBox="-156 -156 312 312" aria-hidden="true">` + SL.map((s, j) => { const a = j * w - w / 2 + .025, b = a + w - .05, q = j * w, x = Math.sin(q) * 105, y = -Math.cos(q) * 105 - 8, on = s === sel, z = on ? 56 : 50; return `<path class="${on ? 'on' : ''}" d="M${pt(a, R0)}L${pt(a, R1)}A${R1} ${R1} 0 0 1 ${pt(b, R1)}L${pt(b, R0)}A${R0} ${R0} 0 0 0 ${pt(a, R0)}Z"/>` + (s < 0 ? `<svg x="${x - 20}" y="${y - 20}" width="40" height="40" viewBox="0 0 24 24" class="${on ? 'dk' : ''}">${HAND}</svg>` : `<image href="${thumb(face(s))}" x="${x - z / 2}" y="${y - z / 2}" width="${z}" height="${z}"/>`) + `<text class="nm ${on ? 'dk' : ''}" x="${x}" y="${y + 38}">${name(s)}</text>` + (count(s) !== null ? `<g transform="translate(${x + 21} ${y - 17})"><rect x="-13" y="-9" width="26" height="18" rx="6"/><text y="5">${Math.min(999, count(s))}</text></g>` : ''); }).join('') + `</svg><div class="mid"><b>${i < 0 ? 'Mãos livres' : k === 'sementes' ? ITEMS[CROPS[G.seed].item].name : TOOLS[k].name}</b><small>${i < 0 ? 'Interagir e carregar' : i === 4 ? `${c} aqui, saco ${seedTotal()}/${seedCap()}` : i === 5 ? `${c} de ${waterCap()} de água` : toolsAt(i).length > 1 && i === player.slot ? `Toque de novo para usar ${TOOLS[toolsAt(i).find(q => q !== k)].name.toLowerCase()}` : TOOLS[k].price && !TOOLS[k].keep ? `${Math.max(1, Math.round(100 - (G.wear[k] || 0) * 100))}% de vida útil` : TOOLS[k].desc}</small></div>`;
  const own = Object.keys(CROPS).filter(q => q === G.seed || inv[CROPS[q].item] > 0);
  const box = n.querySelector('.seeds'), key = own.map(q => q + inv[CROPS[q].item]).join() + G.seed; if (key === sk) return; sk = key; const at = box.scrollLeft; box.innerHTML = own.length > 1 ? own.map(q => `<button class="${q === G.seed ? 'on' : ''}" data-q="${q}" aria-label="${CROPS[q].name}"><img src="${thumb(ITEMS[CROPS[q].item].thumb)}" alt=""><i>${inv[CROPS[q].item]}</i></button>`).join('') : '';
  for (const b of n.querySelectorAll('.seeds button')) b.onclick = e => { e.stopPropagation(); if (slid || performance.now() - born < 300) return; G.seed = b.dataset.q; sel = 4; pick(); }; box.scrollLeft = at; const more = box.scrollWidth > box.clientWidth + 4; box.classList.toggle('more', more); n.querySelector('.hint').hidden = !more;
}
export function openWheel(tab) { if (open || G.mode !== 'play' || G.vehicle?.driving || G.load || G.eating || G.cooking) return; open = G.wheel = true; born = performance.now(); held = !!tab; sel = player.slot; cx = cy = moved = 0; $('#wheel').hidden = false; sk = ''; paint(); { const s = $('#wheel .seeds'), o = s.querySelector('.on'); if (o) s.scrollLeft = o.offsetLeft - s.offsetLeft - s.clientWidth / 2 + 28; } sfx('tick'); }
export function closeWheel() { if (!open) return; open = G.wheel = false; $('#wheel').hidden = true; }
function pick() { setSlot(sel); closeWheel(); }
function aim(x, y, min = 30) { if (Math.hypot(x, y) < min) return; const j = Math.round((Math.atan2(x, -y) + Math.PI * 2) / (Math.PI / 4)) % 8; if (SL[j] !== sel) { sel = SL[j]; sfx('tick', .5); paint(); } }
const rel = e => { const r = $('#wheel .ring').getBoundingClientRect(), k = 312 / r.width; return [(e.clientX - r.left - r.width / 2) * k, (e.clientY - r.top - r.height / 2) * k]; };
export function initWheel() {
  const b = $('#btool'), n = $('#wheel'); let drag = false;
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); openWheel(); drag = false; });
  b.addEventListener('pointermove', e => { if (!open || !b.hasPointerCapture(e.pointerId)) return; const [x, y] = rel(e), d = Math.hypot(x, y); if (d < R1 + 14) { drag = d > R0 - 12; if (drag) aim(x, y); } });
  b.addEventListener('pointerup', () => { if (open && drag) pick(); drag = false; }); b.addEventListener('contextmenu', e => e.preventDefault());
  // fileira de sementes: arraste com o dedo ou o mouse; ao soltar, ela continua deslizando um pouco
  const S = n.querySelector('.seeds'); let sx = null, lx = 0, vx = 0, pid = 0; const glide = () => { if (sx !== null || Math.abs(vx) < .4) return; S.scrollLeft -= vx; vx *= .93; requestAnimationFrame(glide); };
  S.addEventListener('pointerdown', e => { slid = false; sx = lx = e.clientX; vx = 0; pid = e.pointerId; }); addEventListener('pointermove', e => { if (sx === null || e.pointerId !== pid) return; const d = e.clientX - lx; if (Math.abs(e.clientX - sx) > 7) slid = true; if (slid) { S.scrollLeft -= d; vx = vx * .4 + d * .6; } lx = e.clientX; }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { if (sx === null) return; sx = null; glide(); setTimeout(() => { slid = false; }, 60); }); S.addEventListener('wheel', e => { S.scrollLeft += e.deltaY + e.deltaX; e.preventDefault(); }, { passive: false });
  n.addEventListener('pointermove', e => { if (open && e.pointerType !== 'touch' && !document.pointerLockElement) { const [x, y] = rel(e); if (Math.hypot(x, y) < R1 + 30) aim(x, y, R0 - 10); } });
  n.addEventListener('click', e => { if (!open || performance.now() - born < 300 || e.target.closest('.seeds')) return; const [x, y] = rel(e), d = Math.hypot(x, y); if (d > R1 + 12) return closeWheel(); if (d > R0 - 6) { const was = player.slot; aim(x, y); if (sel === was && swapTool(sel)) { sfx('tick'); paint(); return; } pick(); } });
}
/** a cada quadro: Tab segurado abre, soltar escolhe; o mouse preso aponta a fatia e a rodinha troca a semente */
export function updateWheel() {
  if (input.wheel && !wasTab) openWheel(true); if (!input.wheel && wasTab && open && held) pick(); wasTab = input.wheel; if (!open) return; if (G.mode !== 'play') return closeWheel();
  if (document.pointerLockElement) { cx += input.lookX; cy += input.lookY; const l = Math.hypot(cx, cy); if (l > 90) { cx *= 90 / l; cy *= 90 / l; } aim(cx, cy); if (input.use) { input.use = false; if (!held) return pick(); } }
  if (input.zoom && sel === 4) { const L = Object.keys(CROPS).filter(q => inv[CROPS[q].item] > 0); if (L.length > 1) { G.seed = L[(L.indexOf(G.seed) + Math.sign(input.zoom) + L.length) % L.length]; paint(); emit('tool'); } } input.lookX = input.lookY = input.zoom = 0; input.use = false;
}
on('mode', () => { if (G.mode !== 'play') closeWheel(); });
