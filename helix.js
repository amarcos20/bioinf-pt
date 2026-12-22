/* Hélice de ADN ilustrada: desenhada em canvas 2D (vetorial, nítida em qualquer ecrã) e a rodar devagar.
   Uso: Helix(canvas, {mode: "hero" | "banner"}). Pausa fora do ecrã e com o separador escondido;
   com "reduzir movimento" desenha uma só imagem. */
(() => {
  const GREEN = "#046A38", RED = "#C8201C", GREEN_B = "#6BA88A", RED_B = "#DB7D76", TAU = Math.PI * 2;
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const FONT = '"Inter Tight",system-ui,sans-serif';

  // sequência fixa, para a hélice não mudar de letras a cada visita
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const SEQ = Array.from({ length: 80 }, () => "ACGT"[(rnd() * 4) | 0]);
  const PAIR = { A: "T", T: "A", C: "G", G: "C" };

  // posição do eixo e escala conforme o formato do ecrã
  function layout(W, H, mode) {
    let A, B, u;
    if (mode === "banner" && W < 700) {             // faixa das páginas interiores, telemóvel: hélice na metade de baixo
      u = W / 1000;
      A = [-0.05 * W, 1.05 * H]; B = [1.12 * W, 0.5 * H];
    } else if (mode === "banner") {                 // faixa das páginas interiores: hélice à direita
      u = Math.max(H / 760, W / 2800);
      A = [0.52 * W, 1.35 * H]; B = [1.02 * W, -0.45 * H];
    } else if (W / H < 0.9 || W < 700) {            // telemóvel
      u = W / 950;
      A = [-0.08 * W, 1.02 * H]; B = [1.12 * W, 0.46 * H];
    } else {                                        // desktop
      u = Math.max(W / 2576, H / 1288);
      A = [0.4 * W, 1.1 * H]; B = [0.98 * W, -0.1 * H];
    }
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    return { A, ax: (B[0] - A[0]) / len, ay: (B[1] - A[1]) / len, len, u };
  }

  window.Helix = function (cv, opt) {
    opt = opt || {};
    const ctx = cv.getContext("2d", { alpha: true });
    let W = 0, H = 0, dpr = 1, L = null, raf = 0, on = true, visible = true, t = 1.2, last = 0, slowN = 0;
    const maxDpr = Math.min(devicePixelRatio || 1, 2);
    dpr = maxDpr;

    function size() {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return false;
      W = w; H = h;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      L = layout(W, H, opt.mode);
      return true;
    }

    function draw(time) {
      if (!L && !size()) return;
      const { A, ax, ay, len, u } = L, px = -ay, py = ax;   // px,py: perpendicular ao eixo
      const R = 150 * u, turn = 560 * u, step = 10 * u, gap = 72 * u, rn = 25 * u, lw = 16 * u;
      const ph = time * 0.42;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = "round"; ctx.lineJoin = "round";

      const s0 = -len * 0.12, s1 = len * 1.12;
      const pt = (s, sign) => {
        const f = (s / turn) * TAU + ph + (sign < 0 ? Math.PI : 0);
        const c = Math.cos(f), z = Math.sin(f);
        return [A[0] + ax * s + px * R * c, A[1] + ay * s + py * R * c, z];
      };

      // degraus entre as duas cadeias, em tracejado fino como na ilustração
      ctx.lineWidth = Math.max(1.2, 5 * u);
      for (let s = s0; s < s1; s += 15 * u) {
        const a = pt(s, 1), b = pt(s, -1), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        ctx.globalAlpha = 0.2 + 0.2 * Math.abs(a[2]);
        ctx.strokeStyle = GREEN; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(mx, my); ctx.stroke();
        ctx.strokeStyle = RED; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }

      // cadeias (esqueleto) e nucleótidos: primeiro o que está atrás, depois o que está à frente
      const strand = (sign, color, front) => {
        ctx.strokeStyle = front ? color : sign > 0 ? GREEN_B : RED_B; ctx.lineWidth = lw;
        let prev = pt(s0, sign);
        for (let s = s0 + step; s <= s1; s += step) {
          const q = pt(s, sign), zz = (q[2] + prev[2]) / 2;
          if ((zz >= 0) === front) {
            ctx.globalAlpha = 1;
            ctx.lineWidth = lw * (front ? 1 : 0.8);
            ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
          }
          prev = q;
        }
      };
      const beads = (sign, color, front) => {
        const k0 = Math.ceil(s0 / gap);
        for (let k = k0; k * gap < s1; k++) {
          const s = k * gap, p = pt(s, sign);
          if ((p[2] >= 0) !== front) continue;
          const r = rn * (front ? 1 : 0.82);
          ctx.globalAlpha = 1;
          ctx.fillStyle = front ? color : sign > 0 ? GREEN_B : RED_B; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, TAU); ctx.fill();
          const base = SEQ[((k % SEQ.length) + SEQ.length) % SEQ.length], ch = sign > 0 ? base : PAIR[base];
          ctx.globalAlpha = 1;
          ctx.fillStyle = "#fff"; ctx.font = `700 ${Math.max(8, r * 1.25)}px ${FONT}`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(ch, p[0], p[1] + r * 0.06);
        }
      };
      strand(1, GREEN, false); strand(-1, RED, false);
      beads(1, GREEN, false); beads(-1, RED, false);
      strand(1, GREEN, true); strand(-1, RED, true);
      beads(1, GREEN, true); beads(-1, RED, true);
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      raf = 0;
      if (!on || !visible || document.hidden) { last = 0; return; }
      // janela aberta por cima: mantém o último fotograma
      if (document.documentElement.classList.contains("com-modal")) { last = 0; raf = requestAnimationFrame(frame); return; }
      const dt = last ? Math.min(now - last, 60) : 16;
      last = now; t += dt / 1000;
      const t0 = performance.now();
      draw(t);
      // se o aparelho não aguenta, baixa a resolução em vez de perder fluidez
      if (performance.now() - t0 > 14 && dpr > 1) { if (++slowN > 8) { dpr = 1; L = null; slowN = 0; } } else slowN = 0;
      raf = requestAnimationFrame(frame);
    }
    function kick() { if (!still && !raf && on && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }

    new ResizeObserver(() => { L = null; if (size()) { draw(t); cv.classList.add("ok"); } }).observe(cv);
    new IntersectionObserver((e) => { visible = e[0].isIntersecting; kick(); }).observe(cv);
    document.addEventListener("visibilitychange", kick);
    if (document.fonts) document.fonts.ready.then(() => { if (L) draw(t); });
    size(); draw(t); cv.classList.add("ok"); kick();
    return { pause() { on = false; }, play() { on = true; kick(); }, draw };
  };
  // páginas interiores: <canvas data-helix="banner"> arranca sozinho
  document.querySelectorAll("canvas[data-helix]").forEach((c) => window.Helix(c, { mode: c.dataset.helix }));
})();
