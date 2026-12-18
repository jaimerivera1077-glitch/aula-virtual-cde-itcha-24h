import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { _db, estadosParticipante, listaBloques, obtenerParticipante, diplomaActivo, horasValidadas } from "./db.mjs";
import { contenido, hoySV } from "./curso.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const estructura = JSON.parse(readFileSync(join(here, "private/estructura_4_bloques.json"), "utf8"));
const db = _db();
db.exec(`
CREATE TABLE IF NOT EXISTS horas_practicas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participante_id TEXT NOT NULL,
  modulo TEXT NOT NULL,
  item_id TEXT,
  fecha TEXT NOT NULL,
  actividad TEXT NOT NULL,
  emprendedor TEXT NOT NULL,
  horas REAL NOT NULL,
  evidencia TEXT,
  creado TEXT NOT NULL,
  validado INTEGER NOT NULL DEFAULT 0,
  horas_validadas REAL,
  validado_por TEXT,
  validado_fecha TEXT,
  comentario_tutor TEXT,
  FOREIGN KEY (participante_id) REFERENCES participantes(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS lecturas_modulo (
  participante_id TEXT NOT NULL,
  modulo TEXT NOT NULL,
  fecha TEXT NOT NULL,
  PRIMARY KEY (participante_id, modulo),
  FOREIGN KEY (participante_id) REFERENCES participantes(id) ON DELETE CASCADE
);
`);

const MODS = estructura.bloques.flatMap((b) => b.modulos.map((m) => ({ ...m, bloque: b.num, bloqueNombre: b.nombre })));
const PRACT = new Map(MODS.filter((m) => m.modalidad === "practica").map((m) => [m.num, m]));
const LECT = new Set(MODS.filter((m) => m.tipo === "lectura").map((m) => m.num));
const r1 = (n) => Math.round(n * 10) / 10;

function err(status, message) { const e = new Error(message); e.status = status; return e; }
function txt(v, max) { const s = String(v ?? "").trim(); return s ? s.slice(0, max) : ""; }
function log(actor, accion, pid, item, detalle) {
  db.prepare("INSERT INTO bitacora (ts, actor, accion, participante_id, item_id, detalle) VALUES (?, ?, ?, ?, ?, ?)")
    .run(new Date().toISOString(), actor, accion, pid || null, item || null, detalle ? String(detalle).slice(0, 500) : null);
}

export function modulosPracticos() {
  return [...PRACT.values()].map((m) => ({ num: m.num, titulo: m.titulo, item: m.item, horas: m.horas, bloque: m.bloque, bloqueNombre: m.bloqueNombre }));
}

export function registrarHorasPracticas(pid, body) {
  const m = PRACT.get(String(body.modulo || ""));
  if (!m) throw err(400, "Elija el módulo práctico al que corresponden las horas.");
  const fecha = txt(body.fecha, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw err(400, "Escriba la fecha de la actividad.");
  if (fecha > hoySV()) throw err(400, "La fecha no puede ser posterior a hoy.");
  const actividad = txt(body.actividad, 300);
  if (actividad.length < 3) throw err(400, "Describa la actividad realizada.");
  const emprendedor = txt(body.emprendedor, 200);
  if (emprendedor.length < 2) throw err(400, "Escriba el emprendedor o negocio atendido.");
  const horas = Number(body.horas);
  if (!Number.isFinite(horas) || horas < 0.5 || horas > 8 || Math.round(horas * 2) !== horas * 2) throw err(400, "Las horas van de 0.5 a 8, en tramos de media hora.");
  const evidencia = txt(body.evidencia, 2000) || null;
  const r = db.prepare("INSERT INTO horas_practicas (participante_id, modulo, item_id, fecha, actividad, emprendedor, horas, evidencia, creado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(pid, m.num, m.item, fecha, actividad, emprendedor, horas, evidencia, new Date().toISOString());
  log("participante:" + pid, "horas_practicas", pid, m.item, m.num + " · " + horas + " h");
  return Number(r.lastInsertRowid);
}

export function borrarHorasPracticas(pid, id) {
  const row = db.prepare("SELECT * FROM horas_practicas WHERE id = ? AND participante_id = ?").get(id, pid);
  if (!row) throw err(404, "No se encontró el registro.");
  if (row.validado) throw err(409, "El tutor ya validó este registro; no se puede quitar.");
  db.prepare("DELETE FROM horas_practicas WHERE id = ?").run(id);
  log("participante:" + pid, "horas_practicas_baja", pid, row.item_id, row.modulo);
}

export function validarHorasPracticas(id, body, actor) {
  const row = db.prepare("SELECT * FROM horas_practicas WHERE id = ?").get(id);
  if (!row) throw err(404, "No se encontró el registro.");
  const validado = !!body.validado;
  let hv = body.horasValidadas === undefined || body.horasValidadas === null || body.horasValidadas === "" ? row.horas : Number(body.horasValidadas);
  if (!Number.isFinite(hv) || hv < 0 || hv > row.horas) throw err(400, "Las horas validadas van de 0 a las horas declaradas.");
  const com = txt(body.comentario, 1000) || null;
  db.prepare("UPDATE horas_practicas SET validado = ?, horas_validadas = ?, validado_por = ?, validado_fecha = ?, comentario_tutor = ? WHERE id = ?")
    .run(validado ? 1 : 0, validado ? hv : null, validado ? actor : null, validado ? hoySV() : null, com, id);
  log(actor, "valida_horas_practicas", row.participante_id, row.item_id, row.modulo + " · " + (validado ? hv : 0) + " h");
  return row.participante_id;
}

export function marcarLectura(pid, modulo) {
  if (!LECT.has(modulo)) throw err(400, "Ese módulo no es de lectura.");
  db.prepare("INSERT INTO lecturas_modulo (participante_id, modulo, fecha) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").run(pid, modulo, hoySV());
  log("participante:" + pid, "lectura_modulo", pid, null, modulo);
}

export function avance(pid) {
  if (!obtenerParticipante(pid)) throw err(404, "No se encontró el participante.");
  const est = estadosParticipante(pid);
  const bloquesAula = listaBloques(pid);
  const regs = db.prepare("SELECT * FROM horas_practicas WHERE participante_id = ? ORDER BY fecha DESC, id DESC").all(pid);
  const lect = new Map(db.prepare("SELECT modulo, fecha FROM lecturas_modulo WHERE participante_id = ?").all(pid).map((r) => [r.modulo, r.fecha]));
  const mejor = new Map(db.prepare("SELECT item_id, MAX(nota) n FROM intentos WHERE participante_id = ? GROUP BY item_id").all(pid).map((r) => [r.item_id, Number(r.n)]));
  const min = contenido.curso.nota_minima;
  let T = 0, P = 0, Tv = 0, Pv = 0, Pdecl = 0;
  const bloques = estructura.bloques.map((b) => {
    let bt = 0, bp = 0, done = 0;
    const modulos = b.modulos.map((m) => {
      const e = (m.item && est[m.item]) || {};
      let hecho = false, enCurso = false, validado = false, acum = 0, acumVal = 0, declaradas = 0;
      if (m.tipo === "lectura") { hecho = lect.has(m.num); }
      else if (m.tipo === "video") {
        const vv = bloquesAula.find((x) => x.videoId === m.item)?.videoVisto;
        hecho = !!(e.ok || e.solicitud || vv); validado = !!e.ok;
      } else if (m.modalidad === "teorica") {
        const entrega = !!(e.entrega || e.archivos > 0);
        const quizOk = !m.quiz || (mejor.get(m.item) ?? -1) >= min || (e.nota != null && e.nota >= min);
        hecho = !!(e.ok || (entrega && quizOk)); enCurso = entrega || (e.intentos > 0); validado = !!e.ok;
      } else {
        const rs = regs.filter((r) => r.modulo === m.num);
        declaradas = rs.reduce((a, r) => a + r.horas, 0);
        const val = rs.filter((r) => r.validado).reduce((a, r) => a + (r.horas_validadas || 0), 0);
        acum = e.ok ? m.horas : Math.min(declaradas, m.horas);
        acumVal = e.ok ? m.horas : Math.min(val, m.horas);
        hecho = acum >= m.horas; enCurso = declaradas > 0; validado = acumVal >= m.horas;
        Pdecl += declaradas;
      }
      if (m.modalidad === "teorica") { acum = hecho ? m.horas : 0; acumVal = validado ? m.horas : 0; T += acum; Tv += acumVal; bt += acum; }
      if (m.modalidad === "practica") { P += acum; Pv += acumVal; bp += acum; }
      if (hecho) done += 1;
      return {
        num: m.num, titulo: m.titulo, item: m.item, tipo: m.tipo, modalidad: m.modalidad, horas: m.horas, guia: m.guia, guion: m.guion || null,
        herramientas: m.herramientas, estado: hecho ? "completado" : enCurso ? "en_curso" : "por_iniciar", validado,
        horasAcumuladas: r1(acum), horasValidadas: r1(acumVal), horasDeclaradas: r1(declaradas), lectura: lect.get(m.num) || null,
      };
    });
    const total = b.horas_teoricas + b.horas_practicas;
    const pct = total ? (bt + bp) / total * 100 : done / b.modulos.length * 100;
    return { num: b.num, nombre: b.nombre, color: b.color, etapa: b.etapa, horasTeoricas: b.horas_teoricas, horasPracticas: b.horas_practicas,
      teoricasAcum: r1(bt), practicasAcum: r1(bp), modulosCompletados: done, modulos, pct: r1(pct), guia: "/guias/bloque-" + b.num + ".html" };
  });
  const quizzes = contenido.items.filter((i) => i.quiz).map((i) => ({ item: i.id, quiz: i.quiz, mejor: mejor.has(i.id) ? mejor.get(i.id) : null, oficial: est[i.id]?.nota ?? null }));
  const qOk = quizzes.filter((q) => (q.mejor ?? -1) >= min || (q.oficial ?? -1) >= min).length;
  const hv = horasValidadas(pid);
  const dip = diplomaActivo(pid);
  const pasos = [
    { id: "induccion", nombre: "Bloque 1 · Inducción y fundamentos completo", hecho: bloques[0].modulosCompletados === bloques[0].modulos.length },
    { id: "teoricas", nombre: "12 horas teóricas", hecho: T >= 12, valor: r1(T) + "/12 h" },
    { id: "practicas", nombre: "12 horas prácticas registradas", hecho: P >= 12, valor: r1(P) + "/12 h" },
    { id: "cuestionarios", nombre: "Cuestionarios C1, C2 y C3 en 7/10 o más", hecho: qOk === quizzes.length, valor: qOk + "/" + quizzes.length },
    { id: "validacion", nombre: "Validación del tutor (24 horas validadas)", hecho: hv.total >= 24, valor: hv.total + "/24 h" },
    { id: "diploma", nombre: "Diploma emitido", hecho: !!dip, valor: dip ? dip.folio : "" },
  ];
  return {
    global: { pct: r1((T + P) / 24 * 100), teoricas: r1(T), practicas: r1(P), teoricasValidadas: r1(Tv), practicasValidadas: r1(Pv), practicasDeclaradas: r1(Pdecl), metaTeoricas: 12, metaPracticas: 12 },
    bloques, quizzes, pasos, pctFinalizacion: r1(pasos.filter((p) => p.hecho).length / pasos.length * 100),
    registros: regs.map((r) => ({ id: r.id, modulo: r.modulo, item: r.item_id, fecha: r.fecha, actividad: r.actividad, emprendedor: r.emprendedor, horas: r.horas, evidencia: r.evidencia,
      validado: !!r.validado, horasValidadas: r.horas_validadas, validadoPor: r.validado_por, validadoFecha: r.validado_fecha, comentario: r.comentario_tutor })),
    modulosPracticos: modulosPracticos(),
  };
}
