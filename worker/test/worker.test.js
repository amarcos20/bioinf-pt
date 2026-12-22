import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { validate, signToken, verifyToken, findDuplicate } from "../src/lib.js";

const NOW = Date.parse("2026-12-16T12:00:00Z");
const env = { GITHUB_REPO: "o/r", GITHUB_BRANCH: "main", GITHUB_TOKEN: "t", RESEND_API_KEY: "k", OWNER_EMAIL: "dono@example.com", SIGNING_SECRET: "s3cret-s3cret-s3cret", ALLOWED_ORIGINS: "https://amarcos20.github.io" };
const good = { type: "formacao", kind: "Workshop", title: "Workshop de Nextflow", organizer: "Grupo X", url: "https://exemplo.pt/ws", summary: "Introdução prática ao Nextflow para análise de dados.", date: "2027-02-12", endDate: "2027-02-14", mode: "presencial", city: "Porto", consent: true, t: NOW - 20000 };

function fake(initial = []) {
  const s = { list: initial, sha: 1, puts: [], emails: [], conflicts: 0 };
  s.fetch = async (url, opt = {}) => {
    if (url.includes("api.github.com")) {
      if (!opt.method) return new Response(JSON.stringify({ sha: String(s.sha), content: btoa(unescape(encodeURIComponent(JSON.stringify(s.list)))) }));
      if (s.conflicts > 0) { s.conflicts--; return new Response("{}", { status: 409 }); }
      const b = JSON.parse(opt.body); s.list = JSON.parse(decodeURIComponent(escape(atob(b.content)))); s.sha++; s.puts.push(b.message);
      return new Response("{}");
    }
    if (url.includes("resend")) { s.emails.push(JSON.parse(opt.body)); return new Response("{}"); }
    throw new Error("url inesperado " + url);
  };
  return s;
}
const call = (path, init, s, e = env) => worker.fetch(new Request("https://w.dev" + path, init), e, {}, { fetch: s.fetch, now: NOW });
let n = 0;
const post = (body, s, headers = {}) => call("/submit", { method: "POST", headers: { "CF-Connecting-IP": `1.1.1.${++n}`, Origin: "https://amarcos20.github.io", "content-type": "application/json", ...headers }, body: JSON.stringify(body) }, s);

test("validate rejeita lixo e aceita pedido válido", () => {
  assert.ok(validate({}, NOW).errors.type);
  assert.ok(validate({ ...good, url: "http://x.pt" }, NOW).errors.url);
  assert.ok(validate({ ...good, url: "https://127.0.0.1/x" }, NOW).errors.url);
  assert.ok(validate({ ...good, date: "2020-01-01" }, NOW).errors.date);
  assert.ok(validate({ ...good, consent: false }, NOW).errors.consent);
  assert.equal(validate(good, NOW).value.title, good.title);
});

test("submissão grava rascunho não publicado e envia email com links", async () => {
  const s = fake([]);
  const r = await post(good, s);
  assert.equal(r.status, 200);
  assert.equal(s.list.length, 1);
  assert.equal(s.list[0].published, false);
  assert.equal(s.list[0].category, "formacoes");
  assert.equal(s.list[0].dateLabel, "12–14 fev 2027");
  assert.equal(s.emails.length, 1);
  assert.match(s.emails[0].html, /\/decide\?t=/);
  assert.equal(s.emails[0].to[0], "dono@example.com");
});

test("email do autor não é gravado no repositório", async () => {
  const s = fake([]);
  await post({ ...good, contact: "autor@privado.pt" }, s);
  assert.ok(!JSON.stringify(s.list).includes("autor@privado.pt"));
});

test("limite por IP", async () => {
  const s = fake([]);
  let last;
  for (let i = 0; i < 7; i++) last = await post({ ...good, title: "Título número " + i, url: "https://e.pt/" + i }, s, { "CF-Connecting-IP": "7.7.7.77" });
  assert.equal(last.status, 429);
});

test("honeypot, rapidez e origem", async () => {
  const s = fake([]);
  assert.equal((await post({ ...good, website: "spam" }, s)).status, 200);
  assert.equal(s.list.length, 0);
  assert.equal((await post({ ...good, t: NOW - 500 }, s)).status, 429);
  assert.equal((await post(good, s, { Origin: "https://mau.com" })).status, 403);
});

test("duplicado é recusado", async () => {
  const s = fake([{ id: "a", title: "Outro", url: "https://exemplo.pt/ws/", date: "2027-01-01", published: true }]);
  assert.equal((await post(good, s)).status, 409);
});

test("conflito 409 do GitHub é repetido", async () => {
  const s = fake([]); s.conflicts = 2;
  assert.equal((await post(good, s)).status, 200);
  assert.equal(s.list.length, 1);
});

test("falha do email não perde o rascunho", async () => {
  const s = fake([]);
  const f = s.fetch; s.fetch = async (u, o) => (u.includes("resend") ? new Response("x", { status: 500 }) : f(u, o));
  assert.equal((await post(good, s)).status, 200);
  assert.equal(s.list.length, 1);
});

async function linkFor(s, action) {
  const urls = s.emails[0].html.match(/https:\/\/w\.dev\/decide\?t=[^"&\s]+/g).map((x) => new URL(x));
  return urls.find((u) => JSON.parse(atob(u.searchParams.get("t").split(".")[0].replace(/-/g, "+").replace(/_/g, "/"))).a === action);
}

test("aprovar: GET não altera, POST publica; segunda vez diz já tratado", async () => {
  const s = fake([]); await post(good, s);
  const u = await linkFor(s, "approve");
  const g = await call(u.pathname + u.search, {}, s);
  assert.equal(g.status, 200); assert.equal(s.list[0].published, false);
  const t = u.searchParams.get("t");
  const p = await call("/decide", { method: "POST", body: new URLSearchParams({ t }) }, s);
  assert.match(await p.text(), /Publicado/);
  assert.equal(s.list[0].published, true);
  const again = await call("/decide", { method: "POST", body: new URLSearchParams({ t }) }, s);
  assert.match(await again.text(), /já foi publicado ou rejeitado|Já tratado/i);
});

test("rejeitar apaga o rascunho", async () => {
  const s = fake([]); await post(good, s);
  const t = (await linkFor(s, "reject")).searchParams.get("t");
  await call("/decide", { method: "POST", body: new URLSearchParams({ t }) }, s);
  assert.equal(s.list.length, 0);
});

test("token adulterado ou expirado é inválido", async () => {
  const tk = await signToken("s3cret-s3cret-s3cret", { id: "x", a: "approve", exp: NOW + 1000 });
  assert.ok(await verifyToken("s3cret-s3cret-s3cret", tk, NOW));
  assert.equal(await verifyToken("outro", tk, NOW), null);
  assert.equal(await verifyToken("s3cret-s3cret-s3cret", tk, NOW + 5000), null);
  assert.equal(await verifyToken("s3cret-s3cret-s3cret", tk.slice(0, -2) + "xx", NOW), null);
});

test("segurança: segredo curto, origem em falta e pedido grande são recusados", async () => {
  const s = fake([]);
  assert.equal(await verifyToken("curto", await signToken("s3cret-s3cret-s3cret", { id: "x", a: "approve", exp: NOW + 1000 }), NOW), null);
  await assert.rejects(() => signToken("curto", { id: "x", a: "approve", exp: NOW + 1000 }));
  assert.equal((await call("/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(good) }, s)).status, 403);
  assert.equal((await post({ ...good, details: "x".repeat(30000) }, s)).status, 413);
});

test("mensagem para a equipa vai só no email; o prazo de inscrição é gravado", async () => {
  const s = fake([]);
  await post({ ...good, notes: "Sou a organizadora <b>do evento</b>", deadline: "2027-02-01" }, s);
  assert.ok(!JSON.stringify(s.list).includes("organizadora"));
  assert.equal(s.list[0].deadline, "2027-02-01");
  assert.match(s.emails[0].text, /Sou a organizadora/);
  assert.ok(!s.emails[0].html.includes("<b>do evento"), "html do email tem de escapar a mensagem");
});

// ---- painel /admin (Cloudflare Access)
import { resetAccessCache } from "../src/access.js";
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jb = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));
async function access(claims = {}, tamper = false) {
  const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const jwk = { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)), kid: "k1" };
  const head = jb({ alg: "RS256", kid: "k1" });
  const body = jb({ aud: ["AUD1"], iss: "https://eq.cloudflareaccess.com", email: "eu@example.com", exp: Math.floor(NOW / 1000) + 600, ...claims });
  const sig = b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, new TextEncoder().encode(`${head}.${body}`)));
  return { jwt: `${head}.${body}.${tamper ? sig.slice(0, -4) + "AAAA" : sig}`, jwks: { keys: [jwk] } };
}
const aenv = { ...env, CF_ACCESS_TEAM_DOMAIN: "eq.cloudflareaccess.com", CF_ACCESS_AUD: "AUD1" };
function withCerts(s, jwks) { const f = s.fetch; s.fetch = async (u, o) => (u.includes("cloudflareaccess.com") ? new Response(JSON.stringify(jwks)) : f(u, o)); }
const draft = { id: "x-1", category: "carreiras", kind: "Vaga", title: "Vaga X", url: "https://e.pt/v", published: false, origin: "scraper" };

test("/admin recusa pedidos sem JWT válido ou sem configuração", async () => {
  resetAccessCache();
  const s = fake([draft]);
  assert.equal((await call("/admin/api/list", {}, s, aenv)).status, 403);
  const a = await access();
  withCerts(s, a.jwks);
  assert.equal((await call("/admin/api/list", { headers: { "Cf-Access-Jwt-Assertion": a.jwt } }, s, env)).status, 403); // sem CF_ACCESS_*
  const bad = await access({}, true); resetAccessCache(); withCerts(s, bad.jwks);
  assert.equal((await call("/admin/api/list", { headers: { "Cf-Access-Jwt-Assertion": bad.jwt } }, s, aenv)).status, 403);
  const wrong = await access({ aud: ["OUTRO"] }); resetAccessCache(); withCerts(s, wrong.jwks);
  assert.equal((await call("/admin", { headers: { "Cf-Access-Jwt-Assertion": wrong.jwt } }, s, aenv)).status, 403);
  const old = await access({ exp: 1 }); resetAccessCache(); withCerts(s, old.jwks);
  assert.equal((await call("/admin", { headers: { "Cf-Access-Jwt-Assertion": old.jwt } }, s, aenv)).status, 403);
});

test("/admin lista rascunhos, aprova e rejeita", async () => {
  resetAccessCache();
  const s = fake([draft, { ...draft, id: "x-2", title: "Y", url: "https://e.pt/y" }, { id: "pub", published: true, title: "P", url: "https://e.pt/p" }]);
  const a = await access(); withCerts(s, a.jwks);
  const h = { "Cf-Access-Jwt-Assertion": a.jwt };
  const l = await (await call("/admin/api/list", { headers: h }, s, aenv)).json();
  assert.deepEqual(l.items.map((x) => x.id), ["x-1", "x-2"]);
  assert.equal(l.items[0].origin, "scraper");
  const page = await call("/admin", { headers: h }, s, aenv);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy"), /script-src 'self'/);
  const post = (body, extra = {}) => call("/admin/api/decide", { method: "POST", headers: { ...h, "content-type": "application/json", ...extra }, body: JSON.stringify(body) }, s, aenv);
  assert.equal((await post({ id: "x-1", action: "approve" }, { Origin: "https://evil.example" })).status, 403);
  assert.equal((await post({ id: "x-1", action: "approve" })).status, 200);
  assert.equal(s.list.find((x) => x.id === "x-1").published, true);
  assert.equal((await post({ id: "x-1", action: "approve" })).status, 409);
  assert.equal((await post({ id: "x-2", action: "reject" })).status, 200);
  assert.ok(!s.list.find((x) => x.id === "x-2"));
  assert.equal((await post({ id: "pub", action: "reject" })).status, 409);
  assert.equal((await post({ id: "x", action: "apagar" })).status, 400);
});

test("sem RESEND_API_KEY a submissão guarda o rascunho e não envia email", async () => {
  const s = fake([]);
  const { RESEND_API_KEY, ...semEmail } = env;
  const r = await worker.fetch(new Request("https://w.dev/submit", { method: "POST", headers: { "CF-Connecting-IP": "8.8.4.4", Origin: "https://amarcos20.github.io", "content-type": "application/json" }, body: JSON.stringify(good) }), semEmail, {}, { fetch: s.fetch, now: NOW });
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(s.emails.length, 0);
  assert.equal(s.list.length, 1);
});
