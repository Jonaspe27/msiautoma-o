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
