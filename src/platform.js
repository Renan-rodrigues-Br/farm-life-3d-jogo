// Integração com a CrazyGames: só carrega o SDK quando o jogo roda no domínio deles.
import { suspend } from './audio.js';
let sdk = null; const here = /(^|\.)crazygames\.(com|[a-z.]+)$/.test(location.hostname) || /crazygames/.test(document.referrer);
export async function initPlatform() { if (!here) return; try { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'; s.onload = ok; s.onerror = no; document.head.append(s); }); await window.CrazyGames.SDK.init(); sdk = window.CrazyGames.SDK; sdk.game.loadingStart?.(); } catch { sdk = null; } }
export const loaded = () => sdk?.game.loadingStop?.(); export const playing = on => { try { on ? sdk?.game.gameplayStart() : sdk?.game.gameplayStop(); } catch {} }; export const happy = () => { try { sdk?.game.happytime(); } catch {} };
export function midgame() { return new Promise(ok => { if (!sdk) return ok(); suspend(true); const f = () => { suspend(false); ok(); }; sdk.ad.requestAd('midgame', { adStarted() {}, adFinished: f, adError: f }); }); }
