# Alquileres · canchas C3: precios por horario, calculados en el servidor — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que un negocio por hora pueda cargar en su panel real descuentos y recargos por franja horaria ("Precios por horario"), que el sitio muestre el precio de cada horario y que el servidor cobre exactamente ese número.

**Architecture:** las reglas son del negocio (como el turno y los extras): viven en `ReservaConfig.datos.alquileres.reglasPrecio` y se copian a `datos.reglasPrecio` de cada cancha, que es de donde las lee el servidor. El motor compartido (`apps/api/src/reservas`) suma una función pura nueva, `dominio/precio-por-horario.ts`, que porta tal cual `precioTurnosSeguidos` de `apps/web/src/lib/reservas/precio.ts`, y `resolverPedido` la usa solo para un recurso `CANCHA` que tenga reglas. Sin reglas, nada cambia.

**Tech Stack:** NestJS + Jest (API); Next.js + Vitest (web).

**Spec:** `docs/superpowers/specs/2026-11-28-alquileres-canchas-design.md` (etapa C3).

## Global Constraints

- **Es cambio del motor compartido.** Mateo y Ale se enteran antes de que llegue a `main` (lo avisa Alan). En la rama se puede trabajar; el push espera ese aviso.
- Turnos y Gimnasio no cambian: sus recursos no son `CANCHA` o no tienen `datos.reglasPrecio`. Sus tests (API y web) quedan en verde.
- Sin migraciones: las reglas van en el JSON `datos` del recurso y de la config.
- Mismo algoritmo y mismo redondeo que el front: el ajuste de cada turno sobre su tramo, **redondeado a cien por tramo** (`redondearCien`, `conAjuste` sin coma flotante). La tarifa por hora se deriva del precio del turno igual que en `mapear.ts`: `Math.round(precio × 60 / duración)`.
- Días: el panel guarda las reglas con **0 = lunes**; el motor usa **0 = domingo**. La conversión es `(díaDomingoCero + 6) % 7`.
- Al reprogramar no se recalcula el precio (política del motor: solo los alojamientos).
- Commits en `feat/alquileres-backend`, con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No se pushea.

## Review Focus

1. **Un mismo turno, el mismo total en el sitio, en el panel y en el servidor**, también con dos o tres turnos seguidos que cruzan el borde de una franja, y con turnos de 90 minutos. → Task 1 y Task 2.
2. **Una regla mal guardada en `datos`** (un día que no es número, un ajuste de texto) no rompe la reserva: se ignora esa regla. → Task 1.
3. **Una cancha sin reglas** cobra exactamente lo de antes (precio × turnos + extras). → Task 2.
4. **Quitar todas las reglas** las borra de la config y de cada cancha. → Task 3.
5. **Un recurso de Turnos o Gimnasio** con un `datos.reglasPrecio` cualquiera no cambia de precio: solo cuenta en `CANCHA`. → Task 2.

---

### Task 1: El precio por horario en el motor (puro)

**Files:** Create `apps/api/src/reservas/dominio/precio-por-horario.ts` y su `precio-por-horario.spec.ts`.

**Produces:** `ReglaDePrecio`, `reglasDePrecio(datos: unknown): ReglaDePrecio[]`, `diaLunesCero(diaDomingoCero: number): number`, `precioConReglas(precioTurno: number, duracionTurno: number, turnos: number, fecha: string, inicioMinutos: number, reglas: ReglaDePrecio[]): number | null` (null sin reglas), y las piezas que porta del front (`redondearCien`, `conAjuste`, `ajusteDe`, `precioPorHora`, `precioTurnosSeguidos`).

- [ ] Tests primero: los mismos casos de `apps/web/src/lib/reservas/__tests__/precio.test.ts` (franja que aplica, ajuste sin coma flotante, turnos que cruzan una franja, turnos de 90); la conversión de días (un domingo es el 6 del panel); `reglasDePrecio` descarta lo mal formado y tope de 50 reglas; `precioConReglas` sin reglas es null y con una regla que no aplica da precio × turnos (37.500 la hora en turnos de 90: 56.300 por turno).
- [ ] Verlos fallar, implementar, verlos pasar: `pnpm exec jest --config ./test/jest-unit.json --maxWorkers=2 precio-por-horario`.
- [ ] Commit — `feat(reservas): el precio por horario de una cancha, en el motor`

### Task 2: `resolverPedido` cobra con las reglas de la cancha

**Files:** Modify `apps/api/src/reservas/reservas.service.ts`; Test `apps/api/test/unit/reservas.service.unit-spec.ts`.

- [ ] Tests: una cancha con una regla de −20 % de 10 a 12 los martes cobra 6.400 (8.000 −20 %) y la seña sale de ese total; dos turnos que cruzan la franja cobran cada uno con la suya; sin reglas, como antes; un recurso que no es `CANCHA` con `datos.reglasPrecio` cobra como antes.
- [ ] Implementar: en `resolverPedido`, para `recurso.tipo === 'CANCHA'`, `precioConReglas(base, reglas.duracionBase, unidades, pedido.fecha, m, reglasDePrecio(recurso.datos))`; si da un número, `precioTotal(eseNúmero, 1, extras)`.
- [ ] `pnpm exec jest --config ./test/jest-unit.json --maxWorkers=2 reservas gimnasio turnos alquileres` → PASS; `pnpm exec tsc --noEmit` → sin salida. README del motor: una línea en la sección de precios.
- [ ] Commit — `feat(reservas): una cancha con precios por horario cobra con ellos`

### Task 3: El panel real guarda los precios por horario

**Files:** `datos/origen/escribir.ts` (`configDeCambio`, `recursoDeCancha`), `datos/origen/mapear.ts` (`alquileresDeConfig`, `negocioDeApi`), `datos/origen/api.ts` (`configurarCanchas`, `alDia`), `admin/navegacion.ts` (sale `precios` de `SIN_API`; Horarios va después de Precios), `admin/Panel.tsx` (`precios` con `kForm`); tests de cada uno.

- [ ] Tests: `configDeCambio({ reglasPrecio })` → `datos.alquileres.reglasPrecio`; `[]` también se guarda; `recursoDeCancha` con reglas las pone en `datos.reglasPrecio` y sin reglas no pone la clave; guardar reglas escribe la config y reescribe todas las canchas; una cancha sin las reglas del negocio cuenta como desfasada; `negocioDeApi` lee las reglas de la config (si no, de la primera cancha); el menú real de canchas suma "Precios por horario" antes de Horarios.
- [ ] Implementar; `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres` → PASS; `tsc --noEmit` y `eslint` → sin errores.
- [ ] Commit — `feat(alquileres): los precios por horario en el panel real de canchas`

### Task 4: Probarlo contra dev y documentar

- [ ] Local contra dev (`canchas-prueba`): cargar una franja de −20 % en el panel; el sitio muestra el precio con descuento en esos horarios; reservar uno de esos y uno que cruza la franja: el total que muestra el sitio es el que devuelve la API. Quitar la franja. Dev queda como estaba.
- [ ] Entrada de Auditoría (`canchas-precios-por-horario`) con capturas; la tarea del plan del módulo del 10/11 marcada; la fila de canchas del plan de producción al día.
- [ ] Commit — `docs(alquileres): canchas C3 en la Auditoría y en el plan`
