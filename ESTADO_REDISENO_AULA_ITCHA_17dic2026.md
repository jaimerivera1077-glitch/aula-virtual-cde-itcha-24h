# Aula virtual CDE-ITCHA 24 h · rediseño en 4 bloques · 17-dic-2026

Copia de trabajo: /workspace/aula_itcha_rediseno_17dic2026/ (la copia original /workspace/aula_itcha_b2df536_servidor_17dic2026/ no se modificó).
Base de datos: copia de data/aula.sqlite con P01–P05 (incluido P05 JAIME rivera). Se agregaron dos alumnos de prueba: P06 y P07.

## 1. Servidor y enlace temporal
- Servidor: node server/index.mjs, 127.0.0.1:18771 (PID en registros/servidor.pid).
- Túnel pinggy: https://crgyv-104-28-215-62.free.pinggy.net/ (alterno https://ixuwk-104-28-215-62.run.pinggy-free.link/), iniciado 12:03 CST, vence cerca de las 13:03 CST.
- Reconstruir materiales: python3 scripts/generar_materiales_17dic2026.py
- Prueba de punta a punta: python3 scripts/prueba_navegador_17dic2026.py http://127.0.0.1:18771

## 2. Paquetes
1. Índice: 4 bloques, 18 módulos, 12 h teóricas + 12 h prácticas (server/private/estructura_4_bloques.json, public/indice.html, vista «Índice del curso»).
2. Guías didácticas: public/guias/bloque-N.html y modulo-N-N.html; plantillas CH-1 a CH-11 en public/herramientas/ con Excel y Word de la caja.
3. Indicador de avance: server/avance.mjs; panel «Mi avance» del alumno y «Indicador de avance del participante» del tutor.
4. Guiones V0–V3: public/videos/guion_Vn.html y .md, más Guiones_Videos_V0_V3_CDE_ITCHA.md/.docx. Los 4 videos siguen «Video en preparación».
5. Autorregistro de horas prácticas: tabla horas_practicas; cuenta al registrarse; el tutor valida después.

No publicado ni compartido externamente.
