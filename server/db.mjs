import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import {
  contenido, itemPorId, horasDe, quizzesDe, hoySV,
} from "./curso.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(here, "..");
export const DATA_DIR = process.env.DATA_DIR || join(ROOT, "data");
export const UPLOAD_DIR = join(DATA_DIR, "uploads");
mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(join(DATA_DIR, "aula.sqlite"));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS meta (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS participantes (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  cargo TEXT NOT NULL CHECK (cargo IN ('CDE', 'Docente')),
  correo TEXT NOT NULL UNIQUE,
  codigo TEXT NOT NULL UNIQUE,
  demo INTEGER NOT NULL DEFAULT 0,
  creado TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS progreso (
  participante_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  ok INTEGER NOT NULL DEFAULT 0,
  fecha TEXT,
  evaluador TEXT,
  evidencia TEXT,
  comentario TEXT,
  nota INTEGER,
  solicitud INTEGER NOT NULL DEFAULT 0,
  solicitud_fecha TEXT,
  entrega TEXT,
  entrega_fecha TEXT,
  PRIMARY KEY (participante_id, item_id),
  FOREIGN KEY (participante_id) REFERENCES participantes(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS archivos (
  id TEXT PRIMARY KEY,
  participante_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  nombre TEXT NOT NULL,
  almacen TEXT NOT NULL,
  mime TEXT,
  bytes INTEGER,
  creado TEXT NOT NULL,
  FOREIGN KEY (participante_id) REFERENCES participantes(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS intentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participante_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  quiz_id TEXT NOT NULL,
  fecha TEXT NOT NULL,
  nota INTEGER NOT NULL,
  respuestas TEXT NOT NULL,
  FOREIGN KEY (participante_id) REFERENCES participantes(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS diplomas (
  folio TEXT PRIMARY KEY,
  participante_id TEXT NOT NULL,
  nombre TEXT NOT NULL,
  cargo TEXT,
  horas INTEGER NOT NULL,
  modalidad TEXT NOT NULL,
  fecha_emision TEXT NOT NULL,
  emitido_en TEXT NOT NULL,
  anulado INTEGER NOT NULL DEFAULT 0,
  motivo_anulacion TEXT,
  visto_participante INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS firmas (
  id TEXT PRIMARY KEY,
  png BLOB NOT NULL,
  actualizado TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sesiones (
  token TEXT PRIMARY KEY,
  rol TEXT NOT NULL,
  participante_id TEXT,
  expira TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bloques (
  participante_id TEXT NOT NULL,
  bloque TEXT NOT NULL,
  video_visto INTEGER NOT NULL DEFAULT 0,
  ok_participante INTEGER NOT NULL DEFAULT 0,
  ok_fecha TEXT,
  ok_tutor INTEGER NOT NULL DEFAULT 0,
  ok_tutor_fecha TEXT,
  evaluador TEXT,
  horas_registradas INTEGER NOT NULL DEFAULT 0,
  horas_validadas INTEGER NOT NULL DEFAULT 0,
  comentario TEXT,
  PRIMARY KEY (participante_id, bloque),
  FOREIGN KEY (participante_id) REFERENCES participantes(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS bitacora (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  actor TEXT NOT NULL,
  accion TEXT NOT NULL,
  participante_id TEXT,
  item_id TEXT,
  detalle TEXT
);
`);

export function _db() { return db; }

function metaGet(clave) {
  return db.prepare("SELECT valor FROM meta WHERE clave = ?").get(clave)?.valor ?? null;
}
function metaSet(clave, valor) {
  db.prepare("INSERT INTO meta (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(clave, valor);
}

export function hashClave(clave) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(String(clave), salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verificaClave(clave, stored) {
  if (!stored || !String(stored).includes(":")) return false;
  const [salt, hex] = String(stored).split(":");
  const hash = scryptSync(String(clave), salt, 32);
  const a = Buffer.from(hex, "hex");
  if (a.length !== hash.length) return false;
  return timingSafeEqual(a, hash);
}

function generarClave() {
  return randomBytes(18).toString("base64url");
}

function rutaClave() {
  return join(DATA_DIR, "tutor.clave");
}

function leerClaveArchivo() {
  const p = rutaClave();
  if (!existsSync(p)) return "";
  return readFileSync(p, "utf8").trim();
}

function escribirClaveArchivo(clave) {
  writeFileSync(rutaClave(), clave + "\n", { mode: 0o600 });
}

function asegurarClave() {
  const hash = metaGet("tutor_clave_hash");
  const env = process.env.TUTOR_PASSWORD || "";
  const archivo = leerClaveArchivo();
  if (!hash) {
    const clave = env || archivo || generarClave();
    metaSet("tutor_clave_hash", hashClave(clave));
    if (clave !== archivo) escribirClaveArchivo(clave);
    return;
  }
  if (env && env !== archivo) {
    metaSet("tutor_clave_hash", hashClave(env));
    escribirClaveArchivo(env);
  }
}

export const VIDEOS_POR_DEFECTO = {
  V0: "/videos/V0_Induccion_Sistema_Acompanamiento_CDE_ITCHA.mp4",
  V1: "/videos/V1_Tutorial_Manual_M1_Etapa_Creacion.mp4",
  V2: "/videos/V2_Tutorial_Manual_M2_Etapa_Formalizacion.mp4",
  V3: "/videos/V3_Tutorial_Manual_M3_Etapa_Consolidacion.mp4",
};

function sembrar() {
  metaSet("tutor_nombre", "Jaime Rivera");
  // Videos tutoriales por defecto (18-dic-2026): si la clave no existe todavía, se asigna el MP4 del aula.
  // Solo se aplica cuando la clave no existe; si el tutor la deja vacía a propósito, se respeta.
  for (const [id, src] of Object.entries(VIDEOS_POR_DEFECTO)) {
    if (metaGet("video_" + id) == null) metaSet("video_" + id, src);
  }
  const n = db.prepare("SELECT COUNT(*) c FROM participantes").get().c;
  if (n > 0) return;
  const demos = [
    ["P01", "Ana Demo García", "CDE", "ana.demo@cde-itcha.example", "IT-DEMO01"],
    ["P02", "Luis Demo Hernández", "Docente", "luis.demo@cde-itcha.example", "IT-DEMO02"],
    ["P03", "Carmen Demo Martínez", "CDE", "carmen.demo@cde-itcha.example", "IT-DEMO03"],
  ];
  const ins = db.prepare("INSERT INTO participantes (id, nombre, cargo, correo, codigo, demo, creado) VALUES (?, ?, ?, ?, ?, 1, ?)");
  const ahora = new Date().toISOString();
  for (const d of demos) ins.run(...d, ahora);
  bitacora("sistema", "siembra", null, null, "Participantes de demostración");
}

function transact(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch { /* ya cerrada */ }
    throw e;
  }
}

function bitacora(actor, accion, pid, itemId, detalle) {
  db.prepare("INSERT INTO bitacora (ts, actor, accion, participante_id, item_id, detalle) VALUES (?, ?, ?, ?, ?, ?)")
    .run(new Date().toISOString(), actor, accion, pid || null, itemId || null, detalle ? String(detalle).slice(0, 500) : null);
}

function error(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function vacio() {
  return {
    ok: false, fecha: null, evaluador: null, evidencia: null, comentario: null, nota: null,
    solicitud: false, solicitud_fecha: null, entrega: null, entrega_fecha: null, intentos: 0, archivos: 0,
  };
}

function normalizar(r) {
  return {
    ok: !!r.ok,
    fecha: r.fecha || null,
    evaluador: r.evaluador || null,
    evidencia: r.evidencia || null,
    comentario: r.comentario || null,
    nota: r.nota == null ? null : Number(r.nota),
    solicitud: !!r.solicitud,
    solicitud_fecha: r.solicitud_fecha || null,
    entrega: r.entrega || null,
    entrega_fecha: r.entrega_fecha || null,
    intentos: 0,
    archivos: 0,
  };
}

export function estadosParticipante(pid) {
  const est = {};
  for (const r of db.prepare("SELECT participante_id, item_id, ok, fecha, evaluador, evidencia, comentario, nota, solicitud, solicitud_fecha, entrega, entrega_fecha FROM progreso WHERE participante_id = ?").all(pid)) {
    est[r.item_id] = normalizar(r);
  }
  for (const r of db.prepare("SELECT item_id, COUNT(*) n FROM intentos WHERE participante_id = ? GROUP BY item_id").all(pid)) {
    est[r.item_id] = est[r.item_id] || vacio();
    est[r.item_id].intentos = Number(r.n);
  }
  for (const r of db.prepare("SELECT item_id, COUNT(*) n FROM archivos WHERE participante_id = ? GROUP BY item_id").all(pid)) {
    est[r.item_id] = est[r.item_id] || vacio();
    est[r.item_id].archivos = Number(r.n);
  }
  return est;
}

function pubParticipante(p) {
  return { id: p.id, nombre: p.nombre, cargo: p.cargo, correo: p.correo, codigo: p.codigo, demo: !!p.demo, creado: p.creado };
}

function pubDiploma(row) {
  if (!row) return null;
  return {
    folio: row.folio,
    participante_id: row.participante_id,
    nombre: row.nombre,
    cargo: row.cargo,
    horas: row.horas,
    modalidad: row.modalidad,
    fecha_emision: row.fecha_emision,
    emitido_en: row.emitido_en,
    anulado: !!row.anulado,
    motivo_anulacion: row.motivo_anulacion || null,
    visto_participante: !!row.visto_participante,
  };
}

export function tutorNombre() {
  return metaGet("tutor_nombre") || "Jaime Rivera";
}

export function setTutorNombre() {
  metaSet("tutor_nombre", "Jaime Rivera");
  return "Jaime Rivera";
}

export function correoAceptado(correo) {
  const mail = String(correo || "").trim().toLowerCase();
  const partes = mail.split("@");
  if (partes.length !== 2 || !partes[0] || !partes[1] || /\s/.test(mail) || mail.length > 160) return "";
  return mail;
}

export function videosConfig() {
  const out = {};
  for (const id of ["V0", "V1", "V2", "V3"]) out[id] = metaGet("video_" + id) || "";
  return out;
}

export function setVideo(id, url) {
  if (!["V0", "V1", "V2", "V3"].includes(id)) throw error(400, "Video desconocido.");
  metaSet("video_" + id, String(url || "").trim().slice(0, 500));
}

export function verificarTutor(clave) {
  return verificaClave(clave, metaGet("tutor_clave_hash"));
}

export function cambiarClaveTutor(clave) {
  const c = String(clave || "");
  if (c.length < 10) throw error(400, "La nueva clave debe tener al menos 10 caracteres.");
  metaSet("tutor_clave_hash", hashClave(c));
  escribirClaveArchivo(c);
}

export function crearSesion(rol, participanteId) {
  const token = randomBytes(32).toString("hex");
  const expira = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();
  db.prepare("INSERT INTO sesiones (token, rol, participante_id, expira) VALUES (?, ?, ?, ?)").run(token, rol, participanteId || null, expira);
  return token;
}

export function leerSesion(token) {
  if (!token) return null;
  const row = db.prepare("SELECT token, rol, participante_id, expira FROM sesiones WHERE token = ?").get(token);
  if (!row) return null;
  if (row.expira < new Date().toISOString()) {
    db.prepare("DELETE FROM sesiones WHERE token = ?").run(token);
    return null;
  }
  return { token: row.token, rol: row.rol, participante_id: row.participante_id };
}

export function borrarSesion(token) {
  if (token) db.prepare("DELETE FROM sesiones WHERE token = ?").run(token);
}

export function borrarSesionesTutor(excepto) {
  db.prepare("DELETE FROM sesiones WHERE rol = 'tutor' AND token <> ?").run(excepto || "");
}

export function loginParticipante(correo, codigo) {
  const c = String(correo || "").trim().toLowerCase();
  const k = String(codigo || "").trim().toUpperCase();
  if (!c || !k) return null;
  const p = db.prepare("SELECT * FROM participantes WHERE correo = ? AND codigo = ?").get(c, k);
  return p ? pubParticipante(p) : null;
}

export function listarParticipantes() {
  return db.prepare("SELECT * FROM participantes ORDER BY id").all().map(pubParticipante);
}

export function obtenerParticipante(id) {
  const p = db.prepare("SELECT * FROM participantes WHERE id = ?").get(id);
  return p ? pubParticipante(p) : null;
}

function siguienteId() {
  const rows = db.prepare("SELECT id FROM participantes").all();
  let n = 0;
  for (const r of rows) {
    const m = /^P(\d+)$/.exec(r.id);
    if (m) n = Math.max(n, Number(m[1]));
  }
  return "P" + String(n + 1).padStart(2, "0");
}

function nuevoCodigo() {
  const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i = 0; i < 30; i++) {
    const bytes = randomBytes(6);
    let s = "IT-";
    for (let j = 0; j < 6; j++) s += alfabeto[bytes[j] % alfabeto.length];
    if (!db.prepare("SELECT 1 FROM participantes WHERE codigo = ?").get(s)) return s;
  }
  throw error(500, "No se pudo generar el código.");
}

export function crearParticipante({ nombre, cargo, correo, actor }) {
  const nom = String(nombre || "").trim().slice(0, 120);
  if (nom.length < 3) throw error(400, "Escriba el nombre completo.");
  if (!["CDE", "Docente"].includes(cargo)) throw error(400, "Elija el cargo: CDE o Docente.");
  const mail = correoAceptado(correo);
  if (!mail) throw error(400, "Escriba un correo. Sirve cualquier dirección; no hay lista ni dominio permitido.");
  if (db.prepare("SELECT 1 FROM participantes WHERE correo = ?").get(mail)) throw error(409, "Ese correo ya está registrado.");
  const id = siguienteId();
  const codigo = nuevoCodigo();
  const creado = new Date().toISOString();
  db.prepare("INSERT INTO participantes (id, nombre, cargo, correo, codigo, demo, creado) VALUES (?, ?, ?, ?, ?, 0, ?)")
    .run(id, nom, cargo, mail, codigo, creado);
  bitacora(actor || "Jaime Rivera", "participante_alta", id, null, nom);
  return pubParticipante(db.prepare("SELECT * FROM participantes WHERE id = ?").get(id));
}

export function borrarParticipante(id) {
  const p = db.prepare("SELECT * FROM participantes WHERE id = ?").get(id);
  if (!p) throw error(404, "No se encontró el participante.");
  const dip = db.prepare("SELECT folio FROM diplomas WHERE participante_id = ? AND anulado = 0").get(id);
  if (dip) throw error(409, "No se puede quitar: tiene un diploma vigente. Anúlelo primero.");
  const archivos = db.prepare("SELECT almacen FROM archivos WHERE participante_id = ?").all(id);
  db.prepare("DELETE FROM sesiones WHERE participante_id = ?").run(id);
  db.prepare("DELETE FROM participantes WHERE id = ?").run(id);
  for (const a of archivos) {
    try { unlinkSync(join(UPLOAD_DIR, a.almacen)); } catch { /* ya no está */ }
  }
  bitacora(tutorNombre(), "participante_baja", id, null, p.nombre);
}

function asegurarProgreso(pid, itemId) {
  db.prepare("INSERT INTO progreso (participante_id, item_id) VALUES (?, ?) ON CONFLICT DO NOTHING").run(pid, itemId);
}

export function registrarSolicitud(pid, itemId) {
  const item = itemPorId(itemId);
  if (!item || item.tipo !== "video") throw error(400, "Este ítem no es un video.");
  return transact(() => {
    asegurarProgreso(pid, itemId);
    const ya = db.prepare("SELECT solicitud, ok FROM progreso WHERE participante_id = ? AND item_id = ?").get(pid, itemId);
    if (!ya.solicitud && !ya.ok) {
      db.prepare("UPDATE progreso SET solicitud = 1, solicitud_fecha = ? WHERE participante_id = ? AND item_id = ?")
        .run(hoySV(), pid, itemId);
      bitacora("participante:" + pid, "solicitud", pid, itemId, null);
    }
    return true;
  });
}

export function registrarEntrega(pid, itemId, enlace) {
  const item = itemPorId(itemId);
  if (!item || item.tipo === "video") throw error(400, "Use la solicitud de video para este ítem.");
  return transact(() => {
    asegurarProgreso(pid, itemId);
    db.prepare("UPDATE progreso SET entrega = ?, entrega_fecha = ? WHERE participante_id = ? AND item_id = ?")
      .run(enlace, hoySV(), pid, itemId);
    bitacora("participante:" + pid, "entrega", pid, itemId, "enlace");
  });
}

export function guardarArchivo(pid, itemId, { id, nombre, almacen, mime, bytes }) {
  const item = itemPorId(itemId);
  if (!item || item.tipo === "video") throw error(400, "Este ítem no recibe archivos.");
  return transact(() => {
    asegurarProgreso(pid, itemId);
    db.prepare("INSERT INTO archivos (id, participante_id, item_id, nombre, almacen, mime, bytes, creado) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, pid, itemId, nombre, almacen, mime, bytes, new Date().toISOString());
    db.prepare("UPDATE progreso SET entrega = ?, entrega_fecha = ? WHERE participante_id = ? AND item_id = ?")
      .run("/api/archivos/" + id, hoySV(), pid, itemId);
    bitacora("participante:" + pid, "archivo", pid, itemId, nombre);
  });
}

export function obtenerArchivo(id) {
  return db.prepare("SELECT id, participante_id, item_id, nombre, almacen, mime, bytes, creado FROM archivos WHERE id = ?").get(id) || null;
}

export function listarArchivos(pid, itemId) {
  return db.prepare("SELECT id, nombre, bytes, creado FROM archivos WHERE participante_id = ? AND item_id = ? ORDER BY creado").all(pid, itemId);
}

export function listarIntentos(pid, itemId) {
  return db.prepare("SELECT fecha, nota FROM intentos WHERE participante_id = ? AND item_id = ? ORDER BY id").all(pid, itemId)
    .map((r) => ({ fecha: r.fecha, nota: Number(r.nota) }));
}

export function contarIntentos(pid, itemId) {
  return Number(db.prepare("SELECT COUNT(*) c FROM intentos WHERE participante_id = ? AND item_id = ?").get(pid, itemId).c);
}

export function registrarIntento(pid, itemId, quizId, nota) {
  return transact(() => {
    const n = contarIntentos(pid, itemId);
    if (n >= 2) throw error(400, "Ya usó los dos intentos del cuestionario.");
    db.prepare("INSERT INTO intentos (participante_id, item_id, quiz_id, fecha, nota, respuestas) VALUES (?, ?, ?, ?, ?, ?)")
      .run(pid, itemId, quizId, new Date().toISOString(), nota, "[]");
    bitacora("participante:" + pid, "quiz", pid, itemId, String(nota));
    return { restantes: 1 - n, nota };
  });
}

const IDS_BLOQUE = ["E1", "E2", "E3"];
const VIDEO_DE_BLOQUE = { E1: "V1", E2: "V2", E3: "V3" };

function asegurarBloque(pid, bloque) {
  if (!IDS_BLOQUE.includes(bloque)) throw error(400, "Bloque desconocido.");
  db.prepare("INSERT INTO bloques (participante_id, bloque) VALUES (?, ?) ON CONFLICT DO NOTHING").run(pid, bloque);
}

export function manualsConfig() {
  const out = {};
  for (const id of IDS_BLOQUE) out[id] = metaGet("manual_" + id) || "";
  return out;
}

export function setManual(id, url) {
  if (!IDS_BLOQUE.includes(id)) throw error(400, "Bloque desconocido.");
  metaSet("manual_" + id, String(url || "").trim().slice(0, 500));
}

export function listaBloques(pid) {
  const rows = db.prepare("SELECT * FROM bloques WHERE participante_id = ?").all(pid);
  const map = Object.fromEntries(rows.map((r) => [r.bloque, r]));
  return contenido.etapas.map((e, i) => {
    const prev = i === 0 ? null : contenido.etapas[i - 1].id;
    const abierto = i === 0 || !!(map[prev] && map[prev].ok_participante);
    const r = map[e.id] || {};
    return {
      id: e.id,
      nombre: e.nombre,
      color: e.color,
      objetivo: e.objetivo,
      videoId: VIDEO_DE_BLOQUE[e.id],
      max: 8,
      abierto,
      videoVisto: !!r.video_visto,
      okParticipante: !!r.ok_participante,
      okFecha: r.ok_fecha || null,
      okTutor: !!r.ok_tutor,
      okTutorFecha: r.ok_tutor_fecha || null,
      evaluador: r.evaluador || null,
      horasRegistradas: Number(r.horas_registradas || 0),
      horasValidadas: Number(r.horas_validadas || 0),
      comentario: r.comentario || null,
    };
  });
}

function exigirBloqueAbierto(pid, bloque) {
  const b = listaBloques(pid).find((x) => x.id === bloque);
  if (!b) throw error(400, "Bloque desconocido.");
  if (!b.abierto) throw error(403, "Este bloque se abre cuando marca OK en el bloque anterior.");
  return b;
}

export function horasValidadas(pid) {
  const lista = listaBloques(pid);
  const porEtapa = { E1: 0, E2: 0, E3: 0 };
  const registradasPorEtapa = { E1: 0, E2: 0, E3: 0 };
  let total = 0;
  let registradas = 0;
  let oks = 0;
  let oksTutor = 0;
  for (const b of lista) {
    porEtapa[b.id] = b.horasValidadas;
    registradasPorEtapa[b.id] = b.horasRegistradas;
    total += b.horasValidadas;
    registradas += b.horasRegistradas;
    if (b.okParticipante) oks += 1;
    if (b.okTutor) oksTutor += 1;
  }
  return { total, registradas, porEtapa, registradasPorEtapa, oks, oksTutor };
}

export function marcarVideoBloque(pid, bloque) {
  exigirBloqueAbierto(pid, bloque);
  return transact(() => {
    asegurarBloque(pid, bloque);
    db.prepare("UPDATE bloques SET video_visto = 1 WHERE participante_id = ? AND bloque = ?").run(pid, bloque);
    bitacora("participante:" + pid, "video_bloque", pid, bloque, null);
    return listaBloques(pid);
  });
}

export function marcarOkBloque(pid, bloque) {
  exigirBloqueAbierto(pid, bloque);
  return transact(() => {
    asegurarBloque(pid, bloque);
    const ya = db.prepare("SELECT ok_participante FROM bloques WHERE participante_id = ? AND bloque = ?").get(pid, bloque);
    if (!ya.ok_participante) {
      db.prepare("UPDATE bloques SET ok_participante = 1, ok_fecha = ? WHERE participante_id = ? AND bloque = ?").run(hoySV(), pid, bloque);
      bitacora("participante:" + pid, "ok_bloque", pid, bloque, null);
    }
    return listaBloques(pid);
  });
}

export function registrarHorasBloque(pid, bloque, horas) {
  exigirBloqueAbierto(pid, bloque);
  const n = Number(horas);
  if (!Number.isInteger(n) || n < 0 || n > 8) throw error(400, "Registre un número entero de horas entre 0 y 8.");
  return transact(() => {
    asegurarBloque(pid, bloque);
    db.prepare("UPDATE bloques SET horas_registradas = ? WHERE participante_id = ? AND bloque = ?").run(n, pid, bloque);
    bitacora("participante:" + pid, "horas_registradas", pid, bloque, String(n));
    return listaBloques(pid);
  });
}

export function validarBloque(pid, bloque, body, actor) {
  if (!obtenerParticipante(pid)) throw error(404, "No se encontró el participante.");
  if (!IDS_BLOQUE.includes(bloque)) throw error(400, "Bloque desconocido.");
  return transact(() => {
    asegurarBloque(pid, bloque);
    const actual = db.prepare("SELECT horas_validadas FROM bloques WHERE participante_id = ? AND bloque = ?").get(pid, bloque);
    let hv = Number(actual.horas_validadas || 0);
    if (body.horasValidadas !== undefined && body.horasValidadas !== null && body.horasValidadas !== "") {
      hv = Number(body.horasValidadas);
      if (!Number.isInteger(hv) || hv < 0 || hv > 8) throw error(400, "Las horas validadas deben ser un entero entre 0 y 8.");
    }
    const okTutor = !!body.okTutor;
    const comentario = limpiar(body.comentario, 2000);
    db.prepare(`UPDATE bloques SET ok_tutor = ?, ok_tutor_fecha = ?, evaluador = ?, horas_validadas = ?, comentario = ?
      WHERE participante_id = ? AND bloque = ?`)
      .run(okTutor ? 1 : 0, okTutor ? hoySV() : null, actor, hv, comentario, pid, bloque);
    bitacora(actor, "valida_bloque", pid, bloque, String(hv));
    return { diploma: intentarEmitir(pid), bloques: listaBloques(pid), horas: horasValidadas(pid) };
  });
}

function intentarEmitir(pid) {
  const est = estadosParticipante(pid);
  const horas = horasValidadas(pid);
  const quizzes = quizzesDe(est);
  if (horas.total !== contenido.curso.horas_total || quizzes.aprobados !== quizzes.total) return null;
  const ya = db.prepare("SELECT * FROM diplomas WHERE participante_id = ? AND anulado = 0").get(pid);
  if (ya) return { nuevo: false, diploma: pubDiploma(ya) };
  const fecha = hoySV();
  const pref = `${contenido.curso.folio_prefijo}-${fecha.slice(0, 4)}-`;
  const last = db.prepare("SELECT folio FROM diplomas WHERE folio LIKE ? ORDER BY folio DESC LIMIT 1").get(pref + "%");
  const n = last ? Number(last.folio.slice(-4)) + 1 : 1;
  const folio = pref + String(n).padStart(4, "0");
  const p = db.prepare("SELECT * FROM participantes WHERE id = ?").get(pid);
  const ahora = new Date().toISOString();
  db.prepare(`INSERT INTO diplomas (folio, participante_id, nombre, cargo, horas, modalidad, fecha_emision, emitido_en, anulado, visto_participante)
    VALUES (?, ?, ?, ?, 24, 'Virtual', ?, ?, 0, 0)`).run(folio, pid, p.nombre, p.cargo, fecha, ahora);
  bitacora(tutorNombre(), "diploma_emitido", pid, null, folio);
  const row = db.prepare("SELECT * FROM diplomas WHERE folio = ?").get(folio);
  return { nuevo: true, diploma: pubDiploma(row) };
}

function limpiar(valor, max) {
  const s = String(valor ?? "").trim();
  return s ? s.slice(0, max) : null;
}

export function guardarAcreditacion(pid, itemId, body, actor) {
  if (!obtenerParticipante(pid)) throw error(404, "No se encontró el participante.");
  if (!itemPorId(itemId)) throw error(404, "Ítem desconocido.");
  return transact(() => {
    asegurarProgreso(pid, itemId);
    const actual = db.prepare("SELECT nota, evaluador FROM progreso WHERE participante_id = ? AND item_id = ?").get(pid, itemId);
    let nota = actual.nota == null ? null : Number(actual.nota);
    if (body.usarMejorIntento) {
      const best = db.prepare("SELECT MAX(nota) n FROM intentos WHERE participante_id = ? AND item_id = ?").get(pid, itemId);
      if (best?.n == null) throw error(400, "No hay intentos calificados.");
      nota = Number(best.n);
    } else if (body.nota !== undefined) {
      if (body.nota === null || body.nota === "") nota = null;
      else {
        const n = Number(body.nota);
        if (!Number.isInteger(n) || n < 0 || n > 10) throw error(400, "La nota debe ser un entero entre 0 y 10.");
        nota = n;
      }
    }
    const ok = !!body.ok;
    let fecha = limpiar(body.fecha, 10);
    if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw error(400, "La fecha no es válida.");
    if (ok && !fecha) fecha = hoySV();
    const evidencia = limpiar(body.evidencia, 2000);
    const comentario = limpiar(body.comentario, 2000);
    db.prepare(`UPDATE progreso SET ok = ?, fecha = ?, evaluador = ?, evidencia = ?, comentario = ?, nota = ?
      WHERE participante_id = ? AND item_id = ?`)
      .run(ok ? 1 : 0, fecha, actor, evidencia, comentario, nota, pid, itemId);
    bitacora(actor, ok ? "acreditado" : "registro", pid, itemId, ok ? "ok" : "pendiente");
    const diploma = intentarEmitir(pid);
    return {
      diploma,
      horas: horasDe(estadosParticipante(pid)),
      quizzes: quizzesDe(estadosParticipante(pid)),
    };
  });
}

export function resumenHoras(pid) {
  const est = estadosParticipante(pid);
  return { horas: horasValidadas(pid), quizzes: quizzesDe(est), estados: est, bloques: listaBloques(pid) };
}

export function diplomaActivo(pid) {
  return pubDiploma(db.prepare("SELECT * FROM diplomas WHERE participante_id = ? AND anulado = 0").get(pid));
}

export function diplomaPorFolio(folio) {
  return pubDiploma(db.prepare("SELECT * FROM diplomas WHERE folio = ?").get(folio));
}

export function marcarDiplomaVisto(folio) {
  db.prepare("UPDATE diplomas SET visto_participante = 1 WHERE folio = ?").run(folio);
}

export function anularDiploma(folio, motivo, actor) {
  const d = db.prepare("SELECT * FROM diplomas WHERE folio = ?").get(folio);
  if (!d) throw error(404, "No se encontró el diploma.");
  if (d.anulado) throw error(400, "El diploma ya está anulado.");
  const m = String(motivo || "").trim();
  if (m.length < 3) throw error(400, "Escriba el motivo de la anulación.");
  db.prepare("UPDATE diplomas SET anulado = 1, motivo_anulacion = ? WHERE folio = ?").run(m.slice(0, 500), folio);
  bitacora(actor, "diploma_anulado", d.participante_id, null, folio);
  return pubDiploma(db.prepare("SELECT * FROM diplomas WHERE folio = ?").get(folio));
}

export function filasTablero() {
  return listarParticipantes().map((p) => {
    const { horas, quizzes } = resumenHoras(p.id);
    const d = diplomaActivo(p.id);
    return {
      id: p.id,
      nombre: p.nombre,
      cargo: p.cargo,
      correo: p.correo,
      codigo: p.codigo,
      demo: p.demo,
      e1: horas.porEtapa.E1,
      e2: horas.porEtapa.E2,
      e3: horas.porEtapa.E3,
      total: horas.total,
      registradas: horas.registradas,
      oks: horas.oks,
      oksTutor: horas.oksTutor,
      quizzes: quizzes.aprobados,
      folio: d ? d.folio : null,
      fecha: d ? d.fecha_emision : null,
    };
  });
}

export function guardarFirma(id, png) {
  if (!["director", "responsable"].includes(id)) throw error(400, "Firmante desconocido.");
  db.prepare("INSERT INTO firmas (id, png, actualizado) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET png = excluded.png, actualizado = excluded.actualizado")
    .run(id, png, new Date().toISOString());
  bitacora(tutorNombre(), "firma", null, null, id);
}

export function leerFirma(id) {
  const row = db.prepare("SELECT png FROM firmas WHERE id = ?").get(id);
  return row ? row.png : null;
}

export function firmasPresentes() {
  const rows = db.prepare("SELECT id FROM firmas").all();
  const set = new Set(rows.map((r) => r.id));
  return { director: set.has("director"), responsable: set.has("responsable") };
}

export function listarBitacora(limite = 40) {
  return db.prepare("SELECT ts, actor, accion, participante_id, item_id, detalle FROM bitacora ORDER BY id DESC LIMIT ?").all(limite);
}

asegurarClave();
sembrar();
