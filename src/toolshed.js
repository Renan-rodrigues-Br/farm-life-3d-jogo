// Oficina: ferramentas e máquinas compradas que a equipe usa. Você escolhe o que cada um pode usar;
// o uso gasta a peça (vários dias de serviço) e, quando quebra, só volta depois do conserto pago.
import { G, emit, money } from './core.js';
import { IMPLEMENTS, TOOLS } from './landcleaning.js';
import { V } from './vehicle.js';
import { fleet, TEAM, dropRig, busyWith } from './crew.js';
import { staff, tell } from './staff.js';
import { askFix } from './supply.js';
import { eco } from './economy.js';
import { sfx } from './audio.js';
G.wear = {}; export const KIT = 160;
/* vida em segundos de uso de verdade; um dia de serviço gasta uns 400 */
const LIFE = { vara: 3000, kit: 2200, rocadeira: 2600, motosserra: 2600, trator: 6000, equipe: 6000, reboque: 9000, niveladora: 4200, carregadeira: 4200, rastelo: 2600, triturador: 3600, arado: 3800, semeadeira: 3800, pulverizador: 3800, colheitadeira: 4200 };
export const GEARS = {
  kit: { name: 'Kit manual da equipe', thumb: 'kit', use: 'Arar, cortar mato, árvores e pedras à mão', price: () => KIT, own: () => !!G.gear.kit },
  rocadeira: { name: 'Roçadeira', thumb: 'rocadeira', use: 'Corta mato bem mais rápido', price: () => TOOLS.rocadeira.price, own: () => !!G.player?.owned.rocadeira },
  motosserra: { name: 'Motosserra', thumb: 'motosserra', use: 'Derruba árvores em segundos', price: () => TOOLS.motosserra.price, own: () => !!G.player?.owned.motosserra },
  rastelo: { name: 'Rastelo', thumb: 'rastelo', use: '', price: () => TOOLS.rastelo?.price || 120, own: () => !!TOOLS.rastelo?.price && !!G.player?.owned.rastelo, fixOnly: true },
  trator: { name: 'Seu trator', thumb: 'trator', use: 'Quando está livre', price: () => V.mk2 ? 7500 : V.price, own: () => V.owned },
  equipe: { name: 'Tratores da equipe', thumb: 'trator_eq', use: 'Um por motorista', price: () => TEAM.price, own: () => fleet.length > 0 },
  vara: { name: 'Vara de pescar', thumb: 'vara', use: '', price: () => 260, own: () => !!G.gear.vara, fixOnly: true },
  caminhao: { name: 'Caminhões', thumb: 'cam_m', use: '', price: m => m.T.price, own: () => G.trucks.length > 0, fixOnly: true },
  ...Object.fromEntries(['triturador', 'arado', 'semeadeira', 'pulverizador', 'colheitadeira', 'niveladora', 'carregadeira'].map(k => [k, { fixOnly: k === 'niveladora' || k === 'carregadeira', name: IMPLEMENTS[k].name, thumb: k, use: { triturador: 'Limpa mato com o trator', arado: 'Ara com o trator', semeadeira: 'Planta com o trator', pulverizador: 'Rega com o trator', colheitadeira: 'Colhe com o trator' }[k], price: () => IMPLEMENTS[k].price || 420, own: () => !!V.impl[k] }])) };
/* os tratores da equipe gastam um a um; os outros são peça única */
export const worn = (k, m) => m ? m.wear || 0 : G.wear[k] || 0; export const broken = (k, m) => worn(k, m) >= 1;
export const fixCost = (k, m) => Math.max(10, Math.ceil(GEARS[k].price(m) * (k === 'caminhao' ? .45 : 1) * worn(k, m) * (broken(k, m) ? .42 : .32) / 5) * 5);
/** permissões de ferramenta da pessoa; nada vem liberado, você escolhe */
export const toolsOf = w => w.tools ||= {}; export function setTool(w, k, on) { toolsOf(w)[k] = on; dropRig(w); if (w._job && !w.bag && !w.cash) w._job = null; w._wait = 0; emit('save'); }
export const canUse = (w, k) => !!toolsOf(w)[k] && GEARS[k].own() && (k === 'equipe' || !broken(k));
const label = (k, m) => m?.T ? 'O ' + m.T.name.toLowerCase() : m ? 'O trator da equipe' : { kit: 'O kit manual', trator: 'O seu trator', triturador: 'O triturador', arado: 'O arado', pulverizador: 'O pulverizador' }[k] || 'A ' + GEARS[k].name.toLowerCase();
/** gasta a peça pelo tempo de uso; avisa perto do fim e quando quebra */
export function use(w, k, dt, m) {
  const a = worn(k, m), b = Math.min(1, a + dt / LIFE[k]); if (m) m.wear = b; else G.wear[k] = b; if (a < .8 && b >= .8) emit('toast', { t: `${label(k, m)} está gastando: ${Math.round((1 - b) * 100)}% de vida. Conserte na Oficina.`, kind: 'warn' });
  if (a < 1 && b >= 1) { sfx('thud'); tell(w, `parou: ${label(k, m).toLowerCase()} quebrou`); emit('save'); return true; } return false;
}
/* o que você comprou também gasta na sua mão; foice, machado, picareta e enxada são do pacote inicial e não quebram */
const BASIC = { rocadeira: 'a foice', motosserra: 'o machado' }, MINE = 3;
function wearMine(k, dt) { const a = worn(k); if (a >= 1) return; const b = G.wear[k] = Math.min(1, a + dt * MINE / (LIFE[k] || 3000)); if (a < .8 && b >= .8) emit('toast', { t: `${label(k)} está no fim da vida útil. Conserte na Oficina, em Minha gente.`, kind: 'warn' }); if (b >= 1) { sfx('thud'); emit('toast', { t: `${label(k)} quebrou.${BASIC[k] ? ` Você voltou a usar ${BASIC[k]}.` : ''} Conserte na Oficina.`, kind: 'warn' }); G.reTool(); emit('tool'); emit('save'); } }
G.wearTool = (k, t) => { if (TOOLS[k]?.price && !TOOLS[k].keep) wearMine(k, t); };
/** trator e implemento, enquanto você dirige; devolve falso se o implemento está quebrado */
G.wearMachine = (k, dt) => { wearMine('trator', dt * .6); if (k && broken(k)) return false; if (k) wearMine(k, dt); return true; };
export function fix(k, m) { const c = fixCost(k, m); if (!eco.spend(c)) return false; if (m) m.wear = 0; else G.wear[k] = 0; sfx('hammer'); emit('toast', { t: `${label(k, m)} está como novo${/^A /.test(label(k, m)) ? 'a' : ''}. Conserto: ${money(c)}` }); emit('inv'); emit('tool'); emit('save'); return true; }
/** o funcionário pergunta se pode mandar consertar */
export function wantFix(w, k, m) { askFix(w, (m ? 'eq' : k), `${label(k, m)} quebrou. Quer que eu mande consertar para continuar o serviço?`, fixCost(k, m), () => { if (broken(k, m)) { fix(k, m); w._wait = 0; } }, () => !broken(k, m)); }
export const shed = () => { const L = []; for (const k in GEARS) if (GEARS[k].own()) { if (k === 'equipe') fleet.forEach((m, i) => L.push([k, m, `Trator da equipe ${i + 1}`])); else if (k === 'caminhao') G.trucks.forEach(m => L.push([k, m, m.T.name])); else L.push([k, null, GEARS[k].name]); } return L; };
export { busyWith };
