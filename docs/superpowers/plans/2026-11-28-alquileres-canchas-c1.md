# Alquileres · canchas C1: negocio real por hora y su panel — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que Superadmin pueda crear un negocio de Alquileres por hora (canchas, salas, boxes) y que su panel guarde en la API de reservas: canchas, extras, horario, reglas, reservas a mano y días bloqueados.

**Architecture:** el motor de reservas no se toca. La API solo abre el alta (`apps/api/src/platform`). En la web, lo que se escribe se decide en funciones puras (`datos/origen/escribir.ts`), lo manda `datos/origen/api.ts`, y `mapear.ts` lo lee de vuelta; el menú del panel real sale de `admin/navegacion.ts`. El turno y los extras son del negocio: viven en `ReservaConfig.datos.alquileres` y se copian a cada cancha.

**Tech Stack:** NestJS + Prisma + Jest (API); Next.js pages router + Vitest (web); Playwright para la verificación local.

**Spec:** `docs/superpowers/specs/2026-11-28-alquileres-canchas-design.md` (etapa C1 y decisiones de § 6).

## Global Constraints

- **Ninguna migración** y **ningún cambio en `apps/api/src/reservas`** (el motor compartido). Si una tarea parece pedirlo, se frena y se avisa.
- **La estadía no cambia:** sus tests siguen en verde sin editarlos, salvo el que hoy afirma que una cancha no se guarda (`escribir.test.ts`, "una cancha o un salón todavía no se guardan desde el panel real").
- Salones (`tipo === 'bloque'`) siguen sin guardarse desde el panel real.
- Ningún módulo importa a otro. Nada nuevo en `lib/reservas` ni en `design-system/reservas`.
- El precio de un turno que se guarda en `precio` es siempre **múltiplo de cien**: `redondearCien(tarifaHora × duracionMin / 60)`.
- Clave nueva en la config: `datos.alquileres = { turno: { duracionMin, pasoMin, maxFranjas }, extras: Extra[] }`. La dirección: `datos.publico.direccion`. Al escribir `datos` se conserva todo lo demás que tenga.
- Día de la semana: en el front **0 = lunes**; en la API **0 = domingo**. Conversión: `(d + 1) % 7` hacia la API (la inversa ya está en `aperturaDeHorario`).
- Textos en castellano rioplatense, con las palabras del rubro (`palabrasDe(negocio)`).
- Máquina de Alan: un comando pesado por vez. Jest: `pnpm exec jest --config ./test/jest-unit.json --maxWorkers=2 <patrón>` desde `apps/api`. Vitest: `pnpm exec vitest run --maxWorkers=2 <ruta>` desde `apps/web`. En PowerShell, `pnpm` es `& "$env:APPDATA\npm\pnpm.cmd"`.
- Commits en la rama `feat/alquileres-backend`, terminados en `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. **No se pushea**: subir a producción es aparte y con el OK de Alan.
- No correr `prisma format`. No escribir contraseñas en el chat: la de prueba se lee de `apps/api/.env` (`ALQUILERES_PRUEBA_PASSWORD`) y solo se tipea en `localhost`.

## Review Focus

Lo que la especificación implica y es más fácil que se rompa. Cada línea tiene su test en la tarea que se indica.

1. **Un negocio sin ninguna cancha** (recién creado): guardar Reglas o Extras no falla, queda en la config y se lee igual. → Task 4.
2. **Tarifa que no da un turno redondo** (37.500 la hora, turnos de 90 minutos, dos seguidos): el total del front es el del servidor (`precio` × turnos). → Task 3.
3. **Una escritura que falla por la mitad** (se crearon dos canchas de tres): no se duplican al volver a guardar. → Task 6.
4. **La estadía después del cambio:** guardar propiedades, reservar y bloquear fechas hacen los mismos pedidos que antes. → Task 6.
5. **El horario con domingo y con cierre a las 24:00:** el domingo del panel (6) es el 0 de la API, y 1440 va y vuelve. → Task 3.

---

### Task 1: El alta acepta los rubros por hora (API)

**Files:**
- Modify: `apps/api/src/platform/negocios-alquileres.service.ts`
- Test: `apps/api/test/unit/platform.negocio-alquileres.unit-spec.ts`

**Interfaces:**
- Produces: `RUBROS_POR_HORA = ['canchas', 'salas-ensayo', 'boxes', 'estudio', 'cowork', 'sala-reuniones'] as const`; `RUBROS_ALQUILERES_HABILITADOS` pasa a ser los seis de estadía seguidos de esos seis; `HORARIO_DE_FABRICA_POR_HORA`: los siete días (`'0'` a `'6'`) con `[[540, 1440]]`.

- [ ] **Step 1: Tests que fallan** (en el `describe` existente, con su mismo armado)

```ts
it('un rubro por hora crea la config con el horario de fábrica: todos los días de 9 a 24', async () => {
  // crear con rubro 'canchas' → reservaConfig.create recibió horario con las claves '0'..'6', cada una [[540, 1440]]
  // y subrubros: ['canchas'], hiddenFromSearch: true, confirmacion: 'MANUAL' (igual que la estadía)
});
it('un rubro de estadía sigue naciendo sin horario', async () => { /* rubro 'cabana' → horario: {} */ });
it('rechaza un rubro de salones, sin crear nada', async () => { /* 'salon-cumples' → BadRequestException; business.create no se llamó */ });
```

El test que hoy dice "rechaza un rubro que no es de alojamiento por noche (canchas y salones vienen después)" usa `canchas`: pasa a usar `salon-cumples` y se renombra "rechaza un rubro de salones (vienen después)".

- [ ] **Step 2: Verlos fallar** — `pnpm exec jest --config ./test/jest-unit.json --maxWorkers=2 platform.negocio-alquileres` → FAIL (canchas se rechaza).
- [ ] **Step 3: Implementar.** La config nace con `horario: porHora ? HORARIO_DE_FABRICA_POR_HORA : {}`. El mensaje del rechazo: `'Por ahora se pueden crear negocios de alojamiento por noche o de alquiler por hora. Los salones vienen después.'`. Actualizar el comentario de arriba del archivo (ya no es "solo alojamiento").
- [ ] **Step 4: Verlos pasar** — el mismo comando → PASS. `pnpm exec tsc --noEmit` en `apps/api` → sin salida.
- [ ] **Step 5: Commit** — `feat(alquileres): el alta de Superadmin acepta los rubros por hora`

---

### Task 2: El formulario de Superadmin ofrece los rubros por hora (web)

**Files:**
- Modify: `apps/web/src/modules/superadmin/negocioAlquileres.ts`
- Modify: `apps/web/src/modules/superadmin/CrearNegocioAlquileres.tsx` (solo si algún texto dice que es "de alojamiento")
- Test: `apps/web/src/modules/superadmin/negocioAlquileres.test.ts`

**Interfaces:**
- Produces: `RUBROS_PARA_CREAR` con las doce claves, en el orden de la API (Task 1).

- [ ] **Step 1: Test que falla** — reemplaza al que hoy exige `estadia`:

```ts
it('los rubros que se ofrecen son de alojamiento o por hora, y existen en el catálogo de Alquileres', () => {
  expect(RUBROS_PARA_CREAR.map(r => r.key)).toEqual(['casa', 'depto', 'cabana', 'quinta', 'hostel', 'camping', 'canchas', 'salas-ensayo', 'boxes', 'estudio', 'cowork', 'sala-reuniones'])
  for (const r of RUBROS_PARA_CREAR) {
    const enCatalogo = RUBROS_ALQUILERES.find(x => x.key === r.key)
    expect(['estadia', 'cancha'], r.key).toContain(enCatalogo?.tipo)
    expect(r.label).toBe(enCatalogo?.label)
  }
})
```

- [ ] **Step 2: Verlo fallar** — `pnpm exec vitest run --maxWorkers=2 src/modules/superadmin/negocioAlquileres.test.ts` → FAIL.
- [ ] **Step 3: Implementar** la lista y revisar los textos de la pantalla.
- [ ] **Step 4: Verlo pasar** — el mismo comando → PASS; `pnpm exec tsc --noEmit` en `apps/web` → sin salida.
- [ ] **Step 5: Commit** — `feat(superadmin): crear negocios de Alquileres por hora`

---

### Task 3: Una cancha y el horario, como los quiere la API (puro)

**Files:**
- Modify: `apps/web/src/modules/alquileres/datos/index.ts` (solo `precioDelTurno`)
- Modify: `apps/web/src/modules/alquileres/datos/origen/escribir.ts`
- Test: `apps/web/src/modules/alquileres/datos/origen/__tests__/escribir.test.ts`

**Interfaces:**
- Consumes: `redondearCien` y `precioTurnosSeguidos` (`@/lib/reservas/precio`), `unidadDeApi` y `aperturaDeHorario` (`./mapear`), tipos `Unidad`, `Extra`, `Apertura` (`../index`), `GuardarRecurso`, `HorarioSemanal` (`@/lib/reservasApi/tipos`).
- Produces:
  - `precioDelTurno(tarifaHora: number, duracionMin: number): number` en `datos/index.ts`.
  - `interface Turno { duracionMin: number; pasoMin: number; maxFranjas: number }` (exportada de `escribir.ts`; `mapear.ts` la importa solo como tipo).
  - `recursoDeCancha(u: Unidad, orden: number, turno: Turno, extras: Extra[]): GuardarRecurso`.
  - `cambiosDeCanchas(antes: Unidad[], despues: Unidad[]): { crear: Unidad[]; editar: Unidad[]; borrar: string[] }`.
  - `horarioDeApertura(a: Apertura): HorarioSemanal`.

- [ ] **Step 1: Tests que fallan**

```ts
const TURNO = { duracionMin: 60, pasoMin: 60, maxFranjas: 3 }
const cancha = (o: Partial<Unidad> = {}): Unidad => ({ id: 'u1', nombre: ' Cancha 1 ', detalle: 'Fútbol 5 · sintético', tarifaHora: 40000, foto: 'f.jpg', ...o })
const LUZ = { id: 'e1', nombre: 'Luz', precio: 3000 }

describe('precioDelTurno', () => {
  it('la tarifa por hora por el largo del turno, redondeada a cien', () => {
    expect(precioDelTurno(40000, 60)).toBe(40000)
    expect(precioDelTurno(40000, 90)).toBe(60000)
    expect(precioDelTurno(37500, 90)).toBe(56300)
    expect(precioDelTurno(40000, 30)).toBe(20000)
  })
})

describe('recursoDeCancha', () => {
  it('arma el recurso CANCHA con el turno del negocio, el precio del turno y los extras en datos', () => {
    expect(recursoDeCancha(cancha(), 2, TURNO, [LUZ])).toEqual({
      modulo: 'ALQUILERES', tipo: 'CANCHA', nombre: 'Cancha 1', descripcion: 'Fútbol 5 · sintético', cupo: 1,
      duracionMinutos: 60, pasoMinutos: 60, maximoSeguidos: 3, precio: 40000, orden: 2, activo: true,
      datos: { foto: 'f.jpg', extras: [LUZ] },
    })
  })
  it('ida y vuelta: lo que se guarda se lee igual', () => {
    const guardado = recursoDeCancha(cancha({ nombre: 'Cancha 1' }), 0, TURNO, [])
    expect(unidadDeApi({ ...RECURSO_BASE, ...guardado, id: 'u1' } as Recurso)).toEqual(cancha({ nombre: 'Cancha 1' }))
  })
  it('una tarifa que no da un turno redondo: el total del front es el del servidor (precio × turnos)', () => {
    const guardado = recursoDeCancha(cancha({ tarifaHora: 37500 }), 0, { ...TURNO, duracionMin: 90, pasoMin: 90 }, [])
    expect(guardado.precio).toBe(56300)
    const leida = unidadDeApi({ ...RECURSO_BASE, ...guardado, id: 'u1' } as Recurso)
    for (const turnos of [1, 2, 3]) expect(precioTurnosSeguidos(leida.tarifaHora, 90, turnos, 0, 600).final).toBe(56300 * turnos)
  })
})

describe('cambiosDeCanchas', () => {
  it('separa las nuevas, las que cambiaron y las que se quitaron', () => { /* como el de cambiosDePropiedades */ })
})

describe('horarioDeApertura', () => {
  it('el mismo tramo en cada día abierto, con el domingo en el 0 de la API', () => {
    expect(horarioDeApertura({ dias: [0, 6], desde: 540, hasta: 1440 })).toEqual({ '1': [[540, 1440]], '0': [[540, 1440]] })
  })
  it('ida y vuelta con lo que lee el panel, también cerrando a las 24', () => {
    const a = { dias: [0, 1, 2, 3, 4, 5, 6], desde: 540, hasta: 1440 }
    expect(aperturaDeHorario(horarioDeApertura(a), 'cancha')).toEqual(a)
  })
})
```

`RECURSO_BASE` es un `Recurso` mínimo del archivo de test (`margenMinutos: null`, `horario: null`, `maximoSeguidos: 1`…), como el `recurso()` de `api.test.ts`.

- [ ] **Step 2: Verlos fallar** — `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres/datos/origen/__tests__/escribir.test.ts` → FAIL (no existen).
- [ ] **Step 3: Implementar.** `cambiosDeCanchas` y `cambiosDePropiedades` comparten una función interna genérica por `id`. `nombre` va recortado; `descripcion` es `u.detalle`.
- [ ] **Step 4: Verlos pasar** — el mismo comando → PASS (también los que ya estaban).
- [ ] **Step 5: Commit** — `feat(alquileres): una cancha y el horario como pedidos a la API`

---

### Task 4: El turno, los extras y la dirección viven en la config (puro)

**Files:**
- Modify: `apps/web/src/modules/alquileres/datos/origen/escribir.ts` (`configDeCambio`)
- Modify: `apps/web/src/modules/alquileres/datos/origen/mapear.ts` (`publicoDeConfig`, `negocioDeApi`)
- Test: `.../__tests__/escribir.test.ts`, `.../__tests__/mapear.test.ts`

**Interfaces:**
- Consumes: `Turno`, `horarioDeApertura` (Task 3).
- Produces:
  - `configDeCambio(cambio, actual?)` con `actual.negocio` ampliado a `Pick<NegocioAlquiler, 'telefono' | 'pagos' | 'direccion' | 'pasoMin' | 'duracionMin' | 'maxFranjas' | 'extras'>`. Nuevo: `cambio.apertura` → `horario`; `pasoMin`/`duracionMin`/`maxFranjas` → `datos.alquileres.turno` (el turno entero, con lo que no cambió tomado de `actual`); `cambio.extras` → `datos.alquileres.extras`; `cambio.direccion` → `datos.publico.direccion` (recortada). Todo lo de `datos` necesita `actual`; sin `actual`, no se toca `datos`.
  - `interface PublicoDeConfig` suma `direccion: string`.
  - `alquileresDeConfig(datos: unknown): { turno: Turno | null; extras: Extra[] | null }` en `mapear.ts`.
  - `negocioDeApi`: turno = el de la config; si no, el de la primera cancha; si no, 60/60/1. Extras = los de la config; si no, la unión de los de las canchas (como hoy). `direccion` = `publico.direccion` o, si está vacía, la del negocio.

- [ ] **Step 1: Tests que fallan**

```ts
// escribir.test.ts
const ACTUAL = { negocio: { telefono: '', direccion: '', pagos: PAGOS, pasoMin: 60, duracionMin: 60, maxFranjas: 1, extras: [] }, datos: { publico: { alias: 'mi.alias' }, otra: 1 } }

it('el horario va a la config tal cual lo quiere la API', () => {
  expect(configDeCambio({ apertura: { dias: [0], desde: 600, hasta: 1320 } })).toEqual({ modulo: 'ALQUILERES', horario: { '1': [[600, 1320]] } })
})
it('el turno va entero a datos.alquileres.turno, con lo que no cambió, y conserva lo demás de datos', () => {
  expect(configDeCambio({ duracionMin: 90, pasoMin: 30 }, ACTUAL)?.datos).toEqual({ publico: { alias: 'mi.alias' }, otra: 1, alquileres: { turno: { duracionMin: 90, pasoMin: 30, maxFranjas: 1 } } })
})
it('los extras van a datos.alquileres.extras y no pisan el turno guardado', () => {
  const con = { ...ACTUAL, datos: { alquileres: { turno: { duracionMin: 90, pasoMin: 90, maxFranjas: 2 } } } }
  expect(configDeCambio({ extras: [LUZ] }, con)?.datos).toEqual({ alquileres: { turno: { duracionMin: 90, pasoMin: 90, maxFranjas: 2 }, extras: [LUZ] } })
})
it('la dirección va a datos.publico.direccion, recortada, al lado del alias', () => {
  expect(configDeCambio({ direccion: '  Av. Brasil 120 ' }, ACTUAL)?.datos).toEqual({ publico: { alias: 'mi.alias', direccion: 'Av. Brasil 120' }, otra: 1 })
})
it('el plazo de cancelación solo no toca datos', () => {
  expect(configDeCambio({ cancelaHastaHoras: 24 }, ACTUAL)).toEqual({ modulo: 'ALQUILERES', cancelacionHastaHoras: 24, reprogramacionHastaHoras: 24 })
})

// mapear.test.ts
it('sin ninguna cancha, el turno y los extras salen de la config', () => {
  const n = negocioDeApi({ ...BASE_CANCHA, recursos: [], config: { ...CONFIG, datos: { alquileres: { turno: { duracionMin: 90, pasoMin: 30, maxFranjas: 2 }, extras: [LUZ] } } } })
  expect([n.duracionMin, n.pasoMin, n.maxFranjas, n.extras]).toEqual([90, 30, 2, [LUZ]])
})
it('una config que no tiene el turno (un negocio de antes): vale el de la primera cancha', () => { /* recurso con duracionMinutos 60, pasoMinutos 30, maximoSeguidos 3 → 60/30/3 */ })
it('sin config y sin canchas: 60, 60 y 1', () => { /* … */ })
it('la dirección es la que cargó en su panel; si no, la del negocio', () => { /* datos.publico.direccion → n.direccion */ })
```

`BASE_CANCHA`, `CONFIG` y `PAGOS` son los armados que ya usan esos archivos de test (o uno mínimo nuevo si no hay).

- [ ] **Step 2: Verlos fallar** — `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres/datos/origen/__tests__` → FAIL.
- [ ] **Step 3: Implementar.** Un solo armado de `datos` en `configDeCambio`: parte de `actual.datos`, y cada bloque (`publico`, `alquileres`) se mezcla con lo que ya tenía. `alquileresDeConfig` lee con el mismo cuidado que `publicoDeConfig` (lo que no tenga la forma, `null`).
- [ ] **Step 4: Verlos pasar** — el mismo comando → PASS. `pnpm exec tsc --noEmit` → sin salida.
- [ ] **Step 5: Commit** — `feat(alquileres): el turno, los extras y la dirección en la config de reservas`

---

### Task 5: Reservar a mano y bloquear un día (puro)

**Files:**
- Modify: `apps/web/src/modules/alquileres/datos/origen/escribir.ts`
- Test: `.../__tests__/escribir.test.ts`

**Interfaces:**
- Consumes: `bloqueosDeApi` (`./mapear`), `sumarDias` (`@/lib/reservas/fechas`).
- Produces:
  - `pedidoDeReserva(r: Reserva, cliente: Cliente, tipo: TipoAlquiler = 'estadia'): CrearDesdePanel`. En `'cancha'`: `fecha`, `inicioMinutos`, `duracionMinutos = fin − inicio`, `extras` (solo si hay), y cliente, nota y estado como la estadía. En `'bloque'` tira `Error('Por ahora el panel no guarda reservas de salones.')`.
  - `bloqueoDeDia(b: Bloqueo): CrearBloqueo`: `{ modulo, recursoId: b.unidadId, fechaDesde: b.desde, motivo }`, y `fechaHasta: sumarDias(b.hasta, -1)` solo si el bloqueo es de más de un día. Sin minutos: el servidor toma el día entero.

- [ ] **Step 1: Tests que fallan**

```ts
const turno = (o: Partial<Reserva> = {}): Reserva => ({ id: 'n1', unidadId: 'u1', clienteId: 'c1', estado: 'confirmada', creada: '2026-12-01', fecha: '2026-12-05', inicio: 1260, fin: 1380, extras: ['e1'], total: 83000, sena: 0, senaPagada: false, saldoPagado: false, ...o })

it('un turno de cancha va con el día, la hora, la duración total y los extras; el precio lo pone el servidor', () => {
  expect(pedidoDeReserva(turno(), ANA, 'cancha')).toEqual({ modulo: 'ALQUILERES', recursoId: 'u1', fecha: '2026-12-05', inicioMinutos: 1260, duracionMinutos: 120, extras: ['e1'], cliente: { nombre: 'Ana', telefono: '3757 55-1101' }, estado: 'CONFIRMADA' })
})
it('sin extras no manda la lista, y con seña sin pagar nace pendiente', () => {
  const p = pedidoDeReserva(turno({ extras: [], estado: 'pendiente', sena: 20000 }), ANA, 'cancha')
  expect(p).not.toHaveProperty('extras'); expect(p.estado).toBe('PENDIENTE')
})
it('un salón todavía no se guarda desde el panel real', () => {
  expect(() => pedidoDeReserva(turno(), ANA, 'bloque')).toThrow('Por ahora el panel no guarda reservas de salones.')
})
it('bloquear un día de una cancha: el día entero, sin minutos', () => {
  expect(bloqueoDeDia({ id: 'b', unidadId: 'u1', desde: '2026-12-05', hasta: '2026-12-06', motivo: 'Lluvia', origen: 'dueno' })).toEqual({ modulo: 'ALQUILERES', recursoId: 'u1', fechaDesde: '2026-12-05', motivo: 'Lluvia' })
})
it('ida y vuelta: el bloqueo que crea el servidor (de 00:00 a 24:00 de Argentina) se lee como ese día', () => {
  expect(bloqueosDeApi([{ id: 'b1', recursoId: 'u1', inicio: '2026-12-05T03:00:00.000Z', fin: '2026-12-06T03:00:00.000Z', motivo: 'Lluvia', origen: 'DUENO' } as BloqueoApi], ['u1'])[0]).toMatchObject({ unidadId: 'u1', desde: '2026-12-05', hasta: '2026-12-06' })
})
```

El test viejo "una cancha o un salón todavía no se guardan desde el panel real" se reemplaza por el del salón. `ANA` es el cliente que ya usa el archivo.

- [ ] **Step 2: Verlos fallar** — `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres/datos/origen/__tests__/escribir.test.ts` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verlos pasar** — el mismo comando → PASS.
- [ ] **Step 5: Commit** — `feat(alquileres): reservar un turno a mano y bloquear un día, como pedidos a la API`

---

### Task 6: El panel real escribe en modo cancha

**Files:**
- Modify: `apps/web/src/modules/alquileres/datos/origen/api.ts` (`escriturasDe`)
- Modify: `apps/web/src/modules/alquileres/datos/origen/index.ts` (`DatosPanelAlquiler`)
- Test: `apps/web/src/modules/alquileres/datos/origen/__tests__/api.test.ts`

**Interfaces:**
- Consumes: todo lo de las Tasks 3 a 5; `traerDeNuevo` y `HechoConAviso` (ya están en `api.ts` / `aviso.ts`).
- Produces (en lo que devuelve `escriturasDe` y en `DatosPanelAlquiler`, opcionales porque la demo no los trae):
  - `agregarBloqueos?(tipo: TipoAlquiler, bs: Bloqueo[]): Promise<void>` — un `crearBloqueo` por bloqueo y **una sola** recarga.
  - `quitarBloqueos?(tipo: TipoAlquiler, ids: string[]): Promise<void>` — un `borrarBloqueo` por id de la API (sin repetir: `idDeBloqueo`) y una sola recarga.

**Comportamiento de `configurar` en modo cancha** (en este orden):

1. `configDeCambio(cambio, { negocio: d.negocio, datos: d.datosConfig })`; si devuelve algo, `panel.guardarConfig`.
2. Canchas. `lista = cambio.unidades ?? d.negocio.unidades`; el turno y los extras que valen son los del cambio, y si no vienen, los de `d.negocio`. Con `cambiosDeCanchas(d.negocio.unidades, lista)`: se crean las nuevas y se borran las quitadas. Se editan las que cambiaron y, **si cambió el turno o los extras, todas las que quedan** (el precio del turno se recalcula con el turno nuevo).
3. Si no hubo nada para escribir (el cambio solo traía cosas que el panel real no guarda, como `reglasPrecio` o `mensajes`): `Error('Esto todavía no se guarda en el panel.')`, como hoy.
4. Recargar.

**Si una escritura falla después de que otra ya salió bien** (en cualquier modo): se recarga igual, para que el formulario se vuelva a montar con lo que quedó guardado, y se tira `HechoConAviso('Se guardó una parte', '<mensaje de la API> Revisá cómo quedó y volvé a guardar lo que falte.')`. Si falla la primera, es un rechazo común y no se recarga.

`reservar` usa `pedidoDeReserva(r, cliente, d.tipo)`. `agregarBloqueo` y `agregarBloqueos` usan `bloqueoDeDia` en cancha y `bloqueoParaApi` (con la propiedad de cada bloqueo) en estadía. El freno `estadia()` desaparece: solo `bloque` sigue frenado, con `'Por ahora el panel no guarda salones.'`.

- [ ] **Step 1: Tests que fallan** — un armado `conCanchas()` al lado de `conCabana()`: `panelGetBusiness` con `subrubros: ['canchas']`, dos recursos `CANCHA` (`c1` y `c2`, 60/60/3, precio 40.000, `datos.extras: []`) y `config.datos: null`.

```ts
describe('lo que el panel real escribe en la API (canchas)', () => {
  it('guardar las canchas crea las nuevas, edita las que cambiaron y borra las quitadas, con el turno del negocio', async () => {
    // lista: c1 con tarifaHora 50.000, c2 quitada, una nueva → crearRecurso(1) con precio 40.000… editarRecurso('c1', precio 50.000, duracionMinutos 60, maximoSeguidos 3), borrarRecurso('c2'), recargar ×1
  })
  it('cambiar el largo del turno lo guarda en la config y reescribe todas las canchas con el precio del turno nuevo', async () => {
    // configurar('cancha', { duracionMin: 90, pasoMin: 90 }) → guardarConfig con datos.alquileres.turno {90, 90, 3};
    // editarRecurso de c1 y de c2 con duracionMinutos 90, pasoMinutos 90, precio 60.000; guardarConfig ANTES que editarRecurso
  })
  it('guardar los extras los deja en la config y en cada cancha', async () => { /* extras: [LUZ] → guardarConfig datos.alquileres.extras; editarRecurso ×2 con datos.extras [LUZ] */ })
  it('guardar el horario va a la config y no toca las canchas', async () => { /* apertura → guardarConfig({ horario }); editarRecurso no se llamó */ })
  it('sin ninguna cancha, guardar las reglas igual queda en la config', async () => { /* recursos: [] → guardarConfig, ninguna escritura de recursos, recargar ×1 */ })
  it('un turno a mano se crea en la API con la duración total; si ya pagó la seña, se anota', async () => { /* panel.crear con duracionMinutos 120; panel.pago con la seña que devolvió el servidor */ })
  it('bloquear un día manda el día entero', async () => { /* agregarBloqueo → crearBloqueo({ recursoId: 'c1', fechaDesde, motivo }) */ })
  it('bloquear todas las canchas de una: un pedido por cancha y una sola recarga', async () => { /* agregarBloqueos('cancha', [b1, b2]) → crearBloqueo ×2, recargar ×1 */ })
  it('quitar varios bloqueos de una: no repite el mismo id de la API, y una sola recarga', async () => { /* quitarBloqueos('cancha', ['x:c1', 'x:c2', 'y']) → borrarBloqueo('x'), borrarBloqueo('y'), recargar ×1 */ })
  it('si falla a mitad (creó una cancha y la segunda no), recarga y avisa que se guardó una parte: volver a guardar no duplica', async () => {
    // crearRecurso: 1ª ok, 2ª rechaza con 'Ya hay un recurso con ese nombre.' → rechaza con HechoConAviso, titulo 'Se guardó una parte'; recargar ×1
  })
  it('si falla la primera escritura es un rechazo común: llega el mensaje de la API y no se recarga', async () => { /* … */ })
  it('guardar la seña y si se devuelve va a la config, como en la estadía', async () => { /* configurar('cancha', { senaPct: 50 }) → guardarConfig({ modulo, senaPorcentaje: 50 }); ninguna escritura de recursos */ })
  it('si el horario se acaba de ocupar (409), llega el mensaje de la API y no se recarga', async () => { /* panel.crear rechaza con 'Ese horario se acaba de ocupar. Elegí otro.' → reservar rechaza con ese mensaje; recargar no se llamó */ })
  it('un negocio de salones sigue sin guardar', async () => { /* subrubros ['salon-cumples'] → configurar rechaza con 'Por ahora el panel no guarda salones.' */ })
})

describe('la estadía escribe lo mismo que antes', () => {
  it('guardar propiedades, reservar y bloquear fechas hacen los mismos pedidos', async () => {
    // con conCabana(): configurar({ propiedades }) → recursoDePropiedad; reservar → fecha y fechaHasta; agregarBloqueo → minutoDesde = checkIn, minutoHasta = checkOut
  })
})
```

- [ ] **Step 2: Verlos fallar** — `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres/datos/origen/__tests__/api.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** Una función interna que corre las escrituras en orden y sabe si alguna ya salió bien (para el "se guardó una parte"). Los tests de la estadía que ya estaban no se editan.
- [ ] **Step 4: Verlos pasar** — el mismo comando → PASS. `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres` → PASS. `pnpm exec tsc --noEmit` → sin salida.
- [ ] **Step 5: Commit** — `feat(alquileres): el panel real guarda canchas, extras, horario, reglas, turnos y bloqueos`

---

### Task 7: El menú real de canchas y sus pantallas

**Files:**
- Modify: `apps/web/src/modules/alquileres/admin/navegacion.ts`
- Modify: `apps/web/src/modules/alquileres/admin/Panel.tsx`
- Modify: `apps/web/src/modules/alquileres/admin/configuracion/Horarios.tsx`
- Modify: `apps/web/src/modules/alquileres/admin/configuracion/Canchas.tsx`
- Modify: `apps/web/src/modules/alquileres/admin/Reservas.tsx`, `apps/web/src/modules/alquileres/admin/configuracion/Bloqueos.tsx` (los dos lugares que hoy hacen `bs.forEach(b => onBloqueo(b))` y los que hacen `ids.forEach(id => onQuitarBloqueo(id))`)
- Test: `apps/web/src/modules/alquileres/admin/navegacion.test.ts`

**Interfaces:**
- Consumes: `agregarBloqueos`, `quitarBloqueos` (Task 6); `precioDelTurno` (Task 3).
- Produces:
  - `Vista` suma `'horarios'`.
  - `seccionesDe('cancha', palabras, true)` devuelve, en este orden: `reservas`, `disponibilidad`, `clientes`, `ingresos`, `unidades`, `extras`, `horarios` (label "Horarios", en el grupo de las canchas), `reglas`, `bloqueos`, `pagos`.
  - En el panel real, `precios` no aparece en ningún modo. En la demo, nada cambia (y `horarios` no es una sección: sigue adentro de Configuración).
  - `Horarios` acepta `conDireccion?: boolean`: muestra el campo "Dirección" y guarda `{ apertura, direccion }`.
  - `Reservas` y `Bloqueos` aceptan `onBloqueos?: (bs: Bloqueo[]) => void` y `onQuitarBloqueos?: (ids: string[]) => void`; si no vienen, hacen lo de hoy.

- [ ] **Step 1: Tests que fallan**

```ts
it('el panel real de canchas: lo que ya guarda, con Horarios como sección propia y sin Precios por horario', () => {
  expect(seccionesDe('cancha', undefined, true).map(s => s.id)).toEqual(['reservas', 'disponibilidad', 'clientes', 'ingresos', 'unidades', 'extras', 'horarios', 'reglas', 'bloqueos', 'pagos'])
  expect(seccionesDe('cancha', undefined, true).find(s => s.id === 'horarios')).toEqual({ id: 'horarios', label: 'Horarios', grupo: 'Canchas' })
})
it('con las palabras del rubro, Horarios va en el grupo de lo que se alquila', () => {
  expect(seccionesDe('cancha', { unidades: 'salas', clientes: 'clientes' }, true).find(s => s.id === 'horarios')?.grupo).toBe('Salas')
})
it('la demo de canchas no cambia: Precios por horario sigue, y Horarios sigue adentro de Configuración', () => {
  const ids = seccionesDe('cancha').map(s => s.id)
  expect(ids).toContain('precios'); expect(ids).not.toContain('horarios'); expect(ids).toContain('configuracion')
})
it('los links: horarios abre en canchas reales; en la estadía real y en la demo vuelve a la agenda; precios no existe en el panel real', () => {
  expect(resolverRuta({ vista: 'horarios' }, 'cancha', true)).toEqual({ vista: 'horarios', corregir: false })
  expect(resolverRuta({ vista: 'horarios' }, 'estadia', true)).toEqual({ vista: 'reservas', corregir: true })
  expect(resolverRuta({ vista: 'horarios' }, 'cancha')).toEqual({ vista: 'reservas', corregir: true })
  expect(resolverRuta({ vista: 'precios' }, 'cancha', true)).toEqual({ vista: 'reservas', corregir: true })
})
```

El test que fija el menú real de la estadía no se toca y tiene que seguir pasando.

- [ ] **Step 2: Verlos fallar** — `pnpm exec vitest run --maxWorkers=2 src/modules/alquileres/admin` → FAIL.
- [ ] **Step 3: Implementar.**
  - `Panel.tsx`: ícono (`Clock`) y forma (`'formulario'`) de `horarios`; `{vista === 'horarios' && <Horarios key={kForm} negocio={negocio} onGuardar={onGuardar} conDireccion />}`; `Canchas` y `Extras` pasan a `key={kForm}` (después de guardar en la API se vuelven a montar con lo que quedó; en la demo `kForm` no cambia).
  - `Panel.tsx`: `bloquearVarios(bs)` y `quitarVarios(ids)`: con `n.agregarBloqueos` / `n.quitarBloqueos` hacen **un** `hacer(...)` (un solo aviso: "Día bloqueado" / "Bloqueo quitado"); sin ellos, lo de hoy. Se pasan a `Reservas` y `Bloqueos`.
  - `Canchas.tsx`: debajo del precio por hora, cuando el turno no es de 60 minutos, "Un turno de 1 h 30 min sale $56.300" (`duracionTxt`, `pesos`, `precioDelTurno`).
  - Los comentarios de arriba de `navegacion.ts`, `api.ts`, `escribir.ts` y `mapear.ts` que dicen "solo estadía" se ponen al día.
- [ ] **Step 4: Verlos pasar** — el mismo comando → PASS. `pnpm exec tsc --noEmit` → sin salida. `pnpm exec eslint src/modules/alquileres src/modules/superadmin` → sin errores.
- [ ] **Step 5: Mirarlo en la demo** (`/alquileres-demo?tipo=cancha`, con el preview `frontend-alquileres`): el menú y las pantallas de la demo están como antes, a 1280 y a 390.
- [ ] **Step 6: Commit** — `feat(alquileres): el menú del panel real de canchas, con Horarios`

---

### Task 8: Probarlo entero contra dev y dejarlo documentado

**Files:**
- Create: `apps/web/public/auditoria/modulos/alquileres/canchas-panel-real-1280.webp`, `canchas-panel-real-390.webp`, `canchas-horarios-1280.webp`
- Modify: `apps/web/src/modules/superadmin/modulos/entradas.ts` (entrada nueva al final)
- Modify: `apps/web/src/modules/superadmin/modulos/plan.ts` (envolver con `documentada` las tareas del 09/11, 11/11 y 13/11 de "Semana 2 · canchas")
- Modify: `docs/superpowers/plans/2026-11-23-alquileres-en-produccion.md` (la fila "Canchas" de la tabla de estado)

- [ ] **Step 1: Levantar la API y el front en local** (previews `backend-alquileres` y `frontend-alquileres`), contra dev.
- [ ] **Step 2: Script de Playwright** en el scratchpad, sobre el negocio `canchas-prueba` (entra por `localhost:3001/login` con `dueno@canchas-prueba.invalid`, copia la cookie a `.orbita.local` y abre `http://canchas-prueba.orbita.local:3001/panel/alquileres`, como `ver-ganancias.cjs`). A 1280 y a 390, registrando errores de página y respuestas ≥ 400:
  1. El menú es el de la Task 7.
  2. Canchas: agregar una, guardar, recargar la página: está. Quitarla: no está.
  3. Horarios: cambiar el cierre y escribir una dirección; guardar; recargar: quedó.
  4. Reglas: turno de 90 minutos; guardar. En Canchas, el turno de cada una sale lo que dice `precioDelTurno`. Volver a 60.
  5. Extras: agregar uno, guardar; aparece al cargar un turno a mano. Quitarlo.
  6. Nueva reserva a mano de dos turnos seguidos con un extra: aparece en la agenda, y su total es el que devolvió la API (leído de la respuesta de `POST /reservas`). Registrar la seña. Cancelarla.
  7. Bloquear un día en todas las canchas: un solo aviso. Quitar el bloqueo: un solo aviso.
  8. Si la ficha de una reserva deja editar la nota: cambiarla, recargar y ver si quedó. Si no queda, no se arregla en C1: se anota en la entrada de Auditoría como pendiente.
  9. Sin scroll horizontal en ninguna pantalla.

  Expected: cada paso imprime lo que encontró, y al final "errores: ninguno". Dev queda como estaba (sin la cancha, el extra, la reserva ni el bloqueo de prueba; turno de 60).
- [ ] **Step 3: La estadía** — correr `ver-ganancias.cjs` (ya existe en el scratchpad) contra `cabanas-prueba`: tiene que terminar igual que antes, sin errores.
- [ ] **Step 4: Capturas** a webp (con `sharp`, como `webp-menores2.cjs`) y la **entrada de Auditoría** (`fecha` = el día en que se termine, `slug: 'canchas-panel-real'`, `tipo: 'tarea'`, `quien: 'Alan'`): qué se puede hacer ahora, las decisiones de § 6 del diseño que se ven en pantalla (un turno por negocio, precio fijo hasta C3, la seña como en la estadía), qué no (salones, precios por horario, "no vino"), y que el alta por hora solo se probó con sus tests (crear el negocio en producción lo hace Alan).
- [ ] **Step 5: Todo en verde**
  - `apps/web`: `pnpm exec tsc --noEmit` → sin salida; `pnpm exec vitest run --maxWorkers=2` → PASS (incluye `src/modules/superadmin/modulos`).
  - `apps/api`: `pnpm exec tsc --noEmit` → sin salida; `pnpm exec jest --config ./test/jest-unit.json --maxWorkers=2 platform reservas alquileres` → PASS.
- [ ] **Step 6: Parar los previews. Commit** — `docs(alquileres): canchas C1 en la Auditoría y en el plan`

Subir a producción (push de `main`, CI, Vercel y `deploy.sh`, porque se tocó la API) es un paso aparte: se le pregunta a Alan. Después, él crea el negocio de prueba por hora desde Superadmin y se recorre en producción la lista del Step 2.
