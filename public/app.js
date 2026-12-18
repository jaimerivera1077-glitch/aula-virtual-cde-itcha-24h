const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const S = { sesion: null, ruta: null, vista: "ruta", item: null, tab: "seguimiento", sel: null, seg: null, tablero: null, config: null, diplomaAbierto: false, ultimoAlta: null };
let reloj = null;

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function fFecha(iso) {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return String(iso);
  return d + " de " + MESES[m - 1] + " de " + y;
}
function toast(msg) {
  const d = document.createElement("div");
  d.className = "toast";
  d.textContent = msg;
  document.getElementById("toasts").appendChild(d);
  setTimeout(() => d.remove(), 4500);
}
async function api(path, opts = {}) {
  const headers = {};
  let body;
  if (opts.body instanceof FormData) body = opts.body;
  else if (opts.body != null) { headers["content-type"] = "application/json"; body = JSON.stringify(opts.body); }
  const res = await fetch(path, { method: opts.method || "GET", headers, body, credentials: "same-origin" });
  const tipo = res.headers.get("content-type") || "";
  const data = tipo.includes("application/json") ? await res.json() : await res.text();
  if (res.status === 401 && !opts.login) {
    S.sesion = null;
    clearInterval(reloj);
    pintarLogin();
  }
  if (!res.ok) {
    const err = new Error((data && data.error) || "No se pudo completar la acción.");
    err.status = res.status;
    throw err;
  }
  return data;
}
function marco(cuerpo) {
  const quien = S.sesion.rol === "tutor" ? "Tutor · " + S.sesion.nombre : S.sesion.nombre;
  document.getElementById("app").innerHTML =
    '<header class="top"><img src="/assets/itcha.png" alt="ITCHA"><div><div class="t1">Aula virtual · Capacitación virtual de 24 horas</div>' +
    '<div class="t2">Instituto Tecnológico de Chalatenango · CDE-ITCHA · Iniciativa DINAMICA</div></div><div class="sp"></div>' +
    '<span class="t2">' + esc(quien) + '</span><button id="salir" type="button">Salir</button></header><main>' + cuerpo + "</main>" +
    '<footer class="pie"><img src="/assets/franja.png" alt="Iniciativa DINAMICA"><div>Aula virtual CDE-ITCHA · Instituto Tecnológico de Chalatenango · Iniciativa DINAMICA<br>Los datos se guardan en el servidor del curso.</div></footer>';
  document.getElementById("salir").onclick = salir;
}
async function salir() {
  clearInterval(reloj);
  try { await api("/api/auth/salir", { method: "POST", body: {} }); } catch (e) { /* sesión ya cerrada */ }
  S.sesion = null;
  pintarLogin();
}

function pintarLogin() {
  const cod = new URLSearchParams(location.search).get("codigo") || "";
  document.getElementById("app").innerHTML =
    '<header class="top"><img src="/assets/itcha.png" alt="ITCHA"><div><div class="t1">Aula virtual · Capacitación virtual de 24 horas</div>' +
    '<div class="t2">Instituto Tecnológico de Chalatenango · CDE-ITCHA · Iniciativa DINAMICA</div></div></header>' +
    '<main><div class="card login"><h2>Atención emprendedora por etapas</h2>' +
    '<p class="muted">Capacitación virtual de 24 horas · Creación, Formalización y Consolidación</p>' +
    '<h3>Soy participante</h3>' +
    '<p class="muted">Puede registrarse con cualquier correo. No hay lista de correos ni restricción de dominio. Jaime Rivera valida los OK y las horas.</p>' +
    '<label class="l" for="rg-nombre">Nombre completo</label><input id="rg-nombre" autocomplete="name" placeholder="Su nombre">' +
    '<label class="l" for="rg-correo">Correo electrónico</label><input id="rg-correo" type="text" inputmode="email" autocomplete="username" placeholder="cualquier correo">' +
    '<label class="l" for="rg-cargo">Cargo</label><select id="rg-cargo"><option>CDE</option><option>Docente</option></select>' +
    '<div class="ops"><button class="btn" id="btn-registro" type="button">Registrarme y entrar</button></div>' +
    '<label class="l" for="lg-correo">Ya tengo código</label><input id="lg-correo" type="text" inputmode="email" autocomplete="username" placeholder="el mismo correo">' +
    '<label class="l" for="lg-codigo">Código de acceso</label><input id="lg-codigo" autocomplete="off" value="' + esc(cod) + '" placeholder="IT-XXXXXX">' +
    '<div class="ops"><button class="btn sec" id="btn-participante" type="button">Ingresar</button></div>' +
    '<div id="alta-resultado"></div>' +
    '<h3>Tutor: Jaime Rivera</h3>' +
    '<label class="l" for="lg-clave">Clave de tutor</label><input id="lg-clave" type="password" autocomplete="current-password">' +
    '<div class="ops"><button class="btn sec" id="btn-tutor" type="button">Ingresar como tutor</button></div>' +
    '<p class="muted">Solo Jaime Rivera valida el avance. Nada del aula se muestra sin un registro de participante o sin la clave del tutor.</p></div></main>' +
    '<footer class="pie"><img src="/assets/franja.png" alt=""><div>Instituto Tecnológico de Chalatenango · Iniciativa DINAMICA</div></footer>';
  document.getElementById("btn-registro").onclick = registrarme;
  document.getElementById("btn-participante").onclick = ingresarParticipante;
  document.getElementById("btn-tutor").onclick = ingresarTutor;
  document.getElementById("lg-codigo").addEventListener("keydown", (e) => { if (e.key === "Enter") ingresarParticipante(); });
  document.getElementById("lg-clave").addEventListener("keydown", (e) => { if (e.key === "Enter") ingresarTutor(); });
}
async function registrarme() {
  const nombre = document.getElementById("rg-nombre").value.trim();
  const correo = document.getElementById("rg-correo").value.trim();
  const cargo = document.getElementById("rg-cargo").value;
  if (!nombre || !correo) return toast("Escriba su nombre y cualquier correo.");
  const res = await fetch("/api/auth/registro", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ nombre, correo, cargo }) });
  const data = await res.json();
  if (!res.ok) return toast(data.error || "No se pudo registrar.");
  history.replaceState({}, "", location.pathname);
  S.sesion = data;
  S.codigoNuevo = data.codigo;
  await cargarParticipante();
}
async function ingresarParticipante() {
  const correo = document.getElementById("lg-correo").value.trim();
  const codigo = document.getElementById("lg-codigo").value.trim();
  if (!correo || !codigo) return toast("Escriba su correo y su código de acceso.");
  const res = await fetch("/api/auth/participante", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ correo, codigo }) });
  const data = await res.json();
  if (!res.ok) return toast(data.error || "No se pudo ingresar.");
  history.replaceState({}, "", location.pathname);
  S.sesion = data;
  await cargarParticipante();
}
async function ingresarTutor() {
  const clave = document.getElementById("lg-clave").value;
  if (!clave) return toast("Escriba la clave de tutor.");
  const res = await fetch("/api/auth/tutor", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ clave }) });
  const data = await res.json();
  if (!res.ok) return toast(data.error || "No se pudo ingresar.");
  S.sesion = data;
  S.tab = "seguimiento";
  await cargarTutor();
}

function barras(vista) {
  let h = '<div class="prog">';
  vista.horas.etapas.forEach((e) => {
    h += '<div class="p"><div class="muted">Bloque ' + esc(Number(e.id.slice(1)) + 1) + " · " + esc(e.nombre) + "</div><b>" + e.horas + '/8 h</b><div class="barra"><div style="width:' + (e.horas / 8 * 100) + "%;background:" + esc(e.color) + '"></div></div><div class="muted">Registradas ' + (e.registradas || 0) + " · validadas " + e.horas + "</div></div>";
  });
  h += '<div class="p"><div class="muted">Horas validadas (diploma)</div><b>' + vista.horas.total + '/24 h</b><div class="barra"><div style="width:' + (vista.horas.total / 24 * 100) + '%"></div></div><div class="muted">Registradas ' + (vista.horas.registradas || 0) + " · OK del tutor " + (vista.horas.oksTutor || 0) + "/3 · Cuestionarios " + vista.quizzes.aprobados + "/3</div></div></div>";
  return h;
}
function manualHtml(bloque) {
  if (!bloque.manual || bloque.manual.estado !== "enlace") return '<p><a class="btn sec" id="manual-' + esc(bloque.id) + '" href="/guias/bloque-' + (Number(bloque.id.slice(1)) + 1) + '.html" target="_blank" rel="noopener">Abrir la guía didáctica del bloque</a></p>';
  return '<p><a class="btn sec" id="manual-' + esc(bloque.id) + '" href="' + esc(bloque.manual.src) + '" target="_blank" rel="noopener">Abrir el manual del bloque</a></p>';
}
function bloqueHtml(b) {
  if (!b.abierto) return '<div class="card bloque bloq" id="bloque-' + esc(b.id) + '"><h3>Bloque ' + esc(Number(b.id.slice(1)) + 1) + " · " + esc(b.nombre) + '</h3><p class="muted">Se abre cuando marca OK en el bloque anterior. Avanza a su propio ritmo.</p></div>';
  let h = '<div class="card bloque" id="bloque-' + esc(b.id) + '"><h3>Bloque ' + esc(Number(b.id.slice(1)) + 1) + " · " + esc(b.nombre) + "</h3><p>" + esc(b.objetivo) + "</p>";
  h += "<h3>1. Video del bloque</h3>" + videoHtml(b.video, "reproductor-" + b.id, "/videos/guion_" + b.videoId + ".html");
  if (!b.videoVisto) h += '<p><button class="btn" type="button" id="video-' + esc(b.id) + '">Ya vi el video</button></p>';
  else h += '<p><span class="est ok">Video visto</span></p>';
  h += "<h3>2. Manual del bloque</h3>" + manualHtml(b);
  h += "<h3>3. OK del bloque</h3>";
  if (b.okTutor) h += '<p><span class="est ok">OK validado por el tutor' + (b.okTutorFecha ? " · " + esc(fFecha(b.okTutorFecha)) : "") + "</span></p>";
  else if (b.okParticipante) h += '<p><span class="est pend">OK enviado' + (b.okFecha ? " el " + esc(fFecha(b.okFecha)) : "") + ". El tutor lo valida.</span></p>";
  else h += '<p><button class="btn" type="button" id="ok-' + esc(b.id) + '">OK, completé este bloque</button></p>';
  const bav = S.ruta && S.ruta.avance ? S.ruta.avance.bloques.find((x) => x.etapa === b.id) : null;
  h += "<h3>4. Horas prácticas del bloque</h3>";
  if (bav) h += '<p>Horas prácticas acumuladas: <b id="hp-bloque-' + esc(b.id) + '">' + bav.practicasAcum + "/" + bav.horasPracticas + " h</b> · teóricas: <b>" + bav.teoricasAcum + "/" + bav.horasTeoricas + ' h</b></p>';
  h += '<p><button class="btn" type="button" id="ir-horas-' + esc(b.id) + '">Registrar horas prácticas</button> <span class="muted">Fecha, actividad, emprendedor atendido, horas y evidencia. Cuentan desde que se registran.</span></p>';
  if (b.comentario) h += '<div class="nota">' + esc(b.comentario) + "</div>";
  h += "</div>";
  return h;
}
function videoHtml(video, idReproductor, guion) {
  const vid = idReproductor || "reproductor";
  if (!video || video.estado === "vacio" || video.estado === "invalido") {
    return '<div class="video"><div><div class="prep">Video en preparación</div><p class="muted">El guion está listo para grabar. El tutor publicará el enlace cuando el video esté disponible.</p>' + (guion ? '<p><a class="btn oro" href="' + esc(guion) + '" target="_blank" rel="noopener">Ver el guion del video</a></p>' : "") + "</div></div>";
  }
  if (video.estado === "embed" && video.tipo === "mp4") return '<div class="video"><video id="' + esc(vid) + '" controls playsinline src="' + esc(video.src) + '"></video></div>';
  if (video.estado === "embed") return '<div class="video"><iframe src="' + esc(video.src) + '" title="Video del curso" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div>';
  return '<div class="video"><div><div class="prep">Enlace del video</div><p><a href="' + esc(video.src) + '" target="_blank" rel="noopener">Abrir el video</a></p></div></div>';
}
function estadoHtml(it) {
  if (it.estado === "acreditado") return '<span class="est ok">Acreditado' + (it.horas ? " · " + it.horas + " h" : "") + (it.fechaTexto ? " · " + esc(it.fechaTexto) : "") + "</span>";
  if (it.estado === "revision") return '<span class="est pend">En revisión del tutor</span>';
  return '<span class="est no">Por iniciar</span>';
}

async function cargarParticipante() {
  S.ruta = await api("/api/mi-ruta");
  S.vista = "ruta";
  pintarRuta();
  clearInterval(reloj);
  reloj = setInterval(tickParticipante, 4000);
  if (S.ruta.diploma && !S.ruta.diploma.visto_participante) abrirDiploma(S.ruta.diploma.folio, true);
}
function pintarRuta() {
  const v = S.ruta;
  let diploma = "";
  if (v.diploma) diploma = '<div class="nota"><b>Diploma emitido.</b> Folio ' + esc(v.diploma.folio) + " · " + esc(fFecha(v.diploma.fecha_emision)) + ' <button class="btn oro" id="ver-dip" type="button">Ver diploma</button></div>';
  const actual = (v.bloques || []).find((b) => b.abierto && !b.okParticipante) || (v.bloques || []).find((b) => b.abierto);
  const avisoCodigo = S.codigoNuevo ? '<div class="nota" id="alta-resultado">Su acceso quedó creado. Guarde este código para entrar desde otro dispositivo: <b id="alta-codigo">' + esc(S.codigoNuevo) + "</b></div>" : "";
  let cuerpo = navAlumno() + avanceHtml(v.avance) + '<div class="card"><h2>Mi ruta de 24 horas</h2>' + avisoCodigo + '<h3>Horas validadas por el tutor (cómputo del diploma)</h3>' + barras(v) + diploma +
    '<p class="muted">El curso tiene 4 bloques: 1. Inducción y fundamentos, 2. Creación, 3. Formalización y 4. Consolidación y cierre. En cada bloque: vea el video, abra la guía, complete las actividades, pulse OK y registre sus horas prácticas. El tutor valida el OK y las horas. El diploma sale con 24 horas validadas y los tres cuestionarios en 7/10 o más.</p>' +
    (actual ? '<p><button class="btn oro" id="btn-continuar" type="button">Continuar: bloque ' + esc(actual.nombre) + "</button></p>" : "") + "</div>";
  const induccion = v.items.filter((i) => !i.etapa);
  const etapas = {};
  v.items.forEach((i) => { if (i.etapa) (etapas[i.etapa] = etapas[i.etapa] || []).push(i); });
  cuerpo += '<div class="ruta">';
  induccion.forEach((it) => { cuerpo += filaRuta(it, "#1F3864"); });
  (v.bloques || []).forEach((b) => {
    cuerpo += bloqueHtml(b);
    cuerpo += '<div class="etapa" style="border-color:' + esc(b.color) + '"><h3>Actividades del bloque · ' + esc(b.nombre) + "</h3>";
    (etapas[b.id] || []).forEach((it) => { cuerpo += filaRuta(it, b.color); });
    cuerpo += "</div>";
  });
  cuerpo += "</div>";
  marco(cuerpo);
  engancharNav();
  if (document.getElementById("btn-continuar") && actual) {
    document.getElementById("btn-continuar").onclick = () => document.getElementById("bloque-" + actual.id).scrollIntoView({ behavior: "smooth", block: "start" });
  }
  (v.bloques || []).forEach((b) => {
    const ver = document.getElementById("video-" + b.id);
    if (ver) ver.onclick = () => accionBloque(b.id, "video");
    const ok = document.getElementById("ok-" + b.id);
    if (ok) ok.onclick = () => accionBloque(b.id, "ok");
    const horas = document.getElementById("ir-horas-" + b.id);
    if (horas) horas.onclick = () => { S.vista = "horas"; pintarHoras(); };
  });
  if (document.getElementById("ver-dip")) document.getElementById("ver-dip").onclick = () => abrirDiploma(v.diploma.folio, false);
  document.querySelectorAll("[data-item]").forEach((b) => {
    b.onclick = () => {
      const it = v.items.find((x) => x.id === b.dataset.item);
      if (!it.desbloqueado) return toast("Este ítem se abre cuando el anterior está acreditado o enviado.");
      S.item = it.id;
      S.vista = "item";
      pintarItem();
    };
  });
}
async function accionBloque(id, accion) {
  try {
    if (accion === "horas") {
      const n = document.getElementById("horas-" + id).value;
      S.ruta = (await api("/api/bloques/" + id + "/horas", { method: "POST", body: { horas: Number(n) } })).vista;
      toast("Horas registradas. El tutor valida cuántas cuentan.");
    } else {
      S.ruta = (await api("/api/bloques/" + id + "/" + accion, { method: "POST", body: {} })).vista;
      toast(accion === "ok" ? "OK enviado. El tutor lo valida en su panel." : "Video marcado como visto.");
    }
    pintarRuta();
  } catch (e) { toast(e.message); }
}
function filaRuta(it, color) {
  return '<button type="button" class="item' + (it.desbloqueado ? "" : " bloq") + '" id="ruta-' + esc(it.id) + '" data-item="' + esc(it.id) + '">' +
    '<span class="cod" style="background:' + esc(color) + '">' + esc(it.id) + '</span><span class="tit"><b>' + esc(it.titulo) + "</b><br><span class=\"muted\">" + esc(it.tipoNombre) + (it.horas ? " · " + it.horas + " h" : " · no suma horas") + "</span></span>" + estadoHtml(it) + "</button>";
}
async function pintarItem() {
  S.ruta = await api("/api/mi-ruta");
  const it = S.ruta.items.find((x) => x.id === S.item);
  if (!it) return pintarRuta();
  let h = '<p><button class="btn sec" id="volver" type="button">← Volver a mi ruta</button></p><div class="card">';
  h += '<div class="muted">' + esc(it.etapaNombre) + " · " + esc(it.tipoNombre) + (it.horas ? " · " + it.horas + " h" : "") + "</div>";
  h += "<h2>" + esc(it.id) + " · " + esc(it.titulo) + "</h2>" + estadoHtml(it);
  if (it.comentario) h += '<div class="nota"><b>Comentario del tutor:</b> ' + esc(it.comentario) + "</div>";
  if (it.evidencia) h += '<p class="muted"><b>Nota de evidencia:</b> ' + esc(it.evidencia) + "</p>";
  if (it.tipo === "video") h += "<p></p>" + videoHtml(it.video, null, "/videos/guion_" + it.id + ".html");
  const modIt = moduloDeItem(it.id);
  if (modIt) h += '<p><a class="btn sec" id="guia-item" href="' + esc(modIt.guia) + '" target="_blank" rel="noopener">Guía didáctica del módulo ' + esc(modIt.num) + "</a></p>";
  h += "<h3>Qué hacer</h3><p>" + esc(it.detalle) + "</p><p><b>Qué entregar:</b> " + esc(it.producto) + '</p><p class="muted"><b>Cómo se acredita:</b> ' + esc(it.verifica) + "</p>";
  if (it.herramientas.length) {
    h += "<p><b>Herramientas de la caja:</b> " + it.herramientas.map((t) => '<a href="/herramientas/' + esc(t.id) + '.html" target="_blank" rel="noopener">' + esc(t.id + " " + t.nombre) + "</a>").join(" · ") + "</p>";
  }
  if (it.tipo === "video") {
    if (!it.ok && !it.solicitud) h += '<p><button class="btn" id="btn-solicitud" type="button">Ya vi el video y completé la guía de estudio</button></p>';
    else if (it.solicitud && !it.ok) h += '<p class="muted">Solicitud enviada' + (it.solicitudFecha ? " el " + esc(fFecha(it.solicitudFecha)) : "") + ". El tutor acredita la hora.</p>";
  } else if (!it.ok) {
    h += "<h3>" + (it.tipo === "actividad" ? "Mi entrega" : "Mi evidencia") + "</h3>";
    h += '<label class="l" for="archivo">Archivo (PDF, Office, imagen o ZIP, hasta 20 MB)</label><input id="archivo" type="file">';
    h += '<label class="l" for="enlace">O enlace http(s)</label><input id="enlace" style="width:100%" placeholder="https://">';
    h += '<div class="acciones"><button class="btn" id="btn-enviar" type="button">Enviar evidencia</button></div>';
  }
  if (it.archivos.length || it.entrega) {
    h += "<h3>Enviado</h3><ul>";
    it.archivos.forEach((a) => { h += '<li><a href="/api/archivos/' + esc(a.id) + '">' + esc(a.nombre) + "</a></li>"; });
    if (it.entrega && !it.entrega.startsWith("/api/")) h += '<li><a href="' + esc(it.entrega) + '" target="_blank" rel="noopener">' + esc(it.entrega) + "</a></li>";
    h += "</ul>";
  }
  if (it.quiz) h += '<div id="zona-quiz"><p class="muted">Cargando cuestionario…</p></div>';
  if (S.ruta.rubrica && it.tipo === "actividad") {
    h += '<div class="nota"><b>Rúbrica.</b> ' + S.ruta.rubrica.criterios.map((c) => esc(c.nombre)).join(", ") + ". Mínimo orientativo: " + S.ruta.rubrica.minimo + " de " + (S.ruta.rubrica.niveles.length * S.ruta.rubrica.criterios.length) + ".</div>";
  }
  h += "</div>";
  marco(h);
  document.getElementById("volver").onclick = () => { S.vista = "ruta"; pintarRuta(); };
  const sol = document.getElementById("btn-solicitud");
  if (sol) sol.onclick = enviarSolicitud;
  const env = document.getElementById("btn-enviar");
  if (env) env.onclick = enviarEvidencia;
  if (it.quiz) cargarQuiz(it);
}
async function enviarSolicitud() {
  try {
    const r = await api("/api/solicitud/" + S.item, { method: "POST", body: {} });
    S.ruta = r.vista;
    toast("Solicitud enviada. El tutor acredita este video.");
    pintarItem();
  } catch (e) { toast(e.message); }
}
async function enviarEvidencia() {
  const fd = new FormData();
  const file = document.getElementById("archivo").files[0];
  const enlace = document.getElementById("enlace").value.trim();
  if (file) fd.append("archivo", file);
  if (enlace) fd.append("enlace", enlace);
  if (!file && !enlace) return toast("Suba un archivo o pegue un enlace.");
  try {
    const r = await api("/api/entrega/" + S.item, { method: "POST", body: fd });
    S.ruta = r.vista;
    toast("Evidencia enviada. Queda en revisión del tutor.");
    pintarItem();
  } catch (e) { toast(e.message); }
}
async function cargarQuiz(it) {
  const zona = document.getElementById("zona-quiz");
  if (!zona) return;
  try {
    const q = await api("/api/quiz/" + it.id);
    let h = "<h3>" + esc(q.titulo) + "</h3><p class=\"muted\">Nota mínima " + q.notaMinima + "/10 · intentos usados " + q.intentos.length + " de " + q.intentosMax;
    if (q.intentos.length) h += " · " + q.intentos.map((i) => i.nota + "/10").join(", ");
    if (q.notaOficial != null) h += " · nota oficial del tutor: " + q.notaOficial + "/10";
    h += ". La hora la acredita el tutor; el servidor califica el cuestionario.</p>";
    if (q.restantes > 0) {
      h += '<form id="quiz-form">';
      q.preguntas.forEach((p, i) => {
        h += '<div class="q"><b>' + (i + 1) + ". " + esc(p.pregunta) + "</b>";
        p.opciones.forEach((op, j) => {
          h += '<label><input type="radio" name="p' + i + '" value="' + j + '"> ' + esc(op) + "</label>";
        });
        h += "</div>";
      });
      h += '<button class="btn" id="quiz-enviar" type="submit">Enviar intento (' + q.restantes + " restante" + (q.restantes === 1 ? "" : "s") + ")</button></form>";
    } else h += '<p class="nota">Ya usó los dos intentos.</p>';
    h += '<div id="quiz-resultado"></div>';
    zona.innerHTML = h;
    const form = document.getElementById("quiz-form");
    if (form) form.onsubmit = (ev) => { ev.preventDefault(); enviarQuiz(q); };
  } catch (e) { zona.innerHTML = '<p class="nota">' + esc(e.message) + "</p>"; }
}
async function enviarQuiz(q) {
  const respuestas = [];
  for (let i = 0; i < q.preguntas.length; i++) {
    const sel = document.querySelector('input[name="p' + i + '"]:checked');
    if (!sel) return toast("Seleccione una respuesta en cada pregunta.");
    respuestas.push(Number(sel.value));
  }
  try {
    const r = await api("/api/quiz/" + S.item, { method: "POST", body: { respuestas } });
    const det = r.porPregunta.map((ok, i) => (i + 1) + (ok ? " correcta" : " incorrecta")).join(" · ");
    document.getElementById("quiz-resultado").innerHTML = '<div class="nota" id="quiz-nota"><b>' + r.nota + "/" + r.total + "</b> · mínimo " + r.notaMinima + "/10 · intentos restantes: " + r.restantes + "<br>" + esc(det) + "</div>";
    toast(r.nota >= r.notaMinima ? "Intento aprobado por el servidor. El tutor registra la nota oficial." : "Intento registrado. Puede usar el intento restante si le queda.");
    if (r.restantes > 0) cargarQuiz(S.ruta.items.find((x) => x.id === S.item));
    else document.getElementById("quiz-form")?.remove();
  } catch (e) { toast(e.message); }
}
function firmaRuta(v) {
  if (!v) return "";
  return JSON.stringify({
    horas: v.horas.total,
    avance: v.avance ? v.avance.global.pct + "/" + v.avance.pctFinalizacion + "/" + v.avance.registros.length : "",
    quizzes: v.quizzes.aprobados,
    diploma: v.diploma && v.diploma.folio,
    items: v.items.map((i) => i.id + i.estado + (i.desbloqueado ? "1" : "0") + (i.nota ?? "")),
  });
}
async function tickParticipante() {
  if (!S.sesion || S.sesion.rol !== "participante") return;
  try {
    const ruta = await api("/api/mi-ruta");
    const cambio = firmaRuta(S.ruta) !== firmaRuta(ruta);
    const diplomaNuevo = ruta.diploma && !ruta.diploma.visto_participante && !S.diplomaAbierto;
    S.ruta = ruta;
    if (cambio && S.vista === "ruta") pintarRuta();
    if (diplomaNuevo) abrirDiploma(ruta.diploma.folio, true);
  } catch (e) { /* el siguiente ciclo reintenta */ }
}

function tabsHtml() {
  const tabs = [["seguimiento", "Seguimiento"], ["participantes", "Participantes"], ["tablero", "Tablero"], ["firmas", "Firmas"], ["datos", "Datos"], ["config", "Configuración"]];
  return '<div class="tabs">' + tabs.map(([id, n]) => '<button type="button" id="tab-' + id + '" class="' + (S.tab === id ? "on" : "") + '" data-tab="' + id + '">' + n + "</button>").join("") + "</div><div id=\"tabc\"></div>";
}
function engancharTabs() {
  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.onclick = async () => { S.tab = b.dataset.tab; await pintarTutor(); };
  });
}
async function cargarTutor() {
  clearInterval(reloj);
  await pintarTutor();
}
async function pintarTutor() {
  marco(tabsHtml());
  engancharTabs();
  if (S.tab === "seguimiento") return tabSeguimiento();
  if (S.tab === "participantes") return tabParticipantes();
  if (S.tab === "tablero") return tabTablero();
  if (S.tab === "firmas") return tabFirmas();
  if (S.tab === "datos") return tabDatos();
  return tabConfig();
}
async function tabSeguimiento() {
  const lista = await api("/api/tutor/participantes");
  const box = document.getElementById("tabc");
  if (!lista.participantes.length) { box.innerHTML = '<div class="card">Registre participantes en la pestaña Participantes.</div>'; return; }
  if (!S.sel || !lista.participantes.some((p) => p.id === S.sel)) S.sel = lista.participantes[0].id;
  S.seg = await api("/api/tutor/seguimiento/" + S.sel);
  const v = S.seg;
  let h = '<div class="card"><h2>Seguimiento por participante</h2><label class="l" for="selp">Participante</label><select id="selp">' +
    lista.participantes.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === S.sel ? " selected" : "") + ">" + esc(p.id + " · " + p.nombre + " (" + p.cargo + ")" + (p.demo ? " · Demo" : "")) + "</option>").join("") +
    "</select><p></p>" + barras(v) + "</div>" + avanceHtml(v.avance, "Indicador de avance del participante") + '<div class="card"><h2>Horas prácticas declaradas</h2><p class="muted">El participante las registra y ya cuentan en su avance. Valide cada registro; el cómputo del diploma sigue usando las horas validadas por bloque.</p>' + tablaRegistros(v.avance ? v.avance.registros : [], true) + '</div><div class="card">';
  if (v.diploma) h += '<div class="nota"><b>Diploma emitido</b> · Folio ' + esc(v.diploma.folio) + " · " + esc(fFecha(v.diploma.fecha_emision)) + ' <button class="btn oro" id="tv-dip" type="button">Ver diploma</button> <button class="btn peligro" id="tv-anu" type="button">Anular</button></div>';
  else h += '<p class="muted">El diploma se emite solo cuando hay 24 horas validadas y los tres cuestionarios tienen nota oficial de al menos 7/10.</p>';
  h += '<h3>Bloques: OK y horas</h3><div class="tabla-wrap"><table class="t"><tr><th>Bloque</th><th>OK del participante</th><th>Validar OK</th><th>Horas registradas</th><th>Horas validadas</th><th></th></tr>';
  (v.bloques || []).forEach((b) => {
    h += "<tr><td><b>" + esc(b.nombre) + "</b></td><td>" + (b.okParticipante ? '<span class="est ok">Completado' + (b.okFecha ? " · " + esc(fFecha(b.okFecha)) : "") + "</span>" : '<span class="est no">Sin OK</span>') + "</td>";
    h += '<td><label><input type="checkbox" id="tok-' + esc(b.id) + '"' + (b.okTutor ? " checked" : "") + "> Validado</label></td>";
    h += "<td><b>" + b.horasRegistradas + "</b>/8</td>";
    h += '<td><input id="thor-' + esc(b.id) + '" type="number" min="0" max="8" step="1" value="' + b.horasValidadas + '" style="width:80px"></td>';
    h += '<td><button class="btn" type="button" id="tguardar-' + esc(b.id) + '">Guardar bloque</button></td></tr>';
  });
  h += "</table></div></div>";
  const grupos = [{ id: "IND", nombre: "Inducción", color: "#1F3864", items: v.items.filter((i) => !i.etapa) }];
  v.horas.etapas.forEach((e) => grupos.push({ ...e, items: v.items.filter((i) => i.etapa === e.id) }));
  grupos.forEach((g) => {
    h += '<h3 style="border-left:6px solid ' + esc(g.color) + ';padding-left:8px">' + esc(g.nombre) + (g.max ? " (" + g.horas + "/8 h)" : "") + '</h3><div class="tabla-wrap"><table class="t"><tr><th>Ítem</th><th>h</th><th>Acreditar</th><th>Fecha</th><th>Evidencia del tutor</th><th>Comentario</th><th>Cuestionario</th><th>Enviado</th><th></th></tr>';
    g.items.forEach((it) => {
      const etiqueta = it.id === "V0" ? "Vista" : it.tipo === "video" ? "Visto" : it.tipo === "actividad" ? "Aprobada" : (it.check || "Verificado");
      h += "<tr id=\"row-" + esc(it.id) + "\"><td><b>" + esc(it.id) + "</b><br>" + esc(it.titulo) + "</td><td>" + it.horas + '</td><td><label><input type="checkbox" id="ok-' + esc(it.id) + '"' + (it.ok ? " checked" : "") + "> " + esc(etiqueta) + "</label></td>";
      h += '<td><input id="fecha-' + esc(it.id) + '" type="date" value="' + esc(it.fecha || "") + '"></td>';
      h += '<td><input id="ev-' + esc(it.id) + '" value="' + esc(it.evidencia || "") + '" placeholder="Nota de evidencia"></td>';
      h += '<td><input id="com-' + esc(it.id) + '" value="' + esc(it.comentario || "") + '" placeholder="Al participante"></td><td>';
      if (it.quiz) {
        const intentos = it.intentos.map((i) => i.nota + "/10").join(", ") || "sin intentos";
        h += '<div class="muted">' + esc(intentos) + '</div><input id="nota-' + esc(it.id) + '" type="number" min="0" max="10" step="1" value="' + (it.nota == null ? "" : it.nota) + '" style="width:70px"> <button type="button" class="btn sec" id="mejor-' + esc(it.id) + '">Usar mejor intento</button>';
      } else h += '<span class="muted">—</span>';
      h += "</td><td>";
      if (it.solicitud) h += '<div>Solicita acreditación' + (it.solicitudFecha ? " (" + esc(fFecha(it.solicitudFecha)) + ")" : "") + "</div>";
      it.archivos.forEach((a) => { h += '<div><a href="/api/archivos/' + esc(a.id) + '">' + esc(a.nombre) + "</a></div>"; });
      if (it.entrega && !String(it.entrega).startsWith("/api/")) h += '<div><a href="' + esc(it.entrega) + '" target="_blank" rel="noopener">Enlace</a></div>';
      if (!it.solicitud && !it.archivos.length && !it.entrega) h += '<span class="muted">Nada aún</span>';
      h += '</td><td><button class="btn" type="button" id="guardar-' + esc(it.id) + '">Guardar</button></td></tr>';
    });
    h += "</table></div>";
  });
  box.innerHTML = h;
  document.getElementById("selp").onchange = (e) => { S.sel = e.target.value; tabSeguimiento(); };
  document.querySelectorAll("[data-validar]").forEach((b) => { b.onclick = () => validarRegistro(b.dataset.validar); });
  (v.bloques || []).forEach((b) => {
    const btn = document.getElementById("tguardar-" + b.id);
    if (btn) btn.onclick = () => guardarBloque(b.id);
  });
  v.items.forEach((it) => {
    document.getElementById("guardar-" + it.id).onclick = () => guardarFila(it.id, false);
    const mejor = document.getElementById("mejor-" + it.id);
    if (mejor) mejor.onclick = () => guardarFila(it.id, true);
  });
  if (document.getElementById("tv-dip")) document.getElementById("tv-dip").onclick = () => abrirDiploma(v.diploma.folio, false);
  if (document.getElementById("tv-anu")) document.getElementById("tv-anu").onclick = anularDiploma;
}
async function guardarBloque(id) {
  try {
    const r = await api("/api/tutor/bloques/" + S.sel + "/" + id, {
      method: "POST",
      body: {
        okTutor: document.getElementById("tok-" + id).checked,
        horasValidadas: Number(document.getElementById("thor-" + id).value),
      },
    });
    if (r.diplomaNuevo) {
      toast("Diploma emitido automáticamente · " + r.diplomaNuevo.folio);
      abrirDiploma(r.diplomaNuevo.folio, false);
    } else toast("Bloque guardado.");
    await tabSeguimiento();
  } catch (e) { toast(e.message); }
}
async function guardarFila(id, usarMejor) {
  const body = {
    ok: document.getElementById("ok-" + id).checked,
    fecha: document.getElementById("fecha-" + id).value,
    evidencia: document.getElementById("ev-" + id).value,
    comentario: document.getElementById("com-" + id).value,
  };
  const nota = document.getElementById("nota-" + id);
  if (usarMejor) body.usarMejorIntento = true;
  else if (nota) body.nota = nota.value === "" ? null : Number(nota.value);
  try {
    const r = await api("/api/tutor/progreso/" + S.sel + "/" + id, { method: "POST", body });
    if (r.diplomaNuevo) {
      toast("Diploma emitido automáticamente · " + r.diplomaNuevo.folio);
      abrirDiploma(r.diplomaNuevo.folio, false);
    } else toast("Registro guardado.");
    await tabSeguimiento();
  } catch (e) { toast(e.message); }
}
async function anularDiploma() {
  const motivo = prompt("Motivo de la anulación");
  if (!motivo) return;
  try {
    await api("/api/diplomas/" + S.seg.diploma.folio + "/anular", { method: "POST", body: { motivo } });
    toast("Diploma anulado. El folio queda en el registro.");
    await tabSeguimiento();
  } catch (e) { toast(e.message); }
}
async function tabParticipantes() {
  const lista = await api("/api/tutor/participantes");
  let alta = "";
  if (S.ultimoAlta) {
    alta = '<div class="nota" id="alta-resultado">Participante registrado. Código de acceso: <b id="alta-codigo">' + esc(S.ultimoAlta.participante.codigo) + '</b><br>Enlace: <span id="alta-enlace">' + esc(S.ultimoAlta.enlace) + "</span></div>";
  }
  let h = '<div class="card"><h2>Participantes</h2>' + alta + '<div class="grid2"><input id="np-nombre" placeholder="Nombre completo"><input id="np-correo" type="email" placeholder="Correo"></div><p><select id="np-cargo"><option>CDE</option><option>Docente</option></select> <button class="btn" id="np-add" type="button">Registrar participante</button></p>';
  h += '<div class="tabla-wrap"><table class="t"><tr><th>ID</th><th>Nombre</th><th>Cargo</th><th>Correo</th><th>Código</th><th>Enlace</th><th></th></tr>';
  const base = location.origin + location.pathname;
  lista.participantes.forEach((p) => {
    const link = base + "?codigo=" + encodeURIComponent(p.codigo);
    h += "<tr><td>" + esc(p.id) + "</td><td>" + esc(p.nombre) + (p.demo ? ' <span class="demo">Demo</span>' : "") + "</td><td>" + esc(p.cargo) + "</td><td>" + esc(p.correo) + '</td><td><b id="cod-' + esc(p.id) + '">' + esc(p.codigo) + '</b></td><td class="muted" style="word-break:break-all">' + esc(link) + '</td><td><button class="btn peligro" type="button" data-del="' + esc(p.id) + '">Quitar</button></td></tr>';
  });
  h += "</table></div><p class=\"muted\">Personal del CDE y docentes de ITCHA. Registrados: " + lista.participantes.length + ".</p></div>";
  document.getElementById("tabc").innerHTML = h;
  document.getElementById("np-add").onclick = async () => {
    try {
      S.ultimoAlta = await api("/api/tutor/participantes", { method: "POST", body: { nombre: document.getElementById("np-nombre").value, correo: document.getElementById("np-correo").value, cargo: document.getElementById("np-cargo").value } });
      toast("Participante registrado. Entregue el código y el enlace.");
      await tabParticipantes();
    } catch (e) { toast(e.message); }
  };
  document.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("¿Quitar a este participante y su avance?")) return;
      try { await api("/api/tutor/participantes/" + b.dataset.del, { method: "DELETE" }); await tabParticipantes(); }
      catch (e) { toast(e.message); }
    };
  });
}
async function tabTablero() {
  const t = await api("/api/tutor/tablero");
  S.tablero = t;
  let h = '<div class="card"><h2>Tablero general</h2><div class="prog"><div class="p"><div class="muted">Participantes registrados</div><b id="n-reg">' + t.registrados + '</b></div><div class="p"><div class="muted">Con 24/24 horas</div><b id="n-comp">' + t.completados + '</b></div><div class="p"><div class="muted">Diplomas emitidos</div><b id="n-dip">' + t.diplomas + '</b></div><div class="p"><div class="muted">Promedio de horas</div><b>' + t.promedio + '</b></div></div>';
  h += '<h3>Horas por participante y etapa</h3><div class="leyenda">' + t.etapas.map((e) => '<span><i style="background:' + esc(e.color) + '"></i>' + esc(e.nombre) + "</span>").join("") + "</div><div class=\"chart\">";
  t.filas.forEach((f) => {
    h += '<div class="fila"><span class="n">' + esc(f.nombre) + (f.demo ? " (Demo)" : "") + '</span><span class="b">' +
      t.etapas.map((e, i) => '<i style="width:' + ([f.e1, f.e2, f.e3][i] / 24 * 100) + "%;background:" + esc(e.color) + '"></i>').join("") +
      "</span><span>" + f.total + "/24</span></div>";
  });
  h += '</div><h3>Detalle</h3><div class="tabla-wrap"><table class="t"><tr><th>ID</th><th>Nombre</th><th>Cargo</th><th>Creación</th><th>Formalización</th><th>Consolidación</th><th>Total</th><th>Cuestionarios</th><th>Diploma</th></tr>';
  t.filas.forEach((f) => {
    h += "<tr><td>" + esc(f.id) + "</td><td>" + esc(f.nombre) + "</td><td>" + esc(f.cargo) + "</td><td>" + f.e1 + "/8</td><td>" + f.e2 + "/8</td><td>" + f.e3 + "/8</td><td><b>" + f.total + "/24</b></td><td>" + f.quizzes + "/3</td><td>" + (f.folio ? esc(f.folio) : "—") + "</td></tr>";
  });
  h += '</table></div><p><a class="btn" id="btn-csv" href="/api/tutor/csv">Exportar CSV</a></p></div>';
  document.getElementById("tabc").innerHTML = h;
}
async function tabFirmas() {
  const cfg = await api("/api/tutor/config");
  const firmantes = [
    ["director", "Ing. Ernesto Guillén", "Director General, ITCHA"],
    ["responsable", "Jaime Rivera", "Responsable, Iniciativa DINAMICA y Facilitador"],
  ];
  let h = '<div class="card"><h2>Firmas del diploma</h2><p class="muted">Suba un PNG de cada firma (fondo transparente). Si existe, se imprime sobre la línea del nombre. Si no, el diploma muestra solo el nombre y el cargo.</p>';
  firmantes.forEach(([id, nombre, cargo]) => {
    h += '<div class="card"><b>' + esc(nombre) + '</b><div class="muted">' + esc(cargo) + '</div>';
    if (cfg.firmas[id]) h += '<img class="firma-prev" alt="Firma actual" src="/api/firmas/' + id + "?t=" + Date.now() + '">';
    h += '<p><input type="file" id="firma-' + id + '" accept="image/png"> <button class="btn" type="button" id="subir-' + id + '">Cargar PNG</button></p></div>';
  });
  h += "</div>";
  document.getElementById("tabc").innerHTML = h;
  firmantes.forEach(([id]) => {
    document.getElementById("subir-" + id).onclick = async () => {
      const file = document.getElementById("firma-" + id).files[0];
      if (!file) return toast("Elija un PNG.");
      const fd = new FormData();
      fd.append("archivo", file);
      try { await api("/api/tutor/firmas/" + id, { method: "POST", body: fd }); toast("Firma guardada."); await tabFirmas(); }
      catch (e) { toast(e.message); }
    };
  });
}
async function tabDatos() {
  const b = await api("/api/tutor/bitacora");
  let h = '<div class="card"><h2>Datos</h2><p><a class="btn" href="/api/tutor/csv">Exportar resumen CSV</a></p><h3>Bitácora reciente</h3><div class="tabla-wrap"><table class="t"><tr><th>Cuándo</th><th>Quién</th><th>Acción</th><th>Participante</th><th>Ítem</th><th>Detalle</th></tr>';
  b.bitacora.forEach((x) => {
    h += "<tr><td>" + esc(x.ts.replace("T", " ").slice(0, 16)) + "</td><td>" + esc(x.actor) + "</td><td>" + esc(x.accion) + "</td><td>" + esc(x.participante_id || "") + "</td><td>" + esc(x.item_id || "") + "</td><td>" + esc(x.detalle || "") + "</td></tr>";
  });
  h += "</table></div></div>";
  document.getElementById("tabc").innerHTML = h;
}
async function tabConfig() {
  const c = await api("/api/tutor/config");
  let h = '<div class="card"><h2>Configuración</h2><p>El tutor que valida los OK y las horas es <b>Jaime Rivera</b>.</p>';
  h += '<label class="l" for="cf-clave">Nueva clave de tutor (opcional, mínimo 10 caracteres)</label><input id="cf-clave" type="password" autocomplete="new-password" style="width:min(100%,360px)">';
  h += "<h3>Enlaces de los videos</h3><p class=\"muted\">YouTube, Vimeo o un archivo MP4. Si el campo queda vacío, el participante ve «Video en preparación».</p>";
  ["V0", "V1", "V2", "V3"].forEach((id) => {
    h += "<p>" + id + ': <input id="vid-' + id + '" value="' + esc(c.videos[id] || "") + '" placeholder="https:// o /medios/muestra.mp4" style="width:min(100%,70%)"></p>';
  });
  h += "<h3>Manuales de los bloques</h3><p class=\"muted\">Enlace que el participante abre en cada bloque. Puede ser una página del aula (/manuales/e1.html) o un enlace http(s). Si queda vacío, ve «Manual en preparación».</p>";
  [["E1", "Creación"], ["E2", "Formalización"], ["E3", "Consolidación"]].forEach(([id, nombre]) => {
    h += "<p>" + esc(nombre) + ': <input id="man-' + id + '" value="' + esc((c.manuales && c.manuales[id]) || "") + '" placeholder="/manuales/e' + id.slice(1) + '.html" style="width:min(100%,70%)"></p>';
  });
  h += '<button class="btn" id="cf-guardar" type="button">Guardar</button></div>';
  document.getElementById("tabc").innerHTML = h;
  document.getElementById("cf-guardar").onclick = async () => {
    const videos = {};
    ["V0", "V1", "V2", "V3"].forEach((id) => { videos[id] = document.getElementById("vid-" + id).value.trim(); });
    const manuales = {};
    ["E1", "E2", "E3"].forEach((id) => { manuales[id] = document.getElementById("man-" + id).value.trim(); });
    const body = { videos, manuales };
    const clave = document.getElementById("cf-clave").value;
    if (clave) body.clave_nueva = clave;
    try {
      await api("/api/tutor/config", { method: "POST", body });
      toast("Configuración guardada.");
      S.sesion.nombre = "Jaime Rivera";
    } catch (e) { toast(e.message); }
  };
}

async function abrirDiploma(folio, auto) {
  if (S.diplomaAbierto) return;
  S.diplomaAbierto = true;
  const res = await fetch("/api/diplomas/" + encodeURIComponent(folio) + "/fragmento", { credentials: "same-origin" });
  if (!res.ok) { S.diplomaAbierto = false; return toast("No se pudo abrir el diploma."); }
  const frag = await res.text();
  const dip = S.ruta?.diploma?.folio === folio ? S.ruta.diploma : (S.seg?.diploma?.folio === folio ? S.seg.diploma : null);
  const fecha = dip ? fFecha(dip.fecha_emision) : "";
  const m = document.createElement("div");
  m.className = "modal";
  m.id = "modal-dip";
  m.innerHTML = '<div class="caja"><div class="acc"><span class="muted">Diploma emitido automáticamente · Folio ' + esc(folio) + (fecha ? " · " + esc(fecha) : "") + "</span>" +
    '<button class="btn oro" id="dp-print" type="button">Imprimir / Guardar PDF</button>' +
    '<a class="btn oro" id="dp-pdf" href="/api/diplomas/' + encodeURIComponent(folio) + '/pdf">Descargar PDF</a>' +
    '<a class="btn sec" href="/api/diplomas/' + encodeURIComponent(folio) + '/html">Descargar HTML</a>' +
    '<button class="btn sec" id="dp-x" type="button">Cerrar</button></div><div id="zona-impresion">' + frag + "</div></div>";
  document.body.appendChild(m);
  const zona = document.getElementById("zona-impresion");
  const dipEl = zona.querySelector(".dip");
  const ajustar = () => {
    dipEl.style.transform = "none";
    const w = dipEl.offsetWidth || 1056;
    const sc = Math.min(1, (Math.min(window.innerWidth, 1100) - 48) / w);
    dipEl.style.transformOrigin = "top center";
    dipEl.style.transform = "scale(" + sc + ")";
    zona.style.height = (dipEl.offsetHeight * sc) + "px";
  };
  ajustar();
  document.getElementById("dp-print").onclick = () => window.print();
  document.getElementById("dp-x").onclick = () => { m.remove(); S.diplomaAbierto = false; };
  if (auto && S.sesion && S.sesion.rol === "participante") {
    try { await api("/api/diplomas/" + encodeURIComponent(folio) + "/visto", { method: "POST", body: {} }); if (S.ruta && S.ruta.diploma) S.ruta.diploma.visto_participante = true; } catch (e) { /* se reintenta al recargar */ }
  }
}

const EST_TXT = { completado: ["ok", "Completado"], en_curso: ["pend", "En curso"], por_iniciar: ["no", "Por iniciar"] };
function chipEstado(m) { const t = EST_TXT[m.estado] || EST_TXT.por_iniciar; return '<span class="est ' + t[0] + '">' + t[1] + (m.validado && m.modalidad !== "orientacion" ? " · validado" : "") + "</span>"; }
function barra(p, color) { return '<div class="barra"><div style="width:' + Math.min(100, p) + "%" + (color ? ";background:" + esc(color) : "") + '"></div></div>'; }
function moduloDeItem(itemId) {
  const a = S.ruta && S.ruta.avance; if (!a) return null;
  for (const b of a.bloques) for (const m of b.modulos) if (m.item === itemId) return m;
  return null;
}
function avanceHtml(a, titulo) {
  if (!a) return "";
  const g = a.global;
  let h = '<div class="card avance" id="panel-avance"><h2>' + esc(titulo || "Mi avance") + '</h2><div class="prog">';
  h += '<div class="p"><div class="muted">Avance global</div><b id="av-global">' + g.pct + " %</b>" + barra(g.pct) + '<div class="muted">' + Math.round((g.teoricas + g.practicas) * 10) / 10 + " de 24 horas</div></div>";
  h += '<div class="p"><div class="muted">Horas teóricas</div><b id="av-teoricas">' + g.teoricas + "/12 h</b>" + barra(g.teoricas / 12 * 100, "#2E558A") + '<div class="muted">Validadas por el tutor: ' + g.teoricasValidadas + " h</div></div>";
  h += '<div class="p"><div class="muted">Horas prácticas</div><b id="av-practicas">' + g.practicas + "/12 h</b>" + barra(g.practicas / 12 * 100, "#1F7A6B") + '<div class="muted">Declaradas: ' + g.practicasDeclaradas + " h · validadas: " + g.practicasValidadas + " h</div></div>";
  h += '<div class="p"><div class="muted">Ruta hacia el diploma</div><b id="av-final">' + a.pctFinalizacion + " %</b>" + barra(a.pctFinalizacion, "#C4A43C") + '<div class="muted">' + a.pasos.filter((p) => p.hecho).length + " de " + a.pasos.length + " pasos</div></div></div>";
  h += '<h3>Avance por bloque</h3><div class="bloques-av">';
  a.bloques.forEach((b) => {
    const det = b.horasTeoricas + b.horasPracticas ? "Teóricas " + b.teoricasAcum + "/" + b.horasTeoricas + " h · prácticas " + b.practicasAcum + "/" + b.horasPracticas + " h" : b.modulosCompletados + "/" + b.modulos.length + " módulos";
    h += '<div class="bav" id="bav-' + esc(b.num) + '"><div class="bav-t"><b>' + esc(b.num + ". " + b.nombre) + '</b> <span class="muted">' + esc(det) + '</span><b class="pct">' + b.pct + " %</b></div>" + barra(b.pct, b.color) + "</div>";
  });
  h += '</div><h3>Pasos hasta la finalización</h3><ol class="pasos">' + a.pasos.map((p) => '<li class="' + (p.hecho ? "hecho" : "") + '">' + (p.hecho ? "✔ " : "○ ") + esc(p.nombre) + (p.valor ? ' <span class="muted">(' + esc(p.valor) + ")</span>" : "") + "</li>").join("") + "</ol></div>";
  return h;
}
function navAlumno() {
  return '<div class="acciones nav-al"><button class="btn ' + (S.vista === "ruta" ? "" : "sec") + '" type="button" id="nav-ruta">Mi ruta</button><button class="btn ' + (S.vista === "indice" ? "" : "sec") + '" type="button" id="nav-indice">Índice del curso</button><button class="btn ' + (S.vista === "horas" ? "" : "sec") + '" type="button" id="nav-horas">Registrar horas prácticas</button><a class="btn sec" href="/indice.html" target="_blank" rel="noopener">Índice imprimible</a></div>';
}
function engancharNav() {
  const r = document.getElementById("nav-ruta"); if (r) r.onclick = () => { S.vista = "ruta"; pintarRuta(); };
  const i = document.getElementById("nav-indice"); if (i) i.onclick = () => { S.vista = "indice"; pintarIndice(); };
  const ho = document.getElementById("nav-horas"); if (ho) ho.onclick = () => { S.vista = "horas"; pintarHoras(); };
}
function pintarIndice() {
  const a = S.ruta.avance;
  let h = navAlumno() + '<div class="card" id="indice-curso"><h2>1. Índice del curso</h2><p class="muted">4 bloques y 18 módulos · 12 horas teóricas y 12 prácticas. Cada módulo tiene su guía didáctica; las herramientas y los guiones de video están enlazados.</p>';
  a.bloques.forEach((b) => {
    const hrs = b.horasTeoricas + b.horasPracticas ? b.horasTeoricas + " h teóricas + " + b.horasPracticas + " h prácticas" : "orientación, no suma horas";
    h += '<div class="etapa-ind" style="border-left:6px solid ' + esc(b.color) + '"><h3>' + esc(b.num) + ". Bloque " + esc(b.num) + " · " + esc(b.nombre) + ' <span class="muted">(' + esc(hrs) + ')</span> <a href="' + esc(b.guia) + '" target="_blank" rel="noopener">Guía del bloque</a> <span class="est pend">' + b.pct + ' %</span></h3><div class="tabla-wrap"><table class="t"><tr><th>N.º</th><th>Módulo</th><th>Modalidad</th><th>Horas</th><th>Estado</th><th>Materiales</th></tr>';
    b.modulos.forEach((m) => {
      let mat = '<a href="' + esc(m.guia) + '" target="_blank" rel="noopener" id="guia-' + esc(m.num) + '">Guía ' + esc(m.num) + "</a>";
      if (m.guion) mat += ' · <a href="' + esc(m.guion) + '" target="_blank" rel="noopener">Guion del video</a>';
      (m.herramientas || []).forEach((t) => { mat += ' · <a href="/herramientas/' + esc(t) + '.html" target="_blank" rel="noopener">' + esc(t) + "</a>"; });
      if (m.item) mat += ' · <a href="#" data-ir="' + esc(m.item) + '">Ir al ítem ' + esc(m.item) + "</a>";
      if (m.tipo === "lectura" && !m.lectura) mat += ' · <button class="btn" type="button" data-lect="' + esc(m.num) + '">Confirmo la lectura de esta guía</button>';
      const horas = m.modalidad === "practica" ? m.horasAcumuladas + "/" + m.horas + " h" : (m.horas ? m.horas + " h" : "—");
      h += '<tr id="mod-' + esc(m.num) + '"><td>' + esc(m.num) + "</td><td>" + esc(m.titulo) + "</td><td>" + (m.modalidad === "teorica" ? "Teórica" : m.modalidad === "practica" ? "Práctica" : "Orientación") + "</td><td>" + horas + "</td><td>" + chipEstado(m) + "</td><td>" + mat + "</td></tr>";
    });
    h += "</table></div></div>";
  });
  h += "</div>";
  marco(h); engancharNav();
  document.querySelectorAll("[data-lect]").forEach((b) => { b.onclick = async () => { try { S.ruta = (await api("/api/lectura/" + b.dataset.lect, { method: "POST", body: {} })).vista; toast("Lectura confirmada."); pintarIndice(); } catch (e) { toast(e.message); } }; });
  document.querySelectorAll("[data-ir]").forEach((b) => { b.onclick = (ev) => { ev.preventDefault(); const it = S.ruta.items.find((x) => x.id === b.dataset.ir); if (!it || !it.desbloqueado) return toast("Este ítem se abre cuando el anterior está acreditado o enviado."); S.item = it.id; S.vista = "item"; pintarItem(); }; });
}
function tablaRegistros(regs, tutor) {
  if (!regs.length) return '<p class="muted">Todavía no hay horas prácticas registradas.</p>';
  let h = '<div class="tabla-wrap"><table class="t"><tr><th>Fecha</th><th>Módulo</th><th>Actividad</th><th>Emprendedor</th><th>Horas</th><th>Evidencia o nota</th><th>Validación</th><th>' + (tutor ? "Validar" : "") + "</th></tr>";
  regs.forEach((r) => {
    const val = r.validado ? '<span class="est ok">Validado · ' + r.horasValidadas + " h</span>" : '<span class="est pend">Por validar · ya cuenta en el avance</span>';
    h += '<tr id="reg-' + r.id + '"><td>' + esc(fFecha(r.fecha)) + "</td><td>" + esc(r.modulo) + "</td><td>" + esc(r.actividad) + "</td><td>" + esc(r.emprendedor) + "</td><td><b>" + r.horas + "</b></td><td>" + esc(r.evidencia || "—") + "</td><td>" + val + (r.comentario ? '<div class="muted">' + esc(r.comentario) + "</div>" : "") + "</td><td>";
    if (tutor) h += '<label><input type="checkbox" id="hv-ok-' + r.id + '"' + (r.validado ? " checked" : "") + '> Validar</label> <input id="hv-h-' + r.id + '" type="number" min="0" max="' + r.horas + '" step="0.5" value="' + (r.validado ? r.horasValidadas : r.horas) + '" style="width:70px"> <input id="hv-c-' + r.id + '" placeholder="Comentario" value="' + esc(r.comentario || "") + '"> <button class="btn" type="button" data-validar="' + r.id + '">Guardar</button>';
    else if (!r.validado) h += '<button class="btn sec" type="button" data-borrar="' + r.id + '">Quitar</button>';
    h += "</td></tr>";
  });
  return h + "</table></div>";
}
function pintarHoras() {
  const a = S.ruta.avance;
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/El_Salvador" });
  let h = navAlumno() + avanceHtml(a) + '<div class="card" id="form-horas"><h2>Registrar horas prácticas</h2><p class="muted">Declare cada asesoría, visita o taller con emprendedores. Las horas suman a su avance desde que las registra; el tutor las valida después. Cada módulo acumula como máximo sus horas.</p><div class="grid2">';
  h += '<div><label class="l" for="hp-modulo">Módulo práctico</label><select id="hp-modulo" style="width:100%">' + a.modulosPracticos.map((m) => '<option value="' + esc(m.num) + '">' + esc(m.num + " · " + m.titulo + " (" + m.horas + " h)") + "</option>").join("") + "</select></div>";
  h += '<div><label class="l" for="hp-fecha">Fecha</label><input id="hp-fecha" type="date" max="' + hoy + '" value="' + hoy + '"></div>';
  h += '<div><label class="l" for="hp-actividad">Actividad realizada</label><input id="hp-actividad" style="width:100%" placeholder="Ej.: reunión de validación con emprendedores"></div>';
  h += '<div><label class="l" for="hp-emprendedor">Emprendedor o negocio atendido</label><input id="hp-emprendedor" style="width:100%"></div>';
  h += '<div><label class="l" for="hp-horas">Horas (0.5 a 8)</label><input id="hp-horas" type="number" min="0.5" max="8" step="0.5" value="1" style="width:110px"></div>';
  h += '<div><label class="l" for="hp-evidencia">Evidencia o nota (opcional)</label><input id="hp-evidencia" style="width:100%" placeholder="Enlace o descripción breve"></div></div>';
  h += '<div class="acciones"><button class="btn oro" type="button" id="hp-guardar">Guardar horas</button></div></div>';
  h += '<div class="card" id="lista-horas"><h2>Mis registros de horas prácticas</h2>' + tablaRegistros(a.registros, false) + "</div>";
  marco(h); engancharNav();
  document.getElementById("hp-guardar").onclick = enviarHoras;
  document.querySelectorAll("[data-borrar]").forEach((b) => { b.onclick = async () => { try { S.ruta = (await api("/api/horas-practicas/" + b.dataset.borrar, { method: "DELETE" })).vista; toast("Registro quitado."); pintarHoras(); } catch (e) { toast(e.message); } }; });
}
async function enviarHoras() {
  const v = (id) => document.getElementById(id).value;
  try {
    S.ruta = (await api("/api/horas-practicas", { method: "POST", body: { modulo: v("hp-modulo"), fecha: v("hp-fecha"), actividad: v("hp-actividad"), emprendedor: v("hp-emprendedor"), horas: Number(v("hp-horas")), evidencia: v("hp-evidencia") } })).vista;
    toast("Horas registradas. Ya suman a su avance.");
    pintarHoras();
  } catch (e) { toast(e.message); }
}
async function validarRegistro(id) {
  try {
    await api("/api/tutor/horas-practicas/" + id, { method: "POST", body: { validado: document.getElementById("hv-ok-" + id).checked, horasValidadas: Number(document.getElementById("hv-h-" + id).value), comentario: document.getElementById("hv-c-" + id).value } });
    toast("Registro de horas guardado.");
    await tabSeguimiento();
  } catch (e) { toast(e.message); }
}

async function inicio() {
  try {
    const res = await fetch("/api/sesion", { credentials: "same-origin" });
    if (!res.ok) return pintarLogin();
    S.sesion = await res.json();
    if (S.sesion.rol === "tutor") await cargarTutor();
    else await cargarParticipante();
  } catch (e) { pintarLogin(); }
}
inicio();
