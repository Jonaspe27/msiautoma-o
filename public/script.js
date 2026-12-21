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

  // "Acorda" a API (no plano grátis do Render ela dorme quando fica parada)
  let woke = false;
  const wake = () => { if (!woke && api()) { woke = true; fetch(api().replace(/\/api\/chamado$/, "/api/health")).catch(() => {}); } };
  form.addEventListener("focusin", wake, { once: true });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { wake(); o.disconnect(); } }, { rootMargin: "600px" }).observe(form);
  }

  // Alterna entre manutenção e orçamento de usinagem
  const section = document.getElementById("chamado");
  const desc = form.descricao;
  const setModo = modo => {
    section.dataset.modo = modo;
    form.querySelectorAll("[data-req-usinagem]").forEach(el => { el.required = modo === "usinagem"; });
    desc.placeholder = desc.dataset["ph" + (modo === "usinagem" ? "Usinagem" : "Manutencao")];
    const radio = form.querySelector(`input[name="tipo"][value="${modo}"]`);
    if (radio && !radio.checked) radio.checked = true;
  };
  form.querySelectorAll('input[name="tipo"]').forEach(r => r.addEventListener("change", () => setModo(r.value)));
  document.querySelectorAll('a[data-tipo]').forEach(a => a.addEventListener("click", () => setModo(a.dataset.tipo)));
  if (location.hash === "#orcamento") { setModo("usinagem"); section.scrollIntoView(); }
  setModo(form.querySelector('input[name="tipo"]:checked').value);

  const setStatus = (msg, type, html) => {
    status.className = "form-status " + (type || "");
    if (html) status.innerHTML = msg; else status.textContent = msg;
  };

  const WHATS = "5531980251809";
  const val = name => (form.elements[name] && form.elements[name].value || "").trim();
  const novoProtocolo = () => {
    const d = new Date();
    const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
    return `MSI-${ymd}-${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "0")}`;
  };

  // Monta a mensagem do WhatsApp com os dados do formulário
  const montarMensagem = (modo, protocolo, nArquivos) => {
    const usin = modo === "usinagem";
    const l = [];
    l.push(usin ? `*Orçamento de usinagem (torno CNC) — ${protocolo}*` : `*Chamado técnico — ${protocolo}*`);
    l.push("");
    l.push(`*Nome:* ${val("nome")}`);
    if (val("empresa")) l.push(`*Empresa:* ${val("empresa")}`);
    l.push(`*Telefone:* ${val("telefone")}`);
    l.push(`*E-mail:* ${val("email")}`);
    const cidade = usin ? val("cidade_u") : val("cidade");
    if (cidade) l.push(`*Cidade/UF:* ${cidade}`);
    if (usin) {
      l.push(`*Material:* ${val("material")}`);
      l.push(`*Quantidade:* ${val("quantidade")}`);
      if (val("prazo")) l.push(`*Prazo desejado:* ${val("prazo")}`);
    } else {
      l.push(`*Situação:* ${val("urgencia")}`);
      if (val("maquina")) l.push(`*Equipamento:* ${val("maquina")}`);
      if (val("modelo")) l.push(`*Fabricante/modelo/comando:* ${val("modelo")}`);
    }
    l.push("");
    l.push(usin ? "*Detalhes da peça:*" : "*Descrição do problema:*");
    l.push(val("descricao"));
    if (nArquivos) {
      l.push("");
      l.push(`_Vou enviar ${nArquivos} arquivo(s) (${usin ? "desenho/fotos" : "fotos"}) nesta conversa._`);
    }
    return l.join("\n");
  };

  // Cópia por e-mail em segundo plano (só se a API estiver configurada em data-api)
  const enviarCopia = (protocolo) => {
    if (!api()) return;
    const fd = new FormData(form);
    fd.set("protocolo", protocolo);
    fetch(api(), { method: "POST", body: fd }).catch(() => {});
  };

  form.addEventListener("submit", e => {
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

    const modo = section.dataset.modo;
    const protocolo = novoProtocolo();
    const url = `https://wa.me/${WHATS}?text=${encodeURIComponent(montarMensagem(modo, protocolo, files.length))}`;

    enviarCopia(protocolo);

    // Abre o WhatsApp (nova aba no computador, app no celular)
    const win = window.open(url, "_blank");
    if (win) win.opener = null;
    const anexos = files.length
      ? ` Depois de enviar, <b>anexe ${files.length > 1 ? "os arquivos" : "o arquivo"}</b> (${modo === "usinagem" ? "desenho/fotos" : "fotos"}) na mesma conversa.`
      : "";
    setStatus(
      `Pronto! Abrimos o WhatsApp com seu ${modo === "usinagem" ? "pedido de orçamento" : "chamado"} (protocolo <b>${protocolo}</b>). ` +
      `É só tocar em <b>Enviar</b>.${anexos} ` +
      `<a href="${url}" target="_blank" rel="noopener">O WhatsApp não abriu? Clique aqui.</a>`,
      "ok", true
    );
    if (!win) location.href = url;
  });
}

// Banner "NOVO": pode ser fechado (lembra a escolha neste navegador)
const promo = document.getElementById("promoBar");
if (promo) {
  let closed = false;
  try { closed = localStorage.getItem("msi-promo-cnc") === "fechado"; } catch (e) {}
  if (closed) document.body.classList.add("promo-closed");
  promo.querySelector(".promo-close").addEventListener("click", () => {
    document.body.classList.add("promo-closed");
    try { localStorage.setItem("msi-promo-cnc", "fechado"); } catch (e) {}
  });
}
