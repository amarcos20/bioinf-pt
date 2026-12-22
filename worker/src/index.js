// Serviço de submissões do Bioinf.pt (Cloudflare Worker).
//   POST /submit    recebe o formulário, grava um RASCUNHO em data/items.json e avisa o dono por email
//   GET  /decide    página de confirmação (o link do email)
//   POST /decide    aprova (published: true) ou rejeita (apaga o rascunho)
//   /admin          painel de revisão (só com login Google via Cloudflare Access)
// Nada é publicado sem a aprovação do dono.
import { TYPES, validate, buildItem, findDuplicate, mutateItems, signToken, verifyToken } from "./lib.js";
import { page, esc, emailContent, decisionPage } from "./pages.js";
import { handleAdmin } from "./admin.js";

const MAX_PENDING = 30;
const MAX_BODY = 20000; // bytes: o formulário legítimo fica muito abaixo
const TOKEN_TTL = 30 * 86400000;
const hits = new Map(); // limite por IP, por instância (ajuda, não substitui o Turnstile)

const origins = (env) => String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
function cors(env, req) {
  const o = req.headers.get("Origin");
  const h = { "Vary": "Origin" };
  if (o && origins(env).includes(o)) Object.assign(h, { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" });
  return h;
}
const json = (env, req, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...cors(env, req) } });

function rateLimited(ip, now) {
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600000);
  recent.push(now); hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 5;
}

async function turnstileOk(env, token, ip, fetchFn) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  const r = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: String(token), remoteip: ip }) });
  return r.ok && (await r.json()).success === true;
}

async function sendEmail(env, mail, replyTo, fetchFn) {
  const r = await fetchFn("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM || "Bioinf.pt <onboarding@resend.dev>", to: [env.OWNER_EMAIL], subject: mail.subject, html: mail.html, text: mail.text, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}`);
}

function warningsFor(it, v) {
  const w = [];
  const host = new URL(it.url).hostname.replace(/^www\./, "");
  if (/(bit\.ly|tinyurl|t\.co|goo\.gl|linktr\.ee)$/.test(host)) w.push("link encurtado ou agregador");
  if (!v.contact) w.push("sem contacto do autor");
  if (/\b(grátis|gratis|ganha|dinheiro fácil|clica aqui)\b/i.test(`${it.title} ${it.summary}`)) w.push("texto com ar de spam");
  return w;
}

async function submit(req, env, fetchFn, now) {
  if (typeof env.SIGNING_SECRET !== "string" || env.SIGNING_SECRET.length < 16) { console.error("SIGNING_SECRET em falta ou curto"); return json(env, req, { ok: false, error: "Serviço indisponível." }, 503); }
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return json(env, req, { ok: false, error: "Pedido demasiado grande." }, 413);
  let body;
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(env, req, { ok: false, error: "Pedido demasiado grande." }, 413);
  try { body = JSON.parse(raw); } catch { return json(env, req, { ok: false, error: "Pedido inválido." }, 400); }
  if (body && body.website) return json(env, req, { ok: true }); // honeypot: finge sucesso
  if (Number(body?.t) && now - Number(body.t) < 3000) return json(env, req, { ok: false, error: "Demasiado rápido. Tenta outra vez." }, 429);
  const ip = req.headers.get("CF-Connecting-IP") || "anon";
  if (rateLimited(ip, now)) return json(env, req, { ok: false, error: "Demasiadas submissões. Tenta mais tarde." }, 429);
  if (!(await turnstileOk(env, body?.turnstile, ip, fetchFn))) return json(env, req, { ok: false, error: "Não foi possível verificar que és uma pessoa." }, 400);

  const { errors, value } = validate(body, now);
  if (errors) return json(env, req, { ok: false, errors }, 422);
  const item = buildItem(value, now);

  let outcome;
  try {
    outcome = await mutateItems(env, (list) => {
      if (list.filter((x) => x.submitted && x.published === false).length >= MAX_PENDING) return { full: true };
      const dup = findDuplicate(list, item);
      if (dup) return { duplicate: true };
      return { list: [...list, item], added: true };
    }, `Submissão pendente: ${item.title}`.slice(0, 120), fetchFn);
  } catch (err) {
    console.error("github", err.message);
    return json(env, req, { ok: false, error: "Não foi possível guardar agora. Tenta mais tarde." }, 502);
  }
  if (outcome?.full) return json(env, req, { ok: false, error: "Há muitas submissões à espera de revisão. Tenta daqui a uns dias." }, 429);
  if (outcome?.duplicate) return json(env, req, { ok: false, errors: { url: "Este momento já existe na agenda." } }, 409);

  if (!env.RESEND_API_KEY || !env.OWNER_EMAIL) return json(env, req, { ok: true }); // sem email: a revisão faz-se no painel /admin

  const exp = now + TOKEN_TTL;
  const base = `${new URL(req.url).origin}/decide?t=`;
  const links = { approve: base + (await signToken(env.SIGNING_SECRET, { id: item.id, a: "approve", exp })), reject: base + (await signToken(env.SIGNING_SECRET, { id: item.id, a: "reject", exp })) };
  try {
    await sendEmail(env, emailContent(item, links, { contact: value.contact, notes: value.notes, warnings: warningsFor(item, value) }), value.contact || undefined, fetchFn);
  } catch (err) {
    console.error("email", err.message); // o rascunho já está no CMS: o dono vê-o lá
  }
  return json(env, req, { ok: true });
}

async function decide(req, env, fetchFn, now) {
  const url = new URL(req.url);
  const token = req.method === "POST" ? String((await req.formData()).get("t") || "") : url.searchParams.get("t");
  const data = await verifyToken(env.SIGNING_SECRET, token, now);
  if (!data) return page("Link inválido", "<h1>Link inválido ou expirado</h1><p class=\"m\">Usa o Pages CMS para tratar este item.</p>");

  if (req.method === "GET") {
    let item;
    try { item = await mutateItems(env, (list) => ({ found: list.find((x) => x.id === data.id) }), "", fetchFn); } catch { return page("Erro", "<h1>Não foi possível ler a agenda</h1><p class=\"m\">Tenta outra vez dentro de instantes.</p>"); }
    if (!item?.found) return page("Já tratado", "<h1>Já tratado</h1><p class=\"m\">Este item já não está pendente.</p>");
    if (item.found.published !== false) return page("Já publicado", "<h1>Já está publicado</h1><p class=\"m\">Não é preciso fazer mais nada.</p>");
    return decisionPage(item.found, data.a, token);
  }

  const outcome = await mutateItems(env, (list) => {
    const it = list.find((x) => x.id === data.id);
    if (!it) return { gone: true };
    if (it.published !== false) return { done: true };
    if (data.a === "reject") return { list: list.filter((x) => x.id !== data.id), rejected: it };
    return { list: list.map((x) => (x.id === data.id ? { ...x, published: true, badge: x.badge || "Novo", addedAt: new Date(now).toISOString().slice(0, 19) } : x)), approved: it };
  }, `${data.a === "approve" ? "Aprovado" : "Rejeitado"}: ${data.id}`, fetchFn).catch(() => null);
  if (!outcome) return page("Erro", "<h1>Não foi possível concluir</h1><p class=\"m\">Tenta outra vez ou usa o Pages CMS.</p>");
  if (outcome.gone || outcome.done) return page("Já tratado", "<h1>Já tratado</h1><p class=\"m\">Este item já foi publicado ou rejeitado.</p>");
  return outcome.approved
    ? page("Publicado", `<h1>Publicado</h1><p class="m"><b>${esc(outcome.approved.title)}</b> fica no site dentro de 1 a 2 minutos.</p>`)
    : page("Rejeitado", `<h1>Rejeitado</h1><p class="m">O rascunho <b>${esc(outcome.rejected.title)}</b> foi apagado.</p>`);
}

export default {
  async fetch(req, env, _ctx, deps = {}) {
    const fetchFn = deps.fetch || fetch;
    const now = deps.now ?? Date.now();
    const { pathname } = new URL(req.url);
    try {
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env, req) });
      const o = req.headers.get("Origin");
      if (pathname === "/submit" && req.method === "POST") {
        if (!o || !origins(env).includes(o)) return json(env, req, { ok: false, error: "Origem não permitida." }, 403);
        return await submit(req, env, fetchFn, now);
      }
      if (pathname === "/decide" && (req.method === "GET" || req.method === "POST")) return await decide(req, env, fetchFn, now);
      if (pathname === "/admin" || pathname.startsWith("/admin/")) return await handleAdmin(req, env, fetchFn, now);
      if (pathname === "/types") return json(env, req, Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, { label: t.label, kinds: t.kinds }])));
      return new Response("Bioinf.pt submissões", { status: pathname === "/" ? 200 : 404 });
    } catch (err) {
      console.error("erro", err.message);
      return new Response("Erro interno", { status: 500 });
    }
  },
};
