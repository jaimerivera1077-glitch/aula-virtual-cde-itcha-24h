#!/usr/bin/env python3
# Genera la estructura de 4 bloques, guías didácticas, plantillas CH-1..CH-11 y guiones de video del aula CDE-ITCHA (17-dic-2026).
import json, os, shutil, html, re
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C = json.load(open(os.path.join(R, 'server/private/contenido_curso.json'), encoding='utf8'))
SRC = '/workspace/itcha_producto3_nov2026/capacitacion_virtual_24h_14dic2026'
GUI = json.load(open(os.path.join(R, 'materiales_fuente/guiones_14dic2026.json'), encoding='utf8'))
CAJA = json.load(open(os.path.join(R, 'materiales_fuente/caja_herramientas_14dic2026.json'), encoding='utf8'))
IT = {i['id']: i for i in C['items']}
HER = {h['id']: h for h in C['herramientas']}
ET = {e['id']: e for e in C['etapas']}
RUB = C['rubrica']
e = html.escape

# ---------- guiones (de la fuente del Producto 3, 14-dic-2026) ----------
GUIONES = {}
cur = None
for x in GUI:
    if x[0] == 'P' and x[1] == 'Heading 1' and re.match(r'^V\d ·', x[2]):
        cur = x[2].split(' ·')[0]; GUIONES[cur] = {'id': cur, 'titulo': x[2].split('· ', 1)[1], 'escaleta': []}
    elif x[0] == 'T' and cur and x[1][0][0] == 'Minuto':
        GUIONES[cur]['escaleta'] = [dict(zip(['minuto', 'segmento', 'pantalla', 'narracion'], r)) for r in x[1][1:]]
    elif x[0] == 'T' and x[1][0][0] == 'Código':
        for r in x[1][1:]:
            GUIONES.setdefault(r[0], {'id': r[0], 'escaleta': []}).update({'titulo': r[1], 'duracion': r[2], 'acredita': r[3]})
LINEAMIENTOS = [x[2] for x in GUI if x[0] == 'P' and x[1] == 'List Bullet']
OBJ_VIDEO = {
    'V0': 'Que la persona participante conozca el propósito del curso, la ruta de 4 bloques (12 horas teóricas y 12 prácticas), las reglas de cómputo de horas, el papel del tutor y la forma de obtener el diploma.',
    'V1': ET['E1']['objetivo'], 'V2': ET['E2']['objetivo'], 'V3': ET['E3']['objetivo'],
}

# ---------- estructura de 4 bloques ----------
def mod_item(num, iid, extra):
    it = IT[iid]; t = 'teorica' if it['tipo'] in ('video', 'actividad') else 'practica'
    d = {'num': num, 'item': iid, 'tipo': it['tipo'], 'modalidad': t, 'horas': it['horas'], 'titulo': it['titulo'],
         'producto': it['producto'], 'verifica': it['verifica'], 'herramientas': it['herramientas'], 'quiz': it['quiz'],
         'check': it['check'], 'detalle': it['detalle']}
    d.update(extra); return d

B = []
B.append({'num': '1', 'id': 'B1', 'etapa': None, 'nombre': 'Inducción y fundamentos', 'color': '#1F3864',
  'objetivo': 'Que la persona participante conozca la ruta del curso, las reglas de cómputo de horas, el papel del tutor, el registro de horas prácticas y las herramientas transversales del expediente que usará en los tres bloques siguientes.',
  'nota_horas': 'Bloque de orientación de unos 45 minutos (video de 15 minutos y lectura de dos guías). No suma horas al cómputo de 24.',
  'modulos': [
    {'num': '1.1', 'item': 'V0', 'tipo': 'video', 'modalidad': 'orientacion', 'horas': 0, 'titulo': C['induccion']['titulo'], 'video': 'V0',
     'producto': 'Confirmación en el aula de que vio la inducción.', 'verifica': 'El tutor acredita la inducción. No suma horas.', 'herramientas': [], 'quiz': None,
     'contenidos': [s['segmento'] + ': ' + s['narracion'] for s in GUIONES['V0']['escaleta']],
     'teoricas': ['Ver el video de inducción completo (15 minutos).', 'Pulsar en el ítem V0 «Ya vi el video y completé la guía de estudio».'],
     'practicas': [], 'criterios': ['El tutor confirma la solicitud del ítem V0.']},
    {'num': '1.2', 'item': None, 'tipo': 'lectura', 'modalidad': 'orientacion', 'horas': 0, 'titulo': 'Ruta del curso, reglas de cómputo y uso del aula',
     'producto': 'Lectura confirmada en el aula.', 'verifica': 'El aula registra la fecha de la confirmación.', 'herramientas': [], 'quiz': None,
     'contenidos': ['Estructura del curso: 4 bloques, 15 módulos acreditables y 24 horas (12 teóricas y 12 prácticas).',
                    'Horas teóricas: videos (2 horas cada uno, con la lectura del manual y la guía) y actividades de aplicación (1 hora cada una).',
                    'Horas prácticas: talleres con emprendedores o empresarios, asesorías acompañadas y prácticas de campo.',
                    'Autorregistro de horas prácticas: la persona participante declara fecha, actividad, emprendedor atendido, horas y evidencia; las horas suman al indicador desde que se registran y el tutor las valida después.',
                    'Cuestionarios C1, C2 y C3: 10 preguntas, dos intentos y nota mínima de 7/10.',
                    'Rúbrica de actividades: cuatro criterios, mínimo orientativo de 11 sobre 16.',
                    'Diploma: se emite cuando el tutor valida las 24 horas y las tres notas oficiales están en 7 o más.'],
     'teoricas': ['Leer esta guía y el índice del curso.', 'Revisar el panel «Mi avance» y el formulario de horas prácticas.'],
     'practicas': [], 'criterios': ['Lectura confirmada con el botón «Confirmo la lectura de esta guía».']},
    {'num': '1.3', 'item': None, 'tipo': 'lectura', 'modalidad': 'orientacion', 'horas': 0, 'titulo': 'Herramientas transversales del expediente (CH-7 y CH-9)',
     'producto': 'Lectura confirmada en el aula.', 'verifica': 'El aula registra la fecha de la confirmación.', 'herramientas': ['CH-7', 'CH-9'], 'quiz': None,
     'contenidos': ['CH-7 Registro de expedientes y seguimiento de cartera: ' + HER['CH-7']['uso'],
                    'CH-9 Lista de asistencia de taller y asesoría: ' + HER['CH-9']['uso'],
                    'Código de expediente con el formato CDE-ITCHA-AAAA-NNN y estados activo, derivado o cerrado.',
                    'Uso de datos personales solo para el seguimiento del CDE-ITCHA y en forma agregada.'],
     'teoricas': ['Revisar las plantillas CH-7 y CH-9 y su hoja en el archivo Excel de la caja de herramientas.'],
     'practicas': [], 'criterios': ['Lectura confirmada con el botón «Confirmo la lectura de esta guía».']},
  ]})

def bloque_etapa(num, eid, nombre, mods):
    et = ET[eid]
    return {'num': num, 'id': 'B' + num, 'etapa': eid, 'nombre': nombre, 'color': et['color'], 'objetivo': et['objetivo'],
            'nota_horas': '8 horas: 4 teóricas y 4 prácticas (horas ' + et['horas'] + ' de la ruta).', 'modulos': mods}

def video_mod(num, vid):
    g = GUIONES[vid]
    return mod_item(num, vid, {'video': vid, 'contenidos': [s['segmento'] + ': ' + s['narracion'] for s in g['escaleta']],
        'teoricas': ['Ver el video ' + vid + ' (' + g.get('duracion', '') + ') y tomar notas de cada segmento.', 'Leer la guía didáctica del bloque y las plantillas que se presentan en el video.', 'Pulsar «Ya vi el video y completé la guía de estudio» en el ítem ' + vid + '.'],
        'practicas': [], 'criterios': ['Video visto y guía de estudio completada; el tutor marca «Visto» con fecha.']})

def act_mod(num, iid, cont, teo):
    it = IT[iid]
    crit = [c['nombre'] + ': ' + c['descripcion'] for c in RUB['criterios']] + ['Puntaje mínimo orientativo de ' + str(RUB['minimo']) + ' sobre 16 y ningún criterio en nivel 1.']
    if it['quiz']: crit.append('Cuestionario ' + C['quizzes'][it['quiz']]['titulo'].split(' ·')[0] + ' con nota mínima de 7/10 (dos intentos).')
    return mod_item(num, iid, {'contenidos': cont, 'teoricas': teo, 'practicas': [], 'criterios': crit})

def pra_mod(num, iid, cont, pra):
    it = IT[iid]
    return mod_item(num, iid, {'contenidos': cont, 'teoricas': [], 'practicas': pra,
        'criterios': ['Evidencia completa: ' + it['producto'], 'Horas declaradas en el autorregistro con fecha, actividad y emprendedor atendido.', 'El tutor verifica la evidencia y marca el check «' + (it['check'] or 'Verificado') + '».']})

B.append(bloque_etapa('2', 'E1', 'Creación', [
  video_mod('2.1', 'V1'),
  act_mod('2.2', 'A1', ['Propósito de la ficha de diagnóstico inicial en la primera atención.', 'Secciones de la ficha CH-1: datos generales, tiempo de operación, ventas, registros, perfil emprendedor, necesidades prioritarias y etapa asignada.', 'Criterios para asignar la etapa (Creación, Formalización o Consolidación) y justificarla.'],
          ['Aplicar la ficha CH-1 a un caso real o simulado.', 'Subir la ficha completa en el ítem A1.']),
  act_mod('2.3', 'A2', ['Los nueve bloques del lienzo de modelo de negocio (CH-2).', 'Preguntas guía para completar el lienzo con la persona emprendedora.', 'Relación entre propuesta de valor, segmentos de clientes, canales, ingresos y costos.'],
          ['Completar el lienzo CH-2 del mismo caso de A1.', 'Responder el cuestionario C1 de la etapa de Creación.']),
  pra_mod('2.4', 'T1', ['Preparación y convocatoria de 2 a 3 emprendedores reales.', 'Conducción de una reunión de validación de 2 horas.', 'Registro de hallazgos y ajustes en la bitácora de validación (CH-8).'],
          ['Hora 5: preparar la reunión y convocar.', 'Horas 6 y 7: aplicar CH-1 y CH-2 con los emprendedores y registrar observaciones.', 'Registrar las horas en «Registrar horas prácticas» con el nombre de los emprendedores atendidos.']),
  pra_mod('2.5', 'C1', ['Apertura del expediente y asignación de código.', 'Registro del caso en CH-7 con etapa, asesor y próxima atención.'],
          ['Abrir el expediente de uno de los casos atendidos en CH-7.', 'Registrar 1 hora práctica con la fila del registro como evidencia.']),
]))
B.append(bloque_etapa('3', 'E2', 'Formalización', [
  video_mod('3.1', 'V2'),
  act_mod('3.2', 'A3', ['Diferencias entre persona natural y persona jurídica.', 'Trámites, institución, dependencia entre pasos, requisitos, costo estimado y plazo en la hoja de ruta CH-3.', 'Verificación de requisitos y costos con cada institución al momento de la asesoría.'],
          ['Elaborar la hoja de ruta CH-3 de un caso.', 'Subir la hoja de ruta completa en el ítem A3.']),
  act_mod('3.3', 'A4', ['Costo variable unitario, precio, margen de contribución y costos fijos.', 'Punto de equilibrio en unidades por mes.', 'Flujo de caja de seis meses (hoja CH-4 del archivo Excel).'],
          ['Completar la hoja CH-4 del caso.', 'Responder el cuestionario C2 de Formalización.']),
  pra_mod('3.4', 'T2', ['Revisión de la documentación del negocio.', 'Acompañamiento de una asesoría de formalización con la hoja de ruta CH-3.'],
          ['Hora 13: revisar la documentación del negocio.', 'Horas 14 y 15: acompañar la asesoría y registrar la asistencia en CH-9.', 'Registrar las horas en el autorregistro.']),
  pra_mod('3.5', 'C2', ['Requisitos del primer trámite priorizado.', 'Armado de la carpeta física o digital con la persona emprendedora.'],
          ['Armar la carpeta de requisitos con la lista marcada.', 'Registrar 1 hora práctica con la carpeta como evidencia.']),
]))
B.append(bloque_etapa('4', 'E3', 'Consolidación y cierre', [
  video_mod('4.1', 'V3'),
  act_mod('4.2', 'A5', ['Seis áreas del diagnóstico de madurez CH-5: comercial, operaciones, finanzas, talento humano, formalidad y gestión digital.', 'Niveles 1 a 4 y puntaje por área como promedio de sus criterios.', 'Lectura del perfil y ubicación de brechas.'],
          ['Aplicar CH-5 a un negocio formal.', 'Interpretar el perfil por área y subir el diagnóstico en A5.']),
  act_mod('4.3', 'A6', ['Análisis de causa raíz con cinco porqués (CH-10).', 'Plan de mejora de 90 días con responsable, fechas, indicador, línea base y meta (CH-6).', 'Priorización con la matriz impacto-esfuerzo.'],
          ['Analizar la brecha principal con CH-10.', 'Formular el plan CH-6 y responder el cuestionario C3.']),
  pra_mod('4.4', 'T3a', ['Preparación de la sesión de validación.', 'Presentación de planes de mejora a 2 o 3 empresarios.', 'Ficha cliente-proveedor (CH-11) cuando el plan apunta a vender a empresas o instituciones.'],
          ['Hora 21: preparar la sesión.', 'Horas 22 y 23: presentar los planes y recoger la valoración en CH-8.', 'Registrar las horas en el autorregistro.']),
  pra_mod('4.5', 'T3b', ['Registro de observaciones de los empresarios.', 'Ajuste del plan CH-6 y cierre del caso en CH-7.'],
          ['Hora 24: registrar observaciones, ajustes y cierre.', 'Registrar 1 hora práctica.']),
]))
tot_t = sum(m['horas'] for b in B for m in b['modulos'] if m['modalidad'] == 'teorica')
tot_p = sum(m['horas'] for b in B for m in b['modulos'] if m['modalidad'] == 'practica')
assert tot_t == 12 and tot_p == 12, (tot_t, tot_p)
for b in B:
    b['horas_teoricas'] = sum(m['horas'] for m in b['modulos'] if m['modalidad'] == 'teorica')
    b['horas_practicas'] = sum(m['horas'] for m in b['modulos'] if m['modalidad'] == 'practica')
    for m in b['modulos']:
        m['guia'] = '/guias/modulo-' + m['num'].replace('.', '-') + '.html'
        if m.get('video'): m['guion'] = '/videos/guion_' + m['video'] + '.html'

EST = {'version': '2026-12-17', 'bloques': B, 'total_teoricas': tot_t, 'total_practicas': tot_p,
       'guiones': {k: {**v, 'objetivo': OBJ_VIDEO[k], 'estado': 'Video en preparación'} for k, v in GUIONES.items()},
       'lineamientos_video': LINEAMIENTOS,
       'herramientas_plantilla': {h: '/herramientas/' + h + '.html' for h in ['CH-%d' % i for i in range(1, 12)]}}
json.dump(EST, open(os.path.join(R, 'server/private/estructura_4_bloques.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)

# ---------- HTML estático ----------
CSS = '/guias/guias.css'
def page(title, body, sub='Aula virtual CDE-ITCHA · Capacitación virtual de 24 horas'):
    return ('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            '<meta name="robots" content="noindex, nofollow"><title>' + e(title) + ' · CDE-ITCHA</title><link rel="stylesheet" href="' + CSS + '"></head><body>'
            '<header class="top"><img src="/assets/itcha.png" alt="ITCHA"><div><div class="t1">' + e(title) + '</div><div class="t2">Instituto Tecnológico de Chalatenango · CDE-ITCHA · Iniciativa DINAMICA</div></div>'
            '<div class="sp"></div><a class="nb" href="/">Volver al aula</a><a class="nb" href="/indice.html">Índice</a><button class="nb" onclick="window.print()">Imprimir</button></header><main>' + body +
            '</main><footer class="pie">' + e(sub) + '</footer></body></html>')

def ul(xs): return '<ul>' + ''.join('<li>' + e(x) + '</li>' for x in xs) + '</ul>' if xs else '<p class="muted">No aplica en este módulo.</p>'
def herlinks(hs): return ', '.join('<a href="/herramientas/' + h + '.html">' + e(h + ' ' + HER[h]['nombre']) + '</a>' if h in EST['herramientas_plantilla'] else e(h + ' ' + HER[h]['nombre']) for h in hs) or 'No usa herramientas de la caja.'
MODAL = {'teorica': 'Teórica', 'practica': 'Práctica', 'orientacion': 'Orientación (no suma horas)'}

os.makedirs(os.path.join(R, 'public/guias'), exist_ok=True)
# índice
h = '<div class="card"><h1>1. Índice completo del curso</h1><p>El curso se organiza en 4 bloques y 18 módulos. Suma <b>' + str(tot_t) + ' horas teóricas</b> y <b>' + str(tot_p) + ' horas prácticas</b> (24 en total). Cada módulo tiene su guía didáctica.</p>'
h += '<table class="t"><tr><th>N.º</th><th>Bloque y módulo</th><th>Ítem</th><th>Modalidad</th><th>Horas T</th><th>Horas P</th><th>Guía</th></tr>'
for b in B:
    h += '<tr class="blq" style="border-left:6px solid ' + b['color'] + '"><td><b>' + b['num'] + '</b></td><td colspan="3"><b>Bloque ' + b['num'] + ' · ' + e(b['nombre']) + '</b><br><span class="muted">' + e(b['nota_horas']) + '</span></td><td><b>' + str(b['horas_teoricas']) + '</b></td><td><b>' + str(b['horas_practicas']) + '</b></td><td><a href="/guias/bloque-' + b['num'] + '.html">Bloque</a></td></tr>'
    for m in b['modulos']:
        ht = m['horas'] if m['modalidad'] == 'teorica' else 0; hp = m['horas'] if m['modalidad'] == 'practica' else 0
        h += '<tr><td>' + m['num'] + '</td><td>' + e(m['titulo']) + '</td><td>' + e(m['item'] or '—') + '</td><td>' + MODAL[m['modalidad']] + '</td><td>' + str(ht) + '</td><td>' + str(hp) + '</td><td><a href="' + m['guia'] + '">Guía ' + m['num'] + '</a></td></tr>'
h += '<tr class="tot"><td></td><td colspan="3"><b>Total</b></td><td><b>' + str(tot_t) + '</b></td><td><b>' + str(tot_p) + '</b></td><td><b>24 h</b></td></tr></table></div>'
h += '<div class="card"><h2>2. Materiales</h2><p>Plantillas de la caja de herramientas: ' + herlinks(['CH-%d' % i for i in range(1, 12)]) + '.</p><p>Guiones de los videos: ' + ', '.join('<a href="/videos/guion_' + v + '.html">' + v + ' ' + e(GUIONES[v]['titulo']) + '</a>' for v in ['V0', 'V1', 'V2', 'V3']) + '.</p></div>'
open(os.path.join(R, 'public/indice.html'), 'w', encoding='utf8').write(page('Índice del curso', h))

def guia_modulo(b, m):
    n = m['num']; sec = lambda k, t: '<h2>' + n + '.' + str(k) + ' ' + t + '</h2>'
    ht = m['horas']
    s = '<div class="card"><div class="muted">Bloque ' + b['num'] + ' · ' + e(b['nombre']) + (' · Ítem ' + m['item'] if m['item'] else '') + '</div><h1>Guía didáctica del módulo ' + n + ' · ' + e(m['titulo']) + '</h1>'
    obj = OBJ_VIDEO.get(m.get('video')) if m.get('video') else None
    if not obj: obj = (m.get('detalle') or b['objetivo'])
    s += sec(1, 'Objetivo') + '<p>' + e(obj) + '</p>'
    s += sec(2, 'Horas y modalidad') + '<p>' + (str(ht) + ' hora' + ('s' if ht != 1 else '') + ' · ' if ht else '') + MODAL[m['modalidad']] + '.</p>'
    s += sec(3, 'Contenidos') + ul(m['contenidos'])
    s += sec(4, 'Actividades teóricas') + ul(m['teoricas'])
    s += sec(5, 'Actividades prácticas') + ul(m['practicas'])
    s += sec(6, 'Producto esperado') + '<p>' + e(m['producto']) + '</p>'
    s += sec(7, 'Criterios de evaluación') + ul(m['criterios'])
    s += sec(8, 'Herramientas') + '<p>' + herlinks(m['herramientas']) + '</p>'
    reg = 'Confirme la lectura desde el índice del aula.' if m['tipo'] == 'lectura' else ('Declare las horas en «Registrar horas prácticas» del aula, indicando el módulo ' + n + '. Suman al indicador desde que se registran; el tutor las valida después.' if m['modalidad'] == 'practica' else 'Complete el ítem ' + str(m['item']) + ' en el aula (video, entrega o cuestionario).')
    s += sec(9, 'Registro del avance en el aula') + '<p>' + e(reg) + '</p>'
    if m.get('video'): s += '<p class="nota">El video ' + m['video'] + ' está en preparación. Su guion está en <a href="' + m['guion'] + '">' + m['guion'] + '</a>.</p>'
    return s + '</div>'

for b in B:
    bs = '<div class="card"><h1>Bloque ' + b['num'] + ' · ' + e(b['nombre']) + '</h1><p>' + e(b['objetivo']) + '</p><p class="muted">' + e(b['nota_horas']) + '</p><table class="t"><tr><th>N.º</th><th>Módulo</th><th>Modalidad</th><th>Horas</th><th>Guía</th></tr>'
    for m in b['modulos']:
        bs += '<tr><td>' + m['num'] + '</td><td>' + e(m['titulo']) + '</td><td>' + MODAL[m['modalidad']] + '</td><td>' + str(m['horas']) + '</td><td><a href="' + m['guia'] + '">Abrir</a></td></tr>'
        open(os.path.join(R, 'public' + m['guia']), 'w', encoding='utf8').write(page('Guía ' + m['num'] + ' · ' + m['titulo'], guia_modulo(b, m)))
    bs += '</table></div>'
    open(os.path.join(R, 'public/guias/bloque-' + b['num'] + '.html'), 'w', encoding='utf8').write(page('Bloque ' + b['num'] + ' · ' + b['nombre'], bs))

# ---------- herramientas CH-1..CH-11 ----------
os.makedirs(os.path.join(R, 'public/herramientas'), exist_ok=True)
segs = {}; cur = None
for x in CAJA:
    if x[0] == 'T' and re.match(r'^CH-\d+$', x[1][0][0]) and len(x[1][0]) >= 2:
        cur = x[1][0][0]; segs[cur] = [x]; continue
    if cur: segs[cur].append(x)
def tabla(rows):
    out = '<table class="t f">'
    for i, r in enumerate(rows):
        out += '<tr>' + ''.join('<td class="' + ('v' if not c else 'k') + '">' + e(c).replace('\n', '<br>') + '</td>' for c in r) + '</tr>'
    return out + '</table>'
for i in range(1, 12):
    k = 'CH-%d' % i; hh = HER[k]; sg = segs.get(k, [])
    s = '<div class="card"><div class="muted">Caja de herramientas de campo · Etapa: ' + e(hh['etapa']) + '</div><h1>' + k + ' · ' + e(hh['nombre']) + '</h1><p><b>Para qué sirve:</b> ' + e(hh['uso']) + '</p>'
    s += '<p class="no-print"><a class="btn" href="/herramientas/Caja_Herramientas_Campo_Plantillas_Calculo_CDE_ITCHA.xlsx">Descargar Excel (hoja ' + k + ')</a> <a class="btn sec" href="/herramientas/Caja_Herramientas_Campo_CDE_ITCHA.docx">Descargar Word de la caja completa</a></p>'
    s += '<p class="muted">Campos para llenar a mano o en pantalla. Los recuadros en blanco son los campos de la plantilla.</p>'
    for x in sg[1:]:
        if x[0] == 'P': s += ('<h3>' if len(x[2]) < 60 else '<p class="muted">') + e(x[2]) + ('</h3>' if len(x[2]) < 60 else '</p>')
        else:
            if len(x[1]) == 1 and len(x[1][0]) == 1 and len(x[1][0][0]) > 60: s += '<p class="nota">' + e(x[1][0][0]).replace('\n', '<br>') + '</p>'
            else: s += tabla(x[1])
    s += '<table class="t f"><tr><td class="k">Participante del CDE</td><td class="v"></td><td class="k">Fecha</td><td class="v"></td></tr><tr><td class="k">Código de expediente</td><td class="v"></td><td class="k">Módulo del curso</td><td class="v"></td></tr></table></div>'
    open(os.path.join(R, 'public/herramientas/' + k + '.html'), 'w', encoding='utf8').write(page(k + ' · ' + hh['nombre'], s))
shutil.copy(SRC + '/06_Caja_Herramientas_Campo/Caja_Herramientas_Campo_Plantillas_Calculo_CDE_ITCHA_14dic2026.xlsx', os.path.join(R, 'public/herramientas/Caja_Herramientas_Campo_Plantillas_Calculo_CDE_ITCHA.xlsx'))
shutil.copy(SRC + '/06_Caja_Herramientas_Campo/Caja_Herramientas_Campo_CDE_ITCHA_14dic2026.docx', os.path.join(R, 'public/herramientas/Caja_Herramientas_Campo_CDE_ITCHA.docx'))

# ---------- guiones ----------
os.makedirs(os.path.join(R, 'public/videos'), exist_ok=True)
MD_ALL = ['# Guiones de los 4 videos del aula CDE-ITCHA', '', 'Estado de los cuatro videos: **Video en preparación**. Fuente de las escaletas: Guiones de los videos tutoriales del Producto 3 (14 de diciembre de 2026).', '']
for n, v in enumerate(['V0', 'V1', 'V2', 'V3'], 1):
    g = GUIONES[v]; mod = next(m for b in B for m in b['modulos'] if m.get('video') == v)
    puntos = [s['segmento'] for s in g['escaleta']]
    recursos = sorted(set(s['pantalla'] for s in g['escaleta']), key=lambda r: [s['pantalla'] for s in g['escaleta']].index(r))
    s = '<div class="card"><div class="muted">Módulo ' + mod['num'] + ' · ' + MODAL[mod['modalidad']] + '</div><h1>Guion del video ' + v + ' · ' + e(g['titulo']) + '</h1><p class="estado">Video en preparación</p>'
    s += '<h2>' + str(n) + '.1 Objetivo</h2><p>' + e(OBJ_VIDEO[v]) + '</p>'
    s += '<h2>' + str(n) + '.2 Duración y horas</h2><p>' + e(g.get('duracion', '')) + ' · ' + e(g.get('acredita', '')) + '.</p>'
    s += '<h2>' + str(n) + '.3 Escenas o segmentos</h2><table class="t"><tr><th>N.º</th><th>Minuto</th><th>Segmento</th><th>En pantalla</th><th>Narración</th></tr>'
    for j, sc in enumerate(g['escaleta'], 1):
        s += '<tr><td>' + str(n) + '.3.' + str(j) + '</td><td>' + e(sc['minuto']) + '</td><td>' + e(sc['segmento']) + '</td><td>' + e(sc['pantalla']) + '</td><td>' + e(sc['narracion']) + '</td></tr>'
    s += '</table><h2>' + str(n) + '.4 Puntos clave</h2>' + ul(puntos) + '<h2>' + str(n) + '.5 Recursos en pantalla</h2>' + ul(recursos)
    s += '<h2>' + str(n) + '.6 Lineamientos de producción</h2>' + ul(LINEAMIENTOS) + '<p class="no-print"><a class="btn sec" href="/videos/guion_' + v + '.md">Descargar guion en .md</a> <a class="btn sec" href="/videos/Guiones_Videos_V0_V3_CDE_ITCHA.docx">Descargar los 4 guiones en .docx</a></p></div>'
    open(os.path.join(R, 'public/videos/guion_' + v + '.html'), 'w', encoding='utf8').write(page('Guion ' + v + ' · ' + g['titulo'], s))
    md = ['## ' + str(n) + '. ' + v + ' · ' + g['titulo'], '', 'Estado: Video en preparación', '', '### ' + str(n) + '.1 Objetivo', '', OBJ_VIDEO[v], '', '### ' + str(n) + '.2 Duración', '', g.get('duracion', '') + ' · ' + g.get('acredita', ''), '', '### ' + str(n) + '.3 Escenas o segmentos', '', '| N.º | Minuto | Segmento | En pantalla | Narración |', '|---|---|---|---|---|']
    md += ['| %d.3.%d | %s | %s | %s | %s |' % (n, j, sc['minuto'], sc['segmento'], sc['pantalla'].replace('|', '/'), sc['narracion'].replace('|', '/')) for j, sc in enumerate(g['escaleta'], 1)]
    md += ['', '### ' + str(n) + '.4 Puntos clave', ''] + ['- ' + p for p in puntos] + ['', '### ' + str(n) + '.5 Recursos en pantalla', ''] + ['- ' + r for r in recursos] + ['']
    open(os.path.join(R, 'public/videos/guion_' + v + '.md'), 'w', encoding='utf8').write('# Guion del video\n\n' + '\n'.join(md))
    MD_ALL += md
MD_ALL += ['## 5. Lineamientos de producción', ''] + ['- ' + l for l in LINEAMIENTOS]
open(os.path.join(R, 'public/videos/Guiones_Videos_V0_V3_CDE_ITCHA.md'), 'w', encoding='utf8').write('\n'.join(MD_ALL))
import docx
d = docx.Document(); d.add_heading('Guiones de los 4 videos del aula CDE-ITCHA', 0)
d.add_paragraph('Estado de los cuatro videos: Video en preparación.')
for line in MD_ALL[4:]:
    if line.startswith('## '): d.add_heading(line[3:], 1)
    elif line.startswith('### '): d.add_heading(line[4:], 2)
    elif line.startswith('| N.º'): tb = d.add_table(rows=1, cols=5); tb.style = 'Table Grid'; [setattr(tb.rows[0].cells[i], 'text', t) for i, t in enumerate(['N.º', 'Minuto', 'Segmento', 'En pantalla', 'Narración'])]
    elif line.startswith('|---'): pass
    elif line.startswith('| '):
        cells = [c.strip() for c in line.strip('|').split(' | ')]; r = tb.add_row().cells
        for i, t in enumerate(cells[:5]): r[i].text = t
    elif line.startswith('- '): d.add_paragraph(line[2:], style='List Bullet')
    elif line.strip(): d.add_paragraph(line)
d.save(os.path.join(R, 'public/videos/Guiones_Videos_V0_V3_CDE_ITCHA.docx'))
print('ok', tot_t, tot_p, sum(len(b['modulos']) for b in B), 'modulos')
