// Verifica o JWT que a Cloudflare Access junta a cada pedido (cabeçalho Cf-Access-Jwt-Assertion).
// Sem CF_ACCESS_TEAM_DOMAIN e CF_ACCESS_AUD configurados, o painel fica fechado (nunca aberto por omissão).
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const dec = (s) => JSON.parse(new TextDecoder().decode(unb64u(s)));
let cache = { at: 0, keys: null };

async function jwks(env, fetchFn) {
  if (cache.keys && Date.now() - cache.at < 3600000) return cache.keys;
  const r = await fetchFn(`https://${env.CF_ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error(`certs ${r.status}`);
  cache = { at: Date.now(), keys: (await r.json()).keys || [] };
  return cache.keys;
}

export function resetAccessCache() { cache = { at: 0, keys: null }; }

// Devolve o email autenticado, ou null.
export async function accessUser(req, env, fetchFn, now = Date.now()) {
  if (!env.CF_ACCESS_TEAM_DOMAIN || !env.CF_ACCESS_AUD) return null;
  const jwt = req.headers.get("Cf-Access-Jwt-Assertion");
  const parts = String(jwt || "").split(".");
  if (parts.length !== 3) return null;
  try {
    const head = dec(parts[0]);
    if (head.alg !== "RS256") return null;
    const jwk = (await jwks(env, fetchFn)).find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64u(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;
    const c = dec(parts[1]);
    const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
    if (!aud.includes(env.CF_ACCESS_AUD)) return null;
    if (c.iss !== `https://${env.CF_ACCESS_TEAM_DOMAIN}`) return null;
    if (!(c.exp * 1000 > now)) return null;
    return c.email || null;
  } catch { return null; }
}
