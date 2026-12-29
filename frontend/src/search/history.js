import { browserKey } from '../data/browserDb.js'
export function readHistory(identity) { try { const v=JSON.parse(localStorage.getItem(browserKey(identity,'search-history'))||'[]');return Array.isArray(v)?v.slice(0,20):[] } catch(e){return []} }
export function addHistory(identity,query,enabled=true){if(!enabled)return;const q=String(query).trim().slice(0,160);if(!q)return;localStorage.setItem(browserKey(identity,'search-history'),JSON.stringify([q,...readHistory(identity).filter(v=>v!==q)].slice(0,20)))}
export function clearHistory(identity){localStorage.removeItem(browserKey(identity,'search-history'))}
