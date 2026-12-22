/* Barra de navegação em vidro das páginas interiores: o destaque desliza até à secção atual ou sob o cursor.
   Mesma linguagem da página inicial (index.html), sem dependências. */
(() => {
  const nav = document.getElementById("nav"), blob = document.getElementById("blob");
  if (!nav || !blob) return;
  const links = [...nav.querySelectorAll(".nav-link")];
  const reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const act = nav.querySelector(".nav-link.is-active");
  let hov = null, raf = 0, until = 0;

  function place() {
    const x = hov || act;
    links.forEach((a) => a.classList.toggle("lit", a === x));
    if (x && x.offsetWidth) {
      blob.style.opacity = 1;
      blob.style.transform = `translateX(${x.offsetLeft}px)`;
      blob.style.width = x.offsetWidth + "px";
    } else blob.style.opacity = 0;
  }
  // o rótulo do ícone ativo anima a largura (telemóvel): volta a medir durante a transição
  function aim() {
    place();
    if (reduce) return;
    until = performance.now() + 450;
    if (!raf) raf = requestAnimationFrame(function tick() {
      raf = 0; place();
      if (performance.now() < until) raf = requestAnimationFrame(tick);
    });
  }

  if (act) act.setAttribute("aria-current", "page");
  links.forEach((a) => {
    a.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") { hov = a; aim(); } });
    a.addEventListener("focus", () => { if (a.matches(":focus-visible")) { hov = a; aim(); } });
  });
  nav.addEventListener("pointerleave", () => { hov = null; aim(); });
  nav.addEventListener("focusout", () => { hov = null; aim(); });
  nav.querySelector(".add").addEventListener("pointerenter", () => { hov = null; aim(); });
  nav.addEventListener("pointermove", (e) => {
    const b = nav.getBoundingClientRect();
    nav.style.setProperty("--mx", e.clientX - b.left + "px");
    nav.style.setProperty("--my", e.clientY - b.top + "px");
  });
  new ResizeObserver(place).observe(nav);
  addEventListener("resize", aim);
  document.fonts && document.fonts.ready.then(aim);
  blob.style.transition = "none"; place();
  requestAnimationFrame(() => requestAnimationFrame(() => { blob.style.transition = ""; }));
})();
