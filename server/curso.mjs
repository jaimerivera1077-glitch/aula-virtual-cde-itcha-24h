import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const contenido = JSON.parse(readFileSync(join(here, "private/contenido_curso.json"), "utf8"));

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export function hoySV(fecha = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/El_Salvador",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(fecha);
}

export function fFecha(iso) {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return String(iso);
  return `${d} de ${MESES[m - 1]} de ${y}`;
}

export function induccionItem() {
  const i = contenido.induccion;
  return {
    id: "V0",
    etapa: null,
    tipo: "video",
    horas: 0,
    titulo: i.titulo,
    detalle: i.detalle,
    producto: "Confirmación de que vio la inducción.",
    verifica: "El tutor acredita la inducción. No suma horas al cómputo de 24.",
    check: null,
    quiz: null,
    herramientas: [],
    minutos: i.minutos,
  };
}

export function ordenItems() {
  return [induccionItem(), ...contenido.items];
}

export function itemPorId(id) {
  return ordenItems().find((i) => i.id === id) || null;
}

export function herramienta(id) {
  return contenido.herramientas.find((h) => h.id === id) || null;
}

export function etapaDe(id) {
  return contenido.etapas.find((e) => e.id === id) || null;
}

export function horasDe(estados) {
  const porEtapa = { E1: 0, E2: 0, E3: 0 };
  let total = 0;
  for (const it of contenido.items) {
    if (estados[it.id]?.ok) {
      total += it.horas;
      porEtapa[it.etapa] += it.horas;
    }
  }
  return { total, porEtapa };
}

export function quizzesDe(estados) {
  const min = contenido.curso.nota_minima;
  const detalle = contenido.items.filter((i) => i.quiz).map((i) => {
    const nota = estados[i.id]?.nota;
    const aprobada = nota != null && Number(nota) >= min;
    return { item: i.id, quiz: i.quiz, nota: nota == null ? null : Number(nota), aprobada };
  });
  return {
    total: detalle.length,
    aprobados: detalle.filter((d) => d.aprobada).length,
    notaMinima: min,
    intentosMax: 2,
    detalle,
  };
}

export function desbloqueado(index, estados) {
  if (index <= 0) return true;
  const prev = ordenItems()[index - 1];
  const e = estados[prev.id];
  if (!e) return false;
  return !!(e.ok || e.solicitud || e.entrega || e.archivos > 0 || e.intentos > 0);
}

export function calificar(quiz, respuestas) {
  const preguntas = quiz.preguntas;
  if (!Array.isArray(respuestas) || respuestas.length !== preguntas.length) {
    const e = new Error("Seleccione una respuesta en cada pregunta.");
    e.status = 400;
    throw e;
  }
  const porPregunta = preguntas.map((p, i) => {
    const r = respuestas[i];
    if (!Number.isInteger(r) || r < 0 || r >= p.opciones.length) return false;
    return r === p.correcta;
  });
  const aciertos = porPregunta.filter(Boolean).length;
  return { nota: aciertos, aciertos, total: preguntas.length, porPregunta };
}

export function vistaQuiz(quiz) {
  return {
    id: quiz.id,
    titulo: quiz.titulo,
    etapa: quiz.etapa,
    item: quiz.item,
    notaMinima: contenido.curso.nota_minima,
    intentosMax: 2,
    preguntas: quiz.preguntas.map((p) => ({ pregunta: p.pregunta, opciones: p.opciones.slice() })),
  };
}

export function cursoPublico() {
  return {
    curso: contenido.curso,
    firmantes: contenido.firmantes,
    etapas: contenido.etapas,
    tipos: contenido.tipos,
    induccion: { id: "V0", titulo: contenido.induccion.titulo, minutos: contenido.induccion.minutos, detalle: contenido.induccion.detalle },
    items: contenido.items.map((it) => ({
      id: it.id,
      etapa: it.etapa,
      tipo: it.tipo,
      horas: it.horas,
      h_ini: it.h_ini,
      h_fin: it.h_fin,
      titulo: it.titulo,
      detalle: it.detalle,
      producto: it.producto,
      verifica: it.verifica,
      check: it.check,
      quiz: it.quiz,
      herramientas: it.herramientas,
    })),
    herramientas: contenido.herramientas,
    rubrica: contenido.rubrica,
    quizzes: Object.fromEntries(Object.entries(contenido.quizzes).map(([id, q]) => [id, {
      id, titulo: q.titulo, etapa: q.etapa, item: q.item, preguntas: q.preguntas.length,
    }])),
  };
}

export function interpretarVideo(url) {
  const raw = String(url || "").trim();
  if (!raw) return { estado: "vacio" };
  if (raw.startsWith("/")) {
    if (/\.mp4($|\?)/i.test(raw.split("?")[0])) return { estado: "embed", tipo: "mp4", src: raw };
    return { estado: "invalido" };
  }
  let u;
  try { u = new URL(raw); } catch { return { estado: "invalido" }; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return { estado: "invalido" };
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtu.be") {
    const id = u.pathname.split("/").filter(Boolean)[0];
    if (id && /^[\w-]{6,}$/.test(id)) {
      return { estado: "embed", tipo: "youtube", src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` };
    }
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    const deRuta = u.pathname.startsWith("/embed/") ? u.pathname.split("/")[2] : "";
    const id = deRuta || u.searchParams.get("v") || "";
    if (id && /^[\w-]{6,}$/.test(id)) {
      return { estado: "embed", tipo: "youtube", src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` };
    }
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = u.pathname.split("/").filter(Boolean).pop();
    if (id && /^\d+$/.test(id)) return { estado: "embed", tipo: "vimeo", src: `https://player.vimeo.com/video/${id}` };
  }
  if (/\.mp4$/i.test(u.pathname)) return { estado: "embed", tipo: "mp4", src: u.href };
  return { estado: "enlace", src: u.href };
}

export function enlaceManual(url) {
  const raw = String(url || "").trim();
  if (!raw) return { estado: "vacio" };
  if (raw.startsWith("/") && !raw.includes("..") && !raw.includes("\\")) return { estado: "enlace", src: raw };
  const http = enlaceHttp(raw);
  return http ? { estado: "enlace", src: http } : { estado: "invalido" };
}

export function enlaceHttp(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  let u;
  try { u = new URL(raw); } catch { return ""; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return "";
  return u.href;
}
