# Aula virtual · Capacitación virtual de 24 horas · CDE-ITCHA

Aula en línea del Instituto Tecnológico de Chalatenango (ITCHA) y la Iniciativa DINAMICA. El curso dura 24 horas: inducción, tres etapas (Creación, Formalización y Consolidación), videos, actividades, talleres, práctica de campo y tres cuestionarios.

Los datos viven en el servidor (SQLite). Participantes y tutor entran desde cualquier dispositivo con el mismo enlace.

## Quién entra

- **Participante:** cualquier persona se registra con cualquier correo. No hay lista de correos ni restricción de dominio. Al registrarse entra al aula y recibe un código para volver a entrar desde otro dispositivo. El enlace `/?codigo=IT-XXXXXX` solo rellena el código.
- **Tutor:** una sola persona, Jaime Rivera, valida los OK y las horas. Su clave se genera al arrancar y queda fuera del repositorio. La pantalla es «Tutor: Jaime Rivera».

## Cómo agregar participantes

La persona abre el enlace del curso, escribe su nombre, cualquier correo y su cargo, y pulsa **Registrarme y entrar**. El tutor también puede dar de alta a alguien en **Participantes**; el correo tampoco se filtra por dominio.

Hay tres fichas de demostración, marcadas **Demo**: Ana Demo García, Luis Demo Hernández y Carmen Demo Martínez. No son personas reales.

## Bloques

Cada etapa es un bloque de 8 horas. El participante, en orden y a su ritmo:

1. Ve el video del bloque.
2. Abre el manual (enlace que configura el tutor).
3. Pulsa OK. El tutor valida ese OK en Seguimiento.
4. Registra las horas de práctica o trabajo externo (0 a 8). El tutor anota cuántas valida.

La ruta muestra, por bloque y en total, las horas registradas y las horas validadas, y si el OK ya fue validado.

## Reglas

- Solo el tutor acredita videos, actividades, talleres, práctica y la nota oficial del cuestionario.
- El cuestionario se califica en el servidor. Hay dos intentos y la nota mínima es 7/10. La clave de respuestas no sale del servidor.
- La evidencia se sube como archivo o como enlace y se guarda en el servidor.
- El diploma se crea solo cuando las horas **validadas** suman 24 y las tres notas oficiales están en 7 o más. El folio es `CDE-ITCHA-CV24-AAAA-NNNN`. Se puede imprimir y descargar en PDF. Las horas que el participante registra no bastan: cuentan las que el tutor valida.
- Si el tutor no ha puesto el enlace de un video, el participante ve «Video en preparación».

## Arranque

Requiere Node.js 22 o superior y Google Chrome (para el PDF del diploma).

```bash
./scripts/iniciar.sh
```

La variable `PORT` cambia el puerto (18771 por defecto). `TUTOR_PASSWORD`, si se define antes del primer arranque, fija la clave; si no, el servidor genera una y la escribe en `data/tutor.clave`.
