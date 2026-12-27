// Ícones de produtos: embalagens desenhadas com a imagem do próprio conteúdo, para nenhuma semente, ração ou pacote parecer igual ao outro.
const S = 160, TAU = Math.PI * 2;
export const sheet = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
/** contorno escuro em volta da figura: destaca do fundo claro e do escuro */
export function outline(c, r = 3) {
  const m = sheet(), a = m.getContext('2d'); for (let i = 0; i < 12; i++) a.drawImage(c, 6 + Math.cos(i / 12 * TAU) * r, 6 + Math.sin(i / 12 * TAU) * r, S - 12, S - 12); a.globalCompositeOperation = 'source-in'; a.fillStyle = '#3b2814'; a.fillRect(0, 0, S, S);
  const o = sheet(), b = o.getContext('2d'); b.drawImage(m, 0, 0); b.drawImage(c, 6, 6, S - 12, S - 12); return o;
}
const poly = (x, P) => { x.beginPath(); P.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); };
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
const shade = (x, a, w, k = .16) => { const g = x.createLinearGradient(a, 0, a + w, 0); g.addColorStop(0, `rgba(255,255,255,${k * 1.4})`); g.addColorStop(.35, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(60,30,0,${k})`); x.save(); x.clip(); x.fillStyle = g; x.fillRect(0, 0, S, S); x.restore(); };
const put = (x, im, cx, cy, s) => im && x.drawImage(im, cx - s / 2, cy - s / 2, s, s);
const grain = (x, a, b, w, h, r, c) => { x.save(); x.translate(a, b); x.rotate(r); x.fillStyle = c; x.beginPath(); x.ellipse(0, 0, w, h, 0, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.ellipse(-w * .25, -h * .35, w * .35, h * .25, 0, 0, TAU); x.fill(); x.restore(); };
/** grãos soltos: arroz e feijão, que não têm um modelo próprio da planta */
export function grains(k) {
  const c = sheet(), x = c.getContext('2d'), R = k === 'arroz', q = i => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
  if (R) { x.strokeStyle = '#7fae3a'; x.lineWidth = 6; x.lineCap = 'round'; for (const [bx, dx] of [[70, -44], [80, 4], [92, 46]]) { x.beginPath(); x.moveTo(80, 152); x.quadraticCurveTo(bx, 60, 80 + dx, 26); x.stroke(); for (let i = 0; i < 9; i++) { const t = .42 + i * .065, u = 1 - t, px = u * u * 80 + 2 * u * t * bx + t * t * (80 + dx), py = u * u * 152 + 2 * u * t * 60 + t * t * 26; for (const s of [-1, 1]) grain(x, px + s * 9, py + 4, 9, 4.6, s * .9 + dx * .004, i % 2 ? '#f0d58a' : '#e3bd5e'); } } return c; }
  for (let i = 0; i < 17; i++) { const row = i < 7 ? 0 : i < 12 ? 1 : i < 15 ? 2 : 3, n = [7, 5, 3, 2][row], j = i - [0, 7, 12, 15][row]; grain(x, 80 + (j - (n - 1) / 2) * 21, 124 - row * 21 + q(i) * 5, 14, 9.5, (q(i + 9) - .5) * 1.5, ['#7a2f1c', '#96402a', '#5f2114'][i % 3]); } return c;
}
/** envelope de sementes com a foto da planta */
export function packet(im, col) {
  const c = sheet(), x = c.getContext('2d'); x.translate(80, 80); x.rotate(-.05); x.translate(-80, -80); const L = 25, W = 110, T = 8, B = 153, z = 11, P = []; for (let i = 0; i <= z; i++) P.push([L + W * i / z, T + (i % 2 ? 0 : 6)]); for (let i = z; i >= 0; i--) P.push([L + W * i / z, B - (i % 2 ? 0 : 6)]);
  x.save(); poly(x, P); x.fillStyle = '#fff8e4'; x.fill(); x.clip(); x.fillStyle = col; x.fillRect(L, 0, W, 38); x.fillRect(L, 134, W, 30); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(L, 21, W, 3); const g = x.createRadialGradient(80, 84, 8, 80, 84, 66); g.addColorStop(0, '#ffffff'); g.addColorStop(1, col); x.globalAlpha = .5; x.fillStyle = g; x.fillRect(L, 38, W, 96); x.globalAlpha = 1; x.restore();
  poly(x, P); shade(x, L, W); put(x, im, 80, 85, 104); for (const [a, b, r] of [[62, 145, .4], [80, 144, -.5], [98, 145, .2]]) grain(x, a, b, 6, 4, r, '#fff0c0'); x.fillStyle = '#fff8e4'; x.beginPath(); x.ellipse(80, 30, 5, 3, 0, 0, TAU); x.fill(); return c;
}
/** muda num vaso de barro */
export function pot(im) {
  const c = sheet(), x = c.getContext('2d'); put(x, im, 80, 58, 116); poly(x, [[42, 106], [118, 106], [107, 154], [53, 154]]); x.fillStyle = '#c4683a'; x.fill(); shade(x, 42, 76, .28); x.fillStyle = '#5b3a20'; x.beginPath(); x.ellipse(80, 97, 38, 6, 0, 0, TAU); x.fill(); rr(x, 36, 97, 88, 15, 5); x.fillStyle = '#d97b48'; x.fill(); shade(x, 36, 88, .24); return c;
}
/** saco de ração com o animal que come */
export function sack(im, col) {
  const c = sheet(), x = c.getContext('2d'); x.beginPath(); x.moveTo(38, 26); x.quadraticCurveTo(80, 34, 122, 26); x.quadraticCurveTo(128, 60, 134, 96); x.quadraticCurveTo(138, 146, 122, 153); x.quadraticCurveTo(80, 160, 38, 153); x.quadraticCurveTo(22, 146, 26, 96); x.quadraticCurveTo(32, 60, 38, 26); x.closePath(); x.fillStyle = col; x.fill(); shade(x, 24, 112, .26);
  rr(x, 33, 9, 94, 22, 6); x.fillStyle = '#f4e6c2'; x.fill(); shade(x, 33, 94, .16); x.strokeStyle = '#a5814a'; x.lineWidth = 3; x.setLineDash([7, 5]); x.beginPath(); x.moveTo(38, 21); x.lineTo(122, 21); x.stroke(); x.setLineDash([]);
  x.fillStyle = '#fff8e4'; x.beginPath(); x.arc(80, 94, 47, 0, TAU); x.fill(); x.strokeStyle = 'rgba(60,30,0,.25)'; x.lineWidth = 3; x.stroke(); put(x, im, 80, 93, 90); return c;
}
/** pacote de mercado com o produto na frente */
export function bag(im, col) {
  const c = sheet(), x = c.getContext('2d'); x.beginPath(); x.moveTo(30, 20); x.lineTo(130, 20); x.quadraticCurveTo(124, 34, 128, 50); x.quadraticCurveTo(136, 100, 127, 150); x.quadraticCurveTo(80, 158, 33, 150); x.quadraticCurveTo(24, 100, 32, 50); x.quadraticCurveTo(36, 34, 30, 20); x.closePath(); x.fillStyle = col; x.fill(); shade(x, 26, 108, .24); x.fillStyle = 'rgba(255,255,255,.4)'; x.fillRect(32, 29, 96, 3); rr(x, 40, 48, 80, 90, 14); x.fillStyle = '#fff8e4'; x.fill(); put(x, im, 80, 93, 84); return c;
}
export function bottle() { const c = sheet(), x = c.getContext('2d'); rr(x, 58, 8, 44, 26, 6); x.fillStyle = '#d83b32'; x.fill(); shade(x, 58, 44, .3); x.fillStyle = '#f2f4f3'; x.fillRect(64, 32, 32, 16); rr(x, 38, 44, 84, 110, 20); x.fillStyle = '#fbfdfc'; x.fill(); shade(x, 38, 84, .2); x.fillStyle = '#e8f3f7'; x.fillRect(38, 68, 84, 62); x.fillStyle = '#d83b32'; x.fillRect(70, 75, 20, 48); x.fillRect(56, 89, 48, 20); return c; }
export function tub() { const c = sheet(), x = c.getContext('2d'); rr(x, 28, 42, 104, 112, 16); x.fillStyle = '#2f8fc4'; x.fill(); shade(x, 28, 104, .26); rr(x, 22, 16, 116, 32, 9); x.fillStyle = '#f5b92a'; x.fill(); shade(x, 22, 116, .24); x.fillStyle = '#fff8e4'; x.fillRect(28, 66, 104, 66); poly(x, [[88, 68], [58, 104], [77, 104], [70, 131], [103, 92], [83, 92], [96, 68]]); x.fillStyle = '#f08a12'; x.fill(); return c; }
/** monta as embalagens a partir das figuras já fotografadas */
export function packs(I, set) {
  I.arroz_planta = grains('arroz'); I.feijao_grao = grains('feijao');
  for (const [k, p, col] of [['milho', 'milho', '#f2b21b'], ['girassol', 'girassol', '#4f9fd0'], ['cenoura', 'cenoura', '#ef7f1a'], ['tomate', 'tomate', '#d83b32'], ['abobora', 'abobora', '#9a5a1e'], ['trigo', 'trigo', '#b98a35'], ['feijao', 'feijao_grao', '#8a3a28'], ['arroz', 'arroz_planta', '#63a944'], ['aveia', 'aveia', '#8d7bc0'], ['alfafa', 'alfafa', '#2f9e8f'], ['couve', 'couve', '#2f7d4a']]) set('sem_' + k, packet(I[p], col));
  set('sem_rosa', pot(I.rosa)); set('sem_cafe', pot(I.cafe_pe || I.cafe_grao)); set('sem_cana', pot(I.cana));
  for (const [k, p, col] of [['aves', 'galinha', '#f2b21b'], ['gado', 'vaca', '#5fa04a'], ['cavalo', 'cavalo', '#9a6334'], ['suina', 'porco', '#e88aa4'], ['coelho', 'coelho', '#8b9aa6'], ['ovinos', 'ovelha', '#3f9c8c'], ['cao', 'cachorro', '#d8463a'], ['gato', 'gato', '#8b62c4']]) set('racao_' + k, sack(I[p], col));
  set('farinha', bag(I.trigo, '#c99b4b')); set('acucar', bag(I.cana, '#4f9fd0')); set('arroz', bag(I.arroz_planta, '#63a944')); set('feijao', bag(I.feijao_grao, '#8a3a28')); set('po_cafe', bag(I.cafe_grao, '#6b3f22')); set('remedio', bottle()); set('suplemento', tub());
}
