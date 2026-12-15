# Optimización de tests y typecheck

**Fecha:** 14/12/2026 · **Commits:** `cc4816aa` (cambio) y `46d44b56` (documentación) · **Estado:** en `main`

## Resumen

Los tests consumían hasta 19 GB de RAM porque cada proceso de Jest repetía el chequeo de tipos de todo el proyecto. Ahora los tipos se chequean con `tsc --noEmit` antes de los tests, Jest solo los ejecuta, y hay un máximo de 4 procesos. Se corren los mismos tests y un error de tipos sigue frenando `pnpm test`.

## Cómo era antes y por qué era peor

- **Un proceso por núcleo.** En una notebook de 32 núcleos, Jest abría 31 procesos.
- **El mismo trabajo repetido.** Cada proceso armaba el programa de TypeScript completo y chequeaba los tipos por su cuenta.
- **El consumo crecía con el equipo.** Cuantos más núcleos tenía la máquina, más copias del mismo chequeo convivían en memoria.
- **Riesgo en el día a día.** Con 19 GB ocupados solo por los tests unitarios de la API, queda poco margen para el editor, el servidor de desarrollo o el navegador, y en un equipo con menos memoria la corrida puede no entrar.

La web tenía una versión menor del problema: Vitest abría 35 procesos y usaba 2,7 GB para tardar casi lo mismo que con 4.

## Qué se cambió

| Cambio | Dónde | Para qué |
|---|---|---|
| `tsc --noEmit` al principio de `pnpm test` | `apps/api/package.json` | Chequear los tipos completos (código y tests) antes de ejecutar nada |
| `isolatedModules` en Jest | `apps/api/test/tsconfig.jest.json` (nuevo) | Que cada proceso solo convierta archivos a JavaScript |
| `maxWorkers: 4` | `jest-unit.json`, `jest-src.json`, `vitest.config.mts` | Que la memoria no crezca con la cantidad de núcleos |

El build y el código de la aplicación no cambiaron: son cinco archivos de configuración.

## Qué mejoró

### En la máquina de desarrollo

| | Antes | Ahora |
|---|---|---|
| RAM, tests de la API | 19 GB | 3,4 GB (unas 5 veces menos) |
| Tiempo, tests de la API | 88 s (solo los unitarios) | 31 s (`pnpm test` completo) |
| RAM, tests de la web | 2,7 GB | 1 GB |
| Tiempo, tests de la web | casi igual con más procesos | 11 s |

Medido al hacer el cambio, en una notebook de 32 núcleos.

### En CI (GitHub Actions)

Duración de los pasos del job de la API, promedio de 5 corridas exitosas en `main` antes y 5 después:

| Paso | Antes | Ahora |
|---|---|---|
| Tests | ~97 s (83 a 103) | ~50 s (39 a 65) |
| Typecheck | ~22 s | ~19 s (sin cambio relevante) |

El paso de tests tarda cerca de la mitad, incluso con el chequeo de tipos que ahora incluye.

## Qué no se perdió

- **Los mismos tests:** 317 suites y 4545 tests en la API; 151 archivos y 2102 tests en la web.
- **El control de tipos:** se probó con un error a propósito y `pnpm test` falló como antes (exit 2).
- **Las redes de CI y deploy:** ambos siguen corriendo el typecheck por separado.
- **Los tests e2e** no se tocaron.

## A tener en cuenta

- **Correr Jest a mano ya no chequea tipos** (`pnpm test:unit` o `pnpm exec jest ...`). Para eso está `pnpm typecheck` o `pnpm test`.
- **No hay que sacar** el tope de procesos, el `tsc` previo ni `isolatedModules`. Está documentado en `apps/api/CLAUDE.md`.
- **Las ramas abiertas** reciben la mejora recién cuando traen `main`.
- **Detalle pendiente, menor:** en CI los tipos se chequean dos veces (el paso `Typecheck` y otra vez dentro de `pnpm test`). Cuesta unos 20 s por corrida y se puede ajustar.

## Antecedente: deploy más rápido (08/10)

En un cambio anterior (`9b46e534`), `deploy.sh` dejó de repetir en la máquina local el typecheck y los tests cuando CI ya estaba en verde para el mismo commit.

- **Antes:** unos 10 minutos repitiendo lo que CI ya había validado.
- **Ahora:** el deploy baja de unos 15 a unos 5 minutos.
- **Seguridad:** si no se puede consultar CI, los tests se corren localmente como antes. `DEPLOY_TESTS_LOCALES=1` los fuerza.
