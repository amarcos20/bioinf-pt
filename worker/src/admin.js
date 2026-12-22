// Painel de aprovação: lista os rascunhos de data/items.json e aprova ou rejeita.
// Protegido pela Cloudflare Access (login Google). Ver worker/README.md.
import { mutateItems } from "./lib.js";
import { accessUser } from "./access.js";
import { esc } from "./pages.js";

const HDR = { "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY" };
const jres = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...HDR, "content-type": "application/json; charset=utf-8" } });

const CSS = `:root{color-scheme:light}*{box-sizing:border-box}body{font:16px/1.5 system-ui,Arial,sans-serif;color:#141414;background:#F8FAF9;margin:0}header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 20px;background:#fff;border-bottom:1px solid #E5E7E5}h1{font-size:1.15rem;margin:0}.m{color:#5b6560;font-size:.85rem}main{max-width:820px;margin:0 auto;padding:20px 16px 60px}.tabs{display:flex;gap:8px;margin:0 0 16px;flex-wrap:wrap}.tabs button{border:1px solid #D5DAD6;background:#fff;border-radius:999px;padding:7px 14px;font:inherit;cursor:pointer}.tabs button[aria-pressed=true]{background:#141414;color:#fff;border-color:#141414}.card{background:#fff;border:1px solid #E5E7E5;border-radius:8px;padding:16px;margin:0 0 12px}.card h2{font-size:1.05rem;margin:0 0 4px}.tag{display:inline-block;font-size:.72rem;font-weight:600;letter-spacing:.03em;text-transform:uppercase;border-radius:999px;padding:2px 9px;background:#E8F3EE;color:#036B4A;margin-right:6px}.tag.s{background:#EEF0FB;color:#3340A8}.warn{color:#B45309}dl{margin:10px 0;display:grid;grid-template-columns:110px 1fr;gap:4px 12px}dt{color:#5b6560;font-size:.85rem}dd{margin:0;overflow-wrap:anywhere}.act{display:flex;gap:8px;margin-top:12px}.b{border:0;border-radius:999px;padding:10px 20px;font:inherit;font-weight:600;color:#fff;cursor:pointer}.b:disabled{opacity:.5}.ok{background:#059669}.no{background:#DC2626}a{color:#036B4A}#msg{position:sticky;top:0;margin:0 0 12px}.empty{text-align:center;color:#5b6560;padding:40px 0}`;

export function adminPage(user) {
  const html = `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Painel · Bioinf.pt</title><style>${CSS}</style></head><body><header><h1>Painel Bioinf.pt</h1><span class="m">${esc(user)}</span></header><main><div id="msg" class="m" role="status"></div><div class="tabs" id="tabs"></div><div id="list"><p class="empty">A carregar…</p></div></main><script src="/admin/app.js"></script></body></html>`;
  return new Response(html, { headers: { ...HDR, "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
}

// JavaScript do painel (ficheiro próprio para cumprir a CSP sem scripts inline). Usa textContent: nada de innerHTML com dados.
const APP_JS = `(()=>{
const $=s=>document.querySelector(s);let all=[],filter="todos";
const msg=t=>{$("#msg").textContent=t||""};
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
async function api(p,o){const r=await fetch(p,{credentials:"same-origin",...o});if(!r.ok)throw new Error(r.status);return r.json()}
function tabs(){const t=$("#tabs");t.textContent="";const n=k=>k==="todos"?all.length:all.filter(x=>x.origin===k).length;
[["todos","Todos"],["form","Do formulário"],["scraper","Automáticos"]].forEach(([k,l])=>{const b=el("button","",l+" ("+n(k)+")");b.setAttribute("aria-pressed",String(filter===k));b.onclick=()=>{filter=k;draw()};t.append(b)})}
function row(dl,k,v,link){if(!v)return;dl.append(el("dt","",k));const d=el("dd");if(link&&/^https:\\/\\//.test(v)){const a=el("a","",v);a.href=v;a.target="_blank";a.rel="noopener noreferrer";d.append(a)}else d.textContent=v;dl.append(d)}
function card(it){const c=el("article","card");const h=el("h2","",it.title);const tg=el("span","tag"+(it.origin==="scraper"?" s":""),it.origin==="scraper"?"Automático":"Formulário");
c.append(tg,el("span","m",it.category+" · "+(it.kind||"")),h);
(it.warnings||[]).forEach(w=>c.append(el("div","warn m","Atenção: "+w)));
const dl=el("dl");row(dl,"Quando",it.dateLabel);row(dl,"Onde",it.location);row(dl,"Entidade",it.source);row(dl,"Link",it.url,1);row(dl,"Resumo",it.summary);row(dl,"Detalhes",it.details);row(dl,"Adicionado",it.addedAt);c.append(dl);
const a=el("div","act");const ok=el("button","b ok","Aprovar e publicar"),no=el("button","b no","Rejeitar");
const go=async act=>{if(act==="reject"&&!confirm("Apagar este rascunho?"))return;ok.disabled=no.disabled=true;try{await api("/admin/api/decide",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:it.id,action:act})});all=all.filter(x=>x.id!==it.id);msg(act==="approve"?"Publicado. Fica no site dentro de 1 a 2 minutos.":"Rascunho apagado.");draw()}catch(e){ok.disabled=no.disabled=false;msg("Não foi possível concluir ("+e.message+"). Tenta outra vez.")}};
ok.onclick=()=>go("approve");no.onclick=()=>go("reject");a.append(ok,no);c.append(a);return c}
function draw(){tabs();const l=$("#list");l.textContent="";const xs=all.filter(x=>filter==="todos"||x.origin===filter);if(!xs.length){l.append(el("p","empty","Nada à espera de revisão."));return}xs.forEach(x=>l.append(card(x)))}
api("/admin/api/list").then(d=>{all=d.items;draw()}).catch(e=>{$("#list").textContent="";msg("Não foi possível carregar ("+e.message+").")});
})();`;

const WARN = (it) => {
  const w = [];
  if (!it.url) w.push("sem ligação");
  else if (/(bit\.ly|tinyurl|t\.co|goo\.gl|linktr\.ee)/.test(it.url)) w.push("link encurtado ou agregador");
  if (/\b(grátis|gratis|ganha|dinheiro fácil|clica aqui)\b/i.test(`${it.title} ${it.summary}`)) w.push("texto com ar de spam");
  return w;
};
const view = (it) => ({ id: it.id, title: it.title, category: it.category, kind: it.kind, dateLabel: it.dateLabel, location: it.location, source: it.source, url: it.url, summary: it.summary, details: it.details, addedAt: it.addedAt, origin: it.origin === "scraper" ? "scraper" : "form", warnings: WARN(it) });

export async function handleAdmin(req, env, fetchFn, now) {
  const { pathname } = new URL(req.url);
  const user = await accessUser(req, env, fetchFn, now);
  if (!user) return new Response("Acesso reservado à equipa.", { status: 403, headers: HDR });

  if (pathname === "/admin" && req.method === "GET") return adminPage(user);
  if (pathname === "/admin/app.js" && req.method === "GET") return new Response(APP_JS, { headers: { ...HDR, "content-type": "text/javascript; charset=utf-8" } });

  if (pathname === "/admin/api/list" && req.method === "GET") {
    const r = await mutateItems(env, (list) => ({ pending: list.filter((x) => x.published === false) }), "", fetchFn);
    return jres({ items: r.pending.map(view) });
  }

  if (pathname === "/admin/api/decide" && req.method === "POST") {
    const o = req.headers.get("Origin");
    if (o && o !== new URL(req.url).origin) return jres({ ok: false }, 403); // pedidos de outros sites
    if (!/^application\/json/.test(req.headers.get("content-type") || "")) return jres({ ok: false }, 415);
    let b; try { b = await req.json(); } catch { return jres({ ok: false }, 400); }
    if (!b || typeof b.id !== "string" || (b.action !== "approve" && b.action !== "reject")) return jres({ ok: false }, 400);
    const out = await mutateItems(env, (list) => {
      const it = list.find((x) => x.id === b.id);
      if (!it) return { gone: true };
      if (it.published !== false) return { done: true };
      if (b.action === "reject") return { list: list.filter((x) => x.id !== b.id), rejected: it };
      return { list: list.map((x) => (x.id === b.id ? { ...x, published: true, badge: x.badge || "Novo", addedAt: new Date(now).toISOString().slice(0, 19) } : x)), approved: it };
    }, `${b.action === "approve" ? "Aprovado" : "Rejeitado"} no painel (${user}): ${b.id}`.slice(0, 150), fetchFn);
    if (out.gone || out.done) return jres({ ok: false, error: "Já tratado." }, 409);
    return jres({ ok: true });
  }
  return new Response("Não encontrado", { status: 404, headers: HDR });
}
