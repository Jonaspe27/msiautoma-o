const toggle = document.querySelector(".menu-toggle");
const nav = document.querySelector("#mainNav");
const header = document.querySelector(".header");

function setMenu(open) {
  nav.classList.toggle("open", open);
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
  toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  toggle.textContent = open ? "✕" : "☰";
}

if (toggle && nav) {
  toggle.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  nav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => setMenu(false)));
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && nav.classList.contains("open")) {
      setMenu(false);
      toggle.focus();
    }
  });
}

// Sombra no cabeçalho ao rolar
const onScroll = () => header && header.classList.toggle("scrolled", window.scrollY > 10);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// Destaca no menu a seção que está na tela
const links = nav ? [...nav.querySelectorAll('a[href^="#"]')] : [];
const sections = links.map(a => document.querySelector(a.getAttribute("href"))).filter(Boolean);
if ("IntersectionObserver" in window && sections.length) {
  const io = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      links.forEach(a => {
        const active = a.getAttribute("href") === "#" + entry.target.id;
        a.classList.toggle("active", active);
        if (active) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
      });
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  sections.forEach(s => io.observe(s));
}

// Ano atual no rodapé
const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();

// ===== Chamado técnico =====
const form = document.getElementById("ticketForm");
if (form) {
  const api = () => form.dataset.api;
  const status = form.querySelector(".form-status");
  const button = form.querySelector('button[type="submit"]');
  const zap = 'https://wa.me/5531980251809?text=' + encodeURIComponent("Olá! Tentei abrir um chamado pelo site da MSI, mas não consegui enviar.");

  // "Acorda" a API (no plano grátis do Render ela dorme quando fica parada)
  let woke = false;
  const wake = () => { if (!woke) { woke = true; fetch(api().replace(/\/api\/chamado$/, "/api/health")).catch(() => {}); } };
  form.addEventListener("focusin", wake, { once: true });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { wake(); o.disconnect(); } }, { rootMargin: "600px" }).observe(form);
  }

  const setStatus = (msg, type, html) => {
    status.className = "form-status " + (type || "");
    if (html) status.innerHTML = msg; else status.textContent = msg;
  };

  form.addEventListener("submit", async e => {
    e.preventDefault();

    form.querySelectorAll("[aria-invalid]").forEach(el => el.removeAttribute("aria-invalid"));
    const invalid = [...form.querySelectorAll("[required]")].filter(el => !el.checkValidity());
    const files = form.fotos.files;
    if (invalid.length) {
      invalid.forEach(el => el.setAttribute("aria-invalid", "true"));
      invalid[0].focus();
      return setStatus("Preencha os campos obrigatórios (*) e marque a autorização.", "err");
    }
    if (files.length > 5) return setStatus("Envie no máximo 5 arquivos.", "err");
    if ([...files].some(f => f.size > 5 * 1024 * 1024)) return setStatus("Cada arquivo pode ter no máximo 5 MB.", "err");

    button.disabled = true;
    setStatus("Enviando… se o servidor estiver em repouso, pode levar até um minuto.");

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 90000);
      const res = await fetch(api(), { method: "POST", body: new FormData(form), signal: ctrl.signal });
      clearTimeout(timer);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "Falha no envio.");
      form.reset();
      setStatus(`Chamado enviado! Protocolo <b>${data.protocolo}</b>. Nossa equipe vai entrar em contato em breve.`, "ok", true);
    } catch (err) {
      const msg = err.name === "AbortError" ? "O servidor demorou para responder." : err.message;
      setStatus(`${msg.replace(/[<>&]/g, "")} Se preferir, <a href="${zap}" target="_blank" rel="noopener">fale pelo WhatsApp</a>.`, "err", true);
    } finally {
      button.disabled = false;
    }
  });
}
