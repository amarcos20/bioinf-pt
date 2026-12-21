// Email para o dono e páginas HTML de decisão (pt-PT).
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const CSS = "body{font:16px/1.5 system-ui,Arial,sans-serif;color:#141414;background:#F8FAF9;margin:0;padding:32px 16px}main{max-width:620px;margin:0 auto;background:#fff;border:1px solid #E5E7E5;border-radius:6px;padding:28px}h1{font-size:1.5rem;margin:0 0 6px}.m{color:#5b6560}dl{margin:18px 0}dt{font-weight:600;font-size:.8rem;text-transform:uppercase;letter-spacing:.04em;color:#5b6560;margin-top:12px}dd{margin:2px 0 0}.b{display:inline-block;border:0;border-radius:999px;padding:12px 22px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;color:#fff}.ok{background:#059669}.no{background:#DC2626}";

export function page(title, inner) {
  return new Response(`<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>${CSS}</style></head><body><main>${inner}</main></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff" } });
}

export function summaryRows(it) {
  return [["Tipo", `${it.kind} (${it.category})`], ["Título", it.title], ["Quando", it.dateLabel], ["Onde", it.location], ["Organização", it.source], ["Link", it.url], ["Resumo", it.summary], ["Detalhes", it.details]];
}

export function emailContent(it, links, ctx) {
  const rows = summaryRows(it);
  const warn = ctx.warnings.length ? `<p style="color:#B45309"><b>Atenção:</b> ${ctx.warnings.map(esc).join(" · ")}</p>` : "";
  const html = `<div style="font:15px/1.5 system-ui,Arial,sans-serif;color:#141414;max-width:600px"><h2 style="margin:0 0 4px">Novo momento para aprovar</h2><p style="color:#5b6560;margin:0 0 14px">Submetido em bioinf.pt${ctx.contact ? ` por ${esc(ctx.contact)}` : " (sem contacto)"}.</p>${warn}${ctx.notes ? `<p style="background:#F8FAF9;border-left:3px solid #059669;padding:8px 12px;white-space:pre-wrap"><b>Mensagem do autor:</b> ${esc(ctx.notes)}</p>` : ""}<table style="border-collapse:collapse;width:100%">${rows.map(([k, v]) => `<tr><td style="padding:6px 10px 6px 0;color:#5b6560;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0">${k === "Link" ? `<a href="${esc(v)}">${esc(v)}</a>` : esc(v)}</td></tr>`).join("")}</table><p style="margin:22px 0"><a href="${esc(links.approve)}" style="background:#059669;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600">Aprovar e publicar</a> &nbsp; <a href="${esc(links.reject)}" style="background:#DC2626;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600">Rejeitar</a></p><p style="color:#5b6560;font-size:13px">Já está no Pages CMS como rascunho (id ${esc(it.id)}). Os links pedem uma confirmação e expiram em 30 dias.</p></div>`;
  const text = `Novo momento para aprovar\n\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nContacto: ${ctx.contact || "—"}\n${ctx.notes ? "Mensagem do autor: " + ctx.notes + "\n" : ""}${ctx.warnings.length ? "Atenção: " + ctx.warnings.join(" · ") + "\n" : ""}\nAprovar: ${links.approve}\nRejeitar: ${links.reject}\n`;
  return { subject: `[Bioinf.pt] Aprovar: ${it.title}`.slice(0, 150), html, text };
}

export function decisionPage(it, action, token) {
  const verb = action === "approve" ? "Aprovar e publicar" : "Rejeitar e apagar o rascunho";
  const rows = summaryRows(it).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("");
  return page(verb, `<h1>${esc(verb)}?</h1><p class="m">Confirma para concluir. Isto evita que um leitor de email aprove por engano ao pré-visualizar o link.</p><dl>${rows}</dl><form method="post"><input type="hidden" name="t" value="${esc(token)}"><button class="b ${action === "approve" ? "ok" : "no"}" type="submit">${esc(verb)}</button></form>`);
}
