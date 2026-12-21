/**
 * API do site MSI — recebe chamados técnicos e envia por e-mail (Resend).
 *
 * Variáveis de ambiente (configure no Render > Environment):
 *   RESEND_API_KEY   chave da API do Resend (sem ela, a API roda em modo teste e só registra no log)
 *   MAIL_TO          quem recebe os chamados (ex.: contato@msiautomacao.net)
 *   MAIL_FROM        remetente (ex.: "Site MSI <site@msiautomacao.net>"; sem domínio verificado use "Site MSI <onboarding@resend.dev>")
 *   ALLOWED_ORIGINS  endereços do site que podem enviar, separados por vírgula
 */
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const rateLimit = require("express-rate-limit");

const PORT = process.env.PORT || 3000;
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const MAIL_TO = (process.env.MAIL_TO || "contato@msiautomacao.net").split(",").map(s => s.trim()).filter(Boolean);
const MAIL_FROM = process.env.MAIL_FROM || "Site MSI <onboarding@resend.dev>";
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "https://msiautoma-o.onrender.com")
  .split(",").map(s => s.trim()).filter(Boolean);

const MAX_FILES = 5;
const MAX_FILE_MB = 5;
// Fotos, PDF e desenhos técnicos (DWG, DXF, STEP, IGES)
const ALLOWED_EXT = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".pdf", ".dwg", ".dxf", ".step", ".stp", ".igs", ".iges"];

const app = express();
app.set("trust proxy", 1); // o Render fica na frente como proxy

app.use(cors({
  origin(origin, cb) {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    cb(new Error("Origem não permitida"));
  },
  methods: ["GET", "POST"],
}));

// Usado pelo site para "acordar" a API e por monitores de disponibilidade
app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.get("/", (_req, res) => res.json({ ok: true, service: "msi-api" }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { ok: false, error: "Muitos envios em pouco tempo. Tente novamente em alguns minutos ou fale pelo WhatsApp." },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: MAX_FILES, fileSize: MAX_FILE_MB * 1024 * 1024, fields: 30 },
  fileFilter(_req, file, cb) {
    const ext = (file.originalname.match(/\.[^.]+$/) || [""])[0].toLowerCase();
    if (ALLOWED_EXT.includes(ext)) return cb(null, true);
    cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "fotos"));
  },
});

const clean = (v, max = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanText = (v, max = 4000) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

app.post("/api/chamado", limiter, (req, res) => {
  upload.array("fotos", MAX_FILES)(req, res, async err => {
    if (err) {
      const msg = err.code === "LIMIT_FILE_SIZE" ? `Cada arquivo pode ter no máximo ${MAX_FILE_MB} MB.`
        : err.code === "LIMIT_FILE_COUNT" ? `Envie no máximo ${MAX_FILES} arquivos.`
        : err.code === "LIMIT_UNEXPECTED_FILE" ? "Envie apenas fotos (JPG, PNG, WEBP, HEIC), PDF ou desenhos (DWG, DXF, STEP, IGES)."
        : "Não foi possível ler o envio.";
      return res.status(400).json({ ok: false, error: msg });
    }

    const b = req.body || {};

    // Campo "armadilha": pessoas não veem, robôs preenchem
    if (clean(b.website)) return res.json({ ok: true });

    const usinagem = clean(b.tipo, 20) === "usinagem";
    const data = {
      nome: clean(b.nome, 120),
      empresa: clean(b.empresa, 120),
      telefone: clean(b.telefone, 40),
      email: clean(b.email, 160),
      cidade: clean(usinagem ? b.cidade_u : b.cidade, 120),
      maquina: usinagem ? "" : clean(b.maquina, 80),
      modelo: usinagem ? "" : clean(b.modelo, 160),
      urgencia: usinagem ? "" : clean(b.urgencia, 80),
      material: usinagem ? clean(b.material, 120) : "",
      quantidade: usinagem ? clean(b.quantidade, 60) : "",
      prazo: usinagem ? clean(b.prazo, 80) : "",
      descricao: cleanText(b.descricao, 4000),
      consentimento: b.consentimento === "on" || b.consentimento === "true",
    };

    const faltando = [];
    if (data.nome.length < 2) faltando.push("nome");
    if (data.telefone.replace(/\D/g, "").length < 10) faltando.push("telefone com DDD");
    if (!isEmail(data.email)) faltando.push("e-mail válido");
    if (usinagem && !data.material) faltando.push("material");
    if (usinagem && !data.quantidade) faltando.push("quantidade");
    if (data.descricao.length < 10) faltando.push(usinagem ? "detalhes da peça" : "descrição do problema");
    if (!data.consentimento) faltando.push("autorização de contato");
    if (faltando.length) {
      return res.status(400).json({ ok: false, error: "Confira: " + faltando.join(", ") + "." });
    }

    // Usa o protocolo gerado no site (o mesmo da mensagem do WhatsApp), se vier no formato certo
    const protocolo = /^MSI-\d{6}-[A-Z0-9]{4}$/.test(clean(b.protocolo, 20)) ? clean(b.protocolo, 20)
      : "MSI-" + new Date().toISOString().slice(2, 10).replace(/-/g, "") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();

    const tipoTxt = usinagem ? "Orçamento de usinagem (torno CNC)" : "Manutenção / suporte técnico";
    const linhas = [
      ["Protocolo", protocolo],
      ["Tipo de solicitação", tipoTxt],
      ["Nome", data.nome],
      ["Empresa", data.empresa || "—"],
      ["Telefone / WhatsApp", data.telefone],
      ["E-mail", data.email],
      ["Cidade / UF", data.cidade || "—"],
      ...(usinagem ? [
        ["Material", data.material],
        ["Quantidade", data.quantidade],
        ["Prazo desejado", data.prazo || "—"],
      ] : [
        ["Tipo de equipamento", data.maquina || "—"],
        ["Fabricante / modelo / comando", data.modelo || "—"],
        ["Situação", data.urgencia || "—"],
      ]),
    ];
    const zap = "55" + data.telefone.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:640px;color:#111">
        <div style="background:#070707;color:#f4b400;padding:16px 20px;font-weight:bold;font-size:18px">
          ${usinagem ? "Novo pedido de orçamento de usinagem" : "Novo chamado técnico"} pelo site — ${esc(protocolo)}
        </div>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          ${linhas.map(([k, v]) => `<tr><td style="padding:8px;border-bottom:1px solid #eee;color:#666;width:42%">${esc(k)}</td><td style="padding:8px;border-bottom:1px solid #eee"><b>${esc(v)}</b></td></tr>`).join("")}
        </table>
        <p style="color:#666;margin:0 0 6px">${usinagem ? "Detalhes da peça" : "Descrição do problema"}:</p>
        <div style="background:#f6f6f6;padding:14px;white-space:pre-wrap">${esc(data.descricao)}</div>
        <p style="margin-top:18px">
          <a href="https://wa.me/${zap}" style="background:#25d366;color:#fff;padding:10px 14px;text-decoration:none;border-radius:6px">Responder no WhatsApp</a>
        </p>
        <p style="color:#999;font-size:12px">Anexos: ${req.files?.length || 0}. Responder este e-mail envia a resposta para ${esc(data.email)}.</p>
      </div>`;
    const text = linhas.map(([k, v]) => `${k}: ${v}`).join("\n") + "\n\n" + (usinagem ? "Detalhes da peça" : "Descrição") + ":\n" + data.descricao;

    const payload = {
      from: MAIL_FROM,
      to: MAIL_TO,
      reply_to: data.email,
      subject: usinagem
        ? `[Orçamento usinagem ${protocolo}] ${data.quantidade} — ${data.material} — ${data.empresa || data.nome}`
        : `[Chamado ${protocolo}] ${data.urgencia ? data.urgencia + " — " : ""}${data.maquina || "Equipamento"} — ${data.empresa || data.nome}`,
      html,
      text,
      attachments: (req.files || []).map(f => ({
        filename: f.originalname.replace(/[^\w.\-]+/g, "_").slice(-80) || "anexo",
        content: f.buffer.toString("base64"),
      })),
    };

    if (!RESEND_API_KEY) {
      console.log("[MODO TESTE] Chamado recebido (sem RESEND_API_KEY, e-mail não enviado):\n" + text +
        `\nAnexos: ${payload.attachments.length}`);
      return res.json({ ok: true, protocolo, teste: true });
    }

    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!r.ok) {
        console.error("Erro do Resend:", r.status, await r.text());
        return res.status(502).json({ ok: false, error: "Não conseguimos enviar agora. Por favor, fale pelo WhatsApp." });
      }
      console.log(`Chamado ${protocolo} enviado (${data.empresa || data.nome})`);
      res.json({ ok: true, protocolo });
    } catch (e) {
      console.error("Falha ao enviar e-mail:", e);
      res.status(502).json({ ok: false, error: "Não conseguimos enviar agora. Por favor, fale pelo WhatsApp." });
    }
  });
});

// Erro de CORS ou outro erro inesperado
app.use((err, _req, res, _next) => {
  if (err && err.message === "Origem não permitida") return res.status(403).json({ ok: false, error: err.message });
  console.error(err);
  res.status(500).json({ ok: false, error: "Erro interno." });
});

app.listen(PORT, () => {
  console.log(`msi-api rodando na porta ${PORT}${RESEND_API_KEY ? "" : " (MODO TESTE: sem RESEND_API_KEY)"}`);
  console.log("Origens permitidas:", ALLOWED_ORIGINS.join(", "));
});
