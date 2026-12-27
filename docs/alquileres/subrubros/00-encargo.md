# Encargo común para el estudio por subrubro

Órbita es un software argentino para negocios chicos (sitio propio + panel). El módulo **Alquileres** atiende
20 subrubros con tres modos de reserva: por hora (`cancha`), por bloque (`bloque`) y por período (`estadia`,
por noche o por mes). Hoy el panel es casi igual para todos los subrubros de un modo: solo cambian las palabras.
La pregunta: **¿qué le falta a cada subrubro y qué módulos (pantallas o funciones prendibles) debería tener
que otros no tengan?**

## Cómo trabajar
- Poné el punto de vista del **dueño** de ese negocio en Argentina, y el de quien reserva.
- Mirá el código real antes de decir que algo falta. Rutas, desde la raíz del worktree:
  - `apps/web/src/modules/alquileres/datos/index.ts` (rubros, tipos, datos de ejemplo)
  - `apps/web/src/modules/alquileres/admin/navegacion.ts` y `admin/` (panel), `storefront/` (sitio)
  - `apps/api/src/reservas/README.md`, `apps/api/src/reservas/` y los modelos `Reserva*` de `apps/api/prisma/schema.prisma`
  - Estudios previos en `docs/alquileres/`: `estudio-sistemas-similares.md`, `ideas-novedosas-2026-12-23.md`, `revision-2026-12-25.md`
- Buscá en la web 2 a 4 sistemas que usen negocios de ese subrubro (locales primero). Citá la URL de lo que afirmes.
  Lo que no puedas confirmar, marcalo «no confirmado». Lo que sea criterio tuyo, «criterio propio».
- **Solo lectura.** No edites código, no corras servidores, pruebas, instalaciones ni nada contra una base. No leas `.env`.
  Lo único que escribís es tu informe.
- Estás solo: no lances otros agentes. La PC es limitada: pocos procesos.

## Formato del informe (máximo 180 líneas, español claro)
1. **Un día en este negocio**: qué hace el dueño de la mañana a la noche (5-8 líneas).
2. **Qué ya resuelve Órbita** para este subrubro, con archivo:línea. Distinguí lo que anda en un negocio real de lo que
   es solo demo.
3. **Qué falta**, tabla: función | subrubro | por qué importa | quién la tiene (URL) | dato nuevo que hay que guardar |
   ¿se puede con lo que ya guarda la API? | tamaño (chico/medio/grande) | prioridad (imprescindible / útil / después).
4. **Módulos propios**: qué pantallas o funciones deberían aparecer SOLO en este subrubro, y cuáles de las actuales
   le SOBRAN y habría que esconder.
5. **Diferencias entre los subrubros de tu grupo**: ¿alcanza un mismo conjunto o necesitan conjuntos distintos?
6. **Las 3 que haría primero** y por qué, con cómo se ven en pantalla (2-3 líneas cada una).
7. **Qué no haría** y por qué.
