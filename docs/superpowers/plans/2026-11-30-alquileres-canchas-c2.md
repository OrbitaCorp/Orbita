# Alquileres · canchas C2: el sitio reserva una cancha de verdad — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que el sitio público de un negocio por hora (`<slug>.orbita.site`) muestre los horarios libres que da el servidor, deje reservar uno o varios turnos seguidos con extras, y que esa reserva se pueda ver y cancelar con su enlace personal.

**Architecture:** ni la API ni el motor se tocan: todo lo que hace falta ya está en las rutas públicas (`/storefront/:slug/reservas/...`). El sitio real (`storefront/SitioReal.tsx`) sigue usando las pantallas de la demo (`Home`, `Reserva`), y para canchas les pasa dos cosas nuevas: los horarios de una cancha en un día como los da el servidor (no se calculan en el navegador: el sitio no conoce las reservas ajenas) y cómo mandar el pedido de un turno. Lo que se le pide a la API se arma en funciones puras (`datos/origen/escribir.ts`, `mapear.ts`) y lo manda `datos/origen/sitio.ts`.

**Tech Stack:** Next.js pages router + Vitest; Playwright para la verificación local.

**Spec:** `docs/superpowers/specs/2026-11-28-alquileres-canchas-design.md` (etapa C2).

## Global Constraints

- **Nada en `apps/api`**, ninguna migración. Si falta algo en la ruta pública, se frena y se avisa (es del motor compartido).
- **La estadía no cambia:** su sitio, su reserva y su "Mi reserva" hacen los mismos pedidos y muestran lo mismo. Sus tests no se editan.
- **La demo no cambia** (`/alquileres-demo`): sigue calculando todo en el navegador, con seña simulada.
- Salones (`tipo === 'bloque'`) siguen sin sitio real.
- La reserva del sitio es **en un paso** (`POST /reservar`), con clave de idempotencia y `datos: { canal: 'sitio' }`. Sin retención.
- **Un pedido de horarios por cancha y día**, recién cuando hace falta (la API corta a los 60 pedidos por minuto por IP). Lo ya pedido no se vuelve a pedir, salvo después de reservar o de un 409.
- No se cobra online: no hay paso de pago en el sitio real. La seña se coordina después.
- Ningún módulo importa a otro. Nada nuevo en `lib/reservas` ni en `design-system/reservas`.
- Textos en castellano rioplatense, con las palabras del rubro.
- Máquina de Alan: un comando pesado por vez; Vitest con `--maxWorkers=2`. En PowerShell, `pnpm` es `& "$env:APPDATA\npm\pnpm.cmd"`, siempre desde `apps/web`.
- Commits en `feat/alquileres-backend`, terminados en `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. **No se pushea.**

## Review Focus

1. **Un horario que el servidor da por tomado nunca se ofrece**, y uno que ya pasó tampoco: las franjas salen de la API tal cual. → Task 1 y Task 3.
2. **El horario se ocupó mientras la persona escribía sus datos (409):** vuelve al paso del horario, con los horarios de ese día pedidos de nuevo, y el mensaje de la API a la vista. → Task 2 y Task 4.
3. **Doble toque en "Confirmar" o reintento después de un corte:** la misma clave, una sola reserva. → Task 4.
4. **Un día cerrado, bloqueado o más allá de la anticipación máxima:** no se puede elegir o dice que no hay horarios; nunca una grilla vacía sin explicación. → Task 3.
5. **Una reserva de estadía abierta con "Mi reserva"** se ve igual que antes; una de cancha muestra día y horario, no "entrada, salida y noches". → Task 5.

---

### Task 1: El pedido de un turno y los horarios del servidor (puro)

**Files:**
- Modify: `apps/web/src/modules/alquileres/datos/origen/escribir.ts`
- Modify: `apps/web/src/modules/alquileres/datos/origen/mapear.ts`
- Test: `.../__tests__/escribir.test.ts`, `.../__tests__/mapear.test.ts`

**Interfaces:**
- Produces:
  - `interface PedidoDeTurno { unidadId: string; fecha: string; inicio: number; duracionMin: number; extras: string[]; nombre: string; telefono: string; email: string; notas: string; clave: string }` (en `escribir.ts`).
  - `pedidoDeTurnoDelSitio(p: PedidoDeTurno): Reservar` → `{ modulo: 'ALQUILERES', recursoId, fecha, inicioMinutos, duracionMinutos, extras (solo si hay), clave, cliente: { nombre, telefono, email? }, notas?, datos: { canal: 'sitio' } }`, todo recortado como `pedidoDelSitio`.
  - `franjasDeApi(d: DisponibilidadDia): Franja[]` en `mapear.ts` (`Franja` de `@/lib/reservas/disponibilidad`: `{ inicio, fin, libre }`): una por franja del servidor, `libre` si `libres > 0`; un día `cerrado` da `[]`.
  - `negocioDelSitio`: en un negocio por hora la dirección es la que cargó en su panel (`publico.direccion`); en la estadía, la de la primera propiedad, como hoy.

- [ ] **Step 1: Tests que fallan**

```ts
// escribir.test.ts
it('el pedido de un turno desde el sitio: el día, la hora, la duración total y los extras, sin precio', () => {
  expect(pedidoDeTurnoDelSitio({ unidadId: 'u1', fecha: '2026-12-05', inicio: 1260, duracionMin: 120, extras: ['luz'], nombre: ' Leo Paz ', telefono: ' 0000 55-0102 ', email: '', notas: '', clave: 'k1' }))
    .toEqual({ modulo: 'ALQUILERES', recursoId: 'u1', fecha: '2026-12-05', inicioMinutos: 1260, duracionMinutos: 120, extras: ['luz'], clave: 'k1', cliente: { nombre: 'Leo Paz', telefono: '0000 55-0102' }, datos: { canal: 'sitio' } })
})
it('sin extras no manda la lista; el email y la nota, solo si los escribieron', () => { /* extras: [] → sin la clave; email 'a@b.com' y notas 'Somos 10' → cliente.email y notas */ })

// mapear.test.ts
it('franjasDeApi: las franjas del servidor tal cual, libres si queda lugar', () => {
  expect(franjasDeApi({ fecha: '2026-12-05', recursoId: 'c1', duracionMinutos: 60, cerrado: false, franjas: [{ inicioMinutos: 1200, finMinutos: 1260, libres: 1, cupo: 1, seguidas: 2 }, { inicioMinutos: 1260, finMinutos: 1320, libres: 0, cupo: 1 }] }))
    .toEqual([{ inicio: 1200, fin: 1260, libre: true }, { inicio: 1260, fin: 1320, libre: false }])
})
it('un día cerrado no tiene franjas', () => { /* cerrado: true → [] */ })
it('el sitio de un negocio por hora muestra la dirección que cargó en su panel', () => {
  // negocioDelSitio con subrubros ['canchas'], config.publico { direccion: 'Av. Brasil 120' }, una CANCHA → negocio.direccion 'Av. Brasil 120'
})
it('el sitio de un alojamiento sigue con la dirección de su primera propiedad', () => { /* como hoy */ })
```

- [ ] **Step 2: Verlos fallar** — `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres/datos/origen/__tests__` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verlos pasar** — el mismo comando → PASS; `pnpm exec tsc --noEmit` → sin salida.
- [ ] **Step 5: Commit** — `feat(alquileres): el pedido de un turno desde el sitio y los horarios del servidor`

---

### Task 2: El sitio le pide a la API los horarios y manda el turno

**Files:**
- Modify: `apps/web/src/modules/alquileres/datos/origen/sitio.ts`
- Test: `.../__tests__/sitio.test.ts`

**Interfaces:**
- Consumes: `pedidoDeTurnoDelSitio`, `franjasDeApi` (Task 1); `sitio(slug).disponibilidad` y `.reservar` (`@/lib/reservasApi/cliente`).
- Produces:
  - `horariosDelSitio(slug: string, unidadId: string, fecha: ISO): Promise<Franja[]>` — un pedido; tira con el mensaje de la API si falla.
  - `reservarTurnoEnSitio(slug: string, p: PedidoDeTurno): Promise<ResultadoDelPedido>` — no tira; igual que `reservarEnSitio` (`ocupado` en un 409).
  - `hechaDeApi(r, huespedes, tipo: TipoAlquiler = 'estadia')`: la reserva con la forma de las pantallas según el modo (en cancha: `fecha`, `inicio`, `fin`).

- [ ] **Step 1: Tests que fallan** (con el mismo armado de mocks de `sitio.test.ts`)

```ts
describe('horariosDelSitio', () => {
  it('pide la disponibilidad de esa cancha ese día, una sola vez, y devuelve las franjas del servidor', async () => { /* disponibilidad llamado con { modulo: 'ALQUILERES', recursoId: 'c1', fecha: '2026-12-05' } */ })
  it('si la API falla, llega su mensaje', async () => { /* rejects.toThrow('Las reservas están en pausa.') */ })
})
describe('reservarTurnoEnSitio', () => {
  it('manda el turno con su clave y devuelve la reserva con el día y el horario, su código y su token', async () => { /* hecha.reserva toMatchObject { unidadId, fecha, inicio: 1260, fin: 1380, total }, codigo, token, pendiente */ })
  it('si el horario se ocupó (409), avisa con el mensaje de la API y marca que hay que elegir otro', async () => {})
  it('sin conexión no tira: explica que se puede reintentar sin duplicar', async () => {})
})
```

- [ ] **Step 2: Verlos fallar** — `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres/datos/origen/__tests__/sitio.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** Los tests existentes de `reservarEnSitio` y `cargarSitio` no se tocan.
- [ ] **Step 4: Verlos pasar** — el mismo comando → PASS.
- [ ] **Step 5: Commit** — `feat(alquileres): el sitio pide los horarios de una cancha y manda el turno`

---

### Task 3: La pantalla de reserva con los horarios del servidor

**Files:**
- Modify: `apps/web/src/modules/alquileres/storefront/Reserva.tsx`
- Create: `apps/web/src/modules/alquileres/storefront/horarios.ts` (lo puro)
- Test: `apps/web/src/modules/alquileres/storefront/__tests__/horarios.test.ts`

**Interfaces:**
- Produces (en `horarios.ts`):
  - `type EstadoHorarios = { estado: 'cargando' } | { estado: 'error'; mensaje: string } | { estado: 'listo'; franjas: Franja[] }`
  - `interface HorariosDelSitio { de(unidadId: string, fecha: ISO): EstadoHorarios | null; pedir(unidadId: string, fecha: ISO): void }` — `de` devuelve `null` si todavía no se pidió.
  - `claveDeHorarios(unidadId, fecha): string`.
  - `soloLoQueViene(franjas: Franja[], fecha: ISO, hoy: ISO, ahora: number): Franja[]` — de hoy, saca las que ya empezaron (por si el servidor las manda); de otro día, todas.
  - `proximosLibres(franjas: Franja[], cuantos: number): Franja[]`.
- `Reserva` acepta dos props nuevas, solo del sitio real por hora:
  - `horarios?: HorariosDelSitio`
  - `enviarTurno?: (p: Omit<PedidoDeTurno, 'clave'>) => Promise<ResultadoDelPedido>`

**Comportamiento con `horarios` (cancha en el sitio real):**
- Al tener cancha y día elegidos, un efecto llama `horarios.pedir(cancha, día)`. Las franjas del paso "Elegí día y horario" son las del servidor (`soloLoQueViene`), no `franjasDelDia`.
- Mientras carga: "Buscando horarios…" (`role="status"`). Si falla: el mensaje y un botón "Probar de nuevo". Sin franjas: "Ese día no hay horarios para reservar."; con franjas pero ninguna libre: "Ese día ya no quedan horarios libres. Probá con otro día."
- El calendario no deja elegir un día pasado, uno cerrado según el horario del negocio, ni uno más allá de `ultimoDia`.
- Sin paso de pago (`conSena` es falso en el sitio real, también en cancha). El botón final dice "Pedir la reserva" si el negocio confirma a mano, y si no "Confirmar reserva", como en la estadía.
- Confirmar llama `enviarTurno({ unidadId, fecha, inicio: hora, duracionMin: negocio.duracionMin * seguidas, extras, nombre, telefono, email, notas })`. Si `ocupado`: se borra la hora elegida, se vuelve al paso del horario y queda a la vista el mensaje de la API.
- La confirmación (`ConfirmacionReal`) de un turno muestra la cancha, "sábado 5 de diciembre · 21:00 a 23:00", los extras, el total, la seña y el resto; no muestra "Huéspedes". Dice "El horario queda tomado a tu nombre". "Agregar al calendario" arma el evento con hora (`inicio` y `fin` de `EventoICS`).

- [ ] **Step 1: Tests que fallan** (`horarios.test.ts`)

```ts
it('soloLoQueViene: de hoy saca los turnos que ya empezaron; de otro día no saca nada', () => {
  const fs = [{ inicio: 600, fin: 660, libre: true }, { inicio: 660, fin: 720, libre: true }]
  expect(soloLoQueViene(fs, '2026-12-05', '2026-12-05', 640)).toEqual([fs[1]])
  expect(soloLoQueViene(fs, '2026-12-06', '2026-12-05', 640)).toEqual(fs)
})
it('proximosLibres: los primeros libres, en orden', () => { /* [ocupada, libre, libre, libre] con cuantos 2 → las dos primeras libres */ })
it('claveDeHorarios distingue cancha y día', () => { /* 'c1|2026-12-05' */ })
```

- [ ] **Step 2: Verlos fallar** — `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres/storefront` → FAIL.
- [ ] **Step 3: Implementar** `horarios.ts` y los cambios de `Reserva.tsx`. En la demo (sin `horarios`) no cambia ninguna línea de comportamiento.
- [ ] **Step 4: Verlos pasar** — el mismo comando → PASS; `pnpm exec tsc --noEmit` → sin salida; `pnpm exec eslint src/modules/alquileres/storefront` → sin errores.
- [ ] **Step 5: Commit** — `feat(alquileres): la reserva del sitio muestra los horarios que da el servidor`

---

### Task 4: El sitio real de un negocio por hora

**Files:**
- Modify: `apps/web/src/modules/alquileres/storefront/SitioReal.tsx`
- Modify: `apps/web/src/modules/alquileres/storefront/Home.tsx` (sección `Canchas` y `Ubicacion`)

**Interfaces:**
- Consumes: `horariosDelSitio`, `reservarTurnoEnSitio` (Task 2); `HorariosDelSitio`, `claveDeHorarios`, `soloLoQueViene`, `proximosLibres` (Task 3).
- Produces: `Home` acepta `horarios?: HorariosDelSitio`.

**Comportamiento:**
- `SitioReal` deja pasar un negocio por hora que tenga al menos una cancha (hoy solo deja pasar la estadía). Un negocio de salones, o uno sin nada cargado, sigue viendo "Todavía no hay nada publicado para reservar".
- Guarda los horarios pedidos por `claveDeHorarios`. `pedir` no repite un pedido que está en curso o ya llegó; uno que falló se puede volver a pedir.
- `enviarTurno`: misma idea que `enviar` (una clave por intento, con la firma `cancha|día|hora|duración|extras`). Hecha la reserva o con un 409, se olvidan los horarios de esa cancha ese día (se vuelven a pedir).
- `Home` en el sitio real por hora: los "próximos horarios" de cada cancha son los de **hoy** según el servidor (un pedido por cancha, al entrar); si no queda ninguno hoy o todavía no llegaron, la tarjeta muestra solo "Más horarios". La demo sigue como está.
- `Ubicacion` en el sitio real por hora: sin mapa (no hay coordenadas cargadas); si hay dirección, se muestra con un enlace a Google Maps (`https://www.google.com/maps/search/?api=1&query=<dirección>`, en pestaña nueva). Sin dirección, solo los horarios.
- El `Marco` de carga usa el modo del negocio en `data-tipo` cuando ya lo sabe.

- [ ] **Step 1: Implementar** (no hay tests de componentes en el módulo: esto se verifica en el navegador, Task 7).
- [ ] **Step 2: Verificar** — `pnpm exec tsc --noEmit` → sin salida; `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres` → PASS; `pnpm exec eslint src/modules/alquileres` → sin errores.
- [ ] **Step 3: Commit** — `feat(alquileres): el sitio real de un negocio por hora reserva de verdad`

---

### Task 5: "Mi reserva" de un turno

**Files:**
- Modify: `apps/web/src/modules/alquileres/storefront/MiReserva.tsx`
- Modify: `apps/web/src/modules/alquileres/storefront/horarios.ts` (lo puro)
- Test: `apps/web/src/modules/alquileres/storefront/__tests__/horarios.test.ts`

**Interfaces:**
- Produces: `esTurno(recurso: { tipo: string } | null, negocio: { tipo: TipoAlquiler } | null): boolean` — verdadero si el recurso de la reserva es `CANCHA`, o si no vino el recurso y el negocio es por hora.

**Comportamiento:** con una reserva de turno, la página muestra "Día" (fecha larga) y "Horario" ("21:00 a 23:00") en vez de Entrada, Salida, Estadía y Huéspedes; los extras si tiene; el `.ics` con hora; "Hacer otra reserva" y el inicio llevan a las rutas del modo cancha; el mensaje de WhatsApp dice el día y la hora. Cancelar funciona igual (misma ruta y misma política). Con una estadía, todo como hoy.

- [ ] **Step 1: Tests que fallan**

```ts
it('esTurno: lo dice el recurso de la reserva; si no vino, el modo del negocio', () => {
  expect(esTurno({ tipo: 'CANCHA' }, null)).toBe(true)
  expect(esTurno({ tipo: 'ALOJAMIENTO' }, { tipo: 'cancha' })).toBe(false)
  expect(esTurno(null, { tipo: 'cancha' })).toBe(true)
  expect(esTurno(null, { tipo: 'estadia' })).toBe(false)
  expect(esTurno(null, null)).toBe(false)
})
```

- [ ] **Step 2: Verlo fallar**, **Step 3: Implementar**, **Step 4: Verlo pasar** — `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres/storefront` → PASS; `pnpm exec tsc --noEmit` → sin salida.
- [ ] **Step 5: Commit** — `feat(alquileres): Mi reserva muestra un turno con su día y su horario`

---

### Task 6: El panel se pone al día solo al volver a la pestaña

**Files:**
- Modify: `apps/web/src/modules/alquileres/datos/origen/api.ts` (`useDatos`)
- Test: `.../__tests__/api.test.ts`

**Interfaces:**
- Produces: `hayQueRefrescar(visible: boolean, msDesdeLaCompleta: number, cargado: boolean): boolean` — verdadero si la pestaña está a la vista, el panel ya cargó y la última carga completa tiene más de dos minutos (la misma vara que `modoDeRecarga`).

**Comportamiento:** al volver a la pestaña del panel (`visibilitychange` a visible), si `hayQueRefrescar`, se hace una carga completa sin pasar por la silueta. Así una reserva que entró por el sitio aparece en la agenda sin que el dueño tenga que recargar. Si esa carga falla, no se muestra ningún error: queda lo que había.

- [ ] **Step 1: Test que falla**

```ts
it('hayQueRefrescar: solo con la pestaña a la vista, el panel cargado y más de dos minutos desde la última carga completa', () => {
  expect(hayQueRefrescar(true, 121_000, true)).toBe(true)
  expect(hayQueRefrescar(true, 60_000, true)).toBe(false)
  expect(hayQueRefrescar(false, 500_000, true)).toBe(false)
  expect(hayQueRefrescar(true, 500_000, false)).toBe(false)
})
```

- [ ] **Step 2: Verlo fallar**, **Step 3: Implementar**, **Step 4: Verlo pasar** — `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres/datos/origen/__tests__/api.test.ts` → PASS; `pnpm exec tsc --noEmit` → sin salida; `pnpm exec eslint src/modules/alquileres/datos` → sin errores.
- [ ] **Step 5: Commit** — `feat(alquileres): el panel se pone al día al volver a la pestaña`

---

### Task 7: Probarlo entero contra dev y dejarlo documentado

**Files:**
- Create: capturas en `apps/web/public/auditoria/modulos/alquileres/` (`canchas-sitio-1280.webp`, `canchas-sitio-390.webp`, `canchas-sitio-reserva-1280.webp`)
- Modify: `apps/web/src/modules/superadmin/modulos/entradas.ts` (entrada nueva al final), `apps/web/src/modules/superadmin/modulos/plan.ts` (la tarea del 01/12 "Sitio: reservar una cancha…"), `docs/superpowers/plans/2026-11-23-alquileres-en-produccion.md` (la fila de Canchas)

- [ ] **Step 1: Levantar la API y el front en local** (previews `backend-alquileres` y `frontend-alquileres`), contra dev.
- [ ] **Step 2: Script de Playwright** en el scratchpad, sobre el sitio del negocio `canchas-prueba` (`http://canchas-prueba.orbita.local:3001/`), a 1280 y a 390, contando los pedidos a la API y registrando errores:
  1. La portada lista las canchas con su precio, y los próximos horarios de hoy son los que da el servidor (comparar con `GET /disponibilidad` de una cancha).
  2. Reservar: cancha → un día de la semana que viene → un horario libre → dos turnos seguidos → un extra → datos → confirmar. La confirmación muestra el código, el día y el horario, el total (igual al que devolvió la API) y el enlace "Ver mi reserva".
  3. Volver a entrar a ese día y esa cancha: ese horario ya figura tomado.
  4. Un horario que se ocupa en el medio: con la página en el paso de datos, reservar el mismo horario por la API desde otro contexto; al confirmar, la página vuelve al paso del horario con el mensaje de la API.
  5. "Mi reserva": muestra día y horario; cancelar; después dice que está cancelada.
  6. En el panel de `canchas-prueba` (sesión del dueño de prueba), la reserva del sitio aparece en la agenda como cancelada, con el canal "sitio".
  7. El sitio de `cabanas-prueba` (estadía) abre y muestra lo mismo que antes.
  8. Sin scroll horizontal.

  Expected: cada paso imprime lo que encontró y al final "errores: ninguno" (salvo el 409 buscado en el paso 4). Dev queda sin reservas de prueba en pie.
- [ ] **Step 3: Capturas** a webp y la **entrada de Auditoría** (`slug: 'canchas-sitio-real'`, `tipo: 'tarea'`, `quien: 'Alan'`): qué se puede hacer, lo que se decidió (un paso sin retención, horarios del servidor, sin mapa), lo que no entra (buscar por horario, reprogramar, seña online, precios por horario) y lo que quedó sin verificar.
- [ ] **Step 4: Todo en verde** — `apps/web`: `pnpm exec tsc --noEmit` → sin salida; `pnpm exec vitest run --maxWorkers=2` → PASS.
- [ ] **Step 5: Parar los previews. Commit** — `docs(alquileres): canchas C2 en la Auditoría y en el plan`

Subir a producción es aparte y con el OK de Alan. Es solo frontend, salvo el alta por hora de C1 (API), que sigue pendiente de `deploy.sh`.
