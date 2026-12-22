// Lógica pura do serviço de submissões do Bioinf.pt: tipos, validação, texto das datas, tokens e GitHub.
// Sem dependências: corre num Cloudflare Worker e no Node (testes).

export const TYPES = {
  evento: { category: "eventos", label: "Evento", kinds: ["Conferência", "Encontro / meetup", "Seminário / webinar", "Hackathon / competição"], dates: "range", place: true },
  formacao: { category: "formacoes", label: "Formação", kinds: ["Workshop", "Curso", "Escola de verão", "Tutorial online"], dates: "range", place: true, price: true },
  bolsa: { category: "bolsas", label: "Bolsa", kinds: ["Bolsa de iniciação (BI/BIC)", "Mestrado", "Doutoramento", "Pós-doutoramento", "Outra"], dates: "deadline", place: true },
  vaga: { category: "carreiras", label: "Vaga / oportunidade", kinds: ["Emprego", "Estágio", "Posição de investigação", "Concurso"], dates: "deadline", place: true, contract: true },
  noticia: { category: "novidades", label: "Notícia / novidade", kinds: ["Notícia", "Publicação / preprint", "Ferramenta ou recurso", "Comunidade"], dates: "single", place: false },
};
export const MODES = { presencial: "Presencial", online: "Online", hibrido: "Híbrido" };
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const DAY = 86400000;

export const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/[ \t]+/g, " ").trim().slice(0, max);
export const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T12:00:00Z")) && new Date(s + "T12:00:00Z").toISOString().slice(0, 10) === s;
const dayNum = (s) => Math.floor(Date.parse(s + "T12:00:00Z") / DAY);

export function fmtDate(s) {
  const [y, m, d] = s.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
export function dateLabel(type, date, endDate) {
  if (TYPES[type].dates === "deadline") return `Prazo: ${fmtDate(date)}`;
  if (!endDate || endDate === date) return fmtDate(date);
  const [y1, m1, d1] = date.split("-").map(Number), [y2, m2, d2] = endDate.split("-").map(Number);
  if (y1 === y2 && m1 === m2) return `${d1}–${d2} ${MONTHS[m1 - 1]} ${y1}`;
  if (y1 === y2) return `${d1} ${MONTHS[m1 - 1]} – ${d2} ${MONTHS[m2 - 1]} ${y1}`;
  return `${fmtDate(date)} – ${fmtDate(endDate)}`;
}

export function validUrl(u) {
  let x;
  try { x = new URL(u); } catch { return false; }
  if (x.protocol !== "https:" || x.username || x.password) return false;
  const h = x.hostname;
  if (!h.includes(".") || /^\d+(\.\d+){3}$/.test(h) || h.includes(":") || h === "localhost" || h.endsWith(".local")) return false;
  return u.length <= 300;
}

/** Valida e normaliza o pedido. Devolve { errors } ou { value }. */
export function validate(body, now = Date.now()) {
  const e = {};
  const p = body && typeof body === "object" ? body : {};
  const type = String(p.type || "");
  const T = TYPES[type];
  if (!T) return { errors: { type: "Escolhe o tipo de momento." } };
  const v = { type };
  v.kind = clean(p.kind, 60);
  if (!T.kinds.includes(v.kind)) e.kind = "Escolhe uma das opções.";
  v.title = clean(p.title, 140);
  if (v.title.length < 5) e.title = "O título precisa de pelo menos 5 caracteres.";
  v.organizer = clean(p.organizer, 120);
  if (v.organizer.length < 2) e.organizer = "Indica quem organiza ou publica.";
  v.url = clean(p.url, 300);
  if (!validUrl(v.url)) e.url = "Indica um link oficial que comece por https://.";
  v.summary = clean(p.summary, 280);
  if (v.summary.length < 20) e.summary = "O resumo precisa de pelo menos 20 caracteres.";
  v.details = clean(p.details, 1500);

  const today = Math.floor(now / DAY);
  v.date = clean(p.date, 10);
  if (!isDate(v.date)) e.date = "Indica uma data válida.";
  else if (T.dates === "single") { if (dayNum(v.date) < today - 60 || dayNum(v.date) > today + 2) e.date = "A data de publicação deve ser recente."; }
  else if (dayNum(v.date) < today - 1) e.date = T.dates === "deadline" ? "O prazo já passou." : "A data de início já passou.";
  else if (dayNum(v.date) > today + 730) e.date = "A data está demasiado longe.";
  v.endDate = clean(p.endDate, 10);
  if (T.dates === "range" && v.endDate) {
    if (!isDate(v.endDate) || (isDate(v.date) && dayNum(v.endDate) < dayNum(v.date)) || (isDate(v.date) && dayNum(v.endDate) - dayNum(v.date) > 60)) e.endDate = "A data de fim deve ser igual ou posterior à de início.";
  } else v.endDate = "";
  v.deadline = clean(p.deadline, 10);
  if (T.dates === "range" && v.deadline) {
    if (!isDate(v.deadline) || (isDate(v.date) && dayNum(v.deadline) > dayNum(v.date))) e.deadline = "O prazo de inscrição deve ser até à data de início.";
  } else v.deadline = "";

  if (T.place) {
    v.mode = clean(p.mode, 12);
    if (!MODES[v.mode]) e.mode = "Escolhe a modalidade.";
    v.city = clean(p.city, 60);
    if (v.mode && v.mode !== "online" && v.city.length < 2) e.city = "Indica a cidade.";
  }
  v.price = T.price ? clean(p.price, 60) : "";
  v.contract = T.contract ? clean(p.contract, 60) : "";
  v.notes = clean(String(p.notes ?? "").replace(/\r/g, ""), 1000); // só vai no email ao dono; nunca para o items.json público
  v.contact = clean(p.contact, 120);
  if (v.contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.contact)) e.contact = "Esse email não parece válido.";
  if (p.consent !== true) e.consent = "É preciso aceitar para submeter.";
  return Object.keys(e).length ? { errors: e } : { value: v };
}

export const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "") || "momento";
export const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const normUrl = (u) => { try { const x = new URL(u); return (x.hostname + x.pathname).toLowerCase().replace(/\/+$/, ""); } catch { return String(u).toLowerCase(); } };
const stamp = (now) => new Date(now).toISOString().slice(0, 19);

/** Constrói a entrada de data/items.json, como rascunho (published: false). */
export function buildItem(v, now = Date.now(), rand = Math.random) {
  const T = TYPES[v.type];
  const location = !T.place ? "Online" : v.mode === "online" ? "Online" : `${v.city} · ${MODES[v.mode]}`;
  const extra = [`Tipo: ${v.kind}.`];
  if (v.deadline) extra.push(`Inscrições até ${fmtDate(v.deadline)}.`);
  if (v.price) extra.push(`Preço: ${v.price}.`);
  if (v.contract) extra.push(`Contrato: ${v.contract}.`);
  if (T.dates === "range" && v.mode) extra.push(`Modalidade: ${MODES[v.mode]}.`);
  const details = [v.details || v.summary, extra.join(" ")].filter(Boolean).join("\n\n");
  return {
    id: `${slug(v.title)}-${Math.floor(rand() * 36 ** 4).toString(36).padStart(4, "0")}`,
    category: T.category,
    kind: v.kind,
    title: v.title,
    date: v.date,
    dateLabel: dateLabel(v.type, v.date, v.endDate),
    location,
    summary: v.summary,
    details,
    source: v.organizer,
    url: v.url,
    ...(v.deadline ? { deadline: v.deadline } : {}),
    published: false,
    submitted: true,
    addedAt: stamp(now),
  };
}

export function findDuplicate(list, item) {
  const u = normUrl(item.url), t = norm(item.title);
  return list.find((x) => x && (normUrl(x.url || "") === u || (norm(x.title || "") === t && x.date === item.date)));
}

// ---- tokens de decisão (HMAC-SHA256), para os links do email
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const hmacKey = (secret, usage) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);

const needSecret = (secret) => { if (typeof secret !== "string" || secret.length < 16) throw new Error("SIGNING_SECRET em falta ou demasiado curto (mínimo 16 caracteres)"); };

export async function signToken(secret, data) {
  needSecret(secret);
  const body = b64u(enc.encode(JSON.stringify(data)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), enc.encode(body));
  return `${body}.${b64u(sig)}`;
}
export async function verifyToken(secret, token, now = Date.now()) {
  if (typeof secret !== "string" || secret.length < 16) return null;
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret, "verify"), unb64u(sig), enc.encode(body));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(unb64u(body)));
    return data.exp > now && data.id && (data.a === "approve" || data.a === "reject") ? data : null;
  } catch { return null; }
}

// ---- GitHub: data/items.json por API de conteúdos, com repetição em caso de conflito
const toB64 = (s) => { const bytes = enc.encode(s); let bin = ""; for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(bin); };
const fromB64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

export async function mutateItems(env, fn, message, fetchFn = fetch) {
  const api = `https://api.github.com/repos/${env.GITHUB_REPO}/contents/data/items.json`;
  const headers = { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "bioinf-pt-submissions", "X-GitHub-Api-Version": "2022-11-28" };
  const ref = env.GITHUB_BRANCH || "main";
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetchFn(`${api}?ref=${encodeURIComponent(ref)}`, { headers });
    if (!r.ok) throw new Error(`GitHub GET ${r.status}`);
    const file = await r.json();
    const list = JSON.parse(fromB64(file.content));
    const result = fn(list);
    if (!result || !result.list) return result || null; // nada a gravar (ex.: duplicado, já tratado)
    const put = await fetchFn(api, {
      method: "PUT", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ message, content: toB64(JSON.stringify(result.list, null, 2) + "\n"), sha: file.sha, branch: ref }),
    });
    if (put.ok) return result;
    if (put.status !== 409 && put.status !== 422) throw new Error(`GitHub PUT ${put.status}`);
  }
  throw new Error("GitHub: conflito repetido");
}
