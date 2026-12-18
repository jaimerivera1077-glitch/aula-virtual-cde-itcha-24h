import { createReadStream, existsSync, statSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import {
  ROOT, UPLOAD_DIR,
  tutorNombre, setTutorNombre, videosConfig, setVideo, manualsConfig, setManual,
  listaBloques, marcarVideoBloque, marcarOkBloque, registrarHorasBloque, validarBloque, horasValidadas,
  verificarTutor, cambiarClaveTutor,
  crearSesion, leerSesion, borrarSesion, borrarSesionesTutor,
  loginParticipante, listarParticipantes, obtenerParticipante, crearParticipante, borrarParticipante,
  estadosParticipante, registrarSolicitud, registrarEntrega, guardarArchivo, obtenerArchivo,
  listarArchivos, listarIntentos, contarIntentos, registrarIntento, guardarAcreditacion,
  diplomaActivo, diplomaPorFolio, marcarDiplomaVisto, anularDiploma, filasTablero,
  guardarFirma, leerFirma, firmasPresentes, listarBitacora, resumenHoras,
} from "./db.mjs";
import {
  contenido, ordenItems, itemPorId, etapaDe, herramienta, desbloqueado, calificar, vistaQuiz,
  cursoPublico, interpretarVideo, enlaceHttp, enlaceManual, quizzesDe, fFecha,
} from "./curso.mjs";
import { estructura, avance, registrarHorasPracticas, borrarHorasPracticas, validarHorasPracticas, marcarLectura } from "./avance.mjs";
import { fragmentoDiploma, documentoDiploma, esc } from "./diploma.mjs";

const PUBLIC = join(ROOT, "public");
const PORT = Number(process.env.PORT || 18771);
const HOST = process.env.HOST || "0.0.0.0";
const EXT_OK = new Set([".pdf", ".png", ".jpg", ".jpeg", ".webp", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".zip", ".odt", ".ods", ".csv"]);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
  ".md": "text/markdown; charset=utf-8",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const MIME_DESCARGA = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
};

const fallos = new Map();

function error(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function ipDe(req) {
  const xf = req.headers["x-forwarded-proto"] ? req.headers["x-forwarded-for"] : "";
  if (typeof xf === "string" && xf) return xf.split(",")[0].trim();
  return req.socket.remoteAddress || "local";
}

function anotarFallo(ip) {
  const now = Date.now();
  const rec = fallos.get(ip) || { n: 0, t: now };
  if (now - rec.t > 10 * 60 * 1000) { rec.n = 0; rec.t = now; }
  rec.n += 1;
  fallos.set(ip, rec);
  return rec.n > 12;
}

function resetFallo(ip) { fallos.delete(ip); }
function limitado(ip) {
  const rec = fallos.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.t > 10 * 60 * 1000) { fallos.delete(ip); return false; }
  return rec.n > 12;
}

function cookies(req) {
  const out = {};
  for (const parte of String(req.headers.cookie || "").split(";")) {
    const i = parte.indexOf("=");
    if (i > 0) out[parte.slice(0, i).trim()] = decodeURIComponent(parte.slice(i + 1).trim());
  }
  return out;
}

function cookieHeader(token, req, borrar = false) {
  const seguro = req.headers["x-forwarded-proto"] === "https";
  const partes = [
    `aula_sesion=${borrar ? "" : token}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${borrar ? 0 : 14 * 24 * 3600}`,
  ];
  if (seguro) partes.push("Secure");
  return partes.join("; ");
}

function seguridad() {
  return {
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-frame-options": "DENY",
    "content-security-policy": [
      "default-src 'self'",
      "img-src 'self' data: blob:",
      "media-src 'self' blob: https:",
      "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "script-src 'self'",
      "connect-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  };
}

function json(res, status, body, extra = {}) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(data),
    ...seguridad(),
    ...extra,
  });
  res.end(data);
}

function html(res, status, body, extra = {}) {
  res.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    ...seguridad(),
    ...extra,
  });
  res.end(body);
}

function leerRaw(req, limite) {
  return new Promise((resolve, reject) => {
    const trozos = [];
    let n = 0;
    req.on("data", (c) => {
      n += c.length;
      if (n > limite) {
        reject(error(413, "El archivo supera el tamaño permitido."));
        req.destroy();
        return;
      }
      trozos.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(trozos)));
    req.on("error", reject);
  });
}

async function leerJson(req) {
  const buf = await leerRaw(req, 1_000_000);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString("utf8")); }
  catch { throw error(400, "El cuerpo de la solicitud no es válido."); }
}

function parseMultipart(buf, boundary) {
  const sep = Buffer.from("--" + boundary);
  const partes = [];
  let start = buf.indexOf(sep);
  if (start < 0) return partes;
  start += sep.length;
  while (start < buf.length) {
    if (buf[start] === 45 && buf[start + 1] === 45) break;
    if (buf[start] === 13 && buf[start + 1] === 10) start += 2;
    else if (buf[start] === 10) start += 1;
    const headerEnd = buf.indexOf("\r\n\r\n", start);
    if (headerEnd < 0) break;
    const header = buf.slice(start, headerEnd).toString("utf8");
    const bodyStart = headerEnd + 4;
    const next = buf.indexOf(sep, bodyStart);
    if (next < 0) break;
    let bodyEnd = next;
    if (bodyEnd >= 2 && buf[bodyEnd - 2] === 13 && buf[bodyEnd - 1] === 10) bodyEnd -= 2;
    const name = /name="([^"]*)"/.exec(header);
    const file = /filename="([^"]*)"/.exec(header);
    const mime = /content-type:\s*([^\r\n]+)/i.exec(header);
    partes.push({
      name: name ? name[1] : "",
      filename: file ? file[1] : null,
      mime: mime ? mime[1].trim() : "",
      data: buf.slice(bodyStart, bodyEnd),
    });
    start = next + sep.length;
  }
  return partes;
}

async function leerMultipart(req, limite) {
  const ct = req.headers["content-type"] || "";
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(ct);
  if (!m) throw error(400, "Falta el archivo.");
  const buf = await leerRaw(req, limite);
  return parseMultipart(buf, (m[1] || m[2]).trim());
}

function sesionDe(req) {
  const token = cookies(req).aula_sesion;
  if (!token) return null;
  const s = leerSesion(token);
  if (!s) return null;
  if (s.rol === "participante" && !obtenerParticipante(s.participante_id)) {
    borrarSesion(token);
    return null;
  }
  return s;
}

function exigir(req, rol) {
  const s = sesionDe(req);
  if (!s) throw error(401, "Debe ingresar de nuevo.");
  if (rol && s.rol !== rol) throw error(403, "No tiene permiso para esta acción.");
  return s;
}

function pubSesion(s) {
  if (s.rol === "tutor") return { rol: "tutor", nombre: tutorNombre() };
  const p = obtenerParticipante(s.participante_id);
  if (!p) return null;
  return { rol: "participante", id: p.id, nombre: p.nombre, cargo: p.cargo, correo: p.correo };
}

function videoDe(item) {
  if (item.tipo !== "video") return null;
  return interpretarVideo(videosConfig()[item.id] || "");
}

function vistaItem(pid, it, index, estados) {
  const e = estados[it.id] || {
    ok: false, fecha: null, evaluador: null, evidencia: null, comentario: null, nota: null,
    solicitud: false, solicitud_fecha: null, entrega: null, entrega_fecha: null, intentos: 0, archivos: 0,
  };
  const etapa = it.etapa ? etapaDe(it.etapa) : null;
  const tipo = contenido.tipos[it.tipo];
  let estado = "pendiente";
  if (e.ok) estado = "acreditado";
  else if (e.solicitud || e.entrega || e.archivos > 0 || e.intentos > 0) estado = "revision";
  return {
    id: it.id,
    etapa: it.etapa,
    etapaNombre: etapa ? etapa.nombre : "Inducción",
    objetivo: etapa ? etapa.objetivo : contenido.induccion.detalle,
    color: etapa ? etapa.color : "#1F3864",
    tipo: it.tipo,
    tipoNombre: tipo ? tipo.nombre : "Video tutorial",
    horas: it.horas,
    titulo: it.titulo,
    detalle: it.detalle,
    producto: it.producto,
    verifica: it.verifica,
    check: it.check,
    herramientas: (it.herramientas || []).map((id) => {
      const h = herramienta(id);
      return { id, nombre: h ? h.nombre : id, uso: h ? h.uso : "" };
    }),
    quiz: it.quiz || null,
    desbloqueado: desbloqueado(index, estados),
    estado,
    ok: !!e.ok,
    fecha: e.fecha,
    fechaTexto: fFecha(e.fecha),
    evaluador: e.evaluador,
    evidencia: e.evidencia,
    comentario: e.comentario,
    solicitud: !!e.solicitud,
    solicitudFecha: e.solicitud_fecha,
    entrega: e.entrega,
    entregaFecha: e.entrega_fecha,
    archivos: listarArchivos(pid, it.id),
    intentos: listarIntentos(pid, it.id),
    nota: e.nota,
    video: videoDe(it),
  };
}

function armarVista(pid) {
  const p = obtenerParticipante(pid);
  if (!p) throw error(404, "No se encontró el participante.");
  const est = estadosParticipante(pid);
  const horas = horasValidadas(pid);
  const quizzes = quizzesDe(est);
  const orden = ordenItems();
  const videos = videosConfig();
  const manuals = manualsConfig();
  return {
    participante: { id: p.id, nombre: p.nombre, cargo: p.cargo, correo: p.correo, demo: p.demo },
    horas: {
      total: horas.total,
      registradas: horas.registradas,
      oks: horas.oks,
      oksTutor: horas.oksTutor,
      etapas: contenido.etapas.map((e) => ({
        id: e.id, nombre: e.nombre, color: e.color, objetivo: e.objetivo,
        horas: horas.porEtapa[e.id], registradas: horas.registradasPorEtapa[e.id], max: 8,
      })),
    },
    bloques: listaBloques(pid).map((b) => ({
      ...b,
      manual: enlaceManual(manuals[b.id]),
      video: interpretarVideo(videos[b.videoId] || ""),
    })),
    quizzes: { aprobados: quizzes.aprobados, total: quizzes.total, notaMinima: quizzes.notaMinima, detalle: quizzes.detalle },
    diploma: diplomaActivo(pid),
    rubrica: contenido.rubrica,
    items: orden.map((it, i) => vistaItem(pid, it, i, est)),
    avance: avance(pid),
  };
}

function exigirAbierto(pid, itemId) {
  const item = itemPorId(itemId);
  if (!item) throw error(404, "Ítem desconocido.");
  const est = estadosParticipante(pid);
  const index = ordenItems().findIndex((i) => i.id === itemId);
  if (!desbloqueado(index, est)) throw error(403, "Este ítem todavía está cerrado.");
  return item;
}

function nombreSeguro(nombre) {
  const base = String(nombre || "archivo").split(/[/\\]/).pop().slice(0, 120);
  return base.replace(/[^\w.\- ()áéíóúÁÉÍÓÚÑñüÜ]/g, "_") || "archivo";
}

function extension(nombre) {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(nombre);
  return m ? "." + m[1].toLowerCase() : "";
}

function esPng(buf) {
  return buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
}

function firmasBuf() {
  return { director: leerFirma("director"), responsable: leerFirma("responsable") };
}

function puedeDiploma(s, dip) {
  if (!dip) return false;
  if (s.rol === "tutor") return true;
  return s.rol === "participante" && s.participante_id === dip.participante_id && !dip.anulado;
}

async function htmlAPdf(documento) {
  const dir = await mkdtemp(join(tmpdir(), "dip-"));
  const htmlPath = join(dir, "diploma.html");
  const pdfPath = join(dir, "diploma.pdf");
  const perfil = join(dir, "perfil");
  await writeFile(htmlPath, documento);
  const proc = spawn("google-chrome", [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--no-pdf-header-footer",
    "--no-first-run",
    "--disable-extensions",
    `--user-data-dir=${perfil}`,
    `--print-to-pdf=${pdfPath}`,
    `file://${htmlPath}`,
  ], { stdio: "ignore" });
  const inicio = Date.now();
  let buf = null;
  while (Date.now() - inicio < 20000) {
    if (existsSync(pdfPath) && statSync(pdfPath).size > 1000) {
      await new Promise((r) => setTimeout(r, 400));
      const candidato = await readFile(pdfPath);
      if (candidato.subarray(0, 5).toString() === "%PDF-") { buf = candidato; break; }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  try { proc.kill(); } catch { /* ya terminó */ }
  try { await rm(dir, { recursive: true, force: true }); } catch { /* el PDF ya está leído */ }
  if (!buf) throw error(500, "No se pudo generar el PDF.");
  return buf;
}

function csvTablero() {
  const filas = filasTablero();
  const encabezado = ["id", "nombre", "cargo", "correo", "codigo", "demo", "creacion_h", "formalizacion_h", "consolidacion_h", "validadas_h", "registradas_h", "oks", "oks_tutor", "cuestionarios", "diploma", "fecha_diploma"];
  const celda = (v) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lineas = [encabezado.join(",")];
  for (const f of filas) {
    lineas.push([f.id, f.nombre, f.cargo, f.correo, f.codigo, f.demo ? "Demo" : "", f.e1, f.e2, f.e3, f.total, f.registradas, f.oks, f.oksTutor, f.quizzes, f.folio || "", f.fecha || ""].map(celda).join(","));
  }
  return "\uFEFF" + lineas.join("\r\n");
}

function rutaPublica(pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return null; }
  if (rel.includes("\0")) return null;
  const full = normalize(join(PUBLIC, rel));
  if (full !== PUBLIC && !full.startsWith(PUBLIC + sep)) return null;
  return full;
}

function servirEstatico(req, res, pathname) {
  const full = pathname === "/" ? join(PUBLIC, "index.html") : rutaPublica(pathname);
  if (!full || !existsSync(full) || !statSync(full).isFile()) return false;
  const ext = (/\.[a-z0-9]+$/i.exec(full) || [""])[0].toLowerCase();
  const mime = MIME[ext] || "application/octet-stream";
  const stat = statSync(full);
  const cache = ext === ".html" || ext === ".js" || ext === ".css" ? "no-cache" : "public, max-age=3600";
  const comunes = { "content-type": mime, "cache-control": cache, "accept-ranges": "bytes", ...seguridad() };
  const range = req.headers.range;
  if (range && ext === ".mp4") {
    const m = /bytes=(\d+)-(\d*)/.exec(range);
    if (!m) { res.writeHead(416, comunes); res.end(); return true; }
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : stat.size - 1;
    if (start >= stat.size || end >= stat.size || start > end) {
      res.writeHead(416, { ...comunes, "content-range": `bytes */${stat.size}` });
      res.end();
      return true;
    }
    res.writeHead(206, {
      ...comunes,
      "content-range": `bytes ${start}-${end}/${stat.size}`,
      "content-length": end - start + 1,
    });
    createReadStream(full, { start, end }).pipe(res);
    return true;
  }
  res.writeHead(200, { ...comunes, "content-length": stat.size });
  createReadStream(full).pipe(res);
  return true;
}

async function ruta(req, res) {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;
  const method = req.method;

  if (method === "GET" && path === "/api/salud") {
    return json(res, 200, { ok: true, curso: contenido.curso.id });
  }

  if (method === "POST" && path === "/api/auth/registro") {
    const ip = ipDe(req);
    if (limitado(ip)) throw error(429, "Demasiados intentos. Espere unos minutos.");
    const body = await leerJson(req);
    const p = crearParticipante({ nombre: body.nombre, cargo: body.cargo, correo: body.correo, actor: "registro" });
    const token = crearSesion("participante", p.id);
    return json(res, 201, { rol: "participante", id: p.id, nombre: p.nombre, cargo: p.cargo, correo: p.correo, codigo: p.codigo }, { "set-cookie": cookieHeader(token, req) });
  }

  if (method === "POST" && path === "/api/auth/participante") {
    const ip = ipDe(req);
    if (limitado(ip)) throw error(429, "Demasiados intentos. Espere unos minutos.");
    const body = await leerJson(req);
    const p = loginParticipante(body.correo, body.codigo);
    if (!p) {
      if (anotarFallo(ip)) throw error(429, "Demasiados intentos. Espere unos minutos.");
      throw error(401, "Correo o código incorrecto.");
    }
    resetFallo(ip);
    const token = crearSesion("participante", p.id);
    return json(res, 200, { rol: "participante", id: p.id, nombre: p.nombre, cargo: p.cargo, correo: p.correo }, { "set-cookie": cookieHeader(token, req) });
  }

  if (method === "POST" && path === "/api/auth/tutor") {
    const ip = ipDe(req);
    if (limitado(ip)) throw error(429, "Demasiados intentos. Espere unos minutos.");
    const body = await leerJson(req);
    if (!verificarTutor(body.clave)) {
      if (anotarFallo(ip)) throw error(429, "Demasiados intentos. Espere unos minutos.");
      throw error(401, "Clave incorrecta.");
    }
    resetFallo(ip);
    const token = crearSesion("tutor", null);
    return json(res, 200, { rol: "tutor", nombre: tutorNombre() }, { "set-cookie": cookieHeader(token, req) });
  }

  if (method === "POST" && path === "/api/auth/salir") {
    borrarSesion(cookies(req).aula_sesion);
    return json(res, 200, { ok: true }, { "set-cookie": cookieHeader("", req, true) });
  }

  if (method === "GET" && path === "/api/sesion") {
    const s = exigir(req);
    const pub = pubSesion(s);
    if (!pub) throw error(401, "Debe ingresar de nuevo.");
    return json(res, 200, pub);
  }

  if (method === "GET" && path === "/api/curso") {
    exigir(req);
    return json(res, 200, cursoPublico());
  }

  if (method === "GET" && path === "/api/mi-ruta") {
    const s = exigir(req, "participante");
    return json(res, 200, armarVista(s.participante_id));
  }

  let m;
  if (method === "POST" && (m = /^\/api\/bloques\/(E[123])\/(video|ok|horas)$/.exec(path))) {
    const s = exigir(req, "participante");
    if (m[2] === "video") marcarVideoBloque(s.participante_id, m[1]);
    else if (m[2] === "ok") marcarOkBloque(s.participante_id, m[1]);
    else {
      const body = await leerJson(req);
      registrarHorasBloque(s.participante_id, m[1], body.horas);
    }
    return json(res, 200, { ok: true, vista: armarVista(s.participante_id) });
  }

  if (method === "POST" && (m = /^\/api\/tutor\/bloques\/(P\d+)\/(E[123])$/.exec(path))) {
    exigir(req, "tutor");
    const body = await leerJson(req);
    const r = validarBloque(m[1], m[2], body, tutorNombre());
    return json(res, 200, {
      ok: true,
      diplomaNuevo: r.diploma && r.diploma.nuevo ? r.diploma.diploma : null,
      diploma: r.diploma ? r.diploma.diploma : diplomaActivo(m[1]),
      vista: armarVista(m[1]),
    });
  }

  if ((m = /^\/api\/quiz\/([A-Za-z0-9]+)$/.exec(path))) {
    const s = exigir(req, "participante");
    const item = exigirAbierto(s.participante_id, m[1]);
    if (!item.quiz) throw error(404, "Este ítem no tiene cuestionario.");
    const quiz = contenido.quizzes[item.quiz];
    if (method === "GET") {
      return json(res, 200, {
        ...vistaQuiz(quiz),
        intentos: listarIntentos(s.participante_id, item.id),
        restantes: Math.max(0, 2 - contarIntentos(s.participante_id, item.id)),
        notaOficial: estadosParticipante(s.participante_id)[item.id]?.nota ?? null,
      });
    }
    if (method === "POST") {
      const body = await leerJson(req);
      const resultado = calificar(quiz, body.respuestas);
      const reg = registrarIntento(s.participante_id, item.id, item.quiz, resultado.nota);
      return json(res, 200, {
        nota: resultado.nota,
        aciertos: resultado.aciertos,
        total: resultado.total,
        porPregunta: resultado.porPregunta,
        restantes: reg.restantes,
        notaMinima: contenido.curso.nota_minima,
      });
    }
  }

  if (method === "POST" && (m = /^\/api\/solicitud\/([A-Za-z0-9]+)$/.exec(path))) {
    const s = exigir(req, "participante");
    const item = exigirAbierto(s.participante_id, m[1]);
    if (item.tipo !== "video") throw error(400, "Este ítem no es un video.");
    registrarSolicitud(s.participante_id, item.id);
    return json(res, 200, { ok: true, vista: armarVista(s.participante_id) });
  }

  if (method === "POST" && (m = /^\/api\/entrega\/([A-Za-z0-9]+)$/.exec(path))) {
    const s = exigir(req, "participante");
    const item = exigirAbierto(s.participante_id, m[1]);
    if (item.tipo === "video") throw error(400, "El video se acredita con la solicitud de reproducción.");
    const partes = await leerMultipart(req, 20 * 1024 * 1024);
    const campoEnlace = partes.find((p) => p.name === "enlace" && !p.filename);
    const archivo = partes.find((p) => p.filename);
    const enlace = enlaceHttp(campoEnlace ? campoEnlace.data.toString("utf8") : "");
    if (archivo && archivo.filename) {
      if (!archivo.data.length) throw error(400, "El archivo está vacío.");
      const nombre = nombreSeguro(archivo.filename);
      const ext = extension(nombre);
      if (!EXT_OK.has(ext)) throw error(400, "Tipo de archivo no permitido.");
      const almacen = randomBytes(16).toString("hex") + ext;
      writeFileSync(join(UPLOAD_DIR, almacen), archivo.data);
      guardarArchivo(s.participante_id, item.id, {
        id: randomBytes(12).toString("hex"),
        nombre,
        almacen,
        mime: MIME_DESCARGA[ext] || "application/octet-stream",
        bytes: archivo.data.length,
      });
    }
    if (enlace) registrarEntrega(s.participante_id, item.id, enlace);
    if (!archivo?.filename && !enlace) throw error(400, "Suba un archivo o pegue un enlace http(s).");
    return json(res, 200, { ok: true, vista: armarVista(s.participante_id) });
  }

  if (method === "GET" && (m = /^\/api\/archivos\/([a-f0-9]+)$/.exec(path))) {
    const s = exigir(req);
    const a = obtenerArchivo(m[1]);
    if (!a) throw error(404, "No se encontró el archivo.");
    if (s.rol !== "tutor" && s.participante_id !== a.participante_id) throw error(403, "No tiene permiso para esta acción.");
    if (!a.almacen || a.almacen.includes("/") || a.almacen.includes("..")) throw error(400, "Archivo inválido.");
    const full = join(UPLOAD_DIR, a.almacen);
    if (!existsSync(full)) throw error(404, "No se encontró el archivo.");
    const ext = extension(a.nombre);
    const nombre = nombreSeguro(a.nombre);
    const buf = await readFile(full);
    res.writeHead(200, {
      "content-type": MIME_DESCARGA[ext] || "application/octet-stream",
      "content-length": buf.length,
      "content-disposition": `attachment; filename="${nombre.replace(/"/g, "")}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
    res.end(buf);
    return;
  }

  if (method === "GET" && path === "/api/tutor/participantes") {
    exigir(req, "tutor");
    return json(res, 200, { participantes: listarParticipantes(), tutor: tutorNombre() });
  }

  if (method === "POST" && path === "/api/tutor/participantes") {
    exigir(req, "tutor");
    const body = await leerJson(req);
    const p = crearParticipante(body);
    const base = publicBase(req);
    return json(res, 201, { participante: p, enlace: `${base}/?codigo=${encodeURIComponent(p.codigo)}` });
  }

  if (method === "DELETE" && (m = /^\/api\/tutor\/participantes\/(P\d+)$/.exec(path))) {
    exigir(req, "tutor");
    borrarParticipante(m[1]);
    return json(res, 200, { ok: true });
  }

  if (method === "GET" && (m = /^\/api\/tutor\/seguimiento\/(P\d+)$/.exec(path))) {
    exigir(req, "tutor");
    return json(res, 200, armarVista(m[1]));
  }

  if (method === "POST" && (m = /^\/api\/tutor\/progreso\/(P\d+)\/([A-Za-z0-9]+)$/.exec(path))) {
    const s = exigir(req, "tutor");
    const body = await leerJson(req);
    const r = guardarAcreditacion(m[1], m[2], body, tutorNombre());
    return json(res, 200, {
      ok: true,
      horas: r.horas,
      quizzes: r.quizzes,
      diplomaNuevo: r.diploma && r.diploma.nuevo ? r.diploma.diploma : null,
      diploma: r.diploma ? r.diploma.diploma : diplomaActivo(m[1]),
      sesion: s.rol,
    });
  }

  if (method === "GET" && path === "/api/tutor/tablero") {
    exigir(req, "tutor");
    const filas = filasTablero();
    const registrados = filas.length;
    const completados = filas.filter((f) => f.total === 24).length;
    const diplomas = filas.filter((f) => f.folio).length;
    const promedio = registrados ? Math.round(filas.reduce((a, f) => a + f.total, 0) / registrados * 10) / 10 : 0;
    return json(res, 200, {
      registrados, completados, diplomas, promedio,
      etapas: contenido.etapas.map((e) => ({ id: e.id, nombre: e.nombre, color: e.color })),
      filas,
    });
  }

  if (method === "GET" && path === "/api/tutor/csv") {
    exigir(req, "tutor");
    const cuerpo = csvTablero();
    res.writeHead(200, {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": "attachment; filename=\"seguimiento-cde-itcha.csv\"",
      "cache-control": "no-store",
    });
    res.end(cuerpo);
    return;
  }

  if (path === "/api/tutor/config" && (method === "GET" || method === "POST")) {
    const s = exigir(req, "tutor");
    if (method === "GET") return json(res, 200, { tutor_nombre: tutorNombre(), videos: videosConfig(), manuales: manualsConfig(), firmas: firmasPresentes() });
    const body = await leerJson(req);
    setTutorNombre();
    if (body.clave_nueva) {
      cambiarClaveTutor(body.clave_nueva);
      borrarSesionesTutor(s.token);
    }
    if (body.manuales && typeof body.manuales === "object") {
      for (const id of ["E1", "E2", "E3"]) {
        if (body.manuales[id] == null) continue;
        const raw = String(body.manuales[id]).trim();
        if (raw && enlaceManual(raw).estado === "invalido") throw error(400, `El manual de ${id} no es un enlace válido.`);
        setManual(id, raw);
      }
    }
    if (body.videos && typeof body.videos === "object") {
      for (const id of ["V0", "V1", "V2", "V3"]) {
        if (body.videos[id] == null) continue;
        const raw = String(body.videos[id]).trim();
        if (raw && interpretarVideo(raw).estado === "invalido") throw error(400, `El enlace de ${id} no es válido.`);
        setVideo(id, raw);
      }
    }
    return json(res, 200, { ok: true, tutor_nombre: tutorNombre(), videos: videosConfig(), manuales: manualsConfig() });
  }

  if (method === "POST" && (m = /^\/api\/tutor\/firmas\/(director|responsable)$/.exec(path))) {
    exigir(req, "tutor");
    const partes = await leerMultipart(req, 2 * 1024 * 1024);
    const archivo = partes.find((p) => p.filename);
    if (!archivo || !archivo.data.length) throw error(400, "Suba un archivo PNG.");
    if (!esPng(archivo.data)) throw error(400, "La firma debe ser un archivo PNG.");
    guardarFirma(m[1], archivo.data);
    return json(res, 200, { ok: true, firmas: firmasPresentes() });
  }

  if (method === "GET" && (m = /^\/api\/firmas\/(director|responsable)$/.exec(path))) {
    exigir(req);
    const png = leerFirma(m[1]);
    if (!png) throw error(404, "Todavía no hay firma cargada.");
    const buf = Buffer.from(png);
    res.writeHead(200, { "content-type": "image/png", "content-length": buf.length, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(buf);
    return;
  }

  if (method === "GET" && path === "/api/tutor/bitacora") {
    exigir(req, "tutor");
    return json(res, 200, { bitacora: listarBitacora(40) });
  }

  if ((m = /^\/api\/diplomas\/(CDE-ITCHA-CV24-\d{4}-\d{4})(?:\/(fragmento|html|pdf|visto|anular))?$/.exec(path))) {
    const s = exigir(req);
    const dip = diplomaPorFolio(m[1]);
    if (!puedeDiploma(s, dip)) throw error(404, "No se encontró el diploma.");
    const accion = m[2] || "";
    if (method === "GET" && !accion) return json(res, 200, dip);
    if (method === "GET" && accion === "fragmento") return html(res, 200, fragmentoDiploma(dip, firmasBuf()));
    if (method === "GET" && accion === "html") {
      res.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "content-disposition": `attachment; filename="Diploma_${dip.folio}.html"`,
        "cache-control": "no-store",
      });
      res.end(documentoDiploma(dip, firmasBuf()));
      return;
    }
    if (method === "GET" && accion === "pdf") {
      const pdf = await htmlAPdf(documentoDiploma(dip, firmasBuf()));
      res.writeHead(200, {
        "content-type": "application/pdf",
        "content-length": pdf.length,
        "content-disposition": `attachment; filename="Diploma_${dip.folio}.pdf"`,
        "cache-control": "no-store",
      });
      res.end(pdf);
      return;
    }
    if (method === "POST" && accion === "visto") {
      if (s.rol === "participante") marcarDiplomaVisto(dip.folio);
      return json(res, 200, { ok: true });
    }
    if (method === "POST" && accion === "anular") {
      if (s.rol !== "tutor") throw error(403, "No tiene permiso para esta acción.");
      const body = await leerJson(req);
      return json(res, 200, { diploma: anularDiploma(dip.folio, body.motivo, tutorNombre()) });
    }
  }

  if (method === "GET" && path === "/api/estructura") {
    exigir(req);
    return json(res, 200, estructura);
  }

  if (method === "POST" && path === "/api/horas-practicas") {
    const s = exigir(req, "participante");
    const body = await leerJson(req);
    registrarHorasPracticas(s.participante_id, body);
    return json(res, 201, { ok: true, vista: armarVista(s.participante_id) });
  }

  if (method === "DELETE" && (m = /^\/api\/horas-practicas\/(\d+)$/.exec(path))) {
    const s = exigir(req, "participante");
    borrarHorasPracticas(s.participante_id, Number(m[1]));
    return json(res, 200, { ok: true, vista: armarVista(s.participante_id) });
  }

  if (method === "POST" && (m = /^\/api\/lectura\/(\d\.\d)$/.exec(path))) {
    const s = exigir(req, "participante");
    marcarLectura(s.participante_id, m[1]);
    return json(res, 200, { ok: true, vista: armarVista(s.participante_id) });
  }

  if (method === "POST" && (m = /^\/api\/tutor\/horas-practicas\/(\d+)$/.exec(path))) {
    exigir(req, "tutor");
    const body = await leerJson(req);
    const pid = validarHorasPracticas(Number(m[1]), body, tutorNombre());
    return json(res, 200, { ok: true, vista: armarVista(pid) });
  }

  if (method === "GET" && !path.startsWith("/api/")) {
    if (servirEstatico(req, res, path)) return;
    if (path === "/" || !path.includes(".")) {
      if (servirEstatico(req, res, "/")) return;
    }
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("No encontrado");
    return;
  }

  throw error(404, "No encontrado");
}

function publicBase(req) {
  const proto = req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  return `${proto}://${host}`;
}

const server = createServer((req, res) => {
  ruta(req, res).catch((e) => {
    const status = e.status || 500;
    if (status >= 500) console.error(e);
    if (res.headersSent) return;
    json(res, status, { error: status >= 500 ? "Error interno del servidor." : e.message });
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Aula virtual CDE-ITCHA escuchando en http://${HOST}:${PORT}`);
});

function cerrar() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on("SIGTERM", cerrar);
process.on("SIGINT", cerrar);
