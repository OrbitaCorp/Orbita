// Entradas de auditoría de los módulos nuevos (super admin → Módulos →
// pestaña Auditoría de cada módulo).
//
// Cada entrada documenta algo que YA se hizo: una tarea del plan, un cambio de
// diseño (con capturas antes y después) o una decisión de producto (con la
// opción elegida y el porqué). Las decisiones que todavía nadie tomó van
// aparte, en decisiones.ts.
//
// Viven en el código, como el plan: Módulos es solo visual, sin API. Las que
// deja una sesión de trabajo nacen "pendientes de confirmación del
// responsable"; confirmarlas en la pantalla queda en el navegador de quien
// confirma (estado.ts). Para que una confirmación sea de todos, se anota acá
// con `confirmada` (AAAA-MM-DD): la entrada y las tareas que documenta quedan
// hechas para cualquiera que abra Módulos.
//
// Formato (lo arma `entrada()`, no se escribe a mano):
// - key `auditoria.<modulo>.<AAAA-MM-DD>-<slug>`, con modulo turnos, alquileres
//   o gimnasio. Lo transversal (lib de reservas, sección Módulos, alta única)
//   va en gimnasio, el módulo de Ale, con `transversal: true` y el título con
//   el prefijo "Transversal: ", igual que sus tareas del plan.
// - informe en Markdown que arranca avisando que lo generó una sesión y sigue
//   con Qué se hizo, Quién, Cuándo, Archivos (`ruta:línea` desde la raíz del
//   repo), Antes / Después (solo diseño) y Decisión y porqué (solo decisión).
// - `quien` es quien lo hizo y su responsable: el que la confirma.
//
// Capturas: van en apps/web/public/auditoria/modulos/<modulo>/ y se pasan por
// nombre de archivo, con el ancho (1280 o 390) en el nombre: de ahí saca el
// front la proporción. En un diseño, una por ancho antes y después; en una
// tarea, las del después con comoQuedo(). Se sirven desde la web pública:
// nada con datos reales de clientes.
//
// Para que una tarea del plan apunte a su entrada, en plan.ts se envuelve la
// tarea con documentada(t(...), '<key de la entrada>').

import type { ConPlan, Persona } from './plan'

export type TipoEntrada = 'tarea' | 'diseño' | 'decisión'

export interface Entrada {
  key: string
  modulo: ConPlan
  tipo: TipoEntrada
  /** Cruza módulos: va en Gimnasio y el título empieza con "Transversal: ". */
  transversal: boolean
  titulo: string
  /** Una línea: es lo que se ve en la lista sin abrir la entrada. */
  foco: string
  /** Quién lo hizo y la confirma; en una decisión abierta, quién la decide. */
  quien: Persona
  /** AAAA-MM-DD en que se hizo (o se abrió la decisión). */
  fecha: string
  informe: string
  /** Decisión que todavía no se tomó (decisiones.ts): no se confirma, se decide. */
  abierta: boolean
  /** Escrita en el código o cargada en este navegador desde la hoja de Módulos. */
  origen: 'codigo' | 'navegador'
  /** Confirmada para todos (AAAA-MM-DD), anotado en el código. */
  confirmada: string | null
}

export const AVISO_SESION = '> **Generada en sesión, pendiente de confirmación del responsable.**'

// Una captura por ancho: nombre del archivo dentro de la carpeta del módulo.
export interface Capturas {
  1280: string
  390: string
}

interface Base {
  modulo: ConPlan
  // Día en que se hizo (AAAA-MM-DD). Va en la key.
  fecha: string
  // Slug de la tarea: minúsculas, números y guiones.
  slug: string
  quien: Persona
  titulo: string
  foco: string
  // Markdown: qué se hizo.
  que: string
  // `ruta:línea` desde la raíz del repo, uno por archivo creado o tocado.
  archivos: string[]
  transversal?: boolean
  confirmada?: string
}

// Cada tipo exige lo suyo: un diseño sin capturas o una decisión sin porqué
// no compilan.
export type DatosEntrada = Base & (
  | { tipo: 'tarea' }
  | { tipo: 'diseño'; antes: Capturas; despues: Capturas }
  | { tipo: 'decisión'; decision: string; porque: string }
)

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

export function fechaLarga(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number)
  const dia = DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]
  return `${dia} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`
}

export const urlCaptura = (modulo: ConPlan, archivo: string) => `/auditoria/modulos/${modulo}/${archivo}`

// Un párrafo por ancho: el front muestra cada par antes/después lado a lado
// desde 768 px y apilado abajo de eso (MarkdownInforme).
function capturas(modulo: ConPlan, antes: Capturas, despues: Capturas): string {
  return ([1280, 390] as const)
    .map((ancho) => `![Antes · ${ancho}](${urlCaptura(modulo, antes[ancho])})\n![Después · ${ancho}](${urlCaptura(modulo, despues[ancho])})`)
    .join('\n\n')
}

// Cómo quedó, en una tarea: los módulos nuevos no tienen un "antes". Un
// párrafo hecho solo de imágenes, que el front muestra como galería.
function comoQuedo(modulo: ConPlan, ...lista: [titulo: string, archivo: string][]): string {
  return `**Cómo quedó:**\n\n${lista.map(([titulo, archivo]) => `![${titulo}](${urlCaptura(modulo, archivo)})`).join('\n')}`
}

export function entrada(d: DatosEntrada): Entrada {
  const secciones = [
    AVISO_SESION,
    '## Qué se hizo', d.que.trim(),
    '## Quién', d.quien,
    '## Cuándo', fechaLarga(d.fecha),
    '## Archivos', d.archivos.map((a) => `- \`${a}\``).join('\n'),
  ]
  if (d.tipo === 'diseño') secciones.push('## Antes / Después', capturas(d.modulo, d.antes, d.despues))
  if (d.tipo === 'decisión') secciones.push('## Decisión y porqué', `**Decisión:** ${d.decision.trim()}\n\n**Porqué:** ${d.porque.trim()}`)
  return {
    key: `auditoria.${d.modulo}.${d.fecha}-${d.slug}`,
    modulo: d.modulo,
    tipo: d.tipo,
    transversal: d.transversal ?? false,
    titulo: d.titulo,
    foco: d.foco,
    quien: d.quien,
    fecha: d.fecha,
    informe: secciones.join('\n\n'),
    abierta: false,
    origen: 'codigo',
    confirmada: d.confirmada ?? null,
  }
}

// ─── Entradas ─────────────────────────────────────────────────────────────────
// Las primeras son del 26/10/2026, la sesión que armó los módulos nuevos (la
// primera de todas es la de la sección Módulos: los tests del front la usan de
// ejemplo). Después vienen las del rediseño de los paneles al estándar de
// Órbita (26 y 27/10): Alquileres, Gimnasio y lo transversal del kit.

const F = '2026-10-26'
const F27 = '2026-10-27'
// El backend compartido de reservas (sesión del 03/11/2026).
const F3 = '2026-11-03'
// Lo que Ale decidió el 04/11/2026: a producción.
const F4 = '2026-11-04'
// Ciclo 2: la conexión de Turnos al backend (sesión del 13/11/2026).
const F13 = '2026-11-13'
// El rubro en subrubros y el alcance en salud (15/11/2026).
const F15 = '2026-11-15'
// Ciclo 2 · Gimnasio (Ale): cada tarea con el día que le toca en el plan.
const G5 = '2026-11-05'
const G6 = '2026-11-06'
const G9 = '2026-11-09'
const G10 = '2026-11-10'
const G11 = '2026-11-11'
const G12 = '2026-11-12'
const G17 = '2026-11-17'
// Lunes 16/11: la tabla rubro → sidebar de Turnos.
const F16 = '2026-11-16'
// Jueves 19/11: Servicios de Turnos guarda en la API.
const F19 = '2026-11-19'
// Miércoles 18/11: el arranque de Alquileres sobre el backend y la estadía para el dueño chico.
const F18 = '2026-11-18'
// Lunes 23/11: Horarios y feriados de Turnos, y Alquileres en producción (la demo para superadmin y el primer negocio real).
const F23 = '2026-11-23'
const F24 = '2026-11-24'
const F25 = '2026-11-25'
// Jueves 26/11: el alta real de Turnos.
const F26 = '2026-11-26'
// Viernes 27/11: las ganancias de Airbnb, con su entrada en el menú.
const F27N = '2026-11-27'
const F28N = '2026-11-28'
const F30N = '2026-11-30'
// Martes 01/12: canchas C3 (precios por horario) y las fotos.
const F01D = '2026-12-01'
const F03D = '2026-12-03'
const F05D = '2026-12-05'
const F06D = '2026-12-06'
const F11D = '2026-12-11'
const F12D = '2026-12-12'
const F29N = '2026-11-29'
// Lunes 07/12: el panel de Gimnasio con su ruta (sesión del 06 y 07/12).
const F07D = '2026-12-07'
// Lunes 21/12: lo de main traído a la rama y el superadmin en el celular.
const F21D = '2026-12-21'
const F22D = '2026-12-22'
// Gimnasio al cierre del ciclo (24/12): lo que ya estaba hecho, cada tarea con el día que le tocaba en el plan.
const F04D = '2026-12-04'
const F09D = '2026-12-09'
const F10D = '2026-12-10'
const F14D = '2026-12-14'
const F15D = '2026-12-15'
const F16D = '2026-12-16'
const F17D = '2026-12-17'
const F24D = '2026-12-24'
const F25D = '2026-12-25'

export const ENTRADAS: Entrada[] = [
  // ─── Transversal · la sección Módulos ───────────────────────────────────────
  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'seccion-modulos', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: sección Módulos del superadmin',
    foco: 'Pestaña Módulos del superadmin con el plan diario de Turnos, Alquileres y Gimnasio, sus entradas de auditoría y las decisiones abiertas. Solo visual: los datos viven en la web y lo que se marca, en el navegador.',
    que: `Se creó la sección Módulos del superadmin (Interno → Módulos, \`/superadmin?seccion=modulos\`): cuatro tarjetas (Tienda, Turnos, Gimnasio y Alquileres) con responsable, fin estimado, progreso y semáforo, y la vista de cada módulo con las pestañas Plan, Auditoría y Resumen.

- **Plan:** cada semana de lunes a viernes con sus tareas (día, quién, criterio de listo y estado), en el horizonte de 2 meses (26/10 al 18/12) o de 1 mes (al 20/11, sin la estadía de Alquileres).
- **Auditoría:** las entradas del módulo, filtrables por tipo (tarea hecha, cambio de diseño, decisión), con qué se hizo, quién, cuándo, archivos con su línea, capturas antes y después y la decisión con su porqué. Las decisiones que nadie tomó todavía figuran como abiertas, con quién las decide.
- **Resumen:** progreso, tareas por confirmar, atrasos, próximo hito, avance por responsable y decisiones abiertas.
- **Solo visual:** el plan (\`plan.ts\`), las entradas (\`entradas.ts\`) y las decisiones abiertas (\`decisiones.ts\`) son datos de la web, en \`modules/superadmin/modulos/\`. Lo que se tilda, se confirma o se carga como entrada nueva, y el horizonte elegido, queda en el navegador (\`estado.ts\`), y la pantalla lo avisa: "Se guarda en este navegador". La API no tiene nada de Módulos y la Auditoría general no cambia.
- **Reglas:** una tarea se tilda solo con su entrada; confirmar una entrada tilda las tareas que documenta; los responsables van por nombre de pila (Ale, Mateo y Alan), sin cuentas del superadmin.
- **Capturas:** los informes muestran imágenes \`https://\` o de \`/auditoria/…\` con proporción fija, y el antes y el después lado a lado desde 768 px.

La primera versión guardaba todo en el tablero de auditoría de la API (commit 82f05); el mismo 26/10 pasó a ser solo visual (decisión "Módulos es solo visual, sin backend"). Las capturas son de la QA, antes de ese cambio: ahí el responsable figura con la cuenta de su cargo ("Ale · CPO") y todavía no está el aviso "Se guarda en este navegador".

${comoQuedo('gimnasio', ['Plan de Gimnasio · 1280', 'superadmin-modulos-plan-1280.webp'], ['Plan de Gimnasio · 390', 'superadmin-modulos-plan-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/superadmin/Modulos.tsx:360',
      'apps/web/src/modules/superadmin/Modulos.tsx:199',
      'apps/web/src/modules/superadmin/Modulos.tsx:1102',
      'apps/web/src/modules/superadmin/Modulos.tsx:441',
      'apps/web/src/modules/superadmin/modulos/plan.ts:1',
      'apps/web/src/modules/superadmin/modulos/entradas.ts:1',
      'apps/web/src/modules/superadmin/modulos/decisiones.ts:1',
      'apps/web/src/modules/superadmin/modulos/estado.ts:1',
      'apps/web/src/modules/superadmin/MarkdownInforme.tsx:35',
      'apps/web/src/modules/superadmin/MarkdownInforme.tsx:223',
      'apps/web/src/modules/superadmin/SuperAdminDashboard.tsx:140',
      'apps/web/src/modules/superadmin/modulos/datos.test.ts:1',
    ],
  }),

  // ─── Turnos · Mateo ─────────────────────────────────────────────────────────
  entrada({
    modulo: 'turnos', fecha: F, slug: 'backend-borrado', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Backend de Turnos borrado: cinco ramas sin mergear',
    foco: 'Se borraron las cinco ramas con el módulo appointments de la API, que nunca llegó a main: Turnos queda como demo sin backend, igual que Alquileres y Gimnasio.',
    que: `Se borraron las ramas del backend de Turnos, en local y en GitHub:

| Rama | Último commit |
|---|---|
| \`feat/turnos-real\` (local y remota) | \`e30d2c22d1a2\` |
| \`feat/turnos-real-p1\` | \`b3c7b49c8fba\` |
| \`feat/turnos-real-p3\` | \`6af5564ac59d\` |
| \`feat/turnos-real-p4\` | \`cddbe8e86ee7\` |
| \`feat/turnos-real-web-base\` | \`07c7fb3b4390\` |

Lo que tenían (el inventario que pedía la tarea del 26/10):
- \`apps/api/src/appointments/\`: el contrato (CONTRATO.md), el módulo y sus tipos, el catálogo de rubros y roles, disponibilidad y horarios; el panel (turnos, configuración, servicios, recursos, cobro y mensajes); la gestión (clientes, equipo con roles y pagos, ganancias con liquidación); y Avanzado (precios por horario, turno fijo, recuperar clientes, gift cards, lista de espera, membresías y fidelidad, paquetes y sus rutas públicas).
- Dos migraciones, \`20261003120000_appointments\` y \`20261003120100_appointments_permisos\`, y unas mil líneas de \`schema.prisma\`.
- Cambios en \`auth\`, \`roles\`, \`common/permisos\`, \`businesses\`, \`storefront\` y \`subscriptions\`, tests unitarios y tres e2e (P1, P3 y P4).
- \`feat/turnos-real-web-base\` sumaba además, en \`apps/web\`, el cliente tipado de esa API, los adaptadores API ↔ demo y los hooks de React Query.

Nada de eso estaba en \`main\`: no hubo que revertir código ni migrar ninguna base, y la API no tiene ninguna ruta \`/appointments\`. Turnos queda sin API, con los datos de ejemplo de \`modules/turnos/datos/\`, y su demo solo existe en localhost.

No se corrió \`git gc\`: los commits siguen en el repo local, y una rama se recupera con \`git branch feat/turnos-real e30d2c22d1a2\` mientras no se limpie.`,
    archivos: [
      'apps/web/src/modules/turnos/datos/index.ts:3-6',
      'apps/web/src/pages/turnos-demo/index.tsx:20-22',
      'apps/web/src/lib/reservas/README.md:53-56',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F, slug: 'datos-demo-una-capa', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Datos de demo de Turnos en una sola capa',
    foco: 'Los datos de ejemplo de Turnos viven en modules/turnos/datos/ (rubros, agenda, equipo y lo que carga el dueño); las pantallas no inventan datos por su cuenta.',
    que: `Los mocks sueltos de Turnos pasaron a una carpeta, \`modules/turnos/datos/\`, con un archivo por tema:
- \`index.ts\`: rubros, servicios, agendas, turnos y clientes de ejemplo (antes \`modules/turnos/datos.ts\`).
- \`agenda.ts\`: el calendario alrededor del día de la demo y los horarios libres (antes \`admin/agendaDemo.ts\`).
- \`equipo.ts\`: roles, permisos, personas y cómo cobra cada una (antes \`admin/equipoDemo.ts\`).
- \`negocio.ts\`: lo que el dueño cargó en el alta y en Configuración (antes \`demo/negocioDemo.ts\`).

Las pantallas leen siempre de ahí. Lo que carga el dueño queda en el navegador (localStorage), así lo ven también la vista previa y las pestañas nuevas; lo que se toca en el panel (turnos, clientes, equipo) vive en memoria y vuelve a los datos de ejemplo al recargar o al cambiar de rubro. Es la misma forma que después siguieron Alquileres y Gimnasio (\`datos/index.ts\` y \`datos/negocio.ts\`).`,
    archivos: [
      'apps/web/src/modules/turnos/datos/index.ts:1-11',
      'apps/web/src/modules/turnos/datos/agenda.ts:1-4',
      'apps/web/src/modules/turnos/datos/equipo.ts:1-3',
      'apps/web/src/modules/turnos/datos/negocio.ts:1-12',
      'apps/web/src/modules/turnos/datos/negocio.ts:172',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:17-20',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F, slug: 'rubros-fuera-de-turnos', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Canchas y clases con cupo fuera de Turnos',
    foco: 'Turnos agenda solo por profesional o por sala: canchas pasó a Alquileres y los ocho rubros de clases con cupo, a Gimnasio.',
    que: `\`ModoAgenda\` quedó en dos modos: \`'profesional'\` (cada turno es con una persona) y \`'recurso'\` (una sala, cabina o box). Antes también tenía \`'cancha'\` y \`'cupo'\`.

- Salieron de \`RUBROS_TURNOS\` nueve rubros: canchas (modo cancha) y gimnasio, crossfit, entrenamiento funcional, yoga y pilates, danza, artes marciales, natación y talleres (modo cupo).
- Con ellos se fueron sus temas y plantillas de sitio (\`storefront/tema.ts\` y \`plantillas.ts\`), la sección Clases del panel (\`admin/Clases.tsx\`, 313 líneas) y los textos que prometían canchas o cupos ("Por persona, por sala, por cancha o por cupo" en la sección de rubros).
- La familia "deporte" quedó como "Bienestar", con un solo rubro: electroestimulación (el negocio de ejemplo pasó a llamarse "Volt EMS").
- En el alta única, canchas se arma eligiendo Alquileres y las clases con cupo eligiendo Gimnasio, en el paso Módulo, y el buscador de rubros de Turnos ya no sugiere pádel ni yoga (QA del alta, 88a99). En el alta real esos dos módulos salen como "Próximamente".

En \`modules/turnos\` no quedó ningún dato de canchas ni de clases con cupo.`,
    archivos: [
      'apps/web/src/modules/turnos/datos/index.ts:13-15',
      'apps/web/src/modules/turnos/datos/index.ts:32-34',
      'apps/web/src/modules/turnos/datos/index.ts:89',
      'apps/web/src/modules/turnos/storefront/tema.ts:187',
      'apps/web/src/modules/turnos/landing/RubrosTurnos.tsx:42',
      'apps/web/src/modules/onboarding/alta/PasoModulo.tsx:28',
      'apps/web/src/modules/onboarding/alta/PasoModulo.tsx:33',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F, slug: 'codigo-muerto', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Código muerto de Turnos borrado y una sola carpeta compartida',
    foco: 'Se borraron 25 archivos de Turnos que nadie usaba (18 estaban vacíos) y quedó una sola carpeta compartida, _shared/.',
    que: `Se borró todo lo que nadie importaba. La mayoría eran archivos vacíos (0 bytes) que quedaron de una estructura vieja:
- \`shared/\` (CalendarioBase, useDisponibilidad, useReserva) y \`_shared/hooks/\` (useDisponibilidad, useReserva, useServicio): los hooks "repetidos" de las dos carpetas estaban vacíos.
- \`barberia/\` (cuatro archivos): vacía, y nadie la importaba.
- Cinco componentes de \`_shared/components/\` (CalendarioBase, FlujoReservaBase, SelectorCabina, SelectorCancha, SlotDisponible), \`layout/FooterTurnos\`, \`layout/NavbarTurnos\` y \`storefront/Servicios\`: vacíos.

Con código:
- \`admin/Clases.tsx\` (313 líneas): las clases con cupo, que pasaron a Gimnasio.
- Cinco funciones de Avanzado: Fidelidad, GiftCards, Recuperar, TurnoFijo y Plantillas (unas 700 líneas).
- \`_shared/orbita/Cielo.tsx\`: las estrellas del fondo, que no van con el panel minimalista.
- Exports y CSS que nadie usaba.

Así, consolidar \`_shared/\` y \`shared/\` fue borrar \`shared/\`: lo compartido de Turnos queda en una sola carpeta, \`_shared/\` (ChipEstado, QR y el lenguaje visual en \`orbita/\`). Las funciones para achicar una imagen en el navegador, que vivían dentro del alta, pasaron a \`lib/achicarImagen.ts\`: las usan el alta y la Apariencia de Turnos, que no se importan entre sí. Turnos quedó con eslint sin errores y \`tsc\` en verde.

Árbol de \`modules/turnos/\` (carpetas y cantidad de archivos):

\`\`\`
Antes (98675)                     Después
_shared/components/    7          _shared/components/    2
_shared/hooks/         3          _shared/orbita/        4
_shared/orbita/        5          admin/                15
admin/                18          admin/avanzado/        7
admin/avanzado/       12          admin/configuracion/  12
admin/configuracion/  12          datos/                 4
barberia/              4          demo/                  1
datos.ts                          horario.ts
demo/                  2          landing/               3
horario.ts                        layout/                1
landing/               3          storefront/           12
layout/                3          storefront/reserva/   10
onboarding/           21
shared/                3
storefront/           13
storefront/reserva/   10
\`\`\`

\`onboarding/\` no se borró: es el alta, que se mudó a \`modules/onboarding/alta\` (entrada transversal del alta, en Gimnasio).

**Diferencias con el plan:** la tarea del 29/10 pedía una carpeta \`shared/\` con un index; quedó la que tenía código, \`_shared/\`, sin index: cada import apunta a su archivo. La del 6/11 pedía "dos capturas del árbol": va como texto, arriba.`,
    archivos: [
      'apps/web/src/lib/achicarImagen.ts:1-4',
      'apps/web/src/modules/turnos/admin/avanzado/AvanzadoTurnos.tsx:25-27',
      'apps/web/src/modules/turnos/_shared/components/ChipEstado.tsx:1',
      'apps/web/src/modules/turnos/_shared/orbita/estilo.tsx:1-8',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F, slug: 'turnos-minimalista', tipo: 'diseño', quien: 'Mateo',
    titulo: 'Turnos minimalista: un acento, sin degradados ni brillo',
    foco: 'El panel de Turnos pasó a un solo color de acento, una tipografía y nada decorativo: sin degradados, sin brillos ni estrellas de fondo, sombras solo donde algo flota.',
    que: `Una sola hoja de estilo (prefijo \`tuo-\`) para el panel, el índice y la landing de la demo, con reglas fijas:
- **Un acento:** el primario del design system. \`--tuo-grad\` pasó del degradado azul a índigo (#2563EB → #4F46E5) al primario plano, y los indicadores del Resumen dejaron de tener un color cada uno.
- **Una tipografía:** Geist en títulos y cuerpo (antes los títulos iban en Sora) y Geist Mono en horas y números.
- **Nada decorativo:** el bloque oscuro del día es plano, sin el cielo de estrellas de \`Cielo.tsx\` ni el brillo detrás del dial; los botones sin degradado ni halo; las tendencias, una línea fina sin relleno.
- **Tokens:** todo pinta con \`--color-*\`, así el claro y el oscuro salen solos; en oscuro el texto sobre el primario usa \`--color-on-primary\` para llegar a AA.

La QA del 26/10 (251ec) sacó lo que quedaba: degradados en OrbitaDia, Avanzado, los indicadores y el marco del teléfono. La jerarquía la dan el tamaño, el peso y el espacio.

En las capturas, el Resumen antes (estrellas, halo en "Nuevo turno", indicadores de colores con relleno) y después.`,
    antes: { 1280: 'panel-resumen-antes-1280.webp', 390: 'panel-resumen-antes-390.webp' },
    despues: { 1280: 'panel-resumen-despues-1280.webp', 390: 'panel-resumen-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/turnos/_shared/orbita/estilo.tsx:1-8',
      'apps/web/src/modules/turnos/_shared/orbita/estilo.tsx:21-23',
      'apps/web/src/modules/turnos/admin/piezasPanel.tsx:45',
      'apps/web/src/modules/turnos/admin/piezasPanel.tsx:271',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F, slug: 'turnos-navegacion', tipo: 'diseño', quien: 'Mateo',
    titulo: 'Navegación del panel de Turnos: Hoy y Negocio',
    foco: 'El menú del panel quedó en dos grupos: Hoy (Resumen y Agenda) y Negocio (Clientes, Configuración y Avanzado). Servicios, equipo, espacios y ganancias pasaron adentro de Configuración.',
    que: `Antes el menú tenía tres grupos y ocho entradas: Día a día (Resumen, Agenda), Tu negocio (Servicios, Equipo, Clientes, Ganancias) y Ajustes (Configuración, Avanzado). Ahora son dos grupos y cinco entradas:
- **Hoy:** Resumen y Agenda.
- **Negocio:** Clientes, Configuración y Avanzado.

Servicios, Equipo, Espacios (solo en los rubros por sala o cabina) y Ganancias son cosas que se arman una vez: pasaron adentro de Configuración, como "Servicios y precios", "Espacios", "Equipo y roles" y "Ganancias y pagos". Alguien del equipo cuyo rol no puede configurar las sigue viendo como secciones sueltas, recortadas a lo suyo ("Mis ganancias", "Mis clientes").

En celular el menú va en el cajón (botón de menú) y Configuración muestra sus secciones en una tira de chips: en la captura a 390 se ve el comienzo de esa tira, igual antes y después. El cambio se ve a 1280.`,
    antes: { 1280: 'panel-configuracion-antes-1280.webp', 390: 'panel-configuracion-antes-390.webp' },
    despues: { 1280: 'panel-configuracion-despues-1280.webp', 390: 'panel-configuracion-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:6-11',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:191-200',
      'apps/web/src/modules/turnos/admin/configuracion/datos.ts:20-31',
      'apps/web/src/modules/turnos/admin/configuracion/datos.ts:29',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F, slug: 'turnos-avanzado', tipo: 'diseño', quien: 'Mateo',
    titulo: 'Avanzado de Turnos con tres funciones',
    foco: 'Avanzado pasó de ocho herramientas a tres (Precios por horario, Paquetes y bonos, Membresías y abonos), agrupadas por lo que resuelven: llenar la agenda y cobrar mejor.',
    que: `Avanzado era una vidriera de ocho herramientas ("2 de 7 funciones" activas, "Ver las 3 recomendadas", "Las 5 plantillas de tu rubro"). Ahora tiene tres:
- **Llenar la agenda:** Precios por horario (descuento en los horarios flojos).
- **Cobrar mejor:** Paquetes y bonos, y Membresías y abonos (plata por adelantado).

El bloque de arriba quedó plano, sin el planeta ni las estrellas, y dice cuántas están prendidas ("1 de 3 funciones"). El filtro "Recomendadas" solo aparece si el rubro tiene alguna (antes podía decir "Ver las 0 recomendadas"), y tocar "Avanzado" en el menú vuelve al inicio de Avanzado aunque haya una función abierta. Qué funciones quedan es una decisión aparte ("Avanzado se queda con Membresías, Paquetes y Precios por horario").`,
    antes: { 1280: 'panel-avanzado-antes-1280.webp', 390: 'panel-avanzado-antes-390.webp' },
    despues: { 1280: 'panel-avanzado-despues-1280.webp', 390: 'panel-avanzado-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/turnos/admin/avanzado/AvanzadoTurnos.tsx:1-5',
      'apps/web/src/modules/turnos/admin/avanzado/datosAvanzado.ts:10-13',
      'apps/web/src/modules/turnos/admin/avanzado/datosAvanzado.ts:39',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:218-222',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F, slug: 'avanzado-tres-funciones', tipo: 'decisión', quien: 'Mateo',
    titulo: 'Avanzado se queda con Membresías, Paquetes y Precios por horario',
    foco: 'De las funciones de Avanzado de Turnos sobreviven tres; Fidelidad, Gift cards, Recuperar, Turno fijo y la galería de Plantillas se borraron.',
    que: `En Turnos, Avanzado ofrece solo Membresías y abonos, Paquetes y bonos y Precios por horario. Fidelidad, Gift cards, Recuperar (clientes que no vuelven) y Turno fijo salieron del menú y del código, igual que la galería de Plantillas de Avanzado: las cinco plantillas del rubro se siguen eligiendo en Configuración → Apariencia.`,
    decision: 'Avanzado de Turnos tiene tres funciones: Membresías, Paquetes y Precios por horario. Las otras cinco se borran, no solo se esconden.',
    porque: 'Es la decisión 5 del pedido de Ale ("Secciones de Avanzado que sobreviven en Turnos: Membresías, Paquetes y PreciosHorario"). Son las que un negocio de turnos usa de verdad: repartir la demanda y cobrar por adelantado. El pedido decía sacarlas de la navegación; se borró también el código porque eran pantallas visuales sin backend (Turnos no tiene API) y sin entrada en el menú eran código muerto. Si alguna vuelve, está en la historia de git: las borra el commit a0f8d.',
    archivos: [
      'apps/web/src/modules/turnos/admin/avanzado/datosAvanzado.ts:10-13',
      'apps/web/src/modules/turnos/admin/avanzado/AvanzadoTurnos.tsx:25-27',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:204',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F, slug: 'rubros-a-alquileres-y-gimnasio', tipo: 'decisión', quien: 'Mateo',
    titulo: 'Canchas pasan a Alquileres y las clases con cupo a Gimnasio',
    foco: 'Turnos queda con la agenda por profesional y por sala; las canchas son de Alquileres (modo cancha) y las clases con cupo, de Gimnasio.',
    que: `Turnos tenía cuatro modos de agenda: por profesional, por recurso (sala o cabina), cancha (por hora) y cupo (clase con cupo). Los dos últimos se fueron a sus propios módulos, armados sobre \`lib/reservas\`: canchas es el modo cancha de Alquileres y los ocho rubros de clases con cupo son Gimnasio.`,
    decision: 'Turnos agenda por profesional o por sala. Canchas pasa a Alquileres (modo cancha). Gimnasio, crossfit, funcional, yoga y pilates, danza, artes marciales, natación y talleres pasan a Gimnasio.',
    porque: 'Es la decisión 3 del pedido de Ale. Una cancha se alquila por hora (franjas con distinto precio, turnos seguidos, extras como la luz) y una clase con cupo vende lugares en una grilla semanal (planes, socios, lista de espera): reglas que un turno con una persona no usa. Separados, cada módulo tiene solo lo suyo y Turnos deja de cargar dos modos que no le sirven a una barbería ni a un consultorio.',
    archivos: [
      'apps/web/src/modules/turnos/datos/index.ts:32-34',
      'apps/web/src/modules/alquileres/datos/index.ts:11-15',
      'apps/web/src/modules/gimnasio/datos/index.ts:12-14',
      'apps/web/src/modules/onboarding/alta/PasoModulo.tsx:28',
      'apps/web/src/modules/onboarding/alta/PasoModulo.tsx:33',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F, slug: 'qa-responsive-turnos', tipo: 'tarea', quien: 'Mateo',
    titulo: 'QA responsive de Turnos en 390, 768 y 1280',
    foco: 'Recorrida en el navegador de todas las pantallas de Turnos en cuatro anchos, con flujos a 1280 y a 390 con toque: arreglos de layout, números de verdad en vez de fijos y accesibilidad.',
    que: `Se recorrieron en el navegador todas las pantallas de Turnos a 1280, 768, 390 y 390 en oscuro, el panel entero (24 pantallas) y los flujos de reserva, Mis turnos, página simple y panel a 1280 y a 390 con toque. Lo que se arregló (commit 251ec):
- **Ganancias a 1280:** dentro de Configuración se rompía (regresión de a0f8d, al pasar Ganancias adentro de Configuración). Ahora los indicadores y la tabla se acomodan al ancho que les toca, con container queries.
- **Números de verdad:** las variaciones y la tendencia del Resumen salen de la agenda (el mismo día de la semana pasada y los últimos 7 días; sin datos no se muestran) en vez de "+12,5 %" y "+8,2 %" fijos, y un total en cero dice $0 y no "Incluido".
- **Huecos para ofrecer:** son botones de 44 px y solo aparecen donde entra el servicio más corto.
- **Celular:** el cajón del menú retiene el foco y deja inerte lo de atrás; la Agenda con turnos de 44 px y la vista Semana legible.
- **Mis turnos:** reprogramar solo ofrece días en que esa persona atiende y el aviso ya no tapa la hoja de cancelar; "Elegí con quién" muestra los horarios libres reales.
- **Calendario:** el .ics del turno lo arma \`lib/reservas/ics\`, con la hora en UTC, y se descarga sin cortes en Safari.
- Los degradados y brillos que quedaban (ver "Turnos minimalista"), "Agregar" y los canales de Mensajes de 44 px, y "Avanzado" en el menú vuelve al inicio de Avanzado.

En la consola solo queda el 401 de \`POST /api/auth/refresh\`, que es del entorno local sin sesión y aparece igual en el resto del sitio.

${comoQuedo('turnos', ['Agenda · 390', 'panel-agenda-despues-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/turnos/admin/Ganancias.tsx:27',
      'apps/web/src/modules/turnos/admin/KPIs.tsx:94',
      'apps/web/src/modules/turnos/admin/KPIs.tsx:109-113',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:15-18',
      'apps/web/src/modules/turnos/storefront/MisTurnos.tsx:411',
      'apps/web/src/modules/turnos/storefront/reserva/acciones.ts:11-24',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:218-222',
    ],
  }),

  // ─── Alquileres · Alan ──────────────────────────────────────────────────────
  entrada({
    modulo: 'alquileres', fecha: F, slug: 'alta-de-alquileres', tipo: 'tarea', quien: 'Alan',
    titulo: 'Alta de Alquileres: qué alquilás define el modo',
    foco: 'El primer paso propio de Alquileres en el alta única pregunta qué se alquila (por hora, un salón o un alojamiento) y eso define el modo; el siguiente pide lo mínimo de ese modo.',
    que: `Quien elige Alquileres en el alta única pasa por dos pasos propios antes de los comunes:
1. **¿Qué alquilás?** Canchas o espacios por hora, salón para eventos, o casa, depto o cabaña. Eso define el modo (cancha, bloque o estadía) y cómo se nombra lo que sigue: la estación del arco pasa a decir "Tus canchas", "Tu salón" o "Tu propiedad". Las tres tarjetas son radios nativos: una parada de Tab y flechas para elegir (pulido final, commit 6c542).
2. **Lo que alquilás:** las canchas con su precio por hora; o el salón con capacidad, duración del bloque, limpieza, depósito y paquetes; o la primera propiedad con huéspedes, ambientes, precio por noche, mínimo de noches y limpieza.

El resto (tu negocio, ubicación, tu página, cuenta y pago) es el del alta de todos los módulos. En la demo (\`/alquileres-demo/onboarding\`), al terminar se guarda el negocio en la demo de Alquileres y se abre su panel en ese modo. En el alta real (\`/onboarding/rubro\`) Alquileres sale como "Próximamente" y su código no se descarga.

${comoQuedo('alquileres', ['¿Qué alquilás? · 1280', 'alta-tipo-1280.webp'], ['¿Qué alquilás? · 390', 'alta-tipo-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/alquileres/onboarding/pasos.tsx:1-5',
      'apps/web/src/modules/alquileres/onboarding/pasos.tsx:70',
      'apps/web/src/modules/alquileres/onboarding/pasos.tsx:111',
      'apps/web/src/modules/alquileres/onboarding/pasos.tsx:54',
      'apps/web/src/modules/alquileres/datos/index.ts:49',
      'apps/web/src/modules/onboarding/alta/textos.ts:110-114',
      'apps/web/src/pages/alquileres-demo/onboarding.tsx:1-4',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'modo-cancha', tipo: 'tarea', quien: 'Alan',
    titulo: 'Modo cancha: reservas por hora',
    foco: 'Canchas, salas o boxes que se reservan por hora: precio por cancha, franjas con descuento o recargo, turnos seguidos, seña y extras, con la disponibilidad y el precio de lib/reservas.',
    que: `Para canchas, salas de ensayo o boxes. El negocio de ejemplo, Complejo La Cancha, tiene cuatro (Cancha 1 y Cancha 2 de fútbol 5, Pádel 1 y Tenis), cada una con su precio por hora, y define:
- cuánto dura un turno, cada cuánto arranca uno y cuántos seguidos se pueden tomar (hasta 3 en el ejemplo);
- franjas con descuento o recargo (−15 % de lunes a viernes de 9 a 16; +15 % todos los días de 19 a 22);
- seña (50 %), cancelación sin cargo (hasta 24 h antes) y extras (iluminación, pelotas, pecheras).

El sitio muestra las canchas y los próximos horarios libres. La reserva va cancha → día y horario → extras → tus datos → seña, sin registrarse, y queda en Mis reservas y en el panel. Los horarios libres salen de \`franjasDelDia\` y \`consecutivasDesde\` (nunca ofrece un turno que pise otro) y el precio de \`precioTurnosSeguidos\`: cada hora con el ajuste de su franja, con una línea por tramo en el resumen.

**Diferencias con el plan:** la tarea del 3/11 pide canchas "con duración y precio distintos": el precio es de cada cancha, pero la duración del turno es una sola para el negocio (el pedido hablaba de "duración mínima" y "saltos de horario" del negocio).

${comoQuedo('alquileres', ['Sitio · 1280', 'sitio-cancha-1280.webp'], ['Reserva · 390', 'reserva-cancha-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/alquileres/datos/index.ts:326-347',
      'apps/web/src/modules/alquileres/storefront/Reserva.tsx:1-4',
      'apps/web/src/modules/alquileres/storefront/Reserva.tsx:93-97',
      'apps/web/src/modules/alquileres/storefront/Home.tsx:1-4',
      'apps/web/src/lib/reservas/disponibilidad.ts:30',
      'apps/web/src/lib/reservas/disponibilidad.ts:55',
      'apps/web/src/lib/reservas/precio.ts:61',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'modo-bloque', tipo: 'tarea', quien: 'Alan',
    titulo: 'Modo bloque: salón para eventos',
    foco: 'Salones de cumpleaños, quinchos o salas de reunión que se reservan por bloque fijo, con paquetes por cantidad de invitados, extras, limpieza entre bloques, seña, saldo y depósito.',
    que: `Una reserva ocupa un bloque fijo del día. Los bloques salen del horario del salón, de lo que dura cada uno (4 h en el ejemplo) y de la limpieza entre uno y otro (90 min), que no se puede reservar: Salón Burbujas abre de miércoles a domingo y tiene "Tarde" de 14:00 a 18:00 y "Noche" de 19:30 a 23:30.
- **Paquetes por invitados:** hasta 30, 60 y 100, cada uno con lo que incluye (mesas, sillas y vajilla, pelotero, personal de salón, mesa dulce). El salón tiene cupo máximo (100) y no deja pasarse del paquete elegido.
- **Extras que suman al total:** DJ, inflables, animador, mozo extra, torta y decoración temática.
- **Plata:** seña del 30 % y el saldo en el lugar; depósito de garantía de $50.000 que solo se registra (no se cobra desde Órbita).
- **Política:** la cancelación sin cargo (hasta 72 h antes en el ejemplo) se muestra en el paso de la seña, antes de confirmar.

La reserva va día y bloque → paquete e invitados → extras → datos del evento (quién cumple, edad, notas) → seña. En el panel, Calendario muestra el mes con los días que tienen evento, y **Eventos** reemplaza a Clientes: cada evento tiene su ficha (cumpleañero o cumpleañera, edad, invitados, paquete, extras, saldo y notas), porque lo que el dueño busca es el evento y no la persona que reservó.

**Diferencias con el plan:** la tarea del 9/11 habla de bloques "cada uno con su precio": el precio es por paquete de invitados, como pedía la Fase 2. La del 12/11 pide además un mail de confirmación en modo STUB: no hay mail porque el módulo no tiene backend.

${comoQuedo('alquileres', ['Sitio · 1280', 'sitio-salon-1280.webp'], ['Reserva · 390', 'reserva-salon-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/alquileres/datos/index.ts:103-113',
      'apps/web/src/modules/alquileres/datos/index.ts:364-386',
      'apps/web/src/modules/alquileres/datos/index.ts:467-468',
      'apps/web/src/lib/reservas/disponibilidad.ts:84',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:432-436',
      'apps/web/src/modules/alquileres/admin/Eventos.tsx:1-4',
      'apps/web/src/modules/alquileres/storefront/Reserva.tsx:324-325',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'modo-estadia', tipo: 'tarea', quien: 'Alan',
    titulo: 'Modo estadía: casa, depto o cabaña',
    foco: 'Alojamiento por noches: rango de entrada y salida con dos toques, mínimo de noches, temporadas, fin de semana, limpieza, seña y varias propiedades, sin choques con reservas ni bloqueos.',
    que: `Reserva por rango de fechas: se toca el día de entrada y después el de salida. La salida no se duerme: del 14 al 16 son dos noches y otra reserva puede entrar el 16.
- **Cada propiedad:** máximo de huéspedes, mínimo de noches, precio por noche con temporadas (en Cabaña Arrayán: alta, baja y Carnaval, que cae adentro de la alta; si dos se pisan, manda la más corta), recargo de fin de semana (+15 % las noches de viernes y sábado), limpieza fija, seña (30 %) y horas de entrada y salida (15:00 y 10:00).
- **Sin choques:** un rango que pisa una reserva o un bloqueo del dueño no se puede elegir, y la pantalla dice por qué; tampoco uno más corto que el mínimo de noches.
- **Varias propiedades por cuenta:** Cabañas del Bosque tiene dos cabañas y un depto, cada uno con fotos, ambientes, camas, baños, comodidades, ubicación en el mapa y su calendario.
- **Precio claro:** una línea por precio (temporada o fin de semana) más la limpieza, así el total se entiende.

En el panel, Calendario es la ocupación del mes de cada propiedad, con llegadas, salidas y el porcentaje ocupado, y **Huéspedes** reemplaza a Clientes. En Mis reservas la estadía muestra su rango y se cancela sin cargo hasta 7 días antes (la política del ejemplo).

**Diferencias con el plan:** la tarea del 23/11 dice "con dos calendarios": el selector muestra un mes por vez, que es el estándar en celular, y el rango igual se elige con dos toques.

${comoQuedo('alquileres', ['Sitio · 1280', 'sitio-estadia-1280.webp'], ['Reserva · 390', 'reserva-estadia-390.webp'])}`,
    archivos: [
      'apps/web/src/lib/reservas/estadia.ts:1-4',
      'apps/web/src/lib/reservas/estadia.ts:119',
      'apps/web/src/lib/reservas/estadia.ts:145',
      'apps/web/src/design-system/reservas/Calendario.tsx:146',
      'apps/web/src/modules/alquileres/datos/index.ts:115-133',
      'apps/web/src/modules/alquileres/datos/index.ts:400-433',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:314-316',
      'apps/web/src/modules/alquileres/storefront/MisReservas.tsx:47-54',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'panel-alquileres', tipo: 'tarea', quien: 'Alan',
    titulo: 'Panel de Alquileres por modo',
    foco: 'El panel muestra solo lo que aplica al modo: la agenda (Reservas o Calendario), Clientes, Eventos o Huéspedes, Ingresos y Configuración, con la seña, el saldo y el depósito registrados a mano.',
    que: `Cuatro secciones, las que el modo necesita:
- **Agenda:** Reservas en canchas (el día, cancha por cancha y hora por hora; en celular, una lista por cancha); Calendario en el salón (el mes con los días con evento y los eventos del día elegido) y en la estadía (la ocupación del mes por propiedad, con llegadas y salidas). Desde cualquiera se abre el detalle de una reserva (registrar seña, saldo o depósito, cancelar, marcarla realizada) y se agenda a mano.
- **La gente:** Clientes en canchas, Eventos en el salón y Huéspedes en la estadía, con cuántas veces reservaron, cuánto gastaron y su historial. Sale de las reservas: no hay una lista aparte que mantener.
- **Ingresos:** cuánto entró, cuántas reservas, qué seña falta cobrar y la ocupación del período, con una serie por semana y otra por unidad, en el acento del sistema.
- **Configuración:** pestañas con borrador y botón Guardar: datos, horarios, reglas de reserva, lo propio del modo (canchas y precios por franja; salón, paquetes y extras; propiedades con temporadas, fotos y mapa) y calendarios (.ics).

Todo vive en el almacén de la demo, en el navegador: una reserva hecha en el sitio aparece en el panel, y lo que se confirma en el panel se ve en Mis reservas.

${comoQuedo('alquileres', ['Reservas de canchas · 1280', 'panel-cancha-1280.webp'], ['Calendario de la estadía · 390', 'panel-estadia-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/alquileres/admin/Panel.tsx:1-9',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:102',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:1-7',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:432-436',
      'apps/web/src/modules/alquileres/admin/Ingresos.tsx:1-4',
      'apps/web/src/modules/alquileres/admin/configuracion/comun.tsx:91',
      'apps/web/src/modules/alquileres/datos/negocio.ts:1-5',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'calendarios-ics', tipo: 'tarea', quien: 'Alan',
    titulo: 'Calendarios .ics de Alquileres: exportar de verdad, importar simulado',
    foco: 'Cada cancha, salón o propiedad descarga su calendario .ics generado en el navegador; importar la URL .ics de Airbnb, Booking o Google es simulado y la pantalla lo dice.',
    que: `En Configuración → Calendarios (.ics):
- **Exportar (real):** cada cancha, salón o propiedad tiene "Descargar calendario (.ics)". El archivo se arma en el navegador con sus reservas: las estadías como días enteros y las canchas y los bloques con hora en UTC. Los bloqueos del dueño salen como "No disponible", así el otro sistema tampoco vende esas fechas; lo que vino de un calendario externo no se vuelve a exportar.
- **Importar (simulado):** se elige para qué unidad, se le pone un nombre y se pega la URL .ics que dan Airbnb, Google o Booking (la de Booking termina en \`ical.html\` y también vale). No se descarga nada: se cargan dos bloqueos de ejemplo, y la pantalla lo avisa con el rótulo "Demo: sincronización simulada" y con "En la demo no se descarga nada". Lo importado bloquea de verdad en los tres modos y, al quitar el calendario, se van sus bloqueos.

Generar y leer el .ics es de \`lib/reservas/ics\`, con tests. Falta probar el archivo descargado en Google Calendar y en el calendario del iPhone: lo piden las tareas del 25/11 y del 4/12 del plan, que por eso no se vincularon.

${comoQuedo('alquileres', ['Exportar · 1280', 'configuracion-calendarios-1280.webp'], ['Importar · 390', 'configuracion-calendarios-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/alquileres/admin/configuracion/Calendarios.tsx:1-3',
      'apps/web/src/modules/alquileres/admin/configuracion/Calendarios.tsx:39',
      'apps/web/src/modules/alquileres/admin/configuracion/Calendarios.tsx:49',
      'apps/web/src/lib/reservas/ics.ts:1-7',
      'apps/web/src/lib/reservas/ics.ts:70',
      'apps/web/src/lib/reservas/ics.ts:125',
      'apps/web/src/design-system/reservas/piezas.tsx:288',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'calendarios-solo-ical', tipo: 'decisión', quien: 'Alan',
    titulo: 'Calendarios externos solo por iCal (.ics)',
    foco: 'Sin sincronización con Airbnb, Booking ni Google: Alquileres (y Gimnasio) exportan su .ics y lo de afuera entra por la URL .ics del calendario externo.',
    que: `Los calendarios externos se resuelven con iCal (.ics), el formato que Airbnb, Booking y Google ya usan para exportar e importar disponibilidad: Alquileres exporta el calendario de cada unidad y lee la URL .ics de uno externo (simulado en la demo). Gimnasio usa el mismo esquema para su grilla de clases.`,
    decision: 'Calendarios externos solo por iCal (.ics): exportar real e importar por URL. Sin APIs de Airbnb, Booking ni Google.',
    porque: 'Es la decisión 7 del pedido de Ale. Sincronizar con Airbnb, Booking o Google necesita las APIs de partner de cada uno y un servidor que consulte y guarde, y estos módulos no tienen backend; el .ics lo aceptan los tres sin acuerdos. La consecuencia es que no hay un link de suscripción que se actualice solo (lo pide la tarea del 3/12 del plan, que por eso no se vinculó): servir un .ics vivo necesita un servidor.',
    archivos: [
      'apps/web/src/modules/alquileres/admin/configuracion/Calendarios.tsx:1-3',
      'apps/web/src/modules/alquileres/admin/configuracion/Calendarios.tsx:74',
      'apps/web/src/modules/gimnasio/admin/configuracion/Calendarios.tsx:21',
      'apps/web/src/lib/reservas/ics.ts:1-7',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'cobros-a-mano', tipo: 'decisión', quien: 'Alan',
    titulo: 'Seña, saldo y depósito se registran a mano',
    foco: 'En Alquileres (y en Gimnasio) Órbita no cobra nada nuevo: el pago de la seña es simulado y el dueño registra a mano la seña, el saldo y el depósito.',
    que: `En el sitio, el pago de la seña es simulado. En el panel, el detalle de cada reserva tiene "Registrar seña", "Registrar saldo" y "Registrar depósito": el dueño marca lo que cobró por su cuenta. El depósito de garantía del salón nunca se cobra desde Órbita, solo queda registrado. En Gimnasio, los planes y las clases sueltas también se registran a mano (lo dice Ingresos).`,
    decision: 'Seña, saldo y depósito se registran a mano desde el panel. No se integran cobros nuevos.',
    porque: 'Es la decisión 6 del pedido de Ale. Los módulos son demos sin backend, y cobrar de verdad (con Mercado Pago u otro medio) necesita uno: la cuenta de cobro del negocio, los avisos de pago y las devoluciones. Registrar a mano alcanza para mostrar el circuito completo (seña, saldo, depósito) sin prometer un cobro que no existe.',
    archivos: [
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:432-436',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:450-452',
      'apps/web/src/modules/alquileres/datos/index.ts:110-111',
      'apps/web/src/modules/alquileres/storefront/Reserva.tsx:8-9',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:148',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'bloquear-dia-canchas-y-salon', tipo: 'decisión', quien: 'Alan',
    titulo: 'Bloquear un día también en canchas y en el salón',
    foco: 'La QA de Alquileres sumó "Bloquear un día" en canchas y en el salón, que el pedido no exigía: queda como decisión a confirmar por Alan.',
    que: `En la agenda de canchas y del salón hay un botón "Bloquear un día": se elige el día, el motivo y, en canchas, una cancha o todas. Desde ahí ese día no se puede reservar. Lo que ya estaba reservado sigue en pie: la pantalla avisa cuántas reservas hay, y se cancelan desde la agenda si no se van a poder usar. Usa el mismo bloqueo que "Bloquear fechas" de la estadía y que lo importado por .ics.`,
    decision: 'Canchas y salón también tienen "Bloquear un día" (feriado, torneo, mantenimiento o un evento propio), además del "Bloquear fechas" de la estadía.',
    porque: 'La agregó la QA de Alquileres (commit ce12d) sin que el pedido lo exigiera: el pedido solo hablaba de bloqueos del dueño en la estadía, pero una cancha en mantenimiento o un salón cerrado por feriado tienen el mismo problema, y en esos dos modos no había cómo cerrar un día puntual desde el panel. Queda a confirmar por Alan: si no va, se saca el botón de la agenda de canchas y del salón (BloquearDia en Reservas.tsx).',
    archivos: [
      'apps/web/src/modules/alquileres/admin/Bloquear.tsx:1-5',
      'apps/web/src/modules/alquileres/admin/Bloquear.tsx:18',
      'apps/web/src/modules/alquileres/datos/index.ts:135-146',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'qa-responsive-alquileres', tipo: 'tarea', quien: 'Alan',
    titulo: 'QA responsive de Alquileres en 390, 768 y 1280',
    foco: 'Recorrida en el navegador de los tres modos en cuatro anchos, con ocho suites de flujos: dos cuentas de plata corregidas en lib/reservas, la recarga del panel y una veintena de arreglos de diseño.',
    que: `Se recorrieron en el navegador los tres modos: 36 pantallas a 1280, 768, 390 y 390 en oscuro, y ocho suites de flujos con Playwright (a 1280 y a 390 con toque), sin fallas en la última pasada. Lo que se arregló (commit ce12d):

**Cuentas** (\`lib/reservas\` pasó de 36 a 40 tests):
- Turnos seguidos: cada hora se cobra con su franja. Antes el ajuste de la primera hora se aplicaba a todas (de 15 a 17 un día de semana cobraba las dos con el −15 %).
- Redondeo: 45.000 × 1,15 daba $51.700 por la coma flotante; ahora $51.800.
- Un rango de un solo día dice "20 de noviembre" y no "20 al 20 de noviembre".

**Panel:**
- Al recargar en Configuración se veía el negocio de ejemplo y guardar pisaba lo del dueño: el almacén avisa cuándo ya leyó lo guardado (\`useHidratado\`) y las secciones se vuelven a montar con eso.
- "Última" en Clientes y Huéspedes mostraba una reserva futura; los días de "Precios por horario" se desarmaban al tocar uno; sin desborde a 390 en Propiedades y Calendarios; acepta la URL iCal de Booking; "Bloquear un día" en canchas y en el salón (decisión aparte); días completos del salón sin tachar; plurales ("1 noche", "1 huésped").

**Sitio y reserva:**
- La reserva arranca en "Cuándo" si se viene de un horario o de una propiedad; la seña figura desde el principio; la barra fija dice qué falta; desglose por noche y franjas incluidas marcadas.
- Pie con márgenes, marca de 44 px, galería sin huecos con 1 a 4 fotos, precios de temporada sin cortes y el mapa fuera del orden del Tab.
- Mis reservas: dos próximas y cuatro anteriores, y un aviso de que la demo tiene la fecha fija.`,
    archivos: [
      'apps/web/src/lib/reservas/precio.ts:42-47',
      'apps/web/src/lib/reservas/precio.ts:53-61',
      'apps/web/src/lib/reservas/fechas.ts:119',
      'apps/web/src/modules/alquileres/datos/negocio.ts:87',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:67-71',
      'apps/web/src/modules/alquileres/admin/Clientes.tsx:43',
      'apps/web/src/modules/alquileres/storefront/Reserva.tsx:112',
      'apps/web/src/modules/alquileres/storefront/Sitio.tsx:269',
      'apps/web/src/modules/alquileres/storefront/MisReservas.tsx:42-43',
    ],
  }),

  // ─── Gimnasio · Ale ─────────────────────────────────────────────────────────
  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'grilla-y-reserva', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: grilla semanal, reserva de lugar y lista de espera',
    foco: 'Clases con cupo, profe y sala en una grilla que se repite cada semana; se reserva el lugar sin registrarse y, si la clase está llena, la lista de espera avanza sola.',
    que: `Cada negocio tiene una grilla semanal de clases (actividad, día, hora, profe, sala y cupo) que se repite todas las semanas y se edita desde el panel (Clases → Grilla semanal).
- **En el sitio:** hoy arriba (lo que queda del día) y la semana completa, cada clase con los lugares libres o "Completa · lista de espera".
- **Reserva:** clase → cómo se paga (plan, pack, suelta o prueba) → datos → listo, sin registrarse: con nombre y celular alcanza, y quien ya tiene plan entra con su celular. Se reserva con anticipación limitada (hasta 14 días en el ejemplo de crossfit) y se cancela sin perder la clase hasta un plazo (2 h antes en ese ejemplo).
- **Lista de espera que avanza sola:** si la clase está llena, la persona queda en espera; cuando alguien cancela, el primero que esperaba pasa a reservado, y si el dueño le sube el cupo a la clase, pasan los que entren. Con un lugar libre, desde el panel también se le puede "dar el lugar" a mano.

La reserva aparece en Mis clases y en el panel: el cupo y las reglas son las mismas desde los dos lados porque viven en el almacén de la demo.

${comoQuedo('gimnasio', ['Sitio · 1280', 'sitio-1280.webp'], ['Reserva · 390', 'reserva-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/datos/index.ts:113-114',
      'apps/web/src/modules/gimnasio/datos/index.ts:567',
      'apps/web/src/modules/gimnasio/datos/negocio.ts:6-12',
      'apps/web/src/modules/gimnasio/datos/negocio.ts:177-179',
      'apps/web/src/modules/gimnasio/storefront/Home.tsx:1-3',
      'apps/web/src/modules/gimnasio/storefront/Reserva.tsx:1-4',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:1-4',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'planes', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: planes de prueba, clase suelta, pack y membresía',
    foco: 'Cuatro tipos de plan para todos los rubros: prueba gratis una vez por persona, clase suelta, pack que se descuenta al reservar y membresía con tope semanal o pase libre.',
    que: `Todos los rubros usan los mismos cuatro tipos de plan, cada uno con precio, vigencia en días y si se ofrece en el sitio:
- **Clase de prueba:** gratis, una vez por persona. Se reconoce por el celular (los últimos 8 dígitos) o el email, aunque reserve como alguien nuevo.
- **Clase suelta:** se paga esa clase.
- **Pack de N clases:** se descuenta una al reservar; si se cancela a tiempo, vuelve. Quien pasa de la lista de espera a reservado también la descuenta. Con el pack agotado, la reserva ofrece elegir otro plan.
- **Membresía mensual:** con tope de clases por semana (2 o 3 en el ejemplo) o pase libre. La clase de más de esa semana no entra con la membresía y se puede pagar aparte como suelta.

Las reglas valen igual desde el sitio y desde el panel y tienen 14 tests (\`datos/__tests__/reglas.test.ts\`). En Mis clases cada socio ve su plan, cuándo vence y cuántas clases usó esa semana.

${comoQuedo('gimnasio', ['Mis clases · 390', 'mis-clases-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/datos/index.ts:65-72',
      'apps/web/src/modules/gimnasio/datos/index.ts:116-130',
      'apps/web/src/modules/gimnasio/datos/index.ts:599',
      'apps/web/src/modules/gimnasio/datos/index.ts:606-623',
      'apps/web/src/modules/gimnasio/storefront/Reserva.tsx:6-10',
      'apps/web/src/modules/gimnasio/datos/__tests__/reglas.test.ts:1-5',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'socios-vencimientos', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: socios con plan, vencimiento y aviso a 7 días',
    foco: 'Cada socio con su plan, vencimiento, clases que le quedan y asistencia; los que vencen en los próximos 7 días van primero, con un aviso arriba y la renovación desde la ficha.',
    que: `Socios (Atletas en crossfit; Alumnos o Participantes en otros rubros) muestra a cada persona con su plan, cuándo vence, cuántas clases le quedan (pack o tope semanal) y su asistencia de los últimos 30 días.
- Los que vencen en los próximos 7 días van primero, con un aviso arriba ("2 planes vencen en los próximos 7 días: …").
- Indicadores y filtros: Al día, Vencen en 7 días, Vencidos (plan vencido o pack agotado) y Sin plan, más un buscador por nombre o teléfono. En celular la tabla pasa a tarjetas y los filtros van detrás de un botón.
- Desde la ficha se asigna un plan o se renueva el que tiene, y se ve el historial.

**Diferencias con el plan:** la tarea del 12/11 pedía además el aviso por mail, en modo STUB. No hay mail porque el módulo no tiene backend: el aviso es el del panel.

${comoQuedo('gimnasio', ['Socios · 1280', 'panel-socios-1280.webp'], ['Socios · 390', 'panel-socios-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:1-4',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:98-99',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:181-197',
      'apps/web/src/modules/gimnasio/datos/index.ts:576',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'check-in-y-pagina-publica', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: check-in y página pública',
    foco: 'Check-in desde la lista de asistencia de cada clase en el panel y desde Mis clases; página pública con hoy, la semana, los planes, cómo llegar y Mis clases.',
    que: `**Check-in**, en los dos lados:
- En el panel, cada clase abre su lista: check-in por persona, "Faltó" en las clases que ya pasaron y la lista de espera con "Darle el lugar".
- En Mis clases, el socio hace su check-in desde la reserva.
- Se abre el día de la clase, unos minutos antes (configurable); en las clases pasadas sirve para corregir la asistencia.

**Página pública:** hoy (lo que queda del día), la semana completa con los lugares libres, los planes con precio (la clase de prueba aparte, arriba), dónde queda con el mapa, y "Mis clases": plan, vencimiento, clases que quedan, próximas clases con check-in y cancelación, lista de espera e historial de asistencia. En celular, el botón de reservar queda fijo al pie sin tapar el contenido.

**Diferencias con el plan:** las tareas del 16/11 y del 17/11 piden buscar al socio por nombre, guardar la hora del ingreso y avisar en el check-in si el plan está vencido. El check-in quedó por clase (la lista de asistencia, como pedía la Fase 3): no guarda la hora ni avisa del plan vencido. La del 16/11 se vinculó a esta entrada; la del 17/11 no.

${comoQuedo('gimnasio', ['Clases del día · 1280', 'panel-clases-1280.webp'], ['Mis clases · 390', 'mis-clases-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:220-221',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:255',
      'apps/web/src/modules/gimnasio/storefront/MisClases.tsx:1-5',
      'apps/web/src/modules/gimnasio/storefront/MisClases.tsx:48',
      'apps/web/src/modules/gimnasio/storefront/Sitio.tsx:1-4',
      'apps/web/src/modules/gimnasio/storefront/Home.tsx:147',
      'apps/web/src/modules/gimnasio/storefront/Sitio.tsx:153',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'panel-e-ingresos', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: panel con clases, socios, ingresos y configuración',
    foco: 'El panel del gimnasio tiene cuatro secciones: Clases (el día y la grilla), Socios, Ingresos por período y por plan, y Configuración con horarios, actividades, profes, planes y calendarios.',
    que: `Cuatro secciones:
- **Clases:** el día, con la ocupación de cada clase (barra de cupo, "N de M vinieron" en las pasadas, quiénes esperan), y la grilla semanal para editar.
- **Socios:** ver "Socios con plan, vencimiento y aviso a 7 días".
- **Ingresos:** lo que entró por planes y clases sueltas, socios al día, vencen en 7 días y ocupación, para Este mes, Mes pasado o Últimos 3 meses, con una serie por semana y "Por plan" en filas de mayor a menor. Las ventas se cuentan por la fecha en que arrancó el plan y, para atrás, una renovación por vigencia desde que la persona es socia.
- **Configuración:** datos del negocio, horarios, actividades, salas y profes, planes y precios, reglas de reserva, días sin clases y calendarios .ics (el esquema de Alquileres: la grilla de las próximas cuatro semanas se exporta de verdad y la importación es simulada).

**Diferencias con el plan:** la tarea del 1/12 pide comparar el mes contra el anterior; Ingresos no los muestra lado a lado (se ve cambiando el período), y por eso no se vinculó.

${comoQuedo('gimnasio', ['Ingresos · 1280', 'panel-ingresos-1280.webp'], ['Ingresos · 390', 'panel-ingresos-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:1-7',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:1-4',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:1-5',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:20',
      'apps/web/src/modules/gimnasio/admin/configuracion/Negocio.tsx:6',
      'apps/web/src/modules/gimnasio/admin/configuracion/Actividades.tsx:25',
      'apps/web/src/modules/gimnasio/admin/configuracion/Calendarios.tsx:21',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'un-motor-para-clases-con-cupo', tipo: 'decisión', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: un solo motor para todos los rubros con cupo',
    foco: 'Gimnasio, crossfit, funcional, yoga y pilates, danza, artes marciales, natación y talleres comparten un solo motor; lo que cambia por rubro son los datos y los nombres.',
    que: `Los ocho rubros usan la misma grilla semanal con cupo, profe y sala; los mismos cuatro tipos de plan; los mismos socios, check-in y lista de espera; y las mismas pantallas. Lo que cambia por rubro está en los datos: actividades, salas, profes, planes y precios por defecto, fotos y cómo se llama cada cosa (Coach y Atletas en crossfit, Sensei en artes marciales, Tallerista y Participantes en talleres). Desde el pulido final (commit 6c542) cada rubro tiene su foto de portada; natación, danza y artes marciales usan la más neutra que hay porque faltan fotos propias (pileta, salón de baile, dojo).`,
    decision: 'Un solo motor de clases con cupo para los ocho rubros de Gimnasio, con datos y nombres por rubro.',
    porque: 'Lo pide la Fase 3 del pedido de Ale ("Todos son clases con cupo y comparten el mismo motor"). Un motor por rubro serían ocho copias de las mismas reglas (cupo, lista de espera, tope semanal, pack, prueba una vez por persona) que se desalinean con el primer arreglo; con uno solo, los 14 tests de reglas valen para los ocho.',
    archivos: [
      'apps/web/src/modules/gimnasio/datos/index.ts:12-14',
      'apps/web/src/modules/gimnasio/datos/index.ts:29',
      'apps/web/src/modules/gimnasio/datos/index.ts:74-102',
      'apps/web/src/modules/gimnasio/datos/__tests__/reglas.test.ts:1-5',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'qa-responsive-gimnasio', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: QA responsive en 390, 768 y 1280',
    foco: 'Recorrida en el navegador de cinco rubros en cuatro anchos y 294 verificaciones de flujos: arreglos de recarga, datos de ejemplo coherentes, check-in y contraste.',
    que: `Se recorrieron en el navegador cinco rubros a 1280, 768, 390 y 390 en oscuro, con 294 verificaciones de flujos en Playwright a 1280 y a 390 con toque. Lo que se arregló (commit b1b1c):
- **Recarga:** al recargar el panel en Configuración se veía el negocio de ejemplo y guardar pisaba lo del dueño. El almacén avisa cuándo ya leyó lo guardado (\`useHidratado\`) y el panel espera; la reserva se vuelve a montar con lo guardado.
- **Datos de ejemplo coherentes:** el plantel se calcula según el cupo de la grilla, cada socio viene en sus días fijos y respeta su plan, y las renovaciones cuentan en Ingresos (antes había 16 socios para 25 clases y gente sin plan con 53 clases en un mes). Socios muestra de a 25.
- **Check-in** solo desde la ventana del día o en clases pasadas; una clase en curso ya no se puede reservar por link.
- **Contraste y textos:** barra de cupo y "Vence" con contraste AA, "Completa" legible, "1 lugar" en singular.
- **Sitio:** planes con la prueba aparte, pie alineado, marca de 44 px. **Reserva:** el botón fijo dice "Pagar $X". **Mis clases:** la asistencia en su fila.
- **Configuración:** la pestaña activa visible en la tira; los bloqueos de un día bien escritos. **Ingresos:** "Últimos 3 meses" son tres, sin semanas futuras en cero, y "Por plan" en filas ordenadas.`,
    archivos: [
      'apps/web/src/modules/gimnasio/datos/negocio.ts:228',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:146-150',
      'apps/web/src/modules/gimnasio/datos/index.ts:362-369',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:220-221',
      'apps/web/src/modules/gimnasio/storefront/Reserva.tsx:169',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:165',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:98',
    ],
  }),

  // ─── Transversal (en Gimnasio, el módulo de Ale) ────────────────────────────
  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'lib-reservas', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: lib/reservas, la lógica compartida de reservas',
    foco: 'Reglas puras de calendario y de plata para Alquileres, Gimnasio, el alta y Turnos: fechas, solapamiento, disponibilidad, precio, estadía e iCal, con 40 tests.',
    que: `\`apps/web/src/lib/reservas/\` es una librería de funciones puras: sin React, sin estado, sin leer el navegador ni la hora actual (el "hoy" entra como parámetro). Cada archivo con sus tests de vitest, 40 en total:
- \`fechas.ts\`: fechas \`AAAA-MM-DD\` y horas en minutos, sin zona horaria, y los textos de fecha.
- \`solapamiento.ts\`: si dos tramos \`[desde, hasta)\` se pisan; 10:00 a 10:30 y 10:30 a 11:00 no chocan.
- \`disponibilidad.ts\`: franjas libres de un día, turnos seguidos con saltos de horario, bloques fijos con limpieza en el medio y ocupación.
- \`precio.ts\`: franjas con descuento o recargo, extras, seña, saldo y redondeo a cien; los turnos seguidos, cada uno con su franja.
- \`estadia.ts\`: noches, temporadas (si se pisan, manda la más corta), fin de semana, mínimo de noches, rangos ocupados y salida máxima.
- \`ics.ts\`: generar el .ics (estadías como días enteros, el resto con hora en UTC, líneas plegadas por bytes UTF-8), leer uno externo y descargarlo.

La usan Alquileres, Gimnasio, el kit de reservas, los pasos de reservas del alta y Turnos (las fechas y el .ics). La QA de Alquileres (ce12d) corrigió ahí dos cuentas, que quedaron bien en todos lados a la vez: los turnos seguidos cobraban todas las horas con el ajuste de la primera, y 45.000 × 1,15 daba $51.700 por la coma flotante (ahora $51.800). El porqué de compartirla y qué puede ir ahí está en \`lib/reservas/README.md\` (decisión "Módulos independientes").

**Diferencias con el plan:** la tarea del 27/10 habla de "cupos": el cupo de las clases es una regla de Gimnasio y está en sus propios tests (\`gimnasio/datos/__tests__/reglas.test.ts\`), no en la librería.`,
    archivos: [
      'apps/web/src/lib/reservas/README.md:12-24',
      'apps/web/src/lib/reservas/fechas.ts:1-8',
      'apps/web/src/lib/reservas/solapamiento.ts:1-4',
      'apps/web/src/lib/reservas/disponibilidad.ts:1-5',
      'apps/web/src/lib/reservas/precio.ts:1-3',
      'apps/web/src/lib/reservas/precio.ts:53-61',
      'apps/web/src/lib/reservas/estadia.ts:1-4',
      'apps/web/src/lib/reservas/ics.ts:1-7',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'kit-reservas', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: kit design-system/reservas',
    foco: 'La UI compartida de Alquileres, Gimnasio y los pasos de reservas del alta (prefijo rv-): calendario de día y de rango, campos, modales que en celular son hoja inferior, indicadores, barras y el panel con cajón.',
    que: `\`apps/web/src/design-system/reservas/\` es el kit visual de reservas, con las mismas reglas que \`lib/reservas\`: no sabe de ningún módulo.
- **estilo.tsx:** una hoja \`rv-\` para el panel, el alta y el sitio: un acento, la tipografía del cuerpo, bordes finos, sin degradados ni brillos, con los tokens \`--color-*\` (el claro y el oscuro salen solos; el sitio redefine los tokens con el tema del negocio). Inputs de 16 px, toques de 44 px en celular, foco visible y movimiento que se apaga con \`prefers-reduced-motion\`.
- **Calendario.tsx:** un mes por vez y celdas de 44 px, para elegir un día o un rango con dos toques (entrada y salida), también con teclado (flechas, Inicio y Fin, RePág y AvPág).
- **piezas.tsx:** encabezado, campos, selectores, segmentados, interruptores, modal (hoja inferior en celular, con el foco retenido), aviso, indicadores, barras, filtros plegables y la etiqueta "Demo: sincronización simulada".
- **LayoutPanel.tsx:** barra lateral de 240 px en escritorio y cajón por debajo de 768 px (el foco entra al ítem activo, lo de atrás queda inerte y Escape lo cierra).

La QA (commit 8ebb7) lo ajustó en celular: el cajón llega hasta abajo, el modal y el cajón frenan el scroll de la página, el aviso sale arriba si hay una hoja abierta, los errores y ayudas de los campos ya no salen como un segundo rótulo en negrita, la salida de un rango en un día ocupado ya no sale tachada, las fechas se leen en oscuro (solo en el panel), los íconos van en el renglón del texto y las barras muestran su monto al tocarlas o enfocarlas. En el pulido final (commit 6c542), Campo, Area y Selector dejan la ayuda y el error fuera del \`<label>\`, enlazados con \`aria-describedby\` (y \`aria-invalid\` con error), así el lector no los lee dos veces, y las tarjetas que se eligen como radio (\`.rv-card--radio\`) se recorren con flechas.`,
    archivos: [
      'apps/web/src/design-system/reservas/estilo.tsx:1-12',
      'apps/web/src/design-system/reservas/Calendario.tsx:1-12',
      'apps/web/src/design-system/reservas/Calendario.tsx:146',
      'apps/web/src/design-system/reservas/piezas.tsx:1-3',
      'apps/web/src/design-system/reservas/piezas.tsx:144',
      'apps/web/src/design-system/reservas/piezas.tsx:163',
      'apps/web/src/design-system/reservas/piezas.tsx:174',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:1-10',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'modulos-independientes', tipo: 'decisión', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: módulos independientes, lo compartido solo en lib/reservas y el kit',
    foco: 'Turnos, Alquileres y Gimnasio no se importan entre sí; lo que comparten vive en lib/reservas y design-system/reservas, que no conocen a ningún módulo, y eslint lo hace cumplir.',
    que: `Turnos, Alquileres y Gimnasio no se importan entre sí ni importan el alta. Lo que comparten vive en dos lugares que no conocen a ningún módulo: \`lib/reservas\` (reglas de calendario y de plata) y \`design-system/reservas\` (el kit \`rv-\`). El único que conoce a los cuatro módulos es el alta, en un solo sentido. El porqué está escrito en \`lib/reservas/README.md\`, y eslint lo hace cumplir con \`no-restricted-imports\`: un import de un módulo a otro, o de lo compartido a un módulo, es error. Alquileres y Gimnasio tampoco dependen de Tienda ni de la landing.`,
    decision: 'Cada módulo es independiente. Lo compartido vive solo en lib/reservas y design-system/reservas, y eslint marca como error cualquier import entre módulos.',
    porque: 'Ale lo pidió explícito: "cada módulo es independiente", para poder cambiar, borrar o pasarle un módulo a otra persona sin tocar los demás. Se comparte solo lo que son las mismas cuentas, porque una cuenta escrita tres veces termina dando tres resultados: el redondeo de 45.000 × 1,15 se arregló una vez en precio.ts y quedó bien en todos lados, y el .ics de Turnos pasó de hora local a UTC al usar ics.ts. Queda una excepción: Turnos usa piezas de Tienda y de la landing desde antes de esta regla, y cortarlo toca Tienda en producción (decisión abierta "Turnos todavía usa piezas de Tienda y de la landing", en Turnos).',
    archivos: [
      'apps/web/src/lib/reservas/README.md:3-10',
      'apps/web/src/lib/reservas/README.md:47-58',
      'apps/web/eslint.config.mjs:5-27',
      'apps/web/eslint.config.mjs:32-46',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'plan-por-modulo', tipo: 'decisión', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el plan de cada módulo es una lista de tareas, no una por semana',
    foco: 'Cada módulo guarda todas sus tareas en una sola lista, con la semana de cada una en los dos horizontes, para poder cambiar de horizonte sin perder lo hecho.',
    que: `El plan de cada módulo con plan (Turnos, Alquileres y Gimnasio) es una sola lista de tareas en \`modules/superadmin/modulos/plan.ts\`. Cada tarea tiene día, quién, criterio de listo y su semana en los dos horizontes: \`semana\` en el de 2 meses y \`semana1m\` en el de 1 mes (o \`null\` si queda afuera, como la estadía). El estado de cada semana se calcula a partir de sus tareas, y los títulos de las semanas de cada horizonte van en el plan.`,
    decision: 'Una lista de tareas por módulo, con la semana de cada tarea en los dos horizontes. El pedido original decía un ítem por semana (modulo.<slug>.semana-N).',
    porque: 'Al pasar al horizonte de 1 mes, las tareas de las semanas 5 a 8 se comprimen en la 3 y la 4, y la estadía queda afuera: guardadas por semana, una tarea quedaría en una semana distinta de la que se muestra, y lo ya tildado se perdería al cambiar de horizonte. Con una lista por módulo, cambiar de horizonte es solo otra forma de agrupar las mismas tareas, y lo tildado se guarda por tarea. La idea nació cuando el plan vivía en el tablero de auditoría (un ítem por módulo en vez de uno por semana); sigue igual ahora que Módulos es solo visual.',
    archivos: [
      'apps/web/src/modules/superadmin/modulos/plan.ts:14',
      'apps/web/src/modules/superadmin/modulos/plan.ts:50',
      'apps/web/src/modules/superadmin/modulos/plan.ts:98',
      'apps/web/src/modules/superadmin/Modulos.tsx:176',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'modulos-solo-visual', tipo: 'decisión', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: Módulos es solo visual, sin backend',
    foco: 'La sección Módulos no usa la API ni la base: el plan, las entradas y las decisiones viven en la web, y lo que se marca queda en el navegador de quien lo marca.',
    que: `La primera versión de Módulos (commit 82f05) guardaba el plan y las entradas en el tablero de auditoría de la API: un ítem por plan y uno por entrada, sembrados al listar el tablero y con reglas en el servicio. El 26/10 pasó todo a la web:
- \`modules/superadmin/modulos/plan.ts\`: el ciclo y las tareas de los tres planes.
- \`entradas.ts\` y \`decisiones.ts\`: las entradas de auditoría y las decisiones abiertas, con su informe en Markdown.
- \`estado.ts\`: lo que cada uno tilda, confirma o carga, y el horizonte elegido, en el navegador (localStorage); la pantalla avisa "Se guarda en este navegador".

En el cliente de la API (\`lib/platform/api.ts\`) se sacaron los campos que se habían sumado para Módulos, y la Auditoría general ya no filtra nada: no hay ítems de Módulos en el tablero. La API queda como estaba antes de esta sesión.`,
    decision: 'Módulos es solo visual: el plan, las entradas y las decisiones viven en la web y lo que se marca queda en el navegador de quien lo marca. Para que algo quede para todos, se pasa al código: una entrada nueva a entradas.ts y una confirmación con `confirmada` en su entrada.',
    porque: 'Lo pidió Ale el 26/10/2026: "solo visual, nada de backend quiero". Sin backend no hay migraciones ni deploy de la API para Módulos, y los ítems de los módulos no se mezclan con el inventario de la Auditoría general. El costo es que lo que se tilda en un navegador no lo ven los demás: lo que tiene que ser de todos va al código.',
    archivos: [
      'apps/web/src/modules/superadmin/modulos/estado.ts:1',
      'apps/web/src/modules/superadmin/modulos/plan.ts:3',
      'apps/web/src/modules/superadmin/modulos/entradas.ts:9',
      'apps/web/src/modules/superadmin/Modulos.tsx:18',
      'apps/web/src/lib/platform/api.ts:645',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'qa-superadmin', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: QA de la sección Módulos y del superadmin en 390, 768 y 1280',
    foco: 'Recorrida en el navegador de la sección Módulos (119 verificaciones de flujos) y arreglos en la barra del superadmin, la Auditoría general y el Documento: 44 px, contraste AA y foco.',
    que: `Se recorrió en el navegador la sección Módulos a 1280, 768 y 390, en claro y en oscuro, con 119 verificaciones de flujos (en ese momento con la API simulada a partir de los datos reales). Lo que se arregló (commit 0c9df):
- **Módulos:** el ciclo de 1 mes tiene sus propios títulos de semana (\`semanas1m\`); el foco vuelve a la tarjeta del módulo al volver; tarjetas sin cortes a 1280; el progreso dice "N de M tareas"; una entrada confirmada ya no dice "pendiente"; casillas y fechas legibles en oscuro; campos de 44 px en celular.
- **Informes (MarkdownInforme):** las listas vuelven a tener viñetas (el preflight de Tailwind las sacaba en todos los informes) y las rutas de archivo cortan después de cada barra.
- **Superadmin:** espera a que el router esté listo antes de elegir la sección, así un link directo no monta el Resumen ni dispara sus pedidos; la barra superior medía 168 px a 768 o menos; la hamburguesa y los ítems del cajón pasan a 44 px; la página tiene \`<title>\`.
- **Auditoría general y Documento:** 44 px en celular y contraste AA (chips, filtros, rutas, rótulos, el estado Pendiente y el aviso gris del Documento); el aviso de un guardado que falla ya no se borra con la recarga que le sigue.

Queda sin arreglar el azul primario con texto blanco (3,68:1, no llega a AA): es de todo el panel y lo decide Ale (decisión abierta "Azul primario"). Las capturas son de esa QA, antes de que Módulos pasara a ser solo visual.

${comoQuedo('gimnasio', ['Resumen de un módulo · 1280', 'superadmin-modulos-resumen-1280.webp'], ['Resumen de un módulo · 390', 'superadmin-modulos-resumen-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/superadmin/modulos/plan.ts:63',
      'apps/web/src/modules/superadmin/Modulos.tsx:379',
      'apps/web/src/modules/superadmin/Modulos.tsx:112',
      'apps/web/src/modules/superadmin/Modulos.tsx:504',
      'apps/web/src/modules/superadmin/MarkdownInforme.tsx:170-173',
      'apps/web/src/modules/superadmin/MarkdownInforme.tsx:264-267',
      'apps/web/src/modules/superadmin/SuperAdminDashboard.tsx:79',
      'apps/web/src/modules/superadmin/Shell.tsx:83-84',
      'apps/web/src/pages/superadmin/index.tsx:11',
      'apps/web/src/modules/superadmin/Auditoria.tsx:60',
      'apps/web/src/modules/superadmin/Auditoria.tsx:205-207',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'sitios-siempre-claros', tipo: 'decisión', quien: 'Ale', transversal: true,
    titulo: 'Transversal: los sitios públicos de Alquileres y Gimnasio son siempre claros',
    foco: 'El sitio público de cada negocio usa siempre el tema del negocio y no cambia a modo oscuro; el oscuro queda para el panel y el alta.',
    que: `Los sitios públicos de Alquileres y Gimnasio redefinen los tokens \`--color-*\` con el tema del negocio (verde para canchas, rosa para salones, terracota para alojamientos y verde azulado en Gimnasio) y no siguen el modo oscuro del teléfono. El panel sí tiene modo oscuro, y el alta es oscura siempre; el kit de reservas aplica el oscuro solo en el panel (por ejemplo, las fechas de los campos con \`color-scheme: dark\`).`,
    decision: 'Los sitios públicos de Alquileres y Gimnasio no tienen modo oscuro: siempre muestran el tema del negocio, en claro.',
    porque: 'Es el sitio de un negocio, no una app: lo que ve el cliente es la marca de ese negocio y no debería cambiar según el teléfono de quien entra. Lo definió la sesión al armar los módulos y la QA lo tomó como regla ("los sitios públicos usan el tema del negocio y son siempre claros"). Choca con la tarea del 19/11 del plan de Gimnasio ("página pública responsive y en oscuro"), que por eso no se vinculó: si Ale quiere oscuro en los sitios, es trabajo del kit y de los cuatro temas.',
    archivos: [
      'apps/web/src/modules/alquileres/storefront/Sitio.tsx:1-6',
      'apps/web/src/modules/gimnasio/storefront/Sitio.tsx:1-4',
      'apps/web/src/design-system/reservas/estilo.tsx:126',
    ],
  }),

  // ─── Transversal · el alta única ────────────────────────────────────────────
  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'alta-unica', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: alta única con los cuatro módulos',
    foco: 'Un solo alta para Tienda, Turnos, Alquileres y Gimnasio: arranca eligiendo el módulo y cada uno sigue su recorrido; en el alta real, Tienda sigue igual y los otros tres salen como "Próximamente".',
    que: `El alta se mudó de \`modules/turnos/onboarding\` a \`modules/onboarding/alta\`: ya no es de Turnos, es de los cuatro módulos. Arranca con el paso Módulo (cuatro tarjetas, ver el diseño "Paso Módulo con cuatro tarjetas") y el arco de arriba suma las estaciones del módulo elegido:
- **Tienda:** módulo · qué vendés · tu negocio · ubicación · tu cuenta · pago.
- **Turnos:** módulo · rubro · servicios · tu negocio · ubicación · tu página · tu cuenta · pago.
- **Alquileres:** módulo · qué alquilás · lo que alquilás (tus canchas, tu salón o tu propiedad) · tu negocio · ubicación · tu página · tu cuenta · pago.
- **Gimnasio:** módulo · rubro · actividades · precios · tu negocio · ubicación · tu página · tu cuenta · pago.

Los pasos comunes cambian sus textos según el módulo (\`textos.ts\`, un mapa por módulo en vez de preguntar "¿es Tienda?" en cada pantalla), y lo propio de Alquileres y de Gimnasio son los pasos de cada módulo (su \`onboarding/pasos.tsx\`). Lo cargado vive en la pestaña (memoria y sessionStorage) y se sigue desde el mismo paso al volver.
- **En las demos** (\`/turnos-demo/onboarding\`, \`/alquileres-demo/onboarding\`, \`/gimnasio-demo/onboarding\`, solo en localhost) se eligen los cuatro y cualquiera acepta \`?modulo=\`. Al terminar, Turnos muestra el "¡Listo!" con su sitio y su panel, y Alquileres y Gimnasio guardan el negocio en su demo y abren su panel.
- **En el alta real** (\`/onboarding/rubro\`) Turnos, Alquileres y Gimnasio salen como "Próximamente" y no se pueden elegir; Tienda sigue igual. No se tocaron la landing ni los precios.

**QA (commit 88a99):** 64 pantallas a 1280, 768, 390 y 390 en oscuro, los recorridos completos de los cuatro módulos en las demos y el alta real hasta "Tu cuenta" con la API simulada (sin crear nada). Se arreglaron el contraste (texto oscuro sobre el azul claro en días elegidos, ícono del rubro, estaciones hechas y la cámara del logo; "Para:" de las tarjetas en Próximamente a 4,5:1), los avisos de los pasos sin campo (al lado de la grilla, con role=alert y a la vista) y toques de 44 px (casilla de términos, el link "Órbita" de la cabecera e "Iniciá sesión"). Esos arreglos tocan también el alta real de Tienda. Queda abierto si se aplanan los estados elegidos de los pasos (decisión abierta "Alta real: ¿se aplanan los estados elegidos?").

**Pulido final (commit 6c542):** las tarjetas de "¿Qué alquilás?" y del rubro de Gimnasio son radios nativos como las del paso Módulo (una parada de Tab y flechas para moverse y elegir), los rubros de Gimnasio van en dos columnas compactas a 390, y la tira de las demos no muestra el selector de tipo o de rubro durante el alta.

**Diferencias con el plan:** la tarea del 25/11 pide que un alta de prueba por módulo cree el negocio: en las demos lo guarda en la demo de su módulo; en el alta real solo Tienda crea la cuenta (los otros tres están en Próximamente). La del 26/11 pide el alta "en oscuro": el alta es oscura siempre (se monta sobre el cielo, con los tokens del espacio).`,
    archivos: [
      'apps/web/src/modules/onboarding/alta/Alta.tsx:1-12',
      'apps/web/src/modules/onboarding/alta/Alta.tsx:19-25',
      'apps/web/src/modules/onboarding/alta/modelo.ts:67-68',
      'apps/web/src/modules/onboarding/alta/textos.ts:1-5',
      'apps/web/src/modules/onboarding/alta/estadoAlta.ts:1-7',
      'apps/web/src/pages/onboarding/rubro.tsx:1-4',
      'apps/web/src/pages/alquileres-demo/onboarding.tsx:1-4',
      'apps/web/src/pages/gimnasio-demo/onboarding.tsx:1-4',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'alta-vive-en-onboarding', tipo: 'decisión', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el alta vive en modules/onboarding/alta y es lo único que importa de los módulos',
    foco: 'El alta única dejó de vivir en Turnos: está en modules/onboarding/alta y es el único lugar que conoce los cuatro módulos, en un solo sentido.',
    que: `El alta se mudó de \`modules/turnos/onboarding\` a \`modules/onboarding/alta\`. Importa de los módulos lo que necesita (los pasos de Alquileres y de Gimnasio, la demo de cada uno para guardar lo cargado) y ningún módulo importa del alta: la regla de eslint lo marca como error desde Turnos, Alquileres y Gimnasio. De Alquileres y Gimnasio el alta importa de forma fija solo tipos; lo demás se baja al elegir uno de esos módulos (ver "El alta real no baja el código de Alquileres ni de Gimnasio").`,
    decision: 'El alta única vive en modules/onboarding/alta, no en un módulo. Es el único lugar que conoce los cuatro módulos, en un solo sentido: el alta importa de los módulos y ningún módulo importa del alta.',
    porque: 'El alta ya no es de Turnos: es de Tienda, Turnos, Alquileres y Gimnasio. Si viviera adentro de un módulo, ese módulo dependería de los otros tres y dejaría de ser independiente. Afuera y en un solo sentido, cada módulo se puede cambiar o borrar sin tocar a los demás, y sumar un módulo es sumar su entrada en textos.ts y sus pasos.',
    archivos: [
      'apps/web/src/modules/onboarding/alta/Alta.tsx:1-12',
      'apps/web/src/modules/onboarding/alta/PasosReservas.tsx:1-8',
      'apps/web/src/lib/reservas/README.md:47-58',
      'apps/web/eslint.config.mjs:5-27',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'alta-real-sin-codigo-de-reservas', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el alta real no baja el código de Alquileres ni de Gimnasio',
    foco: 'En /onboarding/rubro, /onboarding/plan y /onboarding/pago-retorno no se descarga nada de Alquileres, Gimnasio, el kit ni lib/reservas: se carga recién al elegir uno de esos módulos.',
    que: `En el alta real Alquileres y Gimnasio están en "Próximamente", así que su código no tiene por qué llegar al navegador. Antes, las páginas reales del alta arrastraban 13 archivos de \`modules/alquileres\`, \`modules/gimnasio\`, \`design-system/reservas\` y \`lib/reservas\`. Ahora:
- Los pasos de esos módulos, su "Tu página" y el cierre llegan con \`next/dynamic\` (\`PasosReservas\`, \`PasoPaginaReservas\` y \`CierreReservas\`), y el cierre con un \`import()\` al terminar el pago simulado.
- Lo que el alta calcula con sus datos (reglas de los pasos, resúmenes de la botonera y del pago, la vista previa) está en \`reservas.ts\` y se baja con \`cargaReservas.ts\` al elegir el módulo.
- El estado del alta guarda solo lo que se tocó de esos pasos, y los valores de fábrica salen de cada módulo.

La QA del alta (88a99) lo revisó chunk por chunk: el alta real sigue sin bajar ese código.`,
    archivos: [
      'apps/web/src/modules/onboarding/alta/Alta.tsx:39-43',
      'apps/web/src/modules/onboarding/alta/Alta.tsx:126-128',
      'apps/web/src/modules/onboarding/alta/Alta.tsx:333',
      'apps/web/src/modules/onboarding/alta/cargaReservas.ts:1-6',
      'apps/web/src/modules/onboarding/alta/reservas.ts:6-9',
      'apps/web/src/modules/onboarding/alta/CierreReservas.tsx:1-6',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'alta-paso-modulo', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: paso Módulo del alta con cuatro tarjetas',
    foco: 'El primer paso del alta pasó de dos tarjetas (Tienda y "Turnos y reservas") a cuatro (Tienda, Turnos, Alquileres y Gimnasio), en una columna en celular y dos desde tablet.',
    que: `Antes el paso Módulo ofrecía dos opciones: Tienda online y "Turnos y reservas" en Próximamente, que prometía "agenda por profesional, sala, cancha o clase con cupo". Ahora son cuatro tarjetas, una por módulo, cada una con qué trae y para quién es:
- **Tienda online** (catálogo, cobro y pedidos), **Turnos** (agenda por profesional o por sala y cabina), **Alquileres** (por hora, por evento o por noches) y **Gimnasio** (clases con cupo, planes y socios).
- Son radios de verdad: se recorren con las flechas y se elige tocando en cualquier lado de la tarjeta. La elegida lleva borde y velo del acento, sin degradado ni brillo, y el botón Continuar es plano.
- Una columna en celular y dos desde tablet. Con \`?modulo=\` llega elegida.
- En el alta real, los módulos que todavía no se pueden elegir muestran el chip "Próximamente" y borde punteado.

En las capturas, el paso en la demo de Turnos: antes con dos tarjetas y después con las cuatro (Turnos elegida; Alquileres y Gimnasio abajo).`,
    antes: { 1280: 'alta-antes-1280.webp', 390: 'alta-antes-390.webp' },
    despues: { 1280: 'alta-despues-1280.webp', 390: 'alta-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/onboarding/alta/PasoModulo.tsx:1-7',
      'apps/web/src/modules/onboarding/alta/PasoModulo.tsx:16-35',
      'apps/web/src/modules/onboarding/alta/estilo.ts:84',
      'apps/web/src/modules/onboarding/alta/estilo.ts:89',
      'apps/web/src/modules/onboarding/alta/estilo.ts:560',
      'apps/web/src/modules/onboarding/alta/modelo.ts:67-68',
    ],
  }),

  // ═══ Rediseño de los paneles al estándar de Órbita (26 y 27/10/2026) ═══════
  // Ale lo pidió textual el 26/10: "hacer el estándar de Órbita, o sea todo
  // porque no me gusta", "todo en el sidebar", "minimalista pero el estándar
  // visual de Órbita". Alquileres (Alan) y Gimnasio (Ale) el 26/10, con sus
  // decisiones tomadas sin preguntar; el kit tomó los pedidos de los módulos el
  // 27/10 (transversal, en Gimnasio). Turnos (Mateo) se carga cuando termine.

  // ─── Alquileres · Alan · rediseño ───────────────────────────────────────────
  entrada({
    modulo: 'alquileres', fecha: F, slug: 'todo-en-el-sidebar', tipo: 'diseño', quien: 'Alan',
    titulo: 'Alquileres al estándar de Órbita: todas las secciones en el sidebar',
    foco: 'El panel pasó de cuatro ítems y una columna de pestañas en Configuración a la barra lateral del panel de Tienda: 13 o 14 secciones por modo, en grupos (Hoy, Canchas/Salón/Propiedades, Reservas) y Configuración con sub-secciones; la URL es el único estado.',
    que: `Ale pidió el 26/10 que los tres paneles fueran "el estándar de Órbita, o sea todo", "todo en el sidebar" y "minimalista pero el estándar visual de Órbita". El panel de Alquileres tenía cuatro ítems (Reservas, Clientes, Ingresos y Configuración) y, adentro de Configuración, una columna propia de seis pestañas. Ahora usa el armazón \`LayoutPanel\` v2 del kit (el de Tienda: ver la entrada transversal "LayoutPanel v2") y cada modo tiene su barra lateral completa:
- **Canchas:** Hoy (Reservas, con un badge con las señas pendientes; Clientes; Ingresos), Canchas (Canchas, Extras, Precios por horario), Reservas (Reglas de reserva, Días bloqueados, Recordatorios y mensajes, Pagos y señas), Calendarios (.ics) y Configuración › Datos del negocio, Horarios y Equipo.
- **Salón:** Hoy (Calendario, Eventos, Ingresos), Salón (Salón, Paquetes, Extras), las mismas Reservas, Calendarios y Configuración.
- **Estadía:** Hoy (Calendario, Huéspedes, Ingresos), Propiedades (Propiedades, Temporadas y precios, Bloqueos), Reservas sin Días bloqueados, Calendarios y Configuración sin Horarios (se entra y se sale a la hora de cada propiedad).

La navegación salió a un módulo puro, \`admin/navegacion.ts\`: \`seccionesDe(tipo)\` arma las secciones de cada modo con su grupo y sus sub-secciones, y \`resolverRuta\` lee \`?tipo=&vista=&tab=\`. Antes \`Panel.tsx\` armaba los cuatro ítems a mano y \`Configuracion.tsx\` tenía su propia columna de pestañas; ahora la URL es el único estado y \`Panel.tsx\` solo pone los íconos. Los links viejos siguen andando: \`?vista=configuracion&tab=reglas\` (o \`unidades\`, \`precios\`, \`salon\`, \`propiedades\`, \`calendarios\`) abre la sección nueva y la URL se reescribe; \`tab=negocio\` y \`tab=horarios\` siguen adentro de Configuración, y una sección de otro modo o inventada cae en la agenda. Son nueve casos probados en \`navegacion.test.ts\`.

En las capturas, Configuración a 1280 antes (cuatro ítems y la columna de pestañas) y después (la barra completa, con Datos del negocio como sub-sección). A 390 el después es el cajón del menú abierto, que es donde se ve la barra en celular.`,
    antes: { 1280: 'panel-sidebar-antes-1280.webp', 390: 'panel-sidebar-antes-390.webp' },
    despues: { 1280: 'panel-sidebar-despues-1280.webp', 390: 'panel-sidebar-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/alquileres/admin/navegacion.ts:1-14',
      'apps/web/src/modules/alquileres/admin/navegacion.ts:26',
      'apps/web/src/modules/alquileres/admin/navegacion.ts:72',
      'apps/web/src/modules/alquileres/admin/navegacion.test.ts:29',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:71-72',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:159-160',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:1-13',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'header-del-panel', tipo: 'tarea', quien: 'Alan',
    titulo: 'Alquileres: header del estándar con buscador, avisos y cuenta',
    foco: 'El header de Tienda en el panel: miga, fecha de la demo, buscador (Ctrl K) que encuentra secciones, clientes, reservas y unidades, campanita con avisos y la cuenta del dueño; lo que se abre en un modal viaja en la URL.',
    que: `Con \`LayoutPanel\` v2 el panel tiene el header completo de Tienda (\`Panel.tsx\`): \`producto="Alquileres"\`, la miga (Alquileres › sección › sub-sección), la fecha de la demo ("Sáb 14 nov · 10:40", el \`HOY\` de los datos de ejemplo), el tema claro u oscuro, y:
- **Buscador** (\`busqueda\`): sin escribir ofrece "Ir a" cada sección y sub-sección; escribiendo encuentra clientes o huéspedes con reserva (por nombre o teléfono), lo de hoy (reservas de hoy en canchas, "en casa hoy" en la estadía, próximos eventos en el salón) y las canchas, el salón o las propiedades.
- **Campanita** (\`avisos\`): las reservas hechas en la demo (desde el sitio o a mano) entran sin leer, porque son la única novedad de verdad; después las señas pendientes, lo que queda de hoy, las llegadas y salidas de la estadía y los calendarios externos sincronizados. Cada aviso abre lo suyo.
- **Cuenta** (\`usuario\`): el dueño o la dueña de \`negocio.equipo\`, con su rol.

Los modales viajan en la URL: \`?reserva=\` abre el detalle de una reserva en Reservas o Eventos y \`?cliente=\` la ficha en Clientes o Huéspedes, así la campanita, el buscador e Ingresos los abren desde cualquier parte y un link se puede compartir. El badge de Reservas cuenta solo las señas pendientes futuras.

${comoQuedo('alquileres', ['Campanita · 1280', 'header-avisos-1280.webp'], ['Ficha de un cliente abierta por la URL · 390', 'header-cliente-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/alquileres/admin/Panel.tsx:4-6',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:52',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:74-75',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:106-108',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:132',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:150',
      'apps/web/src/modules/alquileres/admin/Eventos.tsx:8',
      'apps/web/src/modules/alquileres/admin/Clientes.tsx:4',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:27-36',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'configuracion-en-paginas', tipo: 'tarea', quien: 'Alan',
    titulo: 'Alquileres: Configuración partida en páginas',
    foco: 'Configuracion.tsx (499 líneas, con su propia columna de pestañas) se borró; cada sección es una página de admin/configuracion/, de 37 a 155 líneas, con borrador y Guardar; los modales de bloqueo salieron de la agenda a Bloquear.tsx.',
    que: `\`admin/Configuracion.tsx\` (499 líneas) tenía adentro seis pestañas y su propia columna para elegirlas. Se borró (\`git rm\`) y cada sección quedó como una página en \`admin/configuracion/\`: Negocio, Horarios, Reglas, Canchas, Extras, Precios, Salon, Paquetes, Propiedades, Temporadas, Calendarios, Bloqueos, Mensajes, Pagos y Equipo, de 37 a 155 líneas cada una. Lo común está en \`comun.tsx\`: \`PaginaForm\` (el encabezado y el ancho de formulario), \`CSS_CONFIG\`, \`num\`, \`idNuevo\`, \`HORAS\`, \`igual\` y el tipo \`Form\`.
- Todas conservan el borrador y el botón Guardar (\`Guardar\` en \`admin/piezas.tsx\`, ahora con Descartar) y la \`key\` del panel que las vuelve a montar cuando el almacén ya leyó lo guardado (\`useHidratado\`), para que el primer render no pise lo del dueño.
- Los modales "Bloquear un día" y "Bloquear fechas" salieron de \`Reservas.tsx\` a \`admin/Bloquear.tsx\`: los usan la agenda y las páginas Días bloqueados y Bloqueos.

Lo que se hizo en cada página nueva está en "Secciones nuevas con contenido real"; dónde quedó cada dato, en la decisión "Dónde vive cada dato de la configuración".`,
    archivos: [
      'apps/web/src/modules/alquileres/admin/configuracion/comun.tsx:18',
      'apps/web/src/modules/alquileres/admin/configuracion/comun.tsx:31',
      'apps/web/src/modules/alquileres/admin/configuracion/comun.tsx:91',
      'apps/web/src/modules/alquileres/admin/piezas.tsx:107',
      'apps/web/src/modules/alquileres/admin/Bloquear.tsx:1-5',
      'apps/web/src/modules/alquileres/admin/Bloquear.tsx:18',
      'apps/web/src/modules/alquileres/admin/Bloquear.tsx:56',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:166-167',
      'apps/web/src/modules/alquileres/datos/negocio.ts:87',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'secciones-nuevas', tipo: 'tarea', quien: 'Alan',
    titulo: 'Alquileres: secciones nuevas con contenido real',
    foco: 'Extras, Días bloqueados, Recordatorios y mensajes (plantillas de WhatsApp con llaves y vista previa), Pagos y señas (seña, formas de pago, depósito, reembolsos), Equipo con roles, y Temporadas y precios con el calendario de qué temporada rige cada día.',
    que: `Con todo en el sidebar aparecieron secciones que antes no existían o vivían escondidas en una pestaña. Todas con datos de ejemplo en \`datos/index.ts\`:
- **Extras:** alta, baja y edición con precio, separado de Canchas (en el salón edita \`salon.extras\`). Cada extra dice cuántas veces lo pidieron y cuánto sumó, y una nota cuenta lo que sumaron los extras en el mes.
- **Días bloqueados / Bloqueos:** próximos y pasados, agrupados (el torneo que cierra las cuatro canchas es una sola fila, "Todas las canchas"), con motivo, quitar los propios y el chip "Calendario externo" en los que vinieron por .ics (esos se quitan desconectando el calendario). Agrega con los mismos modales de la agenda. Datos nuevos: bloqueos de ejemplo en canchas (cambio del césped, torneo interno, uno pasado) y en el salón (feriado del 20/11, pintura del 25 al 27/11); las reservas de ejemplo saltean los días bloqueados.
- **Recordatorios y mensajes:** cuatro plantillas de WhatsApp por momento (confirmación, recordatorio 24 h, seña pendiente, agradecimiento), llave para prender cada una, texto editable con llaves (nombre, negocio, unidad, fecha, hora, total, seña, saldo y link, que se insertan donde está el cursor), vista previa con la próxima reserva confirmada de la agenda y "Mandar una prueba" simulado ("Demo: no se mandó ningún WhatsApp"). Textos de fábrica por modo (\`mensajesDeFabrica\`).
- **Pagos y señas:** la seña (porcentaje y sobre qué se calcula: el total con extras o solo la cancha, el paquete o las noches, \`senaSobre\`) con un ejemplo hecho con los precios del negocio; formas de pago (efectivo, transferencia con alias y titular, Mercado Pago con "Conectar" simulado que avisa "Demo: no se conectó ninguna cuenta real"); el depósito de garantía del salón y la política de reembolso (a tiempo y tarde) con la frase que lee el cliente.
- **Equipo:** personas con rol (dueño, encargado o recepción, con rótulo femenino cuando corresponde), alta en un modal, baja (no del dueño), qué puede cada rol y "Demo: no se mandó ninguna invitación". Tres equipos de ejemplo.
- **Temporadas y precios:** por propiedad, el precio base, el recargo de fin de semana, la limpieza y las temporadas, y un calendario de qué temporada rige cada día con el precio de esa noche debajo, en una escala de un solo tono (más fuerte cuanto más cara que la base; gris si es más barata) y su leyenda.
- **Salón, Paquetes y Extras** como páginas separadas (Paquetes dice cuántos eventos eligió cada uno).

\`senaSobre\` es real: cambia la seña en el sitio público, en Nueva reserva y en las reservas de ejemplo (\`senaPara\`).

${comoQuedo('alquileres', ['Recordatorios y mensajes · 1280', 'secciones-mensajes-1280.webp'], ['Temporadas y precios · 1280', 'secciones-temporadas-1280.webp'], ['Pagos y señas · 390', 'secciones-pagos-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/alquileres/admin/configuracion/Extras.tsx:14',
      'apps/web/src/modules/alquileres/admin/configuracion/Bloqueos.tsx:39',
      'apps/web/src/modules/alquileres/admin/configuracion/Mensajes.tsx:31',
      'apps/web/src/modules/alquileres/admin/configuracion/Pagos.tsx:20',
      'apps/web/src/modules/alquileres/admin/configuracion/Equipo.tsx:17',
      'apps/web/src/modules/alquileres/admin/configuracion/Temporadas.tsx:30',
      'apps/web/src/modules/alquileres/admin/configuracion/Temporadas.tsx:79',
      'apps/web/src/modules/alquileres/admin/configuracion/Paquetes.tsx:11',
      'apps/web/src/modules/alquileres/datos/index.ts:160',
      'apps/web/src/modules/alquileres/datos/index.ts:179-181',
      'apps/web/src/modules/alquileres/datos/index.ts:196',
      'apps/web/src/modules/alquileres/datos/index.ts:312',
      'apps/web/src/modules/alquileres/datos/index.ts:339-342',
      'apps/web/src/modules/alquileres/datos/index.ts:590',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'ingresos-tablero', tipo: 'diseño', quien: 'Alan',
    titulo: 'Alquileres: Ingresos como tablero del estándar',
    foco: 'Cuatro indicadores con ícono y variación contra el período anterior del mismo largo, las series por semana y por unidad en un solo acento, una tercera según el modo y la lista "Por cobrar" que abre cada reserva para registrar el pago.',
    que: `Ingresos tenía cuatro números sueltos (facturado, ocupación, seña pendiente, saldo por cobrar) y dos gráficos. Ahora es el tablero del panel de Tienda:
- **Indicadores** con ícono en un chip y la variación contra el período anterior del mismo largo (\`periodoAnterior\`): Facturado, Reservas o Eventos, Ocupación (en puntos) y Por cobrar. Sin datos previos no se inventa un porcentaje: el chip no aparece.
- **Series** en un solo acento: por semana y por cancha, bloque o propiedad; y una tercera por modo: horas reservadas por franja de tres horas en canchas (sirve para afinar Precios por horario), eventos por paquete en el salón, llegadas y salidas de la semana en la estadía.
- **Por cobrar:** las señas que no entraron y los saldos de reservas ya realizadas; cada fila abre la reserva (por \`?reserva=\`) para registrar el pago.

Reglas de la skill \`dataviz\` aplicadas: una serie es un color, columnas finas de 24 px con el extremo redondeado, el valor solo en la columna más alta y al foco o al pasar, un eje, sin dos ejes ni leyenda para una sola serie. El \`Kpi\` con ícono y variación es una pieza local del módulo (\`admin/piezas.tsx\`), igual que en Gimnasio: el del kit no la tiene (decisión abierta "Pedidos del kit que quedaron sin tomar").`,
    antes: { 1280: 'ingresos-antes-1280.webp', 390: 'ingresos-antes-390.webp' },
    despues: { 1280: 'ingresos-despues-1280.webp', 390: 'ingresos-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/alquileres/admin/Ingresos.tsx:1-5',
      'apps/web/src/modules/alquileres/admin/Ingresos.tsx:34',
      'apps/web/src/modules/alquileres/admin/Ingresos.tsx:41',
      'apps/web/src/modules/alquileres/admin/Ingresos.tsx:49',
      'apps/web/src/modules/alquileres/admin/Ingresos.tsx:63',
      'apps/web/src/modules/alquileres/admin/Ingresos.tsx:78-79',
      'apps/web/src/modules/alquileres/admin/Ingresos.tsx:104-107',
      'apps/web/src/modules/alquileres/admin/Ingresos.tsx:124',
      'apps/web/src/modules/alquileres/admin/piezas.tsx:72',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'clientes-con-indicadores', tipo: 'diseño', quien: 'Alan',
    titulo: 'Alquileres: Clientes y Huéspedes con indicadores',
    foco: 'Arriba de la tabla, tres indicadores con la misma pieza Kpi (total, nuevos este mes, con reserva próxima); la ficha se abre por ?cliente=; la tabla rv-tabla sigue pasando a tarjetas en celular.',
    que: `Clientes (Huéspedes en la estadía) tenía solo la tabla. Ahora arranca con tres indicadores con la misma pieza \`Kpi\` de Ingresos: cuántos clientes con al menos una reserva, cuántos hicieron su primera reserva este mes y cuántos ya tienen fecha. La ficha de cada persona (reservas, gasto, historial) se abre por \`?cliente=\`, así el buscador del header la abre desde cualquier parte. La tabla \`rv-tabla\` del kit sigue como estaba: en celular pasa a tarjetas. En el salón esta sección es Eventos (cada evento con su ficha), como desde el 26/10.`,
    antes: { 1280: 'clientes-antes-1280.webp', 390: 'clientes-antes-390.webp' },
    despues: { 1280: 'clientes-despues-1280.webp', 390: 'clientes-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/alquileres/admin/Clientes.tsx:4',
      'apps/web/src/modules/alquileres/admin/Clientes.tsx:37',
      'apps/web/src/modules/alquileres/admin/Clientes.tsx:60-62',
      'apps/web/src/modules/alquileres/admin/piezas.tsx:53',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'agenda-tintada-y-piezas', tipo: 'diseño', quien: 'Alan',
    titulo: 'Alquileres: la agenda con el día tintado y las piezas locales del panel',
    foco: 'En la tira de días de Reservas el día elegido va tintado (fondo claro del acento, borde y tinta oscura) y no lleno: el blanco sobre el acento a 11 y 16 px daba 3,68:1. Lo que el kit no tiene (Kpi con variación, Guardar) quedó como piezas locales en admin/piezas.tsx.',
    que: `- **El día elegido va tintado, no lleno.** En la tira de días de la agenda, "HOY" a 11 px y el número a 16 px en blanco sobre el acento daban 3,68:1 (la norma pide 4,5:1). Ahora el elegido lleva el fondo claro del acento, el borde en el acento y la tinta oscura (\`--color-primary-bg\`, \`--color-primary\` y \`--chip-primary-fg\`). Gimnasio hizo lo mismo en su tira de Clases. En el calendario del salón, un día completo se abre igual (para ver sus eventos): va tintado, no tachado ni apagado; tachado queda solo lo cerrado.
- **Piezas locales:** lo que el kit no tiene quedó en \`admin/piezas.tsx\`, sin romper el estándar: \`Kpi\` con ícono en chip y chip de variación (▲/▼, en porcentaje o en unidades con sufijo, y "sin datos previos" cuando no hay período anterior), \`Guardar\` (el estado "Tenés cambios sin guardar" / "Todo guardado", Descartar y Guardar cambios) y \`CSS_PANEL\` con \`.ala-kpis\`, \`.ala-guardar\`, \`.ala-cab-lista\` y \`.ala-pie-nota\`. Lo que le faltaba al kit se pidió en \`pedidos-kit-alquileres.md\`, y el 27/10 el kit tomó los contrastes del armazón, la Sigla, el chip apretado, el segmentado, el botón de peligro, \`Switch\`, \`Nota\` y \`Area\` (entrada transversal "El kit toma lo que pidieron los módulos"); el pisado local de \`.rv-btn--peligro\` que había en este archivo se borró ese día. Kpi y Guardar siguen locales (decisión abierta "Pedidos del kit que quedaron sin tomar").

En las capturas, Reservas de canchas antes y después: la tira con el día lleno y con el día tintado, y el header nuevo.`,
    antes: { 1280: 'agenda-antes-1280.webp', 390: 'agenda-antes-390.webp' },
    despues: { 1280: 'agenda-despues-1280.webp', 390: 'agenda-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:46-48',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:85-87',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:132',
      'apps/web/src/modules/alquileres/admin/piezas.tsx:11',
      'apps/web/src/modules/alquileres/admin/piezas.tsx:72',
      'apps/web/src/modules/alquileres/admin/piezas.tsx:107',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'donde-vive-cada-dato', tipo: 'decisión', quien: 'Alan',
    titulo: 'Alquileres: dónde vive cada dato de la configuración',
    foco: 'La seña (porcentaje y sobre qué se calcula) vive en Pagos y señas y no en Reglas; el depósito de garantía se edita solo en Pagos; el precio por noche, el fin de semana, la limpieza y las temporadas salieron de Propiedades a Temporadas y precios. Lo decidió Alan sin preguntar, al partir Configuración.',
    que: `Al partir Configuración en páginas hubo que decidir en cuál queda cada dato, y el pedido nombraba algunos en dos lugares. Quedó así:
1. La **seña** (porcentaje y sobre qué se calcula) vive en Pagos y señas. Reglas de reserva conserva la cancelación, el turno (en canchas: duración, cada cuánto arranca uno y cuántos seguidos) y, en la estadía, las noches mínimas y las horas de entrada y salida por propiedad, que salieron de Propiedades.
2. El **depósito de garantía** del salón se edita solo en Pagos y señas; Salón lo muestra con un botón que lleva ahí.
3. El **precio por noche, el fin de semana, la limpieza y las temporadas** salieron de Propiedades a Temporadas y precios; Propiedades queda con datos, comodidades, fotos y ubicación, y enlaza.
4. \`senaSobre\` (la seña sobre el total con extras o solo sobre la base) es **real**: cambia la seña en el sitio público, en Nueva reserva y en las reservas de ejemplo (las canchas y la estadía de ejemplo la calculan sobre la base; el salón, sobre el total).`,
    decision: 'Cada dato de la configuración vive en una sola página: la seña y el depósito en Pagos y señas, las reglas del turno y la cancelación en Reglas de reserva, los precios de la estadía en Temporadas y precios; las otras páginas enlazan en vez de repetirlo. Y la base de la seña es un dato real que usan el sitio y el panel.',
    porque: 'Un mismo dato en dos pantallas termina con dos valores: el pedido nombraba el depósito en Salón y en Pagos, y la seña en Reglas y en Pagos. Con una sola fuente y un link desde la otra pantalla no hay forma de que se desalineen. La seña es plata y la cancelación es una regla: separarlas sigue el criterio de Tienda (lo que se cobra va en Pagos). Y si `senaSobre` fuera solo un texto de la pantalla, el ejemplo de Pagos y señas mostraría un número que la reserva no cobra. Queda a confirmar por Alan: si Ale prefiere la seña en Reglas, es mover un bloque de Pagos.tsx a Reglas.tsx.',
    archivos: [
      'apps/web/src/modules/alquileres/admin/configuracion/Pagos.tsx:20',
      'apps/web/src/modules/alquileres/admin/configuracion/Reglas.tsx:20',
      'apps/web/src/modules/alquileres/admin/configuracion/Salon.tsx:17',
      'apps/web/src/modules/alquileres/admin/configuracion/Temporadas.tsx:30',
      'apps/web/src/modules/alquileres/admin/configuracion/Propiedades.tsx:17',
      'apps/web/src/modules/alquileres/datos/index.ts:179-181',
      'apps/web/src/modules/alquileres/datos/index.ts:590',
      'apps/web/src/modules/alquileres/storefront/Reserva.tsx:109',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:538',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'vista-previa-chat-neutro', tipo: 'decisión', quien: 'Alan',
    titulo: 'Alquileres: la vista previa de los mensajes es un chat neutro, no WhatsApp',
    foco: 'La vista previa de Recordatorios y mensajes es una pantalla de chat con los colores del panel (un solo acento), no el verde de WhatsApp que usa Gimnasio. Alan lo decidió sin preguntar; unificar o no es una decisión abierta de Ale.',
    que: `En Recordatorios y mensajes, cada plantilla se ve en una pantalla de chat (\`.alc-chat\` en \`comun.tsx\`, \`Vista\` en \`Mensajes.tsx\`): la cabecera con el negocio, la burbuja con el texto y las llaves rellenas en negrita, y la hora con las tildes. Los colores son los del panel: la burbuja sobre \`--color-primary-bg\`, la tinta en \`--color-text\`, sin el verde de WhatsApp. Gimnasio eligió lo contrario (una pantalla de WhatsApp, verde, en claro y en oscuro); Turnos tenía el verde y el 27/10 pasó al mismo chat neutro que Alquileres (commit 6d526).`,
    decision: 'La vista previa del mensaje en Alquileres es un chat neutro con los colores del panel y un solo acento.',
    porque: 'El pedido de Ale para el rediseño fue un acento y sin adornos: un verde ajeno al sistema en medio de un panel que no usa ese color rompe la regla, y la vista previa muestra el texto, no la aplicación. Gimnasio prefirió parecerse a lo que llega al teléfono. Las dos son defendibles y hoy conviven: si se unifican, Alan propone que sea la neutra, y lo decide Ale (decisión abierta "Pedidos del kit que quedaron sin tomar").',
    archivos: [
      'apps/web/src/modules/alquileres/admin/configuracion/comun.tsx:58-65',
      'apps/web/src/modules/alquileres/admin/configuracion/Mensajes.tsx:134',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:37',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'acciones-al-instante-y-campanita', tipo: 'decisión', quien: 'Alan',
    titulo: 'Alquileres: qué se guarda al instante, qué cuenta la campanita y qué busca el buscador',
    foco: 'Equipo y Conectar/Desconectar Mercado Pago se guardan al instante (son acciones, no un borrador); los bloqueos de un calendario externo solo se quitan desconectándolo; el badge de Reservas cuenta solo señas pendientes futuras; las reservas hechas en la demo entran sin leer; en el salón el buscador busca eventos.',
    que: `Decisiones chicas del comportamiento del panel, tomadas al armarlo:
1. **Equipo** y **Conectar / Desconectar Mercado Pago** se guardan al instante: son acciones, no un borrador. El resto de Pagos y señas sigue con borrador + Guardar.
2. Los **bloqueos de un calendario externo** no se quitan desde Días bloqueados o Bloqueos: se desconecta el calendario en Calendarios (.ics), como ya era, y se van con él.
3. El **badge de Reservas** cuenta solo las señas pendientes futuras (antes contaba también las pasadas).
4. Las **reservas hechas en la demo** (desde el sitio o a mano) entran en la campanita sin leer: son la única novedad de verdad; el resto de los avisos nace leído.
5. En el salón el **buscador** no busca clientes (esa sección es Eventos) sino los próximos eventos, con el cliente en el detalle.`,
    decision: 'Las acciones (sumar o sacar a alguien del equipo, conectar o desconectar Mercado Pago) se guardan al toque; lo que se configura, con borrador y Guardar. La campanita y el badge cuentan solo lo que todavía se puede atender, y el buscador encuentra lo que cada modo llama "la gente" (clientes, huéspedes o eventos).',
    porque: 'Un "Conectado" que todavía no se guardó confunde (y lo mismo una persona que figura en el equipo y desaparece al descartar): una acción se cumple o no, no queda en borrador. Un badge que cuenta señas de reservas que ya pasaron no se puede bajar nunca. Y los bloqueos importados tienen un dueño, el calendario externo: si se pudieran borrar sueltos, la próxima sincronización los traería de vuelta.',
    archivos: [
      'apps/web/src/modules/alquileres/admin/configuracion/Pagos.tsx:28-29',
      'apps/web/src/modules/alquileres/admin/configuracion/Equipo.tsx:2-3',
      'apps/web/src/modules/alquileres/admin/configuracion/Bloqueos.tsx:39',
      'apps/web/src/modules/alquileres/datos/index.ts:144',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:101-102',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:106-108',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:140-144',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'textos-y-links-viejos', tipo: 'decisión', quien: 'Alan',
    titulo: 'Alquileres: precios abreviados en el calendario, rótulos femeninos y links viejos que siguen andando',
    foco: 'En el calendario de temporadas el precio va abreviado ("98k") con el precio entero en el aria-label; los roles del equipo tienen rótulo femenino opcional (Dueña, Encargada); los links viejos a Configuración se traducen a la sección nueva y una sección de otro modo cae en la agenda.',
    que: `1. En el calendario de Temporadas y precios el precio de cada noche va **abreviado** ("98k"): "$98.000" no entra en una celda de 46 px. El precio entero queda en el \`aria-label\` de cada día, con la temporada y si es fin de semana.
2. Los **roles** tienen rótulo femenino opcional (\`Persona.genero\`): Lucía Benítez es "Dueña" y Paula Giménez "Encargada"; "Recepción" es neutro.
3. Nada de \`?vista=\` nuevo rompe lo viejo: \`resolverRuta\` traduce \`?vista=configuracion&tab=…\` a la sección nueva y reescribe la URL, y una sección de otro modo o inventada cae en la agenda.`,
    decision: 'Precio abreviado en la celda y entero para el lector de pantalla; rótulos de rol con género cuando la persona lo tiene; y los links viejos del panel siguen abriendo lo que abrían.',
    porque: 'Una celda de 46 px no puede mostrar "$98.000" sin romper la grilla ni achicar la letra por debajo de lo legible; el `aria-label` guarda el dato completo. "Dueño" para Lucía es un error que cualquier dueña nota al abrir su panel. Y la demo de Alquileres tiene links guardados desde el 26/10 (en la tira de la demo, en el índice y en las entradas de auditoría): romperlos era regalar 404.',
    archivos: [
      'apps/web/src/modules/alquileres/admin/configuracion/Temporadas.tsx:27',
      'apps/web/src/modules/alquileres/admin/configuracion/Temporadas.tsx:86',
      'apps/web/src/modules/alquileres/datos/index.ts:194',
      'apps/web/src/modules/alquileres/datos/index.ts:201',
      'apps/web/src/modules/alquileres/admin/navegacion.ts:11-14',
      'apps/web/src/modules/alquileres/admin/navegacion.test.ts:34',
      'apps/web/src/modules/alquileres/admin/navegacion.test.ts:54',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F, slug: 'qa-rediseno', tipo: 'tarea', quien: 'Alan',
    titulo: 'Alquileres: QA del rediseño en 1280, 768, 390 y 390 oscuro',
    foco: 'Recorrida con Playwright de los tres modos (51 pantallas por ancho, 204 en total): sin desborde, sin errores de consola, sin imágenes rotas, el link viejo redirige; lo que quedó en rojo son contrastes del kit (tomados el 27/10), los botones primarios (decisión abierta) y tres toques chicos.',
    que: `Con el rediseño terminado se recorrieron en el navegador los tres modos (canchas, salón y estadía) a 1280, 768, 390 y 390 en oscuro: 51 pantallas por ancho (cada ítem y sub-sección del sidebar en los tres modos, el detalle de una reserva, nueva reserva y nuevo evento, bloquear, la campanita, el buscador, la ficha de un cliente, sumar al equipo y el link viejo), con un contexto de Playwright por tamaño y un log por ancho (\`qa-1280.log\`, \`qa-768.log\`, \`qa-390.log\` y \`qa-oscuro.log\`, en el scratchpad de la sesión). Antes, \`tsc\` 0 errores en \`modules/alquileres\`, eslint 0 errores (solo avisos de \`no-img-element\`, aceptados) y vitest 9/9 en \`navegacion.test.ts\`.

**Lo que dio bien:** sin scroll horizontal en ninguna pantalla, sin errores de consola, sin imágenes rotas, inputs de 16 px, y el link viejo (\`?vista=configuracion&tab=reglas\`) redirige a la sección nueva.

**Lo que quedó en rojo** (el medidor marcó las 51 pantallas de cada ancho, siempre por lo mismo):
- **Contrastes del kit** (\`pedidos-kit-alquileres.md\`, punto 3): la sigla del negocio, el ítem y la sub-sección activos, el badge y el contador de la campanita, "Marcar leídas" y la fecha de cada aviso en el armazón (3,38 a 3,76:1, y 2,45:1 la fecha); la \`Sigla\` de personas con tonos 600 (3,19 a 3,88:1); los chips apretados de días, comodidades y filtros y el segmentado (3,68 y 4,34:1). El kit los tomó el 27/10 (commit f1623, entrada transversal "El kit toma lo que pidieron los módulos"); las capturas del después de Alquileres son de antes de eso.
- **Botones primarios** de 14 y 16 px en blanco sobre el azul (3,68:1): "Nueva reserva", "Agendar", "Importar", "Sumar a alguien". Es la decisión abierta "Azul primario".
- **Toques chicos a 390:** las llaves \`rv-switch\` (42×24; el kit ya tiene el área de 54×44 con un \`::before\`, el medidor no la cuenta), las flechas de semana de la tira de días (32 px de ancho) y los horarios de Nueva reserva (42 px de alto). Las dos últimas no se arreglaron.
- En oscuro, el valor sobre la columna más alta de los gráficos (2,17:1) es una falsa alarma: el medidor tomaba la barra como fondo del texto, que está arriba de ella (Gimnasio lo corrigió en su medidor el 27/10).

Las capturas del después (207 archivos en cuatro anchos, en el scratchpad de la sesión) son las que usan las entradas de diseño de Alquileres.

**Diferencias con el plan:** las tareas del 7, 8 y 9/12 piden "lista de fallas registrada en Auditoría" por ancho: está acá, en una sola entrada. La del 10/12 (correcciones) no se vinculó: quedan dos toques chicos sin arreglar. La del 11/12 pide una captura por pantalla en los tres anchos enlazadas en la entrada: están en el scratchpad, no en la web (no se vinculó).`,
    archivos: [
      'apps/web/src/modules/alquileres/admin/navegacion.test.ts:5',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:144',
      'apps/web/src/design-system/reservas/estilo.tsx:136',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:59-61',
    ],
  }),

  // ─── Gimnasio · Ale · rediseño ──────────────────────────────────────────────
  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'todo-en-el-sidebar', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio al estándar de Órbita: todas las secciones en el sidebar',
    foco: 'Un solo panel para los ocho rubros con la barra lateral de Tienda: Hoy (Clases, Alumnos, Ingresos), Negocio (Equipo, Actividades y salas, Planes y precios), Reservas (Reglas, Días sin clases, Mensajes, Pagos), Calendarios y Configuración con Datos del negocio y Horarios; antes eran cuatro ítems y una columna de pestañas.',
    que: `Mismo pedido de Ale que en los otros módulos ("todo en el sidebar", "minimalista pero el estándar visual de Órbita"). El panel de Gimnasio tenía Clases, Atletas, Ingresos y Configuración, y adentro de Configuración una columna de siete pestañas. Ahora usa \`LayoutPanel\` v2 (el armazón de Tienda, entrada transversal "LayoutPanel v2") y la barra lateral completa, la misma para los ocho rubros (\`RUBROS_GYM\`: cambia el rótulo de la gente, Alumnos, Socios o Participantes, y el del profe, Coach, Instructora, Sensei…, no las secciones):
- **Hoy:** Clases (badge con las personas en lista de espera hoy; \`?ver=grilla\` abre la grilla semanal, \`?dia=\` otro día y \`?clase=\` el detalle), Alumnos (antes "Atletas"; badge con los planes que vencen en 7 días; \`?socio=\` abre la ficha) e Ingresos.
- **Negocio:** Equipo, Actividades y salas, Planes y precios.
- **Reservas:** Reglas de reserva, Días sin clases, Recordatorios y mensajes, Pagos.
- Sin grupo: Calendarios (.ics) y Configuración › Datos del negocio y Horarios.

Los links viejos siguen andando: \`?vista=configuracion&tab=actividades\` (o \`planes\`, \`reglas\`, \`bloqueos\`, \`calendarios\`) abre la sección nueva y un efecto corrige la barra de direcciones (\`PESTANA_VIEJA\`); \`tab=negocio\` y \`tab=horarios\` siguen adentro de Configuración, y una \`vista\` desconocida cae en Clases. El panel espera a \`useHidratado\` antes de montar los formularios: en una carga completa el primer render traía el negocio de ejemplo y, al guardar, pisaba lo del dueño.

En las capturas, Configuración a 1280 antes (cuatro ítems y la columna de pestañas, con "Atletas") y después (la barra completa con Datos del negocio como sub-sección). A 390 el después es el cajón abierto con Configuración desplegada.`,
    antes: { 1280: 'panel-sidebar-antes-1280.webp', 390: 'panel-sidebar-antes-390.webp' },
    despues: { 1280: 'panel-sidebar-despues-1280.webp', 390: 'panel-sidebar-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:7',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:40-42',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:62-63',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:86-88',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:147-152',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:163',
      'apps/web/src/modules/gimnasio/datos/index.ts:74-75',
      'apps/web/src/modules/gimnasio/datos/negocio.ts:228',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'header-del-panel', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: header del estándar con buscador, avisos y cuenta',
    foco: 'Miga, fecha de la demo, buscador que encuentra secciones, clases de hoy, el equipo y los alumnos, campanita con lo que necesita atención (lista de espera, planes por vencer, clases completas o sin profe) y la cuenta del dueño del rubro.',
    que: `Con \`LayoutPanel\` v2, el panel de Gimnasio tiene el header completo de Tienda (\`Panel.tsx\`): \`producto="Gimnasio"\`, el rubro, la fecha de la demo ("Sáb 14 nov · 10:40", \`FECHA_DEMO\`), el link al sitio ("Lo que ven tus alumnos para reservar") y:
- **Campanita** (\`avisos\`): las clases de hoy con gente esperando lugar (sin leer), los planes que vencen en 7 días (sin leer si vencen en 3), las clases de hoy completas y, si las hay, las clases de la grilla que quedaron sin profe (en rojo, abre la grilla). Cada aviso lleva a la ficha o a la clase por la URL.
- **Buscador** (\`busqueda\`): "Ir a" cada sección (con las sub-secciones de Configuración), las clases de hoy (con profe, sala y cupo), el equipo y los alumnos (teléfono, estado del plan y plan).
- **Cuenta** (\`usuario\`): el dueño o la dueña del rubro (\`RUBROS_GYM[].dueno\`; por ejemplo Martín Acuña, Dueño, en crossfit).

Los badges del menú: Clases cuenta personas esperando lugar hoy; Alumnos, planes que vencen en 7 días.

${comoQuedo('gimnasio', ['Campanita · 1280', 'header-avisos-1280.webp'], ['Cajón del menú · 390', 'header-cajon-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:45',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:58',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:90',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:117',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:142-143',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:160',
      'apps/web/src/modules/gimnasio/datos/index.ts:192',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:27-36',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'configuracion-en-secciones', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: Configuración partida en secciones del sidebar y piezas comunes del panel',
    foco: 'Configuracion.tsx (con su columna de pestañas) se borró; cada sección es una página de admin/configuracion/ (39 a 186 líneas) más admin/Equipo.tsx; lo común (useBorrador, BarraGuardar con motivo, Swatches como radios, KpiGym) vive en admin/piezas.tsx.',
    que: `\`admin/Configuracion.tsx\` tenía adentro las pestañas y su propia columna para elegirlas. Se borró (\`git rm\`) y cada sección es una página en \`admin/configuracion/\`: Negocio (39 líneas), Horarios (41), Reglas (56), Planes (57), Actividades (81), Bloqueos (79), Calendarios (76), Mensajes (186) y Pagos (93), más \`admin/Equipo.tsx\` (143). Todas usan \`rv-pagina rv-pagina--form\` (880 px) salvo Equipo, que es un listado.

Las piezas comunes están en \`admin/piezas.tsx\`:
- \`useBorrador\`: el borrador que se compara con lo guardado y sabe si cambió.
- \`BarraGuardar\`: fija abajo, con Descartar y Guardar, y un \`motivo\` cuando todavía no se puede guardar ("Marcá al menos un día", "El CBU tiene que tener 22 números").
- \`Swatches\`: los colores del equipo como radios de verdad (Tab entra una vez, las flechas eligen).
- \`Punto\`, \`num\` y \`KpiGym\` (el indicador con ícono y variación, ver Ingresos).

Lo que se hizo en cada sección nueva está en "Secciones nuevas con contenido real"; dónde quedó cada dato, en la decisión "Dónde vive cada cosa y qué se guarda al instante".`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/piezas.tsx:113',
      'apps/web/src/modules/gimnasio/admin/piezas.tsx:128',
      'apps/web/src/modules/gimnasio/admin/piezas.tsx:142',
      'apps/web/src/modules/gimnasio/admin/piezas.tsx:160',
      'apps/web/src/modules/gimnasio/admin/configuracion/Negocio.tsx:6',
      'apps/web/src/modules/gimnasio/admin/configuracion/Horarios.tsx:11',
      'apps/web/src/modules/gimnasio/admin/configuracion/Pagos.tsx:90',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:193-194',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'secciones-nuevas', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: secciones nuevas con contenido real',
    foco: 'Equipo (profes con color, actividades e invitación; dar de baja deja sus clases sin profe), Actividades y salas, Planes y precios, Reglas de reserva, Días sin clases, Recordatorios y mensajes (WhatsApp con variables y vista previa), Pagos (Mercado Pago, mostrador, renovaciones) y Calendarios (.ics).',
    que: `Con todo en el sidebar aparecieron secciones nuevas, todas con datos de ejemplo en \`datos/index.ts\`:
- **Equipo:** una tarjeta por profe con su sigla en su color, las actividades que da, cuántas clases por semana y qué días, Editar y Dar de baja. Sumar pide nombre, email opcional (invitación simulada: "Demo: no se mandó ninguna invitación"), actividades (casillas de 44 px) y color (\`Swatches\`, el primero que nadie usa). Dar de baja deja sus clases **sin profe** (\`profeId: ''\`) y avisa cuántas; la grilla, el día, el sitio ("Profe a confirmar") y la campanita (\`clasesSinProfe\`) lo muestran. Datos: \`Profe\` con \`color\`, \`actividades\` y \`email\`; \`COLORES_EQUIPO\` en tonos 700; \`colorDe\` (un color fijo por nombre para las siglas de alumnos); un equipo guardado antes de tener color se completa al leer.
- **Actividades y salas:** nombre, duración, cupo por defecto y color de borde en la grilla por actividad (\`COLORES_ACTIVIDAD\`), cuántas clases por semana tiene cada una; las salas aparte (dos clases no se pisan en la misma sala). Al guardar, las clases de una sala quitada pasan a la primera y las de una actividad quitada salen de la grilla (se avisa cuántas); los profes dejan de dar la actividad quitada. Una tarjeta "Los profes están en Equipo" con el salto.
- **Planes y precios:** prueba (gratis, una vez por persona), clase suelta, packs y membresías, con precio, clases o "por semana", vigencia y la llave "Se ofrece en el sitio"; cada tarjeta dice cuántos alumnos lo tienen hoy (apagar o quitar no les saca nada hasta que venza).
- **Reglas de reserva:** se reserva hasta N días adelante, cancelación sin cargo hasta N horas antes, check-in desde N minutos antes; debajo, "Lo que pasa solo" (\`SOLAS\`): la lista de espera avanza sola, el pack se descuenta al reservar, la prueba vale una vez por persona, la membresía respeta su tope semanal (reglas del sistema, con tests).
- **Días sin clases:** lista con fecha ("20 de noviembre" o "24 al 26 de noviembre", \`rangoTxt\`), motivo, origen (lo cargaste vos o calendario externo), cuántas clases de la grilla caen ahí, "ya pasó" y Quitar (solo los propios). Agregar pide desde, hasta incluido y motivo, y dice cuántas clases no se dan. Dato de ejemplo: el feriado del Día de la Soberanía.
- **Recordatorios y mensajes:** el número de WhatsApp del negocio ("Verificado"), la firma y cuatro mensajes automáticos (\`MOMENTOS\`: reserva confirmada, recordatorio de clase, se liberó un lugar, plan por vencer), cada uno en una tarjeta plegable con llave, texto editable con variables (\`VARIABLES_MENSAJE\`, se insertan donde está el cursor), vista previa como pantalla de WhatsApp con un alumno y una clase reales del negocio (\`ejemploDe\`; una variable inexistente queda marcada), "Enviarme una prueba" (simulado) y "Volver al texto sugerido". Textos de fábrica en \`mensajesDe\`.
- **Pagos:** Mercado Pago con Conectar / Desconectar simulados ("Demo: no se conectó ninguna cuenta real") y la llave de cobro online al reservar; en el mostrador, efectivo y transferencia (alias, titular, CBU de 22 números validado); membresías y vencimientos: quién registra la renovación (automática solo con Mercado Pago), días de gracia y qué pasa con las reservas de quien venció; una nota con cuántos planes vencen esta semana y el salto a Mensajes. Datos: \`PagosGym\` y \`pagosDe\`.
- **Calendarios (.ics):** exportar la grilla de las próximas cuatro semanas (real) e importar la URL de un calendario externo (simulado: dos días de ejemplo que quedan como días sin clases); la lista de calendarios conectados con sus días y la última sincronización.
- **Datos del negocio** y **Horarios** adentro de Configuración: días que abre y horario; si el horario nuevo deja clases afuera se avisa antes de guardar y la grilla las marca.

${comoQuedo('gimnasio', ['Equipo · 1280', 'secciones-equipo-1280.webp'], ['Recordatorios y mensajes · 1280', 'secciones-mensajes-1280.webp'], ['Pagos · 390', 'secciones-pagos-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Equipo.tsx:34',
      'apps/web/src/modules/gimnasio/admin/Equipo.tsx:48',
      'apps/web/src/modules/gimnasio/admin/Equipo.tsx:110',
      'apps/web/src/modules/gimnasio/admin/configuracion/Actividades.tsx:25',
      'apps/web/src/modules/gimnasio/admin/configuracion/Planes.tsx:11',
      'apps/web/src/modules/gimnasio/admin/configuracion/Reglas.tsx:20',
      'apps/web/src/modules/gimnasio/admin/configuracion/Bloqueos.tsx:24',
      'apps/web/src/modules/gimnasio/admin/configuracion/Bloqueos.tsx:59',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:59',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:74',
      'apps/web/src/modules/gimnasio/admin/configuracion/Pagos.tsx:21',
      'apps/web/src/modules/gimnasio/admin/configuracion/Calendarios.tsx:21',
      'apps/web/src/modules/gimnasio/admin/configuracion/Calendarios.tsx:25',
      'apps/web/src/modules/gimnasio/admin/configuracion/Calendarios.tsx:37',
      'apps/web/src/modules/gimnasio/datos/index.ts:112',
      'apps/web/src/modules/gimnasio/datos/index.ts:186-192',
      'apps/web/src/modules/gimnasio/datos/index.ts:214-217',
      'apps/web/src/modules/gimnasio/datos/index.ts:233',
      'apps/web/src/modules/gimnasio/datos/index.ts:301',
      'apps/web/src/modules/gimnasio/datos/index.ts:345',
      'apps/web/src/modules/gimnasio/datos/negocio.ts:62-64',
      'apps/web/src/modules/gimnasio/storefront/Home.tsx:76',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'clases-como-listado', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: Clases, el día y la grilla como un listado de Tienda',
    foco: 'Segmentado Día / Grilla semanal y "Nueva clase" en el encabezado; el día con la tira de siete días, una fila por clase (hora en mono, actividad, profe con su punto de color, barra de cupo y chips) y el detalle en un modal; la grilla con una columna por día y un chip por clase con el borde del color de la actividad.',
    que: `Clases era una lista de tarjetas con el día y, aparte, la grilla. Ahora es un listado del estándar de Tienda (\`Clases.tsx\`):
- **Encabezado:** el segmentado Día / Grilla semanal (\`?ver=grilla\`) y "Nueva clase".
- **El día** (\`Dia\`): la tira de siete días con "Hoy" y un punto en los días con lista de espera, flechas de semana, y una tarjeta con una fila por clase: la hora en mono, la actividad, el profe con su punto de color (o "Sin profe"), la barra de cupo y los chips "En curso", "N en espera" y "N de M vinieron". El día elegido va tintado, no lleno (como en Alquileres: el blanco sobre el primario a 11 px no llega a AA).
- **El detalle** (\`DetalleClase\`), en un modal que en celular es hoja: la asistencia con check-in (se abre \`checkInMin\` antes de la clase), Faltó, sacar, la lista de espera con "Darle el lugar", y anotar a alguien a mano con aviso si ya gastó su tope semanal o el pack.
- **La grilla** (\`Grilla\`): una columna por día que abre, cada clase un chip con el borde del color de la actividad, el profe, el cupo y "% lleno" (promedio de cuatro semanas); en celular, un día por vez con una tira de chips. Editar / Nueva clase (\`EditarClase\`): actividad, día, hora de 15 en 15 dentro del horario, profe (incluye "Sin profe por ahora"), sala y cupo; no deja pisar dos clases en la misma sala ni salir del horario.

El 27/10 la QA ajustó la tira en celular: el día elegido queda entero a la vista (un efecto centra el chip apretado solo si quedó cortado, como la tira de Reservar del sitio) y las flechas no se achican (\`flex-shrink: 0\`: medían 27 px a 390).`,
    antes: { 1280: 'clases-antes-1280.webp', 390: 'clases-antes-390.webp' },
    despues: { 1280: 'clases-despues-1280.webp', 390: 'clases-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:6',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:30',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:37',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:101',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:146',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:154-159',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:213',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:303',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:351',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:368',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'alumnos', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: Alumnos (antes Atletas) con indicadores, filtros en tira y paginado',
    foco: 'La sección pasó a llamarse Alumnos (Socios en el gimnasio tradicional, Participantes en talleres); arriba, el aviso de quiénes vencen en 7 días y cuatro indicadores; filtros con cuenta por estado en una tira, buscador sin tildes, tabla con sigla en color fijo y "Mostrar 25 más".',
    que: `"Atletas" pasó a **Alumnos** (es el rótulo de crossfit, funcional, yoga, danza, artes marciales y natación; el gimnasio tradicional dice Socios y los talleres, Participantes). La pantalla (\`Socios.tsx\`):
- Arriba, el aviso con quiénes vencen en 7 días y cuatro \`KpiGym\`: al día, vencen en 7 días, vencidos y sin plan.
- La tira de filtros con la cuenta por estado (\`.gso-tira\`; píldoras de 44 px en celular) y el buscador por nombre o teléfono sin tildes (\`plano\`).
- La tabla \`rv-tabla\` (tarjetas en celular) con la sigla en un color fijo por nombre, el estado del plan, "vence en N d", cuántas clases le quedan y la asistencia de 30 días; los que vencen pronto van primero; "Mostrar 25 más" (\`PAGINA\`: hay 104 alumnos de ejemplo).
- La ficha por \`?socio=\` (\`Ficha\`): plan, vence, renovar o cambiar (asigna desde hoy; el cobro se registra a mano), "Avisar que vence" (simulado, dice si el automático está apagado), vino / faltó / asistencia 30 días y las últimas diez clases. Sumar alumno (\`NuevoSocio\`).

El texto "Un cupo por atleta" del sitio pasó a "Un cupo por alumno".`,
    antes: { 1280: 'alumnos-antes-1280.webp', 390: 'alumnos-antes-390.webp' },
    despues: { 1280: 'alumnos-despues-1280.webp', 390: 'alumnos-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:25',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:36-38',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:51',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:59',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:61',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:99-100',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:120-123',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:173',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:229',
      'apps/web/src/modules/gimnasio/datos/index.ts:80',
      'apps/web/src/modules/gimnasio/storefront/Reserva.tsx:316',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F27, slug: 'ingresos-comparaciones-honestas', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: Ingresos como tablero del estándar, con comparaciones honestas',
    foco: 'Cuatro indicadores con ícono y variación, "Por semana" con Barras del kit y tres listas con barra fina (por plan, ocupación por actividad, asistencia por día); el período en curso se compara con el mismo tramo del anterior y sin historial no se inventa un delta.',
    que: `Ingresos (\`Ingresos.tsx\`) es el tablero del panel de Tienda: el segmentado Este mes / Mes pasado / Últimos 3 meses, cuatro \`KpiGym\` con ícono y variación (Ingresos, Alumnos al día, Vencen en 7 días, Ocupación), "Por semana" con \`Barras\` del kit (una serie, un acento, el valor solo en la columna más alta y al foco) y tres listas con barra fina (\`.gii-filas\`): por plan, ocupación por actividad y asistencia por día de la semana. Las ventas se cuentan por la fecha en que arrancó el plan (y una renovación por vigencia desde el alta), más las clases sueltas (\`ventasEntre\`).

**Lo que se veía mal el 26/10 y se arregló el 27/10:** "▼ 40,1 %" comparaba medio noviembre contra octubre entero, y la ocupación "▲ 35 puntos" contra días anteriores al historial de la demo. Ahora:
- el período que todavía corre se compara con el mismo tramo del anterior (lo que va de noviembre contra el 1 al 14 de octubre) y la nota lo dice ("vs. 1 al 14 de octubre", \`comparado\`);
- la ocupación solo cuenta días con historial (\`primerDia\`, \`ocupacionEntre\`) y, sin período anterior con datos, no inventa un delta ("sin historial antes del jue 15 oct");
- sin ventas previas tampoco hay variación (\`variacion\` solo con \`antes > 0\`).

Con los datos de ejemplo da "▲ 11,3 % · 57 ventas · vs. 1 al 14 de octubre" (se ve en la captura del después). El valor sobre la columna del gráfico en oscuro ("$2.106.000", 2,17:1 según la QA del 26/10) no era una falla real: el rótulo está arriba de la barra, sobre la tarjeta; el medidor tomaba el fondo de la barra como fondo del texto, y se corrigió el medidor.

**Diferencias con el plan:** la tarea del 1/12 pide la comparación "contra el mes anterior": es contra el mismo tramo del período anterior, que es lo honesto a mitad de mes; por eso ahora sí se vinculó.`,
    antes: { 1280: 'ingresos-antes-1280.webp', 390: 'ingresos-antes-390.webp' },
    despues: { 1280: 'ingresos-despues-1280.webp', 390: 'ingresos-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:3',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:28',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:42',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:68',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:84',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:86',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:89-92',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:104',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:115',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:151-156',
      'apps/web/src/modules/gimnasio/admin/piezas.tsx:81',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F27, slug: 'qa-rediseno', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: QA del rediseño en 1280, 768, 390 y 390 oscuro, y los arreglos del 27/10',
    foco: '459 verificaciones con Playwright y 0 fallas en cuatro anchos; las 13 fallas del 26/10 eran tres cosas (flechas de 27 px, llaves que el medidor no contaba y un contraste medido contra el fondo equivocado); se borraron los parches locales que el kit tomó.',
    que: `Antes: \`tsc\` 0 errores en \`modules/gimnasio\` y \`pages/gimnasio-demo\`, eslint 0 errores (solo \`no-img-element\`, aceptados), vitest 14/14 (\`datos/__tests__/reglas.test.ts\`).

**La recorrida** (\`pw/rediseno/gimnasio.cjs\` en el scratchpad de la sesión, un contexto por vista; log en \`gimnasio.log\`): a 1280, 768, 390 y 390 en oscuro, las 14 secciones y sub-secciones del sidebar, el detalle de una clase, nueva clase, la ficha de un alumno, sumar alumno, sumar coach, agregar días sin clases, la campanita, el buscador (1280), el cajón y Configuración desplegada (390), el link viejo, la baja de un profe (1280), la tira de días de Clases a 390 (hoy entero a la vista al entrar, con "Semana siguiente" y al tocar un día; flechas de 44), la llave \`rv-switch\` a 390 (un toque 8 px arriba y abajo o 4 px a los costados cae en la llave y la cambia) y la tira de Reservar con el teclado. En cada pantalla: sin scroll horizontal, sin imágenes rotas, inputs de 16 px, toques de 44 px (contando el \`::before\` de la llave), contraste AA contra el fondo real y sin errores de consola. Resultado: **459 OK · 0 fallas** (1280: 114 · 768: 109 · 390: 119 · 390 oscuro: 117), 94 capturas.

**Las 13 fallas del 26/10 eran tres cosas:**
- las flechas de semana de la tira de Clases medían 27 px a 390: \`flex-shrink: 0\`;
- doce llaves de 42×24: el kit ya tenía el área de toque de 54×44 con un \`::before\`, el medidor no la contaba (ahora sí);
- el valor sobre la barra del gráfico en oscuro (2,17:1): el medidor tomaba la barra como fondo; corregido en \`medir.fondo\` (solo cuentan los ancestros que están debajo del texto, y un ancestro que scrollea cuenta aunque el texto haya quedado fuera de su caja: eso sacó también una falsa alarma en la ficha del alumno a 1280). El mismo arreglo le sirve al medidor común de \`pw/superadmin/visual.cjs\`.

**Parches locales borrados** porque el kit los tomó el 27/10: \`.rvp .rv-seg\`, \`.rvp .rv-chip--gris\`, \`.rvp .rv-btn--peligro\` y \`.rvp .rv-chip[aria-pressed]\` de \`CSS_PANEL\`, y el efecto \`scrollTo\` de \`Panel.tsx\` (lo hace \`LayoutPanel\`). Mensajes usa el \`Switch\` exportado del kit en vez de un botón crudo, y \`diasTxt\` de Bloqueos se fue: \`rangoTxt\` ya cubre un solo día. También el día elegido de la tira de Clases queda entero a la vista en celular.

Lo que queda fuera del módulo: nada en rojo. Los botones primarios (blanco 14 px 600 sobre #3B82F6, 3,7:1) el medidor los excluye a propósito: es la decisión abierta "Azul primario".

**Diferencias con el plan:** las tareas del 7, 8 y 9/12 piden "lista de fallas registrada en Auditoría" por ancho: está acá, en una sola entrada; la del 11/12 (correcciones) se cumple con las tres de arriba.

${comoQuedo('gimnasio', ['Tira de Clases con "Semana siguiente" · 390', 'qa-clases-tira-390.webp'], ['Ingresos en oscuro · 390', 'qa-ingresos-oscuro-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:30',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:154-159',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:136',
      'apps/web/src/modules/gimnasio/admin/piezas.tsx:18',
      'apps/web/src/design-system/reservas/estilo.tsx:136',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:355',
      'apps/web/src/modules/gimnasio/datos/__tests__/reglas.test.ts:1-5',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'alumnos-y-equipo', tipo: 'decisión', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio: Atletas pasa a Alumnos y los profes van a Equipo',
    foco: '"Atletas" pasó a Alumnos solo en crossfit, funcional, yoga, danza, artes marciales y natación (el gimnasio tradicional sigue con Socios y los talleres con Participantes); los profes salieron de Actividades y salas a una sección Equipo, y dar de baja no borra sus clases: quedan sin profe.',
    que: `1. **Alumnos:** \`socio: 'Alumno/a'\` y \`socios: 'Alumnos'\` en seis rubros (\`RUBROS_GYM\`); el gimnasio tradicional sigue con **Socios** y los talleres con **Participantes**. El texto "Un cupo por atleta" del sitio pasó a "Un cupo por alumno".
2. **Equipo:** los profes salieron de Actividades y salas a una sección propia, con color, email e invitación. Dar de baja no borra sus clases: quedan "sin profe" (\`profeId: ''\`), se avisa cuántas, y la grilla, el día, el sitio ("Profe a confirmar") y la campanita lo muestran hasta que se asigne a otra persona.`,
    decision: 'La gente se llama Alumnos (o Socios, o Participantes) según el rubro, nunca Atletas. Los profes son una sección, Equipo, y una baja deja las clases sin profe en vez de borrarlas.',
    porque: 'Ale pidió "Atletas → Alumnos" el 26/10. "Atletas" era un rótulo de crossfit que colgaba de los otros rubros; "Alumnos" sirve para seis, y al gimnasio tradicional y a los talleres se les dejó el que ya usaban, porque "alumno" en un gimnasio de musculación suena a escuela. Equipo como sección es lo que hace Tienda (y Turnos): los profes son personas con acceso al panel, no un atributo de una actividad. Y borrar las clases de un profe que se fue borraría reservas de alumnos: la clase sigue, se le pone otro profe.',
    archivos: [
      'apps/web/src/modules/gimnasio/datos/index.ts:75',
      'apps/web/src/modules/gimnasio/datos/index.ts:80',
      'apps/web/src/modules/gimnasio/datos/index.ts:99',
      'apps/web/src/modules/gimnasio/storefront/Reserva.tsx:316',
      'apps/web/src/modules/gimnasio/admin/Equipo.tsx:3-4',
      'apps/web/src/modules/gimnasio/admin/Equipo.tsx:48',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:386-387',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'donde-vive-cada-cosa', tipo: 'decisión', quien: 'Ale',
    titulo: 'Gimnasio: dónde vive cada cosa y qué se guarda al instante',
    foco: 'Reglas de reserva tiene solo lo configurable (lo que el sistema hace solo se explica, no se configura); la seña, el cobro online y las renovaciones viven en Pagos y el aviso de vencimiento en Mensajes; Mercado Pago y el equipo se guardan al instante; los bloqueos de un calendario externo se quitan desconectándolo.',
    que: `1. **Reglas de reserva** tiene solo lo configurable: reservar hasta N días adelante, cancelar hasta N horas antes, check-in desde N minutos antes. Lo que el sistema hace solo (la lista de espera avanza, el pack se descuenta, la prueba vale una vez, la membresía respeta su tope) se explica ahí, en "Lo que pasa solo", pero no se configura.
2. La **seña / cobro online** y las **renovaciones** (quién la registra, días de gracia, qué pasa con las reservas de quien venció) viven en Pagos; el aviso de vencimiento, en Recordatorios y mensajes (Pagos solo enlaza).
3. **Conectar / Desconectar Mercado Pago** y el **equipo** se guardan al instante: son acciones, no un borrador. El resto, borrador + Guardar.
4. Los **bloqueos de un calendario externo** no se quitan desde Días sin clases: se desconecta el calendario.`,
    decision: 'Lo que es regla del sistema se explica y no se configura; lo que es plata vive en Pagos y lo que es un mensaje, en Mensajes; las acciones se guardan al toque y lo importado por .ics se saca desconectando el calendario.',
    porque: 'Una llave para "que la lista de espera avance sola" es una promesa de algo que, apagado, rompería la reserva: las reglas probadas en `reglas.test.ts` no son opciones. Pagos y Mensajes siguen el criterio de Tienda y el mismo que Alquileres tomó el mismo día, así los dos paneles se parecen. Un "Conectado" sin guardar confundía en la QA. Y un bloqueo importado tiene dueño: si se borra suelto, la próxima sincronización lo trae de vuelta.',
    archivos: [
      'apps/web/src/modules/gimnasio/admin/configuracion/Reglas.tsx:20',
      'apps/web/src/modules/gimnasio/admin/configuracion/Reglas.tsx:27',
      'apps/web/src/modules/gimnasio/admin/configuracion/Pagos.tsx:4',
      'apps/web/src/modules/gimnasio/admin/configuracion/Pagos.tsx:26',
      'apps/web/src/modules/gimnasio/admin/Equipo.tsx:43',
      'apps/web/src/modules/gimnasio/admin/configuracion/Bloqueos.tsx:47',
      'apps/web/src/modules/gimnasio/datos/__tests__/reglas.test.ts:1-5',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'vista-previa-whatsapp', tipo: 'decisión', quien: 'Ale',
    titulo: 'Gimnasio: la vista previa de los mensajes es una pantalla de WhatsApp',
    foco: 'La vista previa de Recordatorios y mensajes usa los colores de WhatsApp (verde, en claro y en oscuro) porque tiene que parecerse a lo que llega al teléfono; el resto del panel no usa ese verde. Alquileres y Turnos eligieron un chat neutro: unificar o no queda abierto.',
    que: `En Recordatorios y mensajes, cada plantilla se ve en una pantalla de WhatsApp (\`VistaWhatsApp\`, \`.gms-wa\`): la cabecera gris con la sigla del negocio, el fondo beige, la burbuja verde con el texto y las variables rellenas con un alumno y una clase reales (\`ejemploDe\`), y la firma. Tiene su versión en oscuro. Ese verde no aparece en ningún otro lugar del panel.`,
    decision: 'La vista previa del mensaje en Gimnasio se ve como WhatsApp, con sus colores, aunque el panel use un solo acento.',
    porque: 'La vista previa existe para que el dueño sepa cómo le va a llegar el mensaje al alumno, y lo que le llega es un WhatsApp: con los colores del panel se vería como un aviso más del sistema. Es una diferencia consciente con Alquileres y Turnos (chat neutro) y la unificación la decide Ale (decisión abierta "Pedidos del kit que quedaron sin tomar").',
    archivos: [
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:37-45',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:59',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:163',
      'apps/web/src/modules/alquileres/admin/configuracion/comun.tsx:58',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F27, slug: 'ingresos-compara-periodos-iguales', tipo: 'decisión', quien: 'Ale',
    titulo: 'Gimnasio: Ingresos compara períodos del mismo largo y no inventa un delta sin historial',
    foco: 'El período en curso se compara con el mismo tramo del anterior (lo que va de noviembre contra el 1 al 14 de octubre), la ocupación solo cuenta días con historial y, sin datos previos, no hay chip de variación.',
    que: `El 26/10 Ingresos comparaba "este mes" (medio noviembre) contra octubre entero y daba "▼ 40,1 %", y la ocupación contra días anteriores al historial de la demo daba "▲ 35 puntos". Desde el 27/10 el período que corre se compara con el mismo tramo del anterior, la ocupación arranca en \`primerDia\` (el primer día con historial) y, sin período anterior con datos, el indicador sale sin chip y la nota lo dice.`,
    decision: 'Las variaciones de Ingresos comparan tramos del mismo largo y solo aparecen cuando hay con qué comparar.',
    porque: 'A mitad de mes, "este mes contra el mes pasado entero" daba una caída del 40 % que no existía, y la ocupación contra días sin historial un salto de 35 puntos: un tablero que miente en la demo va a mentir con datos reales. Mejor un indicador sin chip que uno con un número inventado. Alquileres hace lo mismo (`periodoAnterior`, del mismo largo).',
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:89-92',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:62-66',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:84',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:151',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:154-156',
      'apps/web/src/modules/alquileres/admin/Ingresos.tsx:34',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'colores-badges-y-dia-tintado', tipo: 'decisión', quien: 'Ale',
    titulo: 'Gimnasio: colores de borde, siglas en tonos 700, qué cuentan los badges y el día tintado',
    foco: 'Los colores de actividad van de borde en la grilla, nunca debajo de un texto; los del equipo son tonos 700 que llegan a AA con la sigla blanca; el badge de Clases cuenta personas esperando lugar hoy y el de Alumnos, planes que vencen en 7 días; el día elegido de la tira va tintado, no lleno.',
    que: `1. Los **colores de actividad** (\`COLORES_ACTIVIDAD\`) van de borde en los chips de la grilla, nunca debajo de un texto.
2. Los **colores del equipo** (\`COLORES_EQUIPO\`) son tonos 700: con la sigla blanca encima dan 4,5:1 o más (el kit adoptó la misma paleta para \`Sigla\` el 27/10).
3. El **badge de Clases** cuenta personas esperando lugar hoy; el de **Alumnos**, planes que vencen en 7 días.
4. El **día elegido** de la tira de Clases va tintado (fondo claro del acento, borde y tinta oscura), no lleno: el blanco sobre el primario a 11 px no llega a AA. Igual que en Alquileres.`,
    decision: 'El color nunca va debajo de un texto chico salvo en tonos que llegan a AA; los badges cuentan lo que hay que atender hoy; el día elegido se marca con tinte, borde y tinta oscura.',
    porque: 'Son las tres formas de no romper AA con color: un borde no tiene texto encima; un tono 700 con la sigla blanca da 4,5:1 o más (los 600 daban 3,0 a 3,9:1); y el blanco sobre el primario a 11 px da 3,68:1. Un badge que cuenta todo (todas las clases, todos los alumnos) no dice nada: cuenta lo que se puede atender ahora.',
    archivos: [
      'apps/web/src/modules/gimnasio/datos/index.ts:186',
      'apps/web/src/modules/gimnasio/datos/index.ts:300-301',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:58',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:62-63',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:37',
      'apps/web/src/design-system/reservas/piezas.tsx:124',
    ],
  }),

  // ─── Transversal · el kit y el armazón (en Gimnasio, el módulo de Ale) ─────
  entrada({
    modulo: 'gimnasio', fecha: F, slug: 'layoutpanel-v2', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: LayoutPanel v2, el armazón del panel de Tienda para los módulos',
    foco: 'El armazón del kit pasó de una barra con ítems sueltos y un header mínimo al estándar de Tienda: grupos rotulados, sub-secciones plegables, header de 64 px con miga, buscador (Ctrl K), fecha, tema, campanita y cuenta, el contenido scrolleando adentro de main y el cajón en celular.',
    que: `Para que los tres paneles fueran "el estándar de Órbita" sin importar nada de Tienda (regla "Módulos independientes"), el armazón \`LayoutPanel\` del kit \`design-system/reservas\` se reescribió con las medidas y el lenguaje de \`layouts/AdminLayout\`, \`Sidebar\` y \`Header\` de Tienda, sin su sesión ni su API:
- **Barra lateral de 240 px** con el logo arriba (64 px), la tarjeta del negocio con su sigla, los grupos rotulados (\`grupo\` en cada \`ItemNav\`) y, en los ítems que las tienen, las sub-secciones plegables (\`subs\`, viajan en \`?tab=\`) unidas por la línea que se enciende hasta la activa, como Configuración en Tienda. Badges por ítem y por sub-sección.
- **Header de 64 px** con la miga (producto › sección › sub-sección), el buscador (\`busqueda\`, con Ctrl K: los del grupo "Ir a" se ofrecen sin escribir), la fecha, el tema claro u oscuro, la campanita (\`avisos\`, con el contador de los no leídos y "Marcar leídas") y la cuenta (\`usuario\`; con \`cuentas\` se puede mirar el panel como alguien del equipo).
- El contenido scrollea adentro de \`<main>\` (\`.admin-main\`, el fondo del panel), no la ventana, y vuelve arriba al cambiar de sección.
- En celular (hasta 768 px) la barra es un cajón: el foco entra, no se escapa (lo de atrás queda inert), Escape, el velo, la X o elegir una sección lo cierran y el foco vuelve al botón de menú. Los paneles flotantes (buscador, avisos, cuenta) se cierran al tocar afuera o con Escape. Nada de hover por JS: \`ds-hover\` y \`ds-field\`.

Antes el armazón era una barra con ítems sueltos y un header con el nombre del negocio y el link al sitio, "sin buscador ni campanita: el panel es corto y se recorre de un vistazo". Con todo en el sidebar dejó de ser corto. Lo usan Alquileres y Gimnasio (las entradas "al estándar de Órbita" de cada uno, con sus capturas) y Turnos en su rediseño. Quedó en el commit f1623 del 27/10, junto con los contrastes.`,
    archivos: [
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:1-18',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:27-36',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:217',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:266',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:285-286',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:322',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:355',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:159-160',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:163',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F27, slug: 'kit-toma-los-pedidos', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el kit toma lo que pidieron los módulos',
    foco: 'Contrastes AA del armazón LayoutPanel (ítem y sub-sección activos, badge, sigla, contador y links en tinta del acento sobre su fondo claro), Sigla con paleta 700, chip apretado tintado, segmentado y chip gris en color-body, botón de peligro con el rojo de los chips, scroll arriba al cambiar de sección, Switch suelto, Nota que envuelve, Area con ref, Campo disabled.',
    que: `Alquileres y Gimnasio anotaron lo que necesitaron del kit \`design-system/reservas\` y lo resolvieron mientras tanto con parches locales (\`pedidos-kit-alquileres.md\` y \`pedidos-kit-gimnasio.md\`, en el scratchpad de la sesión). El 27/10 el kit tomó lo que era suyo (commit f1623) y los módulos borraron sus parches:
- **Contrastes AA del armazón** (\`LayoutPanel\`): el ítem y la sub-sección activos (3,38:1), el badge del ítem activo y la sigla del negocio (3,68:1), el contador de la campanita (3,76:1), "Marcar leídas" (3,52:1) y la fecha de cada aviso (2,45:1) van ahora en tinta oscura del acento sobre su fondo claro (\`--chip-primary-fg\` sobre \`--color-primary-bg\`) o en \`--color-muted\`: el blanco sobre el primario a 10–14 px daba 3,4–3,7:1.
- **\`Sigla\` con paleta 700** por defecto: todas dan 4,5:1 o más con la sigla blanca (las 600 daban 3,0–3,9:1).
- **Chip apretado tintado** (\`button.rv-chip[aria-pressed='true']\`: fondo claro del acento, tinta oscura y borde), el **segmentado** apagado y el **chip gris** en \`--color-body\` (eran \`--color-muted\`, 4,34:1 a 13 px), y el **botón de peligro** con el rojo de los chips (\`--chip-error-fg\`; \`--color-error\` sobre blanco daba 3,76:1).
- **Vuelve arriba** solo al cambiar de sección o de sub-sección (\`activo\` o \`tab\`): antes cada módulo tenía su \`scrollTo\`.
- **\`Switch\` suelto** exportado (Gimnasio y Alquileres tenían un \`<button role="switch">\` crudo en Mensajes), **\`Nota\` envuelve su texto** (era flex con gap: un \`<b>\` adentro partía la fila en ítems), **\`Area\` acepta \`ref\` y \`disabled\`** (para insertar una llave donde está el cursor) y **\`Campo\` acepta \`disabled\` y \`readOnly\`**.

- **Y lo que pidió Turnos** (\`pedidos-kit-turnos.md\`, commit da07e de la madrugada): el avatar del menú de cuentas lleva el color de la persona como tinte y anillo con las iniciales en tinta de texto (blancas daban 2,2–4,2:1), los rótulos de grupo de los paneles flotantes van en \`--color-muted\` a 11 px, el botón de cerrar notificaciones mide 44 px en celular, hay una clase \`.rv-link\` para texto suelto en el acento (\`--chip-primary-fg\`, 44 px en celular) y en \`estilo.tsx\` queda escrito qué tokens sirven para texto y cuáles no.

Lo que no se tomó (el \`Kpi\` con ícono y variación, la barra de guardar, el toque de 44 de la llave en el medidor, la tira de chips de 38 px, la vista previa de mensajes, la cabecera del \`Modal\` que estira su primer \`div\`, el gris sobre \`--color-primary-bg\` y el celular de vista previa) está en la decisión abierta "Pedidos del kit que quedaron sin tomar".

En las capturas, el armazón de Alquileres: el antes es la captura del 26/10 (antes del commit del kit), con la sigla y el badge en blanco sobre el azul; el después, el mismo panel el 27/10. A 390, el cajón del menú.`,
    antes: { 1280: 'kit-armazon-antes-1280.webp', 390: 'kit-armazon-antes-390.webp' },
    despues: { 1280: 'kit-armazon-despues-1280.webp', 390: 'kit-armazon-despues-390.webp' },
    archivos: [
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:59-61',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:69',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:73-74',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:85',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:117',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:144',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:151',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:355',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:123',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:139',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:175',
      'apps/web/src/design-system/reservas/estilo.tsx:115',
      'apps/web/src/design-system/reservas/estilo.tsx:79',
      'apps/web/src/design-system/reservas/estilo.tsx:91',
      'apps/web/src/design-system/reservas/estilo.tsx:96',
      'apps/web/src/design-system/reservas/estilo.tsx:106',
      'apps/web/src/design-system/reservas/estilo.tsx:128',
      'apps/web/src/design-system/reservas/estilo.tsx:279',
      'apps/web/src/design-system/reservas/piezas.tsx:55-57',
      'apps/web/src/design-system/reservas/piezas.tsx:72',
      'apps/web/src/design-system/reservas/piezas.tsx:105',
      'apps/web/src/design-system/reservas/piezas.tsx:122-124',
      'apps/web/src/design-system/reservas/piezas.tsx:266',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:136',
    ],
  }),

  // ─── Turnos · Mateo · rediseño ──────────────────────────────────────────────
  entrada({
    modulo: 'turnos', fecha: F, slug: 'todo-en-el-sidebar', tipo: 'diseño', quien: 'Mateo',
    titulo: 'Turnos al estándar de Órbita: todas las secciones en el sidebar',
    foco: 'El panel usa LayoutPanel v2 con Hoy (Resumen, Agenda), Negocio (Clientes, Servicios, Equipo, Espacios, Ganancias), Reservas (Reglas, Recordatorios y mensajes, Pagos) y Configuración con Datos, Horarios, Apariencia, Dominio y Suscripción; el armazón propio, la columna de pestañas y las piezas tuo- del panel se borraron.',
    que: `Turnos ya tenía un armazón propio (\`layout/LayoutTurnos.tsx\`) con buscador y campanita, pero Servicios, Equipo, Espacios, Ganancias, Reglas, Mensajes y Pagos vivían adentro de Configuración, con su propia columna de pestañas ("Navegación del panel de Turnos: Hoy y Negocio", del 26/10). Ale pidió explícito Reglas de reserva, Recordatorios y mensajes, Ganancias y Pagos en el sidebar. Ahora el panel usa \`LayoutPanel\` v2 del kit (entrada transversal "LayoutPanel v2") y la barra completa (\`items\` con \`grupo\` y \`subs\` en \`PanelTurnos.tsx\`):
- **Hoy:** Resumen y Agenda (badge con los turnos de hoy sin confirmar; "Mi agenda" para un rol que ve solo la suya).
- **Negocio** (rotulado "El negocio" o "Lo tuyo" según el rol): Clientes o Pacientes, Servicios, Equipo, Cabinas / Consultorios / Equipos EMS (solo en los rubros por espacio) y Ganancias ("Mis ganancias" para quien ve solo lo suyo).
- **Reservas** (solo quien puede configurar): Reglas de reserva, Recordatorios y mensajes y Pagos (badge con las señas por cobrar).
- Sin grupo: Configuración › Datos del negocio, Horarios, Apariencia, Dominio y Suscripción (con separador); y Avanzado (\`&funcion=\` abre cada función).

Cada sección es una página con su \`rv-pagina\` y su \`Encabezado\`, no un envoltorio de la pestaña vieja. Se borraron (\`git rm\`) \`layout/LayoutTurnos.tsx\`, \`admin/configuracion/ConfiguracionTurnos.tsx\` (la columna de pestañas) y \`_shared/orbita/piezas.tsx\`; sus piezas viven en \`admin/piezasPanel.tsx\`, y \`_shared/orbita/estilo.tsx\` (\`tuo-\`) queda solo para el índice de la demo, la landing y el paso de la reserva pública: ninguna pantalla del panel lo monta. La URL es el único estado (\`navegar\` / \`ir\`); los links viejos \`?vista=configuracion&tab=servicios|equipo|espacios|ganancias|reservas|mensajes|pagos\` abren la sección nueva y la URL se reescribe (\`TABS_VIEJAS\`), probado en los cuatro anchos. El header: \`producto="Turnos"\`, fecha de la demo, buscador (Ctrl K: secciones, turnos de hoy, clientes, servicios, equipo), campanita (sin confirmar, nuevos, ausentes, cancelados) y la cuenta con "Ver el panel como" (\`cuentas\`, \`viendoComo\`, \`onCuenta\`) y su franja \`tu-como\`. Servicios suma pausar y reanudar.

La primera sesión del rediseño (26/10, cortada por el límite de uso) puso el armazón y las pantallas principales; la segunda (27/10) terminó Avanzado, arregló Apariencia y sumó sustancia a Pagos, Recordatorios y la ficha de cliente (sus entradas). Todo en el commit 6d526.

En las capturas, Configuración a 1280 antes (la columna de pestañas Tu sitio / Tu negocio / Equipo / Cuenta, con Apariencia como pestaña de entrada) y después (Datos del negocio como sub-sección). A 390 el después es el cajón del menú.`,
    antes: { 1280: 'panel-sidebar-antes-1280.webp', 390: 'panel-sidebar-antes-390.webp' },
    despues: { 1280: 'panel-sidebar-despues-1280.webp', 390: 'panel-sidebar-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:191-202',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:212',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:221-226',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:437-442',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:456-457',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:470-471',
      'apps/web/src/modules/turnos/admin/configuracion/datos.ts:20',
      'apps/web/src/modules/turnos/admin/configuracion/datos.ts:29',
      'apps/web/src/modules/turnos/admin/configuracion/Reservas.tsx:63',
      'apps/web/src/modules/turnos/admin/Ganancias.tsx:97',
      'apps/web/src/modules/turnos/admin/Servicios.tsx:6',
      'apps/web/src/modules/turnos/admin/piezasPanel.tsx:20',
      'apps/web/src/modules/turnos/_shared/orbita/estilo.tsx:1-8',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F27, slug: 'avanzado-al-estandar', tipo: 'diseño', quien: 'Mateo',
    titulo: 'Turnos: Avanzado al estándar, el hub y las tres funciones con el kit',
    foco: 'El hub dejó de ser una vidriera oscura con degradado y anillo: página plana con encabezado, "N de 3 activas", buscador y segmentado, un bloque por objetivo y tarjetas del kit; cada función con Volver, interruptor maestro plano, indicadores y la vista previa en un celular plano con el tema del sitio.',
    que: `Antes el hub de Avanzado era una "vidriera" oscura con degradado y un anillo (\`tuo-espacio\`), tarjetas con un tono por grupo y animaciones al pasar (escala y giro), un celular 3D inclinado con sombras y una órbita que giraba, un interruptor maestro con degradado, inputs con una clase que ya no existía (\`tuc-field\`: se veían sin borde) e imports de \`modules/ventas\` (\`Volver\`, \`cargarFuentes\`), que la regla de módulos independientes prohíbe.
- **El hub** (\`AvanzadoTurnos.tsx\`): \`rv-pagina\` con \`Encabezado\` y el chip "N de 3 activas", \`Buscador\` y \`Segmentado\` en una tira, un bloque por objetivo (Llenar la agenda, Cobrar mejor) con \`rv-h2\`, y tarjetas \`rv-card rv-card--accion\`. Los grupos ya no tienen tono (\`datosAvanzado.ts\`): un solo acento.
- **El armazón de cada función** (\`ShellFuncion\` en \`avanzado/ui.tsx\`): \`Volver\` propio, \`Encabezado\`, el interruptor maestro en una tarjeta plana, los indicadores en \`rv-kpis\`, dos columnas con la vista previa pegajosa y un Guardar que avisa con el toast del panel (\`avisar\`, que \`PanelTurnos.tsx\` le pasa).
- **La vista previa** (\`VistaCliente\`): un celular plano (tarjeta con borde y radio 30, sin inclinación ni sombras) con una pantalla pintada con las variables del tema del sitio, que es lo que ve el cliente.
- **Las tres funciones** (Paquetes y bonos, Membresías y abonos, Precios por horario) reescritas con los controles de Configuración (\`SecCard\`, \`FilaSwitch\`, \`Segmentado\`) y del kit (\`rv-input\`, \`rv-select\`, \`rv-chip\`, \`Barra\`). El mapa de ocupación de Precios por horario (\`tua-mapa\`) usa una escala de un solo tono que no pasa del 55 % del acento y texto siempre en tinta de texto.

Qué funciones quedan sigue siendo la decisión del 26/10 ("Avanzado se queda con Membresías, Paquetes y Precios por horario"); esto es cómo se ven.`,
    antes: { 1280: 'avanzado-antes-1280.webp', 390: 'avanzado-antes-390.webp' },
    despues: { 1280: 'avanzado-despues-1280.webp', 390: 'avanzado-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/turnos/admin/avanzado/AvanzadoTurnos.tsx:31',
      'apps/web/src/modules/turnos/admin/avanzado/AvanzadoTurnos.tsx:73',
      'apps/web/src/modules/turnos/admin/avanzado/AvanzadoTurnos.tsx:84',
      'apps/web/src/modules/turnos/admin/avanzado/AvanzadoTurnos.tsx:89',
      'apps/web/src/modules/turnos/admin/avanzado/ui.tsx:26',
      'apps/web/src/modules/turnos/admin/avanzado/ui.tsx:68-73',
      'apps/web/src/modules/turnos/admin/avanzado/ui.tsx:80-81',
      'apps/web/src/modules/turnos/admin/avanzado/ui.tsx:165',
      'apps/web/src/modules/turnos/admin/avanzado/Paquetes.tsx:14',
      'apps/web/src/modules/turnos/admin/avanzado/Paquetes.tsx:139',
      'apps/web/src/modules/turnos/admin/avanzado/Membresias.tsx:10',
      'apps/web/src/modules/turnos/admin/avanzado/datosAvanzado.ts:20',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:525',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F27, slug: 'apariencia-con-su-hoja', tipo: 'diseño', quien: 'Mateo',
    titulo: 'Turnos: Apariencia volvía a verse rota y pasó al lenguaje del kit',
    foco: 'Su CSS se montaba en el ConfiguracionTurnos borrado en la sesión 1 y la pantalla salía sin estilos; ahora lo monta sola, usa rv-pagina con el ancho de editor (1760 px), las clases rv- en vez de tuo-/tuc-, y tarjetas de plantilla, vista previa, paletas y fotos planas, sin sombra ni zoom.',
    que: `Al borrar \`ConfiguracionTurnos.tsx\` en la sesión 1 se fue con él el \`<style>\` que montaba \`CSS_APARIENCIA\`, \`CSS_MINI\`, \`CSS_PLANTILLA\` y \`CSS_VISTA_PREVIA\`: Apariencia salía sin estilos (el iframe de la vista previa aparecía sobre el header, las tarjetas-radio sin forma, el riel sin riel). Ahora la pantalla monta su hoja sola.
- \`panel-page panel-page--editor\` (clase de Tienda) pasó a \`rv-pagina tuc-pagina--editor\`: 1760 px, como el editor de Tienda, la única pantalla ancha de Configuración (editor y vista previa lado a lado; el resto queda en 880).
- \`tuo-h2\`, \`tuo-btn\`, \`tuo-rotulo\`, \`tuo-num\`, \`tuc-pastilla\` y \`tuc-sr\` pasaron a \`rv-h2\`, \`rv-btn\`, \`rv-rotulo\`, \`rv-num\`, \`rv-chip rv-chip--borde\` y \`rv-sr\`; sin el punto que latía.
- Tarjetas de plantilla planas (\`MiniSitio.tsx\`): radio 12, borde fino, la elegida con un anillo de 1 px del acento, "En uso" en tinta del acento sobre fondo; sin sombra, sin elevarse ni escalar la miniatura al pasar. La vista previa sin sombras (\`VistaPrevia.tsx\`); paletas, fotos y tildes sin sombra ni zoom.

En las capturas, el antes es la Configuración vieja, que abría en Apariencia (con el \`tuo-\` del panel de antes); el después, Apariencia con el kit.`,
    antes: { 1280: 'panel-sidebar-antes-1280.webp', 390: 'panel-sidebar-antes-390.webp' },
    despues: { 1280: 'apariencia-despues-1280.webp', 390: 'apariencia-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/Apariencia.tsx:76',
      'apps/web/src/modules/turnos/admin/configuracion/Apariencia.tsx:188-191',
      'apps/web/src/modules/turnos/admin/configuracion/Apariencia.tsx:578-579',
      'apps/web/src/modules/turnos/admin/configuracion/MiniSitio.tsx:171',
      'apps/web/src/modules/turnos/admin/configuracion/MiniSitio.tsx:180',
      'apps/web/src/modules/turnos/admin/configuracion/MiniSitio.tsx:196',
      'apps/web/src/modules/turnos/admin/configuracion/VistaPrevia.tsx:190-192',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F27, slug: 'pagos-senas-por-cobrar', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Turnos: Pagos lista las señas por cobrar desde la agenda',
    foco: 'Arriba de la configuración de Pagos, "Señas por cobrar": los turnos de las próximas dos semanas que no pagaron la seña, con el total en el badge del menú; cada fila abre el turno y "Registrar" la cobra con el mismo registrarSena del detalle; si el negocio no pide seña, lo dice y lleva a Reglas.',
    que: `Es sustancia para el "hay que mejorar 1000 veces más" de Ale: Pagos era solo configuración. Ahora arranca con **Señas por cobrar** (\`configuracion/Pagos.tsx\`): los turnos de las próximas dos semanas que todavía no pagaron la seña, que salen de la agenda (\`senasPendientes\` en \`PanelTurnos.tsx\`), con el total en el chip y en el badge del ítem Pagos del menú. Cada fila abre el turno (la fecha es un \`tuc-link\`) y "Registrar" cobra la seña con el mismo \`registrarSena\` del detalle del turno. Es una tabla \`rv-tabla\`, que en celular pasa a tarjetas, con la celda "Cuándo" a la izquierda. Si el negocio no pide seña, la tarjeta lo dice y lleva a Reglas de reserva.

${comoQuedo('turnos', ['Pagos con seña del 20 %, peluquería · 1280', 'pagos-senas-1280.webp'], ['Pagos · 390', 'pagos-senas-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/Pagos.tsx:38',
      'apps/web/src/modules/turnos/admin/configuracion/Pagos.tsx:49',
      'apps/web/src/modules/turnos/admin/configuracion/Pagos.tsx:56',
      'apps/web/src/modules/turnos/admin/configuracion/Pagos.tsx:61',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:179',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:202',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:519',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F27, slug: 'recordatorios-hoy-y-ficha-con-historial', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Turnos: Recordatorios muestra la confirmación de hoy y la ficha del cliente tiene historial real',
    foco: 'La tarjeta "Hoy" de Recordatorios dice cuántos turnos del día confirmaron y cuántos faltan, con el primero sin confirmar y "Ver el turno"; la ficha del cliente lista los turnos atendidos o ausentes de los últimos dos meses, sacados de la agenda, en vez de una lista fija igual para todos.',
    que: `- **Recordatorios y mensajes** (\`configuracion/Mensajes.tsx\`): una tarjeta "Hoy" con los turnos del día, cuántos confirmaron y cuántos faltan, el primero sin confirmar con nombre y hora, y "Ver el turno", que lo abre (desde ahí se le manda el recordatorio: el bloque no manda nada por su cuenta). El chip dice si el recordatorio automático está prendido. Props nuevas \`turnosHoy\`, \`nombreDe\` y \`onAbrir\`, que \`PanelTurnos.tsx\` le pasa.
- **La ficha del cliente** (\`admin/Clientes.tsx\`): antes mostraba una lista fija (\`HISTORIAL\`, las mismas cuatro fechas para todos). Ahora \`historialDe\` (\`PanelTurnos.tsx\`) saca de la agenda los turnos atendidos o ausentes de esa persona en los últimos dos meses; la ficha los lista con fecha, servicio, hora, precio (si el rol ve números) y estado, cada uno abre su turno, y "Ver los N turnos" despliega el resto. Las ausencias del indicador salen de ahí. \`Clientes\` ya no recibe \`servicios\` (solo servía para inventar nombres).
- **Un error de React Compiler** en la redirección de los links viejos: \`useEffect\` → \`ir()\` → \`setClienteSel(null)\` era un \`setState\` sincrónico dentro de un efecto (el único error de eslint del módulo). Ahora \`navegar\` solo toca la URL, \`ir\` (lo que usa el menú) cierra la ficha y navega, y la redirección usa \`navegar\`.

**Diferencias con el plan:** la tarea del 1/12 ("clientes y horarios de trabajo") pide editar el horario semanal y los feriados sin salir del panel: Horarios ya era una sección de Configuración; lo nuevo es la ficha con historial.

${comoQuedo('turnos', ['Recordatorios con la tarjeta Hoy · 1280', 'mensajes-hoy-1280.webp'], ['Ficha de un cliente · 390', 'cliente-ficha-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:74',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:105-106',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:116',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:127',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:308',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:518',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:221-230',
      'apps/web/src/modules/turnos/admin/Clientes.tsx:5',
      'apps/web/src/modules/turnos/admin/Clientes.tsx:86-87',
      'apps/web/src/modules/turnos/admin/Clientes.tsx:212-213',
      'apps/web/src/modules/turnos/admin/Clientes.tsx:264',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F27, slug: 'contraste-aa-y-chat-neutro', tipo: 'diseño', quien: 'Mateo',
    titulo: 'Turnos: contraste AA en lo que es del módulo y la vista previa del chat con los colores del panel',
    foco: 'Texto en el acento con --chip-primary-fg (links, "Ver agenda", la columna de hoy y la etiqueta de "ahora" de la agenda), --color-subtle fuera del texto, --color-body sobre primary-bg, hoy tintado con anillo, estados Atendido y Cancelado legibles, el mapa de ocupación sin blanco sobre celdas claras; y la burbuja del chat sin los verdes de WhatsApp.',
    que: `Lo que el medidor de la QA marcaba por debajo de 4,5:1 y era del módulo (lo del kit se pidió aparte: "El kit toma lo que pidieron los módulos"):
- **Texto en el acento → \`--chip-primary-fg\`:** \`.tuc-link\`, \`.tua-funcion-ir\`, "En curso" y "Ver agenda" del Resumen, "Ver los N turnos" en Clientes y Ganancias, el plan elegido en Cuenta, la opción elegida en Apariencia, y en la agenda la columna de hoy, "+N más" y la etiqueta de "ahora" (tinta del acento sobre fondo con borde: el blanco sobre el acento daba 3,68:1).
- **\`--color-subtle\` dejó de usarse para texto** (2,56:1): escalas de horas, contadores de caracteres, días apagados y rótulos de la agenda pasaron a \`--color-muted\`.
- **Sobre \`--color-primary-bg\`** el gris \`--color-muted\` queda en 4,37:1: pasa a \`--color-body\` en la opción elegida de una tarjeta-radio, el ítem elegido de Avanzado, la opción marcada del buscador de Nuevo turno y la burbuja del chat.
- **Hoy en el mes** va tintado con anillo, no lleno; los estados Atendido y Cancelado del chip usan \`--color-body\` (4,3:1 con muted). El mapa de ocupación de Precios por horario no pone texto blanco sobre celdas claras.
- **La vista previa del chat** (\`BurbujaWA\` en Mensajes y \`MensajeWhatsApp\` en \`piezasPanel.tsx\`): la forma de un chat (burbuja, hora, tildes) pero con \`--color-surface\`, \`--color-primary-bg\` y \`--chip-primary-fg\`; antes llevaba los verdes de WhatsApp en claro y en oscuro. Misma decisión que Alquileres.
- **Dos arreglos en modales:** el \`Avatar\` del design system es un \`div\` y la cabecera del modal del kit estira su primer \`div\`, así que en la ficha de cliente salía una elipse (el ícono va envuelto en \`piezasPanel.tsx\`); y \`.tu-cli-prox-ico\` se estiraba por una regla \`> span { flex: 1 }\`.

En las capturas, la Agenda antes y después: la columna de hoy, los chips de estado y la tira de agendas tintada. Después de esto, nada del módulo queda debajo de AA en claro ni en oscuro.

**Diferencias con el plan:** la tarea del 13/11 pide la pasada de oscuro del panel y del storefront; el storefront la tuvo en la QA del 26/10 ("QA responsive de Turnos"). La del 30/11 pide además que los vacíos expliquen qué hacer: los de Avanzado lo hacen ("Todavía no prendiste ninguna función"); el resto no se revisó a propósito.

${comoQuedo('turnos', ['Vista previa del chat, neutra · 1280', 'chat-neutro-1280.webp'])}`,
    antes: { 1280: 'agenda-antes-1280.webp', 390: 'agenda-antes-390.webp' },
    despues: { 1280: 'agenda-despues-1280.webp', 390: 'agenda-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/ui.tsx:63',
      'apps/web/src/modules/turnos/admin/configuracion/ui.tsx:33',
      'apps/web/src/modules/turnos/admin/avanzado/ui.tsx:39',
      'apps/web/src/modules/turnos/admin/avanzado/ui.tsx:56-57',
      'apps/web/src/modules/turnos/admin/KPIs.tsx:165',
      'apps/web/src/modules/turnos/admin/Ganancias.tsx:384',
      'apps/web/src/modules/turnos/admin/configuracion/Cuenta.tsx:168',
      'apps/web/src/modules/turnos/admin/Agenda.tsx:46-47',
      'apps/web/src/modules/turnos/admin/Agenda.tsx:52-55',
      'apps/web/src/modules/turnos/admin/Agenda.tsx:95',
      'apps/web/src/modules/turnos/admin/configuracion/Horarios.tsx:54',
      'apps/web/src/modules/turnos/admin/Espacios.tsx:31',
      'apps/web/src/modules/turnos/admin/NuevoTurno.tsx:46-47',
      'apps/web/src/modules/turnos/datos/index.ts:263-266',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:53',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:244',
      'apps/web/src/modules/turnos/admin/piezasPanel.tsx:197',
      'apps/web/src/modules/turnos/admin/piezasPanel.tsx:501',
      'apps/web/src/modules/turnos/admin/Clientes.tsx:51-52',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F27, slug: 'qa-rediseno', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Turnos: QA del rediseño en 1280, 768, 390 y 390 oscuro',
    foco: '38 pantallas por corrida con Playwright: ninguna desborda, sin imágenes rotas, inputs de 16 px, sin errores de consola, el link viejo redirige y "ver el panel como" aparece; lo que quedó en falla es del kit o del armazón (anotado en pedidos-kit-turnos.md, parte tomada el 27/10) o la decisión abierta de los botones primarios.',
    que: `Antes: \`tsc --noEmit\` 0 errores en \`modules/turnos\` (quedan los 2 preexistentes de \`modules/orbi/piezas/Mensaje.tsx\`, de mayúsculas en Windows); eslint 0 errores en \`modules/turnos\` y \`pages/turnos-demo\` (14 avisos \`no-img-element\`, aceptados); el módulo no tiene tests.

**La recorrida** (\`pw/rediseno/turnos.cjs\` en el scratchpad de la sesión, un contexto por corrida): 38 pantallas en cada ancho: cada ítem y sub-sección del sidebar, la Agenda en día, semana y mes, Cabinas (rubro estética), Pagos con seña (peluquería), las tres funciones de Avanzado, los modales (ficha y alta de cliente, nuevo servicio, invitar, editar persona, liquidación, nuevo turno, detalle de turno, WhatsApp), la campanita, el buscador (solo 1280), el menú de cuentas, "ver el panel como", el link viejo y el cajón (solo 390).

**Resultado:** en los cuatro anchos ninguna pantalla desborda (ni la ventana ni \`main\`), no hay imágenes rotas, ningún input baja de 16 px, no hay errores de consola, el link viejo redirige y la franja de "ver el panel como" aparece. Los contadores (\`qa-1280.log\` 232 OK · 29 fallas, \`qa-768.log\` 226 · 28, \`qa-390.log\` 217 · 44, \`qa-oscuro.log\` 239 · 22) incluyen solo fallas del kit o del armazón, anotadas en \`pedidos-kit-turnos.md\` y no parchadas en el módulo:
- contraste: \`rv-btn--primario\` a 14 px (3,68:1, la decisión abierta "Azul primario"), la \`Sigla\` con las iniciales blancas sobre el color de cada persona (2,15–4,23:1) y, en el menú de cuentas, \`.rvp-avatar\` y \`.rvp-flota-grupo\`;
- toques a 390: las llaves \`rv-switch\` de 42×24 (el kit les suma 54×44 de área con un \`::before\` que el medidor no ve), "Cerrar notificaciones" (32 px) y la X del \`Toast\` del design system (24 px) que monta \`useAviso\`.

El kit tomó el avatar y los rótulos del menú de cuentas y el cierre de notificaciones de 44 px el mismo 27/10 (commit da07e; ver "El kit toma lo que pidieron los módulos"). Lo que se arregló en el módulo a partir de la medida: la tira de agendas de 44 px con la activa tintada, los siete días de Horarios a 390 (\`.tu-dias\`), el "Volver" de 44 px (\`.tu-volver\`), las opciones cortas del segmentado con 44 px de ancho y el botón "Conectar" a la altura del campo, y el link "Sugerido" de Paquetes. Los últimos arreglos de Agenda y de Pagos están en las corridas filtradas \`qa-{390,768,oscuro}-agenda.log\` y \`qa-390-pagos.log\`, con sus capturas regrabadas.

**Diferencias con el plan:** las tareas del 7, 8 y 9/12 piden "lista de fallas registrada en Auditoría" por ancho: está acá, en una sola entrada. La del 10/12 (correcciones) se cumple: lo que queda es del kit (tomado en parte) o una decisión abierta. La del 11/12 (una captura por pantalla en los tres anchos, enlazadas) no se vinculó: las 155 capturas están en el scratchpad, no en la web.

${comoQuedo('turnos', ['Horarios con los siete días · 390', 'qa-horarios-390.webp'], ['Agenda, vista semana · 390', 'qa-agenda-semana-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/turnos/admin/Agenda.tsx:37',
      'apps/web/src/modules/turnos/admin/Agenda.tsx:260',
      'apps/web/src/modules/turnos/admin/piezasPanel.tsx:36',
      'apps/web/src/modules/turnos/admin/piezasPanel.tsx:79-80',
      'apps/web/src/modules/turnos/admin/configuracion/ui.tsx:50',
      'apps/web/src/modules/turnos/admin/configuracion/ui.tsx:90-93',
      'apps/web/src/modules/turnos/admin/avanzado/Paquetes.tsx:91',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:123',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:175',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F27, slug: 'avanzado-un-acento-y-celular-plano', tipo: 'decisión', quien: 'Mateo',
    titulo: 'Turnos: Avanzado sin tonos por grupo, celular plano, Guardar con el toast y la escala del mapa al 55 %',
    foco: '"Llenar la agenda" y "Cobrar mejor" se distinguen por el bloque y su título, no por un color propio; el celular de la vista previa es una tarjeta plana con el tema del sitio adentro; "Guardar cambios" avisa con el toast del panel; la escala del mapa de ocupación se corta en el 55 % del acento. Lo decidió Mateo sin preguntar.',
    que: `1. **Avanzado sin tonos por grupo:** "Llenar la agenda" y "Cobrar mejor" se distinguen por el bloque y su título, no por un color (verde) propio.
2. **El celular de la vista previa es plano:** tarjeta con borde y radio, sin inclinación 3D, sin sombras ni órbita; adentro sigue el tema del sitio (es lo que ve el cliente).
3. **"Guardar cambios" en Avanzado** avisa con el toast del panel ("Es una demo: quedan solo en esta pantalla") en vez de un estado "Guardado" propio.
4. **La escala del mapa de ocupación** de Precios por horario se corta en el 55 % del acento.`,
    decision: 'Avanzado usa un solo acento (sin tono por grupo), el celular de la vista previa es plano, se guarda con el toast de todo el panel y el mapa de ocupación nunca pasa del 55 % del acento.',
    porque: 'El brief del rediseño pide un acento y nada decorativo: el verde de un grupo, el celular 3D con órbita y el "Guardado" propio eran tres formas de salirse del sistema. Una sola forma de confirmar en todo el panel es lo que hace Tienda. Y con la escala cortada en el 55 % el número de la celda más llena sigue en tinta de texto y legible; al 100 % del acento había que pasarlo a blanco y no llegaba a AA.',
    archivos: [
      'apps/web/src/modules/turnos/admin/avanzado/datosAvanzado.ts:20',
      'apps/web/src/modules/turnos/admin/avanzado/ui.tsx:68-73',
      'apps/web/src/modules/turnos/admin/avanzado/ui.tsx:80-81',
      'apps/web/src/modules/turnos/admin/avanzado/ui.tsx:165',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:525',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F27, slug: 'pagos-recordatorios-e-historial', tipo: 'decisión', quien: 'Mateo',
    titulo: 'Turnos: Pagos arranca por las señas por cobrar, Recordatorios no manda nada y el historial es el de la agenda',
    foco: 'Pagos abre con lo operativo (señas por cobrar, dos semanas) y después la configuración, y su badge cuenta señas; el bloque "Hoy" de Recordatorios lleva al turno en vez de mandar mensajes; el historial de la ficha sale de la agenda (dos meses) y no de una lista inventada.',
    que: `1. **Pagos arranca por lo operativo** (las señas por cobrar) y después la configuración; el badge del menú cuenta señas, no pagos.
2. **Señas por cobrar mira dos semanas:** lo que vence antes es lo que importa cobrar; el detalle del turno sigue mostrando la seña de cualquier fecha.
3. **El bloque "Hoy" de Recordatorios no manda nada:** lleva al turno, donde ya está "Mandar recordatorio".
4. **El historial de la ficha es el de la agenda** (dos meses): no hay más lista inventada; en un negocio recién creado la ficha dice que el historial arranca con el primer turno.`,
    decision: 'En Pagos primero lo que hay que cobrar y después cómo se cobra; el badge cuenta señas pendientes de dos semanas; una sola forma de escribirle a alguien (desde el turno); y la ficha muestra turnos reales de la agenda.',
    porque: 'Ale pidió "mejorar 1000 veces más": una pantalla de Pagos que solo configura no le sirve al dueño a las 10 de la mañana; lo que le sirve es saber a quién cobrarle hoy. Dos semanas es el horizonte en el que una seña todavía se puede reclamar antes del turno. Dos botones para mandar el mismo mensaje son dos lugares donde se desalinean. Y una lista fija de cuatro fechas iguales para todos los clientes era un dato falso en la demo: con la agenda real, la ficha dice la verdad aunque sea "todavía no vino".',
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/Pagos.tsx:61',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:179',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:202',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:116',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:127',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:308',
      'apps/web/src/modules/turnos/admin/Clientes.tsx:86-87',
    ],
  }),

  entrada({
    modulo: 'turnos', fecha: F27, slug: 'chat-neutro-tinta-del-acento-y-editor-ancho', tipo: 'decisión', quien: 'Mateo',
    titulo: 'Turnos: chat neutro como Alquileres, texto en el acento con chip-primary-fg y Apariencia con ancho de editor',
    foco: 'La vista previa del chat usa los colores del panel y no los de WhatsApp (misma decisión que Alquileres); todo texto en el acento va en --chip-primary-fg y el acento puro queda para fondos, bordes y botones primarios; Apariencia conserva los 1760 px del editor de Tienda y el resto de Configuración queda en 880.',
    que: `1. **La vista previa del chat es neutra:** la forma de un WhatsApp (burbuja, hora, tildes) con \`--color-surface\`, \`--color-primary-bg\` y \`--chip-primary-fg\`; los verdes se fueron. Igual que Alquileres; Gimnasio eligió el verde (decisión abierta "Pedidos del kit que quedaron sin tomar").
2. **Texto en el acento = \`--chip-primary-fg\`** en todo el módulo (links, "Configurar", chips de estado de la agenda): el acento puro (\`--color-primary\`, 3,68:1 sobre blanco) queda para fondos, bordes y botones primarios.
3. **Apariencia conserva el ancho de editor (1760 px):** es la única pantalla de Configuración con editor y vista previa lado a lado; el resto queda en 880.`,
    decision: 'Chat neutro con un solo acento, tinta oscura del acento para todo texto chico en el acento, y el ancho de editor solo donde hay editor.',
    porque: 'El brief pide un acento y sin adornos: el verde de WhatsApp en medio del panel era un segundo acento, y ya lo había resuelto así Alquileres. El acento puro no llega a AA como texto a 13 o 14 px (3,68:1) y `--chip-primary-fg` sí (es el mismo criterio que el kit adoptó para el armazón el 27/10). Y 1760 px en una pantalla de solo formulario deja líneas de 150 caracteres: el ancho de editor se justifica solo con la vista previa al lado, como en Tienda.',
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:53',
      'apps/web/src/modules/turnos/admin/piezasPanel.tsx:501',
      'apps/web/src/modules/turnos/admin/configuracion/ui.tsx:63',
      'apps/web/src/modules/turnos/admin/Agenda.tsx:46-47',
      'apps/web/src/modules/turnos/admin/configuracion/Apariencia.tsx:188-189',
      'apps/web/src/modules/turnos/admin/configuracion/Apariencia.tsx:579',
      'apps/web/src/modules/alquileres/admin/configuracion/comun.tsx:58',
    ],
  }),

  // ─── 03/11/2026 · el backend compartido de reservas ─────────────────────────
  entrada({
    modulo: 'gimnasio', fecha: F3, slug: 'un-motor-para-los-tres', tipo: 'decisión', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: un solo backend de reservas para Turnos, Alquileres y Gimnasio',
    foco: 'Se deja de pensar un backend por módulo (el de Turnos, appointments, se había borrado el 26/10): los tres comparten un motor de reservas en apps/api/src/reservas, y cada módulo sigue siendo dueño de su panel y su sitio.',
    que: `Hasta el 26/10 la idea era que cada módulo tuviera su backend cuando lo necesitara, y Turnos había tenido uno propio (\`appointments\`, cinco ramas que se borraron sin llegar a \`main\`). El 03/11 Ale pidió otra cosa: *"eliminar lo del backend de turnos, dejar uno profesional de lo que es los 3 y que compartan, cubriendo toda la integridad de turnos: si dos tocan el botón al mismo tiempo, si se cancela, si no completa"*.

Lo que cambia:
- **Un módulo de la API, \`reservas\`,** con un modelo único: qué se reserva (un recurso con cupo), cuándo (un rango), en qué estado está y las reglas del negocio. Turnos reserva profesionales y cabinas con servicios; Alquileres canchas, salones y alojamientos; Gimnasio clases con cupo. El tipo del recurso dice de qué módulo es.
- **Cada módulo sigue siendo independiente en la web:** ningún módulo importa de otro; los tres usan el mismo cliente tipado (\`apps/web/src/lib/reservasApi\`) con su \`modulo\`. El sitio y el panel de cada uno los sigue haciendo su responsable.
- **Lo que no se comparte** sigue en cada módulo: planes, pases y socios de Gimnasio, paquetes y temporadas de Alquileres, membresías y fidelidad de Turnos.

Lo que no cambia: la sección Módulos del superadmin sigue siendo solo visual, y los módulos siguen siendo demos hasta que cada uno se conecte (tareas nuevas en el plan de cada módulo).`,
    decision: 'Un solo backend de reservas para los tres módulos, en apps/api/src/reservas, con un contrato escrito (su README) y un cliente tipado en la web. Ningún módulo tiene backend propio.',
    porque: 'Las cuentas que no pueden dar tres resultados distintos (si dos personas toman el mismo lugar, qué pasa al cancelar, cuánto dura un lugar retenido) tienen que vivir en un solo lugar y probarse una sola vez contra Postgres. Con tres backends cada módulo iba a resolver la concurrencia a su manera y el primero en fallar iba a ser el que menos tests tuviera. Y el equipo es de tres personas: un motor compartido es lo único que se puede mantener.',
    archivos: [
      'apps/api/src/reservas/README.md:1',
      'apps/api/prisma/schema.prisma:3770',
      'apps/web/src/lib/reservasApi/cliente.ts:69',
      'apps/web/src/lib/reservas/README.md:53',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F3, slug: 'backend-compartido-de-reservas', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el backend compartido de reservas, con su integridad probada contra Postgres',
    foco: 'Módulo apps/api/src/reservas: modelo, migración, motor con candado por recurso, retenciones que vencen solas, cancelación con lista de espera, reprogramación, rutas del panel y del sitio, cliente tipado en la web y tests (26 de dominio, 25 unitarios, 15 e2e).',
    que: `## El modelo

Siete tablas \`reservas_*\` (bloque "Reservas" de \`schema.prisma\`, migración \`20261103120000_reservas\`):
- \`reservas_config\`: las reglas de un negocio para un módulo (existe = usa ese módulo): confirmación automática o manual, minutos de retención, anticipación mínima y máxima, hasta cuántas horas antes se cancela o reprograma, seña, tope de reservas activas por persona, lista de espera, margen y el horario semanal por defecto.
- \`reservas_recursos\`: lo que se reserva, con \`tipo\` (PROFESIONAL y ESPACIO de Turnos; CANCHA, SALON y ALOJAMIENTO de Alquileres; CLASE de Gimnasio), \`cupo\` (1 = exclusivo), duración y paso de la franja, franjas seguidas, precio, horario propio y \`datos\` por módulo (check-in/check-out, extras, profesor…).
- \`reservas_servicios\`: lo que se elige antes en Turnos, con duración y precio.
- \`reservas\`: un recurso, un rango \`[inicio, fin)\`, lugares, estado, la foto del cliente y del servicio, precio, seña, pagado, el código visible, el token del enlace personal, la clave de idempotencia y la \`version\`.
- \`reservas_historial\` (cada cambio de estado, solo se agrega), \`reservas_espera\` (lista de espera por sesión) y \`reservas_bloqueos\` (feriados, mantenimiento).

Estados: RETENIDA → CONFIRMADA (o PENDIENTE si el negocio confirma a mano) → COMPLETADA o AUSENTE; cualquiera de los que ocupan lugar → CANCELADA; una retenida que nadie confirma → VENCIDA. La tabla de transiciones vive en \`dominio/estados.ts\`.

## La integridad, caso por caso

| Si… | Lo cubre |
|---|---|
| Dos tocan el botón a la vez | Crear y reprogramar toman primero el candado de la fila del recurso (\`SELECT … FOR UPDATE\`) y cuentan adentro de la transacción: el segundo recibe 409 "Ese horario se acaba de ocupar". Debajo, la base tiene la restricción de exclusión \`reservas_sin_solapamiento\` (btree_gist sobre \`recurso_id\` y \`[inicio, fin)\`) para los recursos exclusivos: aunque algún camino se saltee el service, el INSERT falla. |
| Doble clic o reintento | La clave de idempotencia (un uuid por intento): repetir devuelve la misma reserva. |
| No completa | Nace RETENIDA con \`retenidaHasta\`; vencida, deja de ocupar lugar en el acto (la disponibilidad la filtra y el motor la vence por recurso antes de contar). El cron de cada 5 minutos la marca VENCIDA. |
| Se cancela | Compare-and-set sobre el estado y la \`version\`: la segunda de dos acciones simultáneas recibe 409 con el estado real. Desde el sitio vale la política; el negocio cancela siempre. La seña queda DEVUELTA, PERDIDA o SIN_SENA. Con lista de espera, el primero toma el lugar en la misma transacción. |
| Fuera de horario, en un bloqueo, demasiado pronto o lejos, sesión inexistente | 400 con el motivo en castellano. |
| Precio y seña | Siempre en el servidor; lo que mande el cliente se ignora. |
| Otro negocio | Todo filtra por el \`businessId\` del token (lo vigila \`aislamiento-consultas.unit-spec.ts\`); el sitio solo encuentra una reserva por el token de su enlace. |

## Rutas

Sitio (\`/api/v1/storefront/:slug/reservas\`, sin login): \`config\`, \`recursos\`, \`servicios\`, \`disponibilidad\` (día, rango y noches), \`retener\` → \`mi/:token/confirmar\` (o \`reservar\` en un paso), \`mi/:token\` con su política, \`cancelar\`, \`reprogramar\`, y la lista de espera (\`espera\`). Panel (\`/api/v1/reservas\`): config, recursos, servicios, bloqueos, disponibilidad, agenda, detalle con historial, resumen, crear, confirmar, completar, ausente, cancelar, reprogramar, pago, nota, lista de espera. Tres permisos nuevos: \`reservas.view\`, \`reservas.manage\` (owner, admin y empleado) y \`reservas.config\` (owner y admin), repartidos a los negocios existentes por la migración.

## Tests

- \`src/reservas/dominio/*.spec.ts\` (26): tiempo de Argentina, horario semanal, máquina de estados, precio y franjas.
- \`test/unit/reservas.service.unit-spec.ts\` (25): lo que el motor decide antes del candado y cómo reacciona cuando el compare-and-set no encuentra la fila.
- \`test/reservas.e2e-spec.ts\` (15, contra la base de dev): seis pedidos simultáneos entran uno; una clase de cupo 3 con ocho personas a la vez entra tres; la retenida vencida libera; al cancelar el primero de la lista de espera toma el lugar; la restricción de la base rechaza dos reservas pisadas aunque se saltee el service; política de cancelación; permisos del empleado.

## Lo que queda

El cobro online de la seña (Mercado Pago), la devolución automática, WhatsApp, los recordatorios del día anterior y la campanita del panel no están: solo email. Y conectar cada módulo es tarea de su responsable (ver el plan): hoy los tres siguen siendo demos con datos en el navegador. El cliente tipado para hacerlo está en \`apps/web/src/lib/reservasApi\` (\`panel\` y \`sitio(slug)\`).`,
    archivos: [
      'apps/api/src/reservas/README.md:62',
      'apps/api/prisma/schema.prisma:3852',
      'apps/api/prisma/schema.prisma:3963',
      'apps/api/prisma/migrations/20261103120000_reservas/migration.sql:286-302',
      'apps/api/prisma/migrations/20261103120000_reservas/migration.sql:320',
      'apps/api/src/reservas/reservas.service.ts:178',
      'apps/api/src/reservas/reservas.service.ts:258',
      'apps/api/src/reservas/reservas.service.ts:298',
      'apps/api/src/reservas/reservas.service.ts:352',
      'apps/api/src/reservas/reservas.service.ts:437',
      'apps/api/src/reservas/reservas.service.ts:631-650',
      'apps/api/src/reservas/reservas.service.ts:671',
      'apps/api/src/reservas/disponibilidad.service.ts:99',
      'apps/api/src/reservas/disponibilidad.service.ts:122',
      'apps/api/src/reservas/reservas-catalogo.service.ts:67',
      'apps/api/src/reservas/reservas-catalogo.service.ts:259',
      'apps/api/src/reservas/reservas-panel.controller.ts:22',
      'apps/api/src/reservas/reservas-publico.controller.ts:29',
      'apps/api/src/reservas/reservas-avisos.service.ts:18',
      'apps/api/src/reservas/reservas-mantenimiento.service.ts:20',
      'apps/api/src/internal-cron/internal-cron.controller.ts:219',
      'apps/api/src/reservas/dominio/estados.ts:13',
      'apps/api/src/reservas/dominio/disponibilidad.ts:41',
      'apps/api/src/common/permisos/catalogo.ts:44',
      'apps/api/src/onboarding/onboarding.service.ts:135',
      'apps/api/test/reservas.e2e-spec.ts:109',
      'apps/api/test/reservas.e2e-spec.ts:232',
      'apps/api/test/unit/reservas.service.unit-spec.ts:193',
      'apps/web/src/lib/reservasApi/cliente.ts:69',
      'apps/web/src/lib/reservasApi/cliente.ts:112',
      'apps/web/src/lib/reservasApi/tipos.ts:94',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F3, slug: 'merge-con-main', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: la rama de los módulos al día con main (139 commits) y el typecheck de la web en Windows',
    foco: 'feat/turnos-visual estaba 139 commits atrás de origin/main (staging, Marketing, WhatsApp con Orbi, Difusión); se mergeó con dos conflictos en el superadmin y se arregló un nombre de archivo que rompía el typecheck en Windows y macOS.',
    que: `- **Merge de \`origin/main\`** (commit 56c40): solo dos archivos en conflicto, los dos del superadmin, porque \`main\` sumó Marketing e Instagram al menú y la rama había sumado Módulos: quedaron las tres secciones. \`pages/superadmin/index.tsx\` conserva el título de la pestaña de la rama y el retorno a "Conectar Claude" de \`main\`.
- **\`pnpm typecheck\` de la web fallaba en Windows** (y falla en macOS): \`modules/orbi/markdown/\` tenía \`Markdown.tsx\` y \`markdown.ts\`, que solo difieren en mayúsculas; en un disco que no distingue mayúsculas TypeScript resolvía uno por el otro. El parser pasó a llamarse \`parser.ts\` (commit 4877d). CI corre en Linux y nunca lo vio.
- **Tests unitarios de la API en esta máquina:** siete suites de WhatsApp, Instagram y el adaptador de Workers AI fallan con \`jest.spyOn(global, 'fetch')\` en Node 26 ("Property fetch does not exist"); pasan en CI (Node 22). No se tocaron: son de \`main\`, no de la rama.
- Las dependencias se reinstalaron en \`apps/api\` y \`apps/web\` (los lockfiles cambiaron con \`main\`).`,
    archivos: [
      'apps/web/src/pages/superadmin/index.tsx:15',
      'apps/web/src/modules/superadmin/SuperAdminDashboard.tsx:138',
      'apps/web/src/modules/orbi/markdown/parser.ts:62',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F3, slug: 'kit-kpi-guardar-modal', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el kit toma el Kpi con variación, la barra de guardar con borrador y la cabecera del Modal; toques de 44 px en Alquileres',
    foco: 'Puntos 1, 2 y 6 de "pedidos del kit sin tomar": un solo Kpi (con ícono, tono y variación), un solo useBorrador + BarraGuardar y un solo Modal para los tres módulos; se borraron las copias de Alquileres, Gimnasio y Turnos (48 archivos, −581 líneas). Las flechas de la semana y los horarios de Nueva reserva de Alquileres miden 44 px a 390.',
    que: `Lo que los tres módulos tenían repetido pasó al kit (\`design-system/reservas/piezas.tsx\` y \`estilo.tsx\`) y las copias se borraron:

1. **\`Kpi\`** con la anatomía de la KpiCard de Tienda: rótulo en mayúsculas, ícono en un chip con \`tono\`, valor en mono y al pie la variación (\`delta: { valor, unidades?, sufijo?, invertir?, vs? }\`). \`valor: null\` dice "sin datos previos" en vez de inventar un número; más de 999 % se escribe ">999%"; el chip neutro va en tinta de cuerpo (AA sobre surface-alt) y la flecha es \`aria-hidden\` con su texto para lectores. Reemplaza a \`Kpi\` de Alquileres, \`KpiGym\` de Gimnasio e \`Indicador\` de Turnos (en Turnos, nueve indicadores de Ganancias y los del Resumen).
2. **\`useBorrador\` + \`BarraGuardar\`** (la versión de Gimnasio): el borrador sigue lo que llega del negocio, o queda en memoria si la pantalla no persiste nada; la barra aparece solo con cambios, pegada abajo, y con \`motivo\` ("Marcá al menos un día.") apaga Guardar y explica por qué. Alquileres (12 pantallas de Configuración) y Turnos (7) migraron; Turnos dejó su barra compacta propia.
3. **La cabecera del \`Modal\`** ya no estira el primer hijo: estira solo \`.rv-modal-cab-txt\`, así un ícono o un avatar delante del título queda redondo. Turnos borró su Modal propio (con el \`span\` envoltorio que esquivaba el problema) y sus diez pantallas usan el del kit, que sumó \`onEnviar\` (Enter envía), \`encima\` (un modal sobre otro), \`foco\` y el cierre con mousedown en el velo; Escape y Tab los atiende solo el modal de más arriba.
4. **Alquileres a 390 px:** las flechas de la semana en Reservas pasan de 32 a 44 px (\`.alg-tira > .rv-btn { flex-shrink: 0 }\`) y el radio de cada horario de Nueva reserva cubre los 44 px de la franja (\`.rv-card--radio\` con \`inset: -1px\`; vale también para el sitio).

Cómo quedó, además de las capturas de abajo: la cabecera del Modal con el avatar del cliente en Turnos y las flechas de Alquileres a 390.

![Modal con avatar · 1280](/auditoria/modulos/gimnasio/kit-modal-despues-1280.webp)
![Flechas de la semana · 390](/auditoria/modulos/gimnasio/kit-flechas-despues-390.webp)

Verificado con capturas antes/después de 16 pantallas a 1280 y 390 (y el oscuro de los chips) y un recorrido por teclado: dos modales apilados se cierran de a uno con Escape, Tab queda adentro, el foco vuelve a la fila, Enter envía, Horarios de Alquileres sin días deja Guardar apagado. Sin imports entre módulos (eslint), typecheck y vitest en verde. Lo que cambia a la vista: Alquileres ya no dice "Todo guardado." sin cambios y su variación se escribe "62,1%" (es-AR), como los otros dos; los KPIs de Turnos entran con la animación del kit; los tres números de la ficha del alumno de Gimnasio son Kpi del kit.

Quedan abiertos del mismo pedido los puntos 3, 4, 5, 7 y 8 (globals.css de Tienda, la vista previa del chat y el celular de vista previa): siguen en la decisión.`,
    antes: { 1280: 'kit-ingresos-antes-1280.webp', 390: 'kit-ingresos-antes-390.webp' },
    despues: { 1280: 'kit-ingresos-despues-1280.webp', 390: 'kit-ingresos-despues-390.webp' },
    archivos: [
      'apps/web/src/design-system/reservas/piezas.tsx:185',
      'apps/web/src/design-system/reservas/piezas.tsx:264',
      'apps/web/src/design-system/reservas/piezas.tsx:283',
      'apps/web/src/design-system/reservas/piezas.tsx:313',
      'apps/web/src/design-system/reservas/estilo.tsx:68',
      'apps/web/src/design-system/reservas/estilo.tsx:193',
      'apps/web/src/design-system/reservas/estilo.tsx:278',
      'apps/web/src/design-system/reservas/estilo.tsx:316',
      'apps/web/src/modules/alquileres/admin/piezas.tsx:1',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:42',
      'apps/web/src/modules/gimnasio/admin/piezas.tsx:1',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:1',
      'apps/web/src/modules/turnos/admin/piezasPanel.tsx:1',
      'apps/web/src/modules/turnos/admin/configuracion/ui.tsx:1',
      'apps/web/src/modules/turnos/admin/KPIs.tsx:1',
      'apps/web/src/modules/turnos/admin/Ganancias.tsx:1',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F3, slug: 'fondo-claro-planeta', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el fondo claro de los paneles es el planeta de la landing, fijo abajo, con cielo claro y meteoritos',
    foco: 'La opción que eligió Ale el 27/10 ("Planeta como la landing"): en claro, el planeta de orbita.site en versión clara queda fijo abajo de la pantalla con su línea de luz, los anillos y el satélite del logo; arriba un cielo celeste muy suave con estrellas blancas y cometas azules; el contenido pasa por encima. Sin la banda debajo del encabezado. Oscuro, igual que antes.',
    que: `Lo que Ale eligió entre las opciones del 27/10 (la banda del horizonte "me gusta, pero la idea es que no quede blanco lo demás"), hecho con la misma escena de la landing (\`design-system/EscenaEspacial\`):

1. **La escena en una capa del panel.** \`EscenaEspacial\` suma tres props que la landing, el alta y el login no usan (sus defaults reproducen exactamente lo de antes): \`paleta\` (una paleta nueva \`panelClaro\`: solo azules de marca, estrellas blancas, el planeta del color de la superficie, línea y anillos más tenues), \`contenedor\` (la escena mide su propio contenedor con un ResizeObserver en vez de la ventana, porque en los paneles scrollea \`<main>\`) y \`satelite\` (una capa SVG propia donde el satélite del logo recorre el anillo interior con \`animateMotion\` y se funde en las puntas; con \`prefers-reduced-motion\` no se dibuja). Los cometas pasan a "marcados": cola con brillo ancho más una línea fina, cabeza con halo.
2. **El armazón.** \`LayoutPanel\` deja de usar \`HorizonteOrbita\` y toda la medición del encabezado (\`.rvp-con-banda\`, tope/evitar/piso, los observers). El cielo vive en una zona nueva (\`.rvp-zona\`, la caja de \`<main>\`, debajo del header) con la escena en los dos temas: oscuro como estaba (estrellas y cometas de Tienda); claro con el planeta sobre un gradiente celeste que termina en la superficie. El planeta queda quieto porque la ventana no scrollea: el ápice del horizonte va al 72 % de la caja (86 % en celular), como en la landing.
3. **Tintas sobre el fondo.** En claro, adentro de \`.rvp-main\`: \`--color-muted\` a #5B6B80, \`--rv-tinta-fondo\` igual al texto y un token nuevo \`--rv-tinta-link\` para links y botones fantasma sueltos. Cinco textos sueltos de los módulos que no llegaban a AA sobre la línea del horizonte pasaron a esas tintas (Espacios, Apariencia y el "Ver agenda" del Resumen de Turnos; "Ves N de M" de Alumnos de Gimnasio).
4. **Lo que se verificó.** Capturas de los tres paneles a 1280 y 390, claro y oscuro, con y sin scroll; un script de contraste píxel a píxel (modo claro, tres posiciones de scroll, más el peor caso teórico contra el píxel más oscuro del cielo) sobre 60 pantallas × 2 anchos: 0 textos por debajo de AA; el peor par es el gris del cuerpo sobre la línea del horizonte, 5,0:1. Con \`prefers-reduced-motion\`: sin cometas ni satélite. Consola sin errores. \`HorizonteOrbita.tsx\` sigue en el repo para el comparador \`/fondos-demo\`.

Cómo quedó al scrollear y en Gimnasio a 390:

![Con scroll · 1280](/auditoria/modulos/gimnasio/fondo-scroll-despues-1280.webp)
![Gimnasio · 390](/auditoria/modulos/gimnasio/fondo-gimnasio-despues-390.webp)

Lo que queda para que decida Ale está en la decisión "Fondo claro: ajustes": cometas que cruzan detrás del texto, la altura del horizonte, qué tan presentes van las estrellas, las bandas del resplandor y la franja de 40 px de la demo de Turnos.`,
    antes: { 1280: 'fondo-antes-1280.webp', 390: 'fondo-antes-390.webp' },
    despues: { 1280: 'fondo-despues-1280.webp', 390: 'fondo-despues-390.webp' },
    archivos: [
      'apps/web/src/design-system/EscenaEspacial.tsx:84',
      'apps/web/src/design-system/EscenaEspacial.tsx:234',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:63',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:72-75',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:529',
      'apps/web/src/modules/turnos/admin/KPIs.tsx:189',
      'apps/web/src/modules/turnos/admin/Espacios.tsx:37',
      'apps/web/src/modules/turnos/admin/configuracion/Apariencia.tsx:532',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:49',
      'apps/web/src/pages/fondos-demo.tsx:15',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F3, slug: 'fundido-de-tema', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el cambio de tema se funde en vez de cortar: la noche baja desde arriba y el día sube desde el horizonte',
    foco: 'Pedido de Ale del 03/11 ("sumaría una transición de lo que es modo claro a oscuro para hacerlo más limpio y bonito"). Al tocar la luna o el sol, el navegador fotografía la pantalla y la nueva se revela encima con una máscara degradada tan alta como la pantalla: cuando anochece, la noche baja desde el encabezado; cuando amanece, la luz sube desde el horizonte, donde está el planeta. 640 ms, sin borde visible; el botón responde en el acto.',
    que: `Antes, al tocar la luna el cuadro siguiente ya era el oscuro: un corte. Ahora es un fundido con dirección. Las capturas de "después" son el mismo instante, 320 ms después del toque, con la noche a mitad de camino.

1. **Cómo se hace.** \`conFundidoDeTema\` (\`hooks/useDarkMode\`) envuelve el cambio en una View Transition: el navegador fotografía la pantalla como está, React aplica el tema nuevo adentro de \`flushSync\` y la foto vieja queda quieta abajo mientras la pantalla nueva se revela encima. Mientras dura, \`<html>\` lleva \`data-tema-fundido="anochece"\` o \`"amanece"\` y las reglas viven en \`globals.css\` ("Cambio de tema con fundido"). Donde no existe la API (Safari anterior al 18, Firefox anterior al 144) el cambio es instantáneo, como antes. El armazón de los tres paneles la usa desde el botón del tema; el panel de Tienda sigue con el corte (es una decisión, ver abajo).
2. **La máscara.** Un degradado de tres pantallas de alto (un tercio opaco, uno degradado, uno transparente) que se desplaza con \`mask-position\`: nunca hay un borde, se ve como una penumbra que baja o una claridad que sube. 640 ms con la curva estándar del panel (cubic-bezier 0.4, 0, 0.2, 1), arrancando y terminando suave. Con \`prefers-reduced-motion\`, un fundido parejo de 220 ms sin dirección.
3. **El botón.** Va en su propia capa de la transición (\`view-transition-name: rvp-tema\`): el sol y la luna se cruzan ahí mismo en 250 ms y el ícono nuevo entra girando, así el toque responde en el acto aunque el resto tarde más.
4. **Lo que se verificó.** Cuadros congelados de la transición a 0, 160, 320, 480 y 640 ms (pausando las animaciones de los pseudo-elementos \`::view-transition\` y fijando su tiempo) a 1280 y 390, en los dos sentidos; el atributo se limpia al terminar; consola sin errores nuevos (el 401 de la demo ya estaba). Cinco tests del helper: sin API cambia al instante; con API marca la dirección, cambia adentro y limpia; dos toques seguidos no se pisan; una transición salteada también limpia. Gotcha: el compilador de CSS colapsa un \`animation\` sin nombre a \`animation: none\` y pierde la duración, por eso van los longhands.

Cuatro tiempos del anochecer, el amanecer a la mitad y el celular:

![Anochece · cuatro tiempos · 1280](/auditoria/modulos/gimnasio/tema-cuadros-despues-1280.webp)
![Amanece a los 320 ms · 1280](/auditoria/modulos/gimnasio/tema-amanece-despues-1280.webp)
![Anochece · cuatro tiempos · 390](/auditoria/modulos/gimnasio/tema-cuadros-despues-390.webp)

Lo que queda a gusto de Ale (punto 6 de la decisión "Fondo claro: ajustes"): la dirección y la duración, y si el panel de Tienda también lo toma.`,
    antes: { 1280: 'tema-antes-1280.webp', 390: 'tema-antes-390.webp' },
    despues: { 1280: 'tema-despues-1280.webp', 390: 'tema-despues-390.webp' },
    archivos: [
      'apps/web/src/hooks/useDarkMode.ts:71',
      'apps/web/src/styles/globals.css:287',
      'apps/web/src/styles/globals.css:320',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:146',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:510',
      'apps/web/src/hooks/__tests__/useDarkMode.test.ts:1',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F3, slug: 'siluetas-de-carga', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: cada sección de los tres paneles muestra su silueta mientras llegan los datos (skeleton)',
    foco: 'Pedido de Ale del 03/11 ("falta cargar el skeleton para todo"). Un kit compartido de siluetas con ocho formas (tablero, agenda, calendario, lista, tabla, tarjetas con foto, tarjetas con ícono y formulario) y cada panel dice cuál va en cada sección: mientras cargan los datos se ve la forma de la pantalla que viene, no un rectángulo gris ni una pantalla en blanco.',
    que: `Antes, al entrar a un panel el contenido aparecía de golpe (las demos tienen los datos en memoria) y Gimnasio mostraba un encabezado "Cargando" pelado hasta leer lo guardado. Con el backend compartido ya en la API, cada sección va a esperar su pedido: ahora esa espera tiene forma. Las capturas de "antes" son el Resumen de Turnos tal como aparecía (de golpe, sin estado de carga); las de "después", su silueta.

1. **El kit.** \`design-system/reservas/skeleton.tsx\`: \`SkeletonVista({ forma })\` con ocho formas que calzan con las pantallas del kit rv- (la fila de indicadores, la tira de días y la grilla por horas, el mes con su lista al lado, el buscador y la tabla, las tarjetas, las tarjetas de configuración con sus campos). Usa la misma clase \`.skel\` de Tienda (barrido de luz, modo oscuro y corte por prefers-reduced-motion resueltos en globals.css) y las clases rv- para que el ancho, el aire y los bordes sean los de la pantalla real: al llegar el contenido nada salta. Se anuncia como "Cargando" al lector de pantalla y las piezas quedan fuera del árbol de accesibilidad.
2. **El armazón.** \`LayoutPanel\` recibe \`cargando\`: marca el \`<main>\` con aria-busy y, al terminar, remonta la vista con el mismo fundido que al cambiar de sección.
3. **Los paneles.** Cada Panel tiene un mapa \`FORMAS\` de sección a forma (Turnos 12 secciones, Gimnasio 12, Alquileres 18) y mientras \`cargando\` renderiza la silueta en lugar de la sección; las secciones reales no se montan hasta tener los datos. En las demos la espera es fingida (\`useCargaSimulada\`, 700 ms en la primera carga, lo que tarda Cloud Run en responder) y \`?cargando=1\` deja la silueta fija para revisarla. Gimnasio también la muestra hasta leer lo guardado del navegador.
4. **Lo que se verificó.** Capturas con \`?cargando=1\` de las secciones principales de los tres paneles a 1280 y 390, en claro y en oscuro, y sin \`?cargando=1\` a los 1500 ms (el contenido real, sin aria-busy). Dos tropiezos que quedaron arreglados: la tira de días desbordaba a 390 (ahora recorta como la real) y en claro la silueta suelta sobre el cielo del panel casi no se veía (la base va un punto más oscura y el barrido en blanco). Turnos y Gimnasio los conectó un agente con el kit ya escrito; Alquileres, en la misma sesión.

Cuatro formas a 1280 y a 390, y el panel en oscuro:

![Cuatro formas · 1280](/auditoria/modulos/gimnasio/skeleton-formas-despues-1280.webp)
![Cuatro formas · 390](/auditoria/modulos/gimnasio/skeleton-formas-despues-390.webp)
![En oscuro · 1280](/auditoria/modulos/gimnasio/skeleton-oscuro-despues-1280.webp)

Quedan a criterio de cada responsable: una forma con cuatro indicadores para Alumnos y Resumen (la de lista dibuja tres), y que en Gimnasio cambiar de rubro desde la tira de la demo vuelva a mostrar la silueta, como en Turnos.`,
    antes: { 1280: 'skeleton-antes-1280.webp', 390: 'skeleton-antes-390.webp' },
    despues: { 1280: 'skeleton-despues-1280.webp', 390: 'skeleton-despues-390.webp' },
    archivos: [
      'apps/web/src/design-system/reservas/skeleton.tsx:24',
      'apps/web/src/design-system/reservas/skeleton.tsx:34',
      'apps/web/src/design-system/reservas/skeleton.tsx:354',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:258',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:543',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:87',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:48',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:59',
    ],
  }),

  entrada({
    modulo: 'alquileres', fecha: F3, slug: 'salones-por-mes-y-que-hay-libre', tipo: 'diseño', quien: 'Ale',
    titulo: 'Alquileres: varios salones por negocio, alojamiento por mes, la sección Qué hay libre y 19 rubros con sus palabras',
    foco: 'Pedido de Ale del 03/11 ("lo de alquileres no solo son canchas, son alquileres de salones, cumpleaños… alojamiento por noche, por mes, qué tiene disponible, qué salón si tiene más de uno"). El modo salón admite varios salones con sus paquetes, el alojamiento se alquila por noche o por mes, Qué hay libre responde en el acto qué cancha, salón o propiedad está libre, y el catálogo pasa de 11 a 19 rubros, cada uno con sus palabras (salas, boxes, quinchos, deptos, inquilinos).',
    que: `El módulo ya reservaba de tres formas (por hora, por bloque, por noches), pero el salón era uno solo, el alojamiento solo por noche y no había dónde mirar qué está libre sin recorrer la agenda. Burbujas Eventos tiene ahora dos salones (Jardín, hasta 60, y Arcoíris, hasta 120) y Cabañas del Bosque alquila el Depto Centro por mes. Las capturas de antes y después son la portada del sitio (un salón, dos salones) y el primer paso de la reserva (antes la fecha; ahora, en qué salón).

1. **Varios salones.** \`salones: Salon[]\` en vez de un salón: cada uno con nombre, detalle, capacidad, duración de los bloques, limpieza, depósito, fotos y sus propios paquetes; los extras son del negocio. Lo entienden el calendario (un selector de salón arriba), Eventos (columna y filtro por salón), Ingresos (por salón, o por bloque si hay uno solo), los bloqueos ("todos los salones"), Salones (reemplaza a Salón: se suman y se quitan), Paquetes (por salón), Pagos (un depósito por salón) y el sitio (tarjetas de salones, paquetes por salón, fechas libres por salón). La reserva pública pregunta primero en qué salón cuando hay más de uno (\`?salon=\` desde la portada); el link viejo \`?vista=salon\` abre Salones.
2. **Por mes.** Cada propiedad dice cómo se alquila: por noche (entrada y salida, temporadas, limpieza) o por mes (una fecha de entrada, cuántos meses, precio por mes, mínimo y máximo de meses y un depósito que se registra y no se cobra desde Órbita). \`lib/reservas/estadia\` suma \`TarifaMensual\`, \`precioMensual\`, \`motivoNoReservableMes\` y \`primeraEntradaLibre\`, y \`fechas\` suma \`sumarMeses\` (del 31 de enero al 28 de febrero), con tests. La ficha del sitio, la reserva, Mis reservas, el calendario del panel (contratos), el detalle (contrato, depósito, "Terminar contrato"), Temporadas y precios (precio por mes y depósito) y Reglas (meses mínimos y máximos) distinguen las dos modalidades. La seña se calcula sobre el primer mes; el sitio arranca en la primera fecha desde la que entra el alquiler mínimo.
3. **Qué hay libre.** Sección nueva en Hoy, para responder al toque cuando preguntan si hay lugar: en canchas, los horarios libres de cada cancha del día elegido (y cuántas tienen lugar ahora mismo y mañana); en salones, los bloques libres de cada salón, el fin de semana y el próximo día con lugar; en alojamiento, qué propiedad está libre para una entrada y tantas noches, o desde cuándo entra un alquiler de tantos meses, con quién la ocupa y hasta cuándo. Todo lo libre se toca y abre Agendar a mano con eso ya elegido; lo ocupado abre la reserva.
4. **Rubros y palabras.** El catálogo del alta pasa de 11 a 19 rubros: salas de ensayo, boxes y consultorios, estudios de foto o grabación, coworking y salas de reunión por hora; salones de cumpleaños y de fiestas, peloteros, quinchos y auditorios por bloque; casas, deptos, cabañas, quintas, hostels y campings por noche; deptos, cocheras y oficinas por mes. Cada rubro trae sus palabras (\`palabrasDe\`: unidad, plural, género, verbo, cliente): el panel de un estudio de ensayo dice Salas, uno de deptos por mes dice Inquilinos. El alta pide el nombre del salón y si la propiedad va por noche o por mes.
5. **Lo que se verificó.** 69 capturas a 1280 y 390 (panel, sitio, reserva, alta) sin desbordes ni errores nuevos de consola (queda el aviso conocido del mapa y la CSP); typecheck y eslint en cero; la suite de la web en verde (1103 tests, con los nuevos de la lib y de la navegación). Lo guardado en el navegador con el esquema viejo no se lee (clave \`orbita_alquileres_demo_v2\`).

El calendario con dos salones, Qué hay libre en salones y en alojamiento, Eventos, el contrato por mes y la reserva por mes:

![Calendario con dos salones · 1280](/auditoria/modulos/alquileres/calendario-salones-despues-1280.webp)
![Qué hay libre en salones · 1280](/auditoria/modulos/alquileres/libre-salones-despues-1280.webp)
![Qué hay libre en alojamiento · 1280](/auditoria/modulos/alquileres/libre-alojamiento-despues-1280.webp)
![Eventos con la columna del salón · 1280](/auditoria/modulos/alquileres/eventos-salones-despues-1280.webp)
![El contrato de un depto por mes · 1280](/auditoria/modulos/alquileres/contrato-mes-despues-1280.webp)
![Alquilar por mes desde el sitio · 1280](/auditoria/modulos/alquileres/reserva-mes-despues-1280.webp)
![Qué hay libre en canchas · 390](/auditoria/modulos/alquileres/libre-canchas-despues-390.webp)

Lo que no entró y queda como decisión abierta ("cosas con stock"): alquilar objetos (vehículos, equipos, mobiliario, disfraces) con cantidad.`,
    antes: { 1280: 'salones-antes-1280.webp', 390: 'salones-antes-390.webp' },
    despues: { 1280: 'salones-despues-1280.webp', 390: 'salones-despues-390.webp' },
    archivos: [
      'apps/web/src/modules/alquileres/datos/index.ts:78',
      'apps/web/src/modules/alquileres/datos/index.ts:108',
      'apps/web/src/modules/alquileres/datos/index.ts:147',
      'apps/web/src/modules/alquileres/datos/index.ts:167',
      'apps/web/src/modules/alquileres/datos/index.ts:509',
      'apps/web/src/lib/reservas/estadia.ts:161',
      'apps/web/src/lib/reservas/estadia.ts:189',
      'apps/web/src/lib/reservas/fechas.ts:91',
      'apps/web/src/modules/alquileres/admin/navegacion.ts:41',
      'apps/web/src/modules/alquileres/admin/Disponibilidad.tsx:46',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:271',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:536',
      'apps/web/src/modules/alquileres/admin/configuracion/Salones.tsx:1',
      'apps/web/src/modules/alquileres/storefront/Reserva.tsx:234',
      'apps/web/src/modules/alquileres/storefront/Reserva.tsx:342',
      'apps/web/src/modules/alquileres/storefront/Home.tsx:282',
      'apps/web/src/modules/alquileres/onboarding/pasos.tsx:1',
    ],
  }),

  // ─── 04/11/2026: a producción ───────────────────────────────────────────────
  entrada({
    modulo: 'gimnasio', fecha: F4, slug: 'a-produccion-con-proximamente', tipo: 'decisión', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: todo a producción con los módulos en Próximamente, el fundido del tema en todo Órbita y lo compartido a la vista',
    foco: 'Ale decidió el 04/11 mandar la rama entera a producción: Turnos, Alquileres y Gimnasio salen en el alta real como "Próximamente" (no se pueden elegir), el backend compartido se migra y se despliega, el cambio de tema se funde en el home, el panel, la tienda y los paneles, y Módulos muestra qué carpetas comparten los tres y las reglas para tocarlas.',
    que: `Hasta hoy todo esto vivía en la rama \`feat/turnos-visual\` y se veía solo en localhost; Ale pidió verlo en producción y dejar claro al equipo qué es compartido.

1. **A producción.** La rama entera (los tres paneles al estándar de Órbita, el kit, el backend compartido de reservas, el fondo claro, el fundido, las siluetas de carga y el Alquileres ampliado) se mergea a \`main\`: Vercel publica el frontend, \`prisma-prod.sh migrate deploy\` aplica \`20261103120000_reservas\` en producción y \`deploy.sh\` sube la API. Las demos (\`/turnos-demo\`, \`/alquileres-demo\`, \`/gimnasio-demo\`) siguen dando 404 en producción y los tres módulos siguen en \`MODULOS_PROXIMAMENTE\`: en el alta real se ven con el chip "Próximamente" y borde punteado, y no se pueden elegir. Tienda no cambia.
2. **El fundido del tema en todo Órbita.** \`conFundidoDeTema\` ya no es solo de los paneles de reservas: lo usan el botón del Header y el selector de Mi Perfil del panel de Tienda, el botón nuevo del navbar del home (y de /nosotros, /planes y /tiendas), el de la tienda pública y la vista previa de Apariencia. La clase \`tema-boton\` le da al botón su propia capa en la transición: el sol y la luna se cruzan ahí mismo mientras la noche baja o el día sube. Y el home recupera el modo claro (del 06/09 al 04/11 fue solo oscuro): oscuro por defecto, claro si el visitante lo elige, con la paleta clara de \`PaginaV2\` y el script anti-flash leyendo la clave de la landing para que no parpadee al cargar.
3. **Lo compartido, a la vista.** Debajo de las tarjetas de Módulos y dentro de cada módulo (plegada, con la nota para su responsable: "Turnos no vive solo: estas carpetas son también de Alquileres (Alan) y Gimnasio (Ale)") una tarjeta dice qué cuatro carpetas comparten los tres (\`apps/api/src/reservas\`, \`lib/reservasApi\`, \`lib/reservas\` y \`design-system/reservas\`), qué vive en cada una, quiénes la usan, dónde están sus reglas (los README) y cómo se prueba, más las cinco reglas para tocarlas. Los datos viven en \`modulos/compartido.ts\` y el test de datos verifica que cada ruta exista en el repo.
4. **Lo que se verificó.** Typecheck y tests de la web y de la API; el fundido a mano en el home (claro y oscuro, 1280 y 390), en el panel de Tienda y en la tienda pública; el alta real con los tres módulos como Próximamente; la tarjeta de lo compartido en la lista y dentro de un módulo.`,
    decision: 'Todo a producción ahora, con Turnos, Alquileres y Gimnasio en "Próximamente" en el alta real; el fundido del tema en todas las superficies, home incluida (que recupera el modo claro); y la tarjeta de lo compartido en Módulos. Quedan abiertos los puntos 1 a 5 de "lo que el backend compartido deja para decidir" (cobro de la seña, devolución, WhatsApp, recordatorio y habilitar los módulos) y los cinco ajustes de gusto del fondo claro.',
    porque: 'Pedido de Ale del 04/11/2026: "mandá todo a producción", "en superadmin aclará que lo de reservas es compartido, la carpeta donde se guardan las reglas, que si actualizan algo lo actualizan para todos, a cada uno para que sepan", "los carteles de estos módulos en el wizard que digan Próximamente" y "lo de modo oscuro y claro para todo es así, tanto home y demás, mejoradísimo y con ese efecto". Con el superadmin en producción, Ale y el equipo ven Módulos sin levantar localhost; con los módulos en Próximamente nadie puede crear un negocio de reservas hasta que cada responsable conecte el suyo.',
    archivos: [
      'apps/web/src/modules/onboarding/alta/modelo.ts:67',
      'apps/api/prisma/migrations/20261103120000_reservas/migration.sql:1',
      'apps/web/src/modules/superadmin/modulos/compartido.ts:29',
      'apps/web/src/modules/superadmin/modulos/compartido.ts:64',
      'apps/web/src/modules/superadmin/Modulos.tsx:483',
      'apps/web/src/hooks/useDarkMode.ts:29',
      'apps/web/src/layouts/components/Header.tsx:124',
      'apps/web/src/modules/ventas/panel/perfil/MiPerfil.tsx:86',
      'apps/web/src/modules/landing/context/ThemeContext.tsx:54',
      'apps/web/src/modules/landing/components/v2/PaginaV2.tsx:113',
      'apps/web/src/modules/landing/components/v2/NavbarV2.tsx:194',
      'apps/web/src/hooks/useStorefrontTheme.ts:36',
      'apps/web/src/lib/storefront/previewBridge.ts:150',
      'apps/web/src/lib/csp.ts:67',
      'apps/web/src/styles/globals.css:333',
    ],
  }),

  // ─── Ciclo 2 · Turnos (Mateo) ───────────────────────────────────────────────
  entrada({
    modulo: 'turnos', fecha: F13, slug: 'mapa-sobre-el-backend', tipo: 'tarea', quien: 'Mateo',
    titulo: 'El mapa de Turnos sobre el backend compartido: cada pantalla con su ruta y lo que falta',
    foco: 'Cada pantalla del panel y cada página del sitio de Turnos con la ruta de /reservas que la cubre. Lo que el backend no tiene (varias reglas, mensajes, roles por alcance, cobro del equipo, clientes, Mis turnos con sesión, Avanzado; el rubro sí tiene lugar: industry y subrubros del negocio) y lo que falta del lado del front (las rutas de producción y el "hoy" fijo de la demo).',
    que: `Tareas del 05/11 y del 06/11 del plan: leer el contrato del backend compartido (\`apps/api/src/reservas\`, su README y \`lib/reservasApi\`) y dejar el mapa de Turnos, con lo que no cubre marcado. Se hizo el 13/11, una semana tarde contra el plan. El front de Turnos estaba entero como demo (panel, sitio, reserva, Mis turnos, alta, 23 rubros), pero sin ninguna llamada a la API.

**Panel** (rutas \`/api/v1/reservas/...\`, con la sesión del panel):

| Pantalla | Lee | Escribe | Estado |
|---|---|---|---|
| Resumen | \`GET /reservas\` (hoy) y \`GET /reservas/resumen\` | — | Cubre |
| Agenda y detalle del turno | \`GET /reservas?desde&hasta\`, \`GET /:id\` con historial | \`POST /:id/confirmar\`, \`completar\`, \`ausente\`, \`cancelar\`, \`reprogramar\`, \`PATCH /:id/nota\` | Cubre |
| Nuevo turno | \`GET /disponibilidad\` por agenda y servicio | \`POST /reservas\` | Cubre. "Cualquiera" se arma en el front pidiendo cada agenda |
| Pagos (señas por cobrar) | Reservas con seña sin pagar | \`POST /:id/pago\` | Parcial: sin cobro online ni medios de pago del local |
| Servicios | \`GET /servicios?inactivos\` | \`POST\`, \`PUT\` y \`DELETE /servicios\`; pausar es \`activo: false\` | Cubre |
| Equipo | \`GET /recursos\` (PROFESIONAL) | \`POST\`, \`PUT\` y \`DELETE /recursos\` | Parcial: roles, invitación y cómo cobra cada uno |
| Espacios | \`GET /recursos\` (ESPACIO) | Ídem | Cubre |
| Clientes | Las reservas, agrupadas por persona | — | Parcial: sin lista ni ficha de Turnos |
| Ganancias | Las reservas: lo cobrado por agenda se suma en el front | — | Parcial: sin liquidaciones ni pagos al equipo |
| Reglas de reserva | \`GET /config\` | \`PUT /config\` | Parcial: ver faltante 2 |
| Recordatorios y mensajes | — | — | Falta: faltante 3 |
| Configuración → Horarios | \`config.horario\`, \`GET /bloqueos\` (feriados) | \`PUT /config\`, \`POST\` y \`DELETE /bloqueos\` | Cubre |
| Configuración → Negocio, Apariencia, Mini sitio, Dominio, Suscripción | — | — | No es de reservas: datos del negocio y de su sitio, por revisar con Ale |
| Avanzado (paquetes, membresías, precios por horario) | — | — | Falta: faltante 7 |
| Lista de espera | \`GET /espera\` | \`DELETE /espera/:id\` | Cubre. El panel no tiene pantalla: se suma |

**Sitio** (rutas \`/api/v1/storefront/:slug/reservas/...\`, sin sesión):

| Página | Rutas | Estado |
|---|---|---|
| Inicio y Servicios | \`GET /config\`, \`/servicios\`, \`/recursos\` | Cubre |
| Reserva (pasos) | \`GET /disponibilidad\` y \`/disponibilidad/rango\`; \`POST /retener\` y \`/mi/:token/confirmar\` (o \`/reservar\` en un paso) | Cubre |
| Confirmación y ticket | La respuesta de \`confirmar\`, con el token | Cubre |
| Mi turno (enlace del email) | \`GET /mi/:token\`, \`POST /mi/:token/cancelar\` y \`/reprogramar\` | Cubre. Es una página nueva |
| Lista de espera | \`POST /espera\`, \`GET\` y \`DELETE /espera/:token\` | Cubre |
| Mis turnos con sesión | — | Falta: faltante 6 |

**Lo que el backend no cubre** (tarea del 06/11). Lo que toca lo compartido hay que hablarlo con Ale antes:

1. **El rubro del negocio: ya tiene lugar, se usa lo que existe** (corregido el 15/11; la primera versión decía que no había dónde guardarlo). \`Business\` tiene \`industry\` (el rubro principal: el alta real de Tienda guarda \`"tienda"\`) y \`subrubros\` (las claves: \`["indumentaria", "calzado"]\`). Turnos es un rubro principal con sus subrubros, igual que Tienda: un negocio de Turnos guarda \`industry: "turnos"\` y \`subrubros: ["barberia"]\` con la clave de \`RUBROS_TURNOS\`. De ahí salen los nombres, el modo de agenda y el sidebar. No hace falta migración ni tocar lo compartido. Queda para la tarea del alta real (30/11): que el alta de Turnos lo guarde así y sumar los subrubros de Turnos al catálogo del alta en la API, que hoy tiene una lista vieja de rubros "Próximamente" (barbería, estética, clínica…) con la clínica descripta como "Historias clínicas", algo que queda afuera del alcance en salud.
2. **Reglas que la config no tiene:** horarios cada X minutos para todo el negocio (hoy es \`pasoMinutos\` de cada recurso, se puede aplicar a todos), seña de monto fijo (solo hay porcentaje), seña a quien faltó, tolerancia de llegada tarde, tiempo para aceptar el lugar de la lista de espera, qué datos pedir (obra social, DNI) y la cuenta opcional con beneficios. Propuesta: un \`datos\` JSON libre en \`ReservaConfig\`, como el que ya tienen los recursos. Toca lo compartido: lo decide Ale.
3. **Mensajes:** no hay dónde guardar las plantillas por evento ni un recordatorio antes del turno. Los avisos por email son confirmada, pendiente, cancelada, reprogramada y lugar tomado. El recordatorio ya está abierto como decisión de Ale.
4. **Equipo:** los permisos del backend son \`reservas.view\`, \`reservas.manage\` y \`reservas.config\`, sin "solo lo suyo". Los roles de Turnos (ver la agenda propia, los clientes propios, las ganancias propias) no se pueden aplicar del lado de la API. Tampoco existe cómo cobra cada uno (comisión, sueldo, alquiler) ni sus liquidaciones.
5. **Clientes:** \`clienteId\` apunta a la ficha de cliente de Tienda (\`Customer\`). No hay una lista de clientes de Turnos ni dónde guardar la nota o la obra social. Mientras tanto, los clientes salen de las reservas.
6. **Mis turnos con sesión:** no hay ruta que liste las reservas de un cliente logueado (el sitio solo abre una por token).
7. **Avanzado:** paquetes, membresías y precios por horario no existen.
8. **Cobro online de la seña con Mercado Pago:** ya está abierto como decisión de Ale.

**Lo que falta del lado del front:**

- **Rutas de producción:** \`pages/panel\` y \`pages/tienda/[slug]\` son de Tienda. Un negocio de Turnos todavía no tiene dónde abrir su panel ni su sitio fuera de \`/turnos-demo\`.
- **El "hoy" de la demo:** las pantallas cuentan los días desde el sábado 26/09 a las 10:40 (\`AHORA_DEMO\`, \`HOY_SEMANA\`, \`fechaDe\`, en 14 archivos). Con la API hay que pasarles el hoy real; va con la agenda (semana 3).
- **Equipo en los rubros por sala:** el aviso del módulo dice que en cabina se ve "Espacios y no Equipo", pero el panel muestra Equipo en los dos modos (en cabina lista a quien atiende, sin agenda propia). Se decide en la tabla rubro → sidebar.`,
    archivos: [
      'apps/api/src/reservas/reservas-panel.controller.ts:22',
      'apps/api/src/reservas/reservas-publico.controller.ts:29',
      'apps/api/src/reservas/reservas-publico.controller.ts:144',
      'apps/api/src/reservas/reservas-avisos.service.ts:79',
      'apps/api/src/common/permisos/catalogo.ts:44',
      'apps/api/prisma/schema.prisma:3866',
      'apps/api/prisma/schema.prisma:18',
      'apps/api/prisma/schema.prisma:65',
      'apps/api/src/onboarding/onboarding.service.ts:95',
      'apps/web/src/lib/api.ts:203',
      'apps/web/src/modules/onboarding/alta/Alta.tsx:368',
      'apps/web/src/lib/reservasApi/cliente.ts:1',
      'apps/web/src/modules/turnos/horario.ts:29',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:212',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F13, slug: 'capa-de-datos-por-origen', tipo: 'tarea', quien: 'Mateo',
    titulo: 'El panel de Turnos lee de un origen: la demo o la API de reservas, una función por sección',
    foco: 'PanelTurnos ya no arma los datos de ejemplo por su cuenta: se los pide a un origen (datos/origen). Por defecto es la demo, así /turnos-demo queda igual, y hay un origen de la API listo para el panel de un negocio real. Las pantallas no se tocaron. Por ahora solo lee: las escrituras se conectan sección por sección.',
    que: `Tarea del 06/11 del plan, hecha el 13/11: separar la capa de datos del panel sin tocar las pantallas.

- **Un origen por sección** (\`datos/origen/index.ts\`): catálogo (agendas y servicios), clientes, equipo (personas y roles) y agenda (la semana del negocio y los turnos de cada día). Cada origen implementa las cuatro y \`cargar\` las junta. El panel toma el origen del contexto (\`useOrigenTurnos\`): por defecto la demo; el panel real de un negocio va a montar \`<OrigenTurnosProvider origen={origenApi}>\`.
- **La demo** (\`demo.ts\`) da exactamente lo que el panel armaba antes, y hay un test que lo compara rubro por rubro. La espera fingida (\`useCargaSimulada\`, \`?cargando=1\`) solo corre en la demo. Si se cambia el horario de alguien, sus turnos de ejemplo se siguen acomodando, porque la agenda es una función y no una lista.
- **La API** (\`api.ts\`): la semana sale de la config de Turnos (sin config, el panel avisa que el negocio no tiene Turnos configurado). Las agendas son los recursos PROFESIONAL o ESPACIO según el rubro, con los servicios pausados incluidos. Los turnos son las reservas de 62 días para cada lado, todas las páginas (en tramos de 90 días: la API da hasta 93 por pedido, corregido el 16/11). Los clientes salen de esas reservas y el equipo es quien atiende. Si algo falla, el panel muestra el mensaje de la API y un botón para reintentar.
- **Las traducciones** (\`mapear.ts\`, con sus tests): fechas a días desde hoy, el domingo en 0 de la API al lunes en 0 del panel, el horario semanal a la semana del panel y de vuelta, y los estados. VENCIDA no se muestra, RETENIDA y PENDIENTE van como "Sin confirmar" y una confirmada que está pasando va "En curso". También el cliente: si no hay ficha, se toma su teléfono o su email, y una agenda con horarios distintos por día se muestra con el horario del primero (el panel tiene uno solo por agenda).
- **Lo que no cambió:** las escrituras (dar un turno, pausar, sumar a alguien) siguen en el estado del panel. Se conectan con las tareas de Servicios, Equipo, Espacios, reglas y agenda (semanas 2 y 3). Configuración y Avanzado siguen leyendo adentro de cada pantalla hasta las tareas de horarios y reglas.
- **Verificado:** typecheck y eslint de \`apps/web\` sin errores y los tests de Turnos en verde (21). La demo no se probó a mano en el navegador.`,
    archivos: [
      'apps/web/src/modules/turnos/datos/origen/index.ts:1',
      'apps/web/src/modules/turnos/datos/origen/demo.ts:1',
      'apps/web/src/modules/turnos/datos/origen/api.ts:1',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:1',
      'apps/web/src/modules/turnos/datos/origen/__tests__/mapear.test.ts:1',
      'apps/web/src/modules/turnos/datos/agenda.ts:25',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:111',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:126',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F15, slug: 'alcance-en-salud', tipo: 'decisión', quien: 'Mateo',
    titulo: 'Turnos en salud es la agenda del consultorio, no un sistema clínico',
    foco: 'En los 11 subrubros de salud, Turnos resuelve quién viene, cuándo, con quién, con qué cobertura y si pagó; nunca qué tiene el paciente. Quedan afuera la historia clínica, las recetas y órdenes, la facturación a obras sociales y la videollamada. Y aunque sean solo turnos, los datos de salud son sensibles: el motivo de la consulta va apagado, los avisos no dicen la especialidad y cada profesional ve solo a sus pacientes.',
    que: `Mateo definió hasta dónde llega Turnos en los subrubros de salud: consulta médica particular, centro médico, clínica (por consultorio), odontología, medicina estética, kinesiología, psicología, nutrición, podología, fonoaudiología y medicina alternativa. Son 11 de los 23 subrubros de Turnos.

**Adentro del alcance** (la mayoría ya está en la demo):

- Agenda por profesional o por consultorio, con varios profesionales, horario propio de cada uno, feriados y licencias como bloqueos, y sobreturnos (la API ya acepta \`fueraDeHorario\`).
- Prestaciones con su duración (primera consulta, control, sesión): son los servicios.
- La ficha administrativa del paciente: nombre, DNI, teléfono, email, obra social o prepaga con número de afiliado, o particular.
- Confirmación, recordatorio, ausentes y lista de espera.
- Cobro de la seña o de la consulta particular, y el coseguro en el consultorio.
- El enlace del turno para cancelar o reprogramar según la política del consultorio.

**Afuera del alcance:**

- La historia clínica: evoluciones, diagnósticos y adjuntos de estudios.
- Las recetas y órdenes. La receta electrónica tiene su propia ley (27.553) y exige plataformas registradas ante el Ministerio de Salud.
- La facturación a obras sociales: nomencladores, autorizaciones, liquidaciones y validación del padrón en línea.
- La telemedicina como plataforma de video. Como mucho, un campo para el link de Meet o Zoom del profesional.

**Lo que se cuida aunque sean solo turnos.** Para la Ley 25.326 los datos de salud son sensibles, y el turno en sí puede serlo: tener turno con una psicóloga ya dice algo de esa persona.

- **"Motivo de la consulta"** va apagado por defecto, con un aviso de que no se escriba un diagnóstico. Hoy la demo lo prende en salud salvo en psicología (\`Reservas.tsx\`); se cambia con la tarea de las reglas de reserva.
- **Los recordatorios y emails** dicen el profesional, la fecha y el lugar, no la especialidad. En psicología, tampoco el nombre del servicio.
- **En un centro médico,** recepción ve la agenda y el contacto, y cada profesional solo a sus pacientes. Necesita los roles con alcance "lo propio", que el backend no tiene (faltante 4 del mapa).
- **Los Términos** dicen que el consultorio es el responsable de los datos y Órbita los trata por cuenta de él. El paciente puede pedir que se borren.

**Lo que le pide al backend** (ya está en el mapa): dónde guardar el DNI y la obra social con número de afiliado (faltante 5), qué datos pedir según el consultorio (faltante 2) y los roles por alcance (faltante 4).`,
    decision: 'Turnos en salud es la agenda administrativa del consultorio: agenda, prestaciones, ficha administrativa del paciente con su cobertura, confirmaciones, recordatorios, ausentes, lista de espera y cobro. No guarda nada clínico: ni historia clínica, ni recetas u órdenes, ni facturación a obras sociales, ni videollamada. El motivo de la consulta va apagado por defecto, los avisos no dicen la especialidad y cada profesional ve solo a sus pacientes.',
    porque: 'Confirmado por Mateo el 15/11/2026. La línea mantiene el producto simple para el que más lo usa (el consultorio que hoy agenda por WhatsApp o en un cuaderno) y lo deja afuera de las exigencias legales más pesadas: la historia clínica (Ley 26.529) y la receta electrónica (Ley 27.553) piden sistemas registrados y otro nivel de cuidado de los datos. Los datos sensibles que igual pasan por un turno se cuidan con lo mínimo: no pedir lo que no hace falta, no mostrarlo en los avisos y que cada profesional vea lo suyo. Dejarlo escrito evita que la historia clínica entre por el costado más adelante.',
    archivos: [
      'apps/web/src/modules/turnos/datos/index.ts:245',
      'apps/web/src/modules/turnos/admin/configuracion/Reservas.tsx:74',
      'apps/web/src/modules/turnos/admin/configuracion/Reservas.tsx:227',
      'apps/web/src/modules/superadmin/modulos/reglas.ts:46',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F16, slug: 'sidebar-por-rubro', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Qué muestra el sidebar del panel en cada rubro de Turnos',
    foco: 'El menú del panel ya no se arma con condiciones sueltas: sale de una tabla (turnos/admin/secciones.ts) que dice, sección por sección, en qué modo de agenda aparece y con qué permiso. Un test la recorre en los 23 rubros y en cada rol de fábrica, y chequea que ninguna sección quede vacía con los datos de ejemplo. Del rubro, lo único que cambia el menú es el modo: los 5 rubros por sala o cabina suman Espacios.',
    que: `Tarea del 06/11 del plan (pedido de Ale del 04/11: "el sidebar tiene más o menos cosas" según el subrubro), hecha el 16/11.

**La regla, en un solo lugar.** \`REGLAS_SECCIONES\` lista las 12 secciones en orden de menú, cada una con los modos en que aparece y el permiso que la abre. \`PanelTurnos\` arma el menú con \`seccionesVisibles(modo, puede)\` y le pone a cada sección su nombre, su ícono y su badge. Una sección nueva se suma ahí, diciendo en qué modo y con qué permiso aparece; si no, no entra al menú. El panel se ve igual que antes.

**Por modo de agenda** (lo que ve el dueño):

| Sección | Por profesional (18 rubros) | Por sala o cabina (5 rubros) |
|---|---|---|
| Resumen, Agenda | Sí | Sí |
| Clientes / Pacientes | Sí | Sí |
| Servicios | Sí | Sí |
| Equipo | Sí: cada persona que atiende es una columna de la agenda | Sí: quién atiende en cada cabina, su rol y cómo cobra, sin columna propia |
| Espacios (Cabinas, Consultorios, Equipos EMS) | No | Sí: son las columnas de la agenda |
| Ganancias | Sí | Sí |
| Reglas de reserva, Recordatorios y mensajes, Pagos | Sí | Sí |
| Configuración, Avanzado | Sí | Sí |

Por sala o cabina: estética, depilación, spa y masajes, clínica y electroestimulación. Los otros 18, por profesional.

**Por rol** (igual en los dos modos, salvo Espacios):

| Rol de fábrica | Secciones |
|---|---|
| Dueño/a | Todas |
| Encargado/a | Resumen, Agenda, Clientes, Servicios, Equipo, Espacios (si hay), Ganancias. Sin Reservas, Configuración ni Avanzado |
| Recepción / Secretaría | Resumen, Agenda, Clientes |
| Quien atiende (barbero, médico/a, masajista, aprendiz, colorista…) | Resumen, Mi agenda, Mis clientes o pacientes, Mis ganancias |
| Administración (salud) | Resumen, Agenda, Pacientes, Ganancias |
| Asistente, Enfermería, Asistente dental | Resumen, Agenda |

Reglas de reserva, Recordatorios, Pagos, Configuración y Avanzado van siempre juntas: las abre el mismo permiso (configurar), y el test lo chequea.

**Lo que cambia por rubro adentro de cada sección, no en el menú:**

- **Salud** (11 rubros): dice "Pacientes", la ficha tiene obra social y DNI, recepción se llama Secretaría y se suma el rol Administración. Los espacios se llaman Consultorios.
- **Seña** (9 rubros la piden de ejemplo: peluquería, estilista, maquillaje, estética, pestañas, spa, tatuajes, medicina estética y medicina alternativa): Pagos lista las señas por cobrar y el menú las cuenta. Sin seña, Pagos explica que no se pide y lleva a Reglas de reserva para activarla. No queda vacía.
- **Por sala o cabina:** Recordatorios no ofrece la lista de espera, Reglas de reserva habla de "Asignación de espacios" en vez de "Elegir profesional" y el mini sitio arranca sin la sección del equipo.
- **A domicilio** (estilista, consulta médica y clases, con un servicio a domicilio de ejemplo): no cambia el panel. Cambia el sitio: muestra las zonas en lugar del mapa y pide la dirección al reservar.

**Ninguna sección vacía.** El test carga los datos de ejemplo de cada rubro y chequea que la agenda de hoy, los clientes, los servicios, el equipo, los espacios (en cabina) y quien cobra (para Ganancias) tengan algo.

**Corregido de paso:**

- El aviso del módulo decía que en modo cabina el panel "muestra Espacios y no Equipo". El panel muestra los dos, y tiene sentido: en un spa las masajistas no son columnas de la agenda, pero tienen cuenta, rol y comisión. El aviso quedó como el panel.
- El rol Administración de salud decía "Factura a las obras sociales", que está afuera del alcance en salud (decisión del 15/11). Ahora dice "Cierra la caja y lleva los números".

**Para cuando se conecte la API:** con el origen de la API, Equipo en modo cabina sale vacío (hoy solo trae a quien es una agenda, y en cabina las agendas son espacios) y Ganancias no tiene a quién repartir (el backend no guarda cómo cobra cada uno, faltante 4 del mapa). Las dos secciones tienen que mostrar un vacío que explique qué cargar, o esperar a que el backend tenga el equipo. Se resuelve con la tarea de Equipo (semana 2).

**Verificado:** typecheck de \`apps/web\` sin errores y los tests de Turnos en verde (25, 4 de ellos nuevos). No se probó a mano en el navegador.`,
    archivos: [
      'apps/web/src/modules/turnos/admin/secciones.ts:1',
      'apps/web/src/modules/turnos/admin/__tests__/secciones.test.ts:1',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:207',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:225',
      'apps/web/src/modules/turnos/datos/equipo.ts:171',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:82',
      'apps/web/src/modules/turnos/admin/configuracion/datos.ts:113',
      'apps/web/src/modules/superadmin/modulos/reglas.ts:46',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F16, slug: 'negocio-de-prueba', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Negocio de prueba de Turnos en dev, y el panel leyendo de la API',
    foco: 'En la base de dev hay una barbería de Turnos (turnos-prueba) con su config, tres barberos, cinco servicios y unas 500 reservas alrededor de hoy, sembrada por un script que se puede repetir. Hay una página local que monta el panel con el origen de la API y la sesión del dueño. Al probarla apareció un error del origen: la agenda pedía 125 días de una vez y la API acepta 93. Ya está corregido.',
    que: `Tarea del 05/11 del plan, hecha el 16/11, más lo que hacía falta para ver el panel con datos de verdad.

**El negocio** (\`apps/api/prisma/seed-turnos-prueba.ts\`, \`pnpm seed:turnos-prueba\` desde \`apps/api\`):

- **Qué es:** "Barbería de Prueba", subdominio \`turnos-prueba\`. El rubro va como se decidió el 15/11: \`industry: "turnos"\` y \`subrubros: ["barberia"]\`. El dueño es \`dueno@turnos-prueba.invalid\`: tiene todos los permisos, también los de reservas, y una cortesía sin vencimiento.
- **Config de Turnos:** lunes a sábado de 9 a 13 y de 16 a 20, confirmación automática, una hora de anticipación mínima y hasta 2 reservas activas por persona. La retención y la cancelación quedan en lo que trae la API: 10 minutos y 24 horas.
- **Agendas:** tres PROFESIONAL, con el rol y el color en \`datos\`. Nico atiende solo a la tarde, para probar el horario propio de una agenda. La primera está atada al dueño (\`memberId\`).
- **Servicios y reservas:** los cinco servicios de la barbería de la demo y unas 500 reservas, de dos semanas atrás a dos adelante. Las pasadas están atendidas, ausentes o canceladas; las que vienen, confirmadas, sin confirmar o canceladas. Hay clientes repetidos con varias visitas.
- **Cómo se corre:** solo contra la base de dev. Lo chequea antes de tocar nada y no imprime la URL. El negocio y el dueño se crean una sola vez; las agendas, los servicios y las reservas se borran y se arman de nuevo alrededor de hoy en cada corrida, así "hoy" siempre tiene turnos. La contraseña del dueño va en \`TURNOS_PRUEBA_PASSWORD\` y no se imprime. Hace falta la primera vez, y pasarla de nuevo la cambia.

**La página** (\`apps/web/src/pages/panel/turnos.tsx\`, solo en local): el mismo panel de \`/turnos-demo/panel\`, montado con \`origenApi\` y la sesión del dueño. Se abre en \`turnos-prueba.orbita.local:3001/panel/turnos\`. Va bajo \`/panel\` porque ahí el subdominio usa la sesión del panel y no la de un cliente. El rubro sale de \`?rubro=\`, como en la demo (barbería si no viene). Leerlo de \`subrubros\` va con las rutas de producción.

**Lo que se probó contra la API local** (la de dev, con la sesión del dueño):

- **Respuestas de la API:** la config, las 3 agendas, los 5 servicios y las 30 reservas de hoy.
- **El origen de la API del panel** (\`origenApi.cargar\`), con esas respuestas reales:
  - 3 agendas, la de Nico de 16 a 20;
  - 5 servicios y 14 clientes con sus visitas;
  - 30 turnos hoy (27 confirmados y 3 sin confirmar);
  - el domingo vacío, porque está cerrado.

**El error que apareció:** el origen pedía las reservas de 62 días para cada lado en un solo pedido (125 días), y la API corta en 93 ("Pedí hasta 93 días por vez."). El panel con la API habría abierto con ese error. Ahora la ventana se pide en tramos de 90 días (\`tramosDeFechas\`), cada uno con todas sus páginas, y un test chequea que no queden huecos ni días repetidos.

**Lo que se ve con la API y todavía no está:**

- **Equipo y Ganancias:** el equipo son los tres barberos, todos con el rol "Barbero" y sin forma de cobro, así que Ganancias no tiene a quién repartir. El dueño tampoco figura como dueño (faltante 4 del mapa).
- **El "hoy":** la línea de "ahora" del panel sigue en la hora fija de la demo.
- **Lo que se toca en el panel:** queda en memoria y se pierde al recargar.

Esas tres cosas se resuelven con las tareas de la semana 2.

**Para probarlo en tu máquina:**

1. Desde \`apps/api\`, con el \`.env\` de dev: \`$env:TURNOS_PRUEBA_PASSWORD='tu-contraseña'; pnpm seed:turnos-prueba\`.
2. Levantá la API y el front en local.
3. Entrá en \`orbita.local:3001/login\` con \`dueno@turnos-prueba.invalid\`.
4. Abrí \`turnos-prueba.orbita.local:3001/panel/turnos\`.

**Verificado:** typecheck y eslint de \`apps/web\` sin errores, tests de Turnos en verde (27) y el seed corrido dos veces contra dev con el mismo resultado. El panel no se abrió a mano en el navegador.`,
    archivos: [
      'apps/api/prisma/seed-turnos-prueba.ts:1',
      'apps/api/package.json:21',
      'apps/web/src/pages/panel/turnos.tsx:1',
      'apps/web/src/modules/turnos/datos/origen/api.ts:50',
      'apps/web/src/modules/turnos/datos/origen/__tests__/api.test.ts:1',
    ],
  }),

  // ─── Ciclo 2 · Gimnasio (Ale) ───────────────────────────────────────────────
  entrada({
    modulo: 'gimnasio', fecha: F4, slug: 'plan-orbi-y-tutoriales', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el plan suma el manual de Orbi y los tutoriales de cada módulo, y lo que decide cada uno',
    foco: 'Pedido de Ale del 04/11: cada plan cierra con el manual del módulo en Orbi (21/12) y sus tutoriales (22/12); Gimnasio suma la transversal del 12/11 que engancha a los módulos en Orbi y en la lista de tutoriales; Alan decide cómo entran sus paquetes, temporadas y alquiler por mes; y Cómo se trabaja suma dos reglas.',
    que: `Cambio del plan que pidió Ale el 04/11, para que Mateo y Alan lo sepan (la regla es que un cambio del plan queda en una entrada):

- **Tareas nuevas al final de cada plan** (los ids son por posición): "El manual de <módulo> en Orbi" el 21/12 y "Tutoriales de <módulo>" el 22/12, en los tres. En Gimnasio, además, la transversal del 12/11 "Orbi y la lista de tutoriales reciben a los módulos".
- **Alquileres:** la tarea del 06/11 dice que la forma de los paquetes por salón, las temporadas y el alquiler por mes la decide Alan (y que, si toca lo compartido, lo avisa antes); el aviso del módulo dice lo mismo.
- **Cómo se trabaja:** dos reglas nuevas, "Orbi tiene que saberlo, sin usar Orbi" y "Al terminar, los tutoriales del módulo", y la que dice qué decide Ale nombra el cobro online de la seña, WhatsApp, los recordatorios y la salida de Próximamente.
- **El checklist entero** quedó en \`.claude/rules/modulos.md\` (se carga solo al tocar los módulos) y su resumen en \`CLAUDE.md\`.`,
    archivos: [
      'apps/web/src/modules/superadmin/modulos/plan.ts:184',
      'apps/web/src/modules/superadmin/modulos/plan.ts:213',
      'apps/web/src/modules/superadmin/modulos/plan.ts:325',
      'apps/web/src/modules/superadmin/modulos/reglas.ts:43',
      'apps/web/src/modules/superadmin/modulos/reglas.ts:55',
      'apps/web/src/modules/superadmin/modulos/datos.test.ts:257',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: G5, slug: 'mapa-sobre-el-backend', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'El mapa de Gimnasio sobre el backend compartido: cada pantalla con su ruta, y planes, pases y alumnos aparte',
    foco: 'Cada pantalla del panel y cada página del sitio de Gimnasio con la ruta de /reservas que la cubre. Las clases son reservas (cupo, sesiones, lista de espera); los planes, los pases y los alumnos no son reservas y quedan marcados como del módulo, con su decisión aparte (16/11).',
    que: `Tarea del 05/11 del plan: leer el contrato del backend compartido (\`apps/api/src/reservas\`, su README y \`lib/reservasApi\`) y armar el mapa de Gimnasio, con lo que no cubre marcado.

**Cómo entra Gimnasio en el motor:** cada clase de la grilla es un recurso \`CLASE\` con **una sesión semanal** (su horario es \`{ día: [[inicio, fin]] }\`), su cupo y la duración de su actividad; lo propio de Gimnasio (actividad, color, profe y sala) va en \`datos.gimnasio\`. Así cada clase tiene su cupo y su profe, como en la demo. Cada lugar reservado es una reserva (con \`cantidad\` si son varios) y cada persona esperando, una fila de la lista de espera.

**Panel** (rutas \`/api/v1/reservas/...\`, con la sesión del panel):

| Pantalla | Lee | Escribe | Estado |
|---|---|---|---|
| Clases · Día y detalle de la clase | \`GET /reservas\` (una ventana de semanas), \`GET /recursos\`, \`GET /espera\`, \`GET /bloqueos\` | \`POST /reservas\`, \`POST /:id/cancelar\`, \`completar\` y \`ausente\`, \`POST /espera\`, \`POST /espera/:id/lugar\`, \`DELETE /espera/:id\` | Cubre. Las dos rutas de la espera se sumaron al motor (11/11) |
| Clases · Grilla semanal | \`GET /recursos\` (CLASE) | \`POST\`, \`PUT\` y \`DELETE /recursos\` | Cubre |
| Días sin clases | \`GET /bloqueos\` | \`POST\` y \`DELETE /bloqueos\` (devuelve cuántas reservas quedaron adentro) | Cubre |
| Reglas de reserva | \`GET /config\` | \`PUT /config\` | Parcial: el check-in antes de la clase no existe en el motor (marca presente recién cuando empieza) |
| Configuración → Horarios | \`config.horario\` | \`PUT /config\` | Cubre (la pantalla se conecta aparte) |
| Alumnos | Las reservas y la espera dan nombre y contacto | — | **No son reservas:** falta dónde vive el alumno y su plan |
| Planes y precios | — | — | **No son reservas:** falta |
| Ingresos | \`GET /resumen\` (lo cobrado por reservas) | — | Parcial: planes y renovaciones no existen en el motor |
| Equipo, Actividades y salas | Lo que dicen las clases (\`datos.gimnasio\`) | — | Falta un catálogo propio: hoy una actividad sin clases no se puede guardar |
| Recordatorios y mensajes | — | — | Falta: lo decide Ale (WhatsApp y recordatorio) |
| Pagos | \`POST /:id/pago\` registra | — | Parcial: el cobro online lo decide Ale |
| Calendarios (.ics) y Datos del negocio | — | — | No son de reservas |

**Sitio** (rutas \`/api/v1/storefront/:slug/reservas/...\`, sin sesión):

| Página | Rutas | Estado |
|---|---|---|
| Inicio y grilla pública | \`GET /config\`, \`/recursos\` | Cubre |
| Reservar un lugar | \`GET /disponibilidad\`, \`POST /retener\` y \`/mi/:token/confirmar\` (o \`/reservar\`), con \`cantidad\` | Cubre |
| Lista de espera | \`POST /espera\`, \`GET\` y \`DELETE /espera/:token\` | Cubre |
| Mi clase (enlace del email) | \`GET /mi/:token\`, \`POST /mi/:token/cancelar\` | Cubre; falta la página \`/mi-clase/<token>\` del sitio |
| Mis clases con sesión | — | Falta (como en Turnos) |
| Comprar un plan | — | Falta: planes y cobro |

**Lo que el backend no cubre:**

1. **Planes, pases y alumnos:** no existen en el motor ni tienen por qué: no son reservas. La propuesta (tablas propias de Gimnasio, al lado del motor y sin tocarlo) es la decisión abierta del 16/11.
2. **Actividades, salas y equipo:** hoy salen de las clases. Entran en la misma decisión.
3. **Check-in anticipado:** el motor marca presente o ausente desde que la clase empieza; la demo deja el check-in unos minutos antes (Reglas de reserva). Con la API, el panel usa la regla del motor.
4. **Corregir la asistencia:** en el motor, presente y ausente son estados finales; la demo deja pasar de uno al otro. Con la API, el panel no ofrece la corrección.
5. **Anotar en la espera y darle el lugar desde el panel:** no existían; se sumaron al motor compartido (entrada transversal del 11/11).

**Lo que falta del lado del front:**

- **Rutas de producción:** el panel de un negocio de Gimnasio todavía no tiene dónde abrirse fuera de \`/gimnasio-demo\` (lo mismo marcó Mateo para Turnos). Para probarlo contra la API está \`/gimnasio-demo/panel?origen=api\`, solo en local.
- **El rubro:** va como en Tienda, \`industry: "gimnasio"\` y el subrubro en \`subrubros\` (\`["crossfit"]\`); por ahora el panel lo toma de \`?rubro=\`.`,
    archivos: [
      'apps/api/src/reservas/README.md:106',
      'apps/api/src/reservas/reservas-panel.controller.ts:164',
      'apps/api/src/reservas/disponibilidad.service.ts:87',
      'apps/api/src/reservas/reservas.service.ts:464',
      'apps/api/prisma/schema.prisma:4015',
      'apps/api/prisma/schema.prisma:70',
      'apps/web/src/lib/reservasApi/cliente.ts:1',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:1',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: G5, slug: 'api-en-produccion', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: la API de reservas responde en producción y el deploy queda cerrado en Módulos',
    foco: 'GET /api/v1/reservas/config en api.orbita.site responde 401 (la ruta existe y pide sesión) y no 404, y la ruta pública del sitio también existe. El deploy del motor compartido figura como decisión tomada (04/11).',
    que: `Tarea del 05/11 del plan: verificar que el backend compartido de reservas está vivo en producción y dar por cerrado su deploy en Módulos.

| Pedido a api.orbita.site | Respuesta | Qué dice |
|---|---|---|
| \`GET /api/v1/reservas/config?modulo=GIMNASIO\` | 401 "Token requerido" | La ruta del panel existe y pide la sesión del panel |
| \`GET /api/v1/storefront/no-existe-xyz/reservas/config?modulo=GIMNASIO\` | 404 "Negocio no encontrado" | La ruta pública existe: busca el negocio y no lo encuentra |
| \`GET /api/v1/reservas-no-existe\` (de control) | 404 "Cannot GET …" | Así responde una ruta que no existe, distinto de las dos de arriba |

- **El deploy:** la decisión abierta "lo que el backend compartido deja para decidir" lo tiene tomado en su punto 6 (04/11: la migración \`20261103120000_reservas\` aplicada en producción y la API desplegada), y la entrada del 04/11 "todo a producción con los módulos en Próximamente" lo documenta.
- **La revisión de Cloud Run no se miró:** gcloud no tenía sesión en esta máquina; para el criterio de la tarea alcanza con lo que responde la API.
- **Ojo:** lo que se sumó al motor después (anotar en la espera y darle el lugar desde el panel, 11/11) todavía no está en producción: va con el próximo \`deploy.sh\`, cuando Ale lo decida.`,
    archivos: [
      'apps/api/src/reservas/reservas-panel.controller.ts:32',
      'apps/api/src/reservas/reservas-publico.controller.ts:29',
      'apps/api/prisma/migrations/20261103120000_reservas/migration.sql:1',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: G6, slug: 'negocio-de-prueba', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'El negocio de prueba de Gimnasio en dev: config de reservas y dos clases con cupo',
    foco: 'Un script deja en la base de dev el negocio "Gimnasio de prueba" con su dueño, la config de reservas de GIMNASIO (lunes a sábado de 7 a 22, con lista de espera) y dos clases como recursos CLASE con cupo y su sesión semanal. Se puede correr de nuevo sin duplicar nada.',
    que: `Tarea del 06/11 del plan. El alta real todavía muestra Gimnasio como "Próximamente", así que el negocio de prueba lo crea un script: \`apps/api/scripts/gimnasio-de-prueba.ts\`.

- **Solo dev:** antes de conectar mira el ref del proyecto en \`DATABASE_URL\` y \`DIRECT_URL\` (sin imprimirlas): si es producción corta, y si no es la base de dev no toca nada.
- **El negocio y su dueño, con Prisma, igual que el alta:** sucursal, los dos roles de fábrica con sus permisos (Propietario con todo, Empleado sin configurar) y la config del negocio y de la tienda. El rubro va como en Tienda: \`industry: "gimnasio"\` y \`subrubros: ["crossfit"]\`. Subdominio \`gimnasio-prueba\`, dueño \`dueno@gimnasio-prueba.orbita.test\`; la clave no está en el repo: se pasa al correrlo (\`GIMNASIO_PRUEBA_CLAVE\`).
- **La config y las clases, por la API** (\`PUT /reservas/config\` y \`POST /reservas/recursos\`, con la sesión del dueño): pasan por las mismas validaciones que el panel. Lunes a sábado de 7 a 22, confirmación automática, 14 días de anticipación, cancelación hasta 2 horas antes y lista de espera.
- **Las dos clases:** WOD los lunes de 19 a 20 con cupo 12 (Nico, Box) y Halterofilia los miércoles de 18 a 19 con cupo 3 (Seba, Box): la de cupo 3 se llena rápido y deja probar la espera.

**Verificado:** \`GET /reservas/recursos?modulo=GIMNASIO\` devuelve las dos clases con su cupo, su sesión en el horario y lo de Gimnasio en \`datos\`:

\`\`\`
WOD: cupo 12, 60 min, sesiones {"1":[[1140,1200]]}, datos {"gimnasio":{"sala":"Box","color":"#2563EB","profe":"Nico","profeId":"p1","actividadId":"a1"}}
Halterofilia: cupo 3, 60 min, sesiones {"3":[[1080,1140]]}, datos {"gimnasio":{"sala":"Box","color":"#059669","profe":"Seba","profeId":"p2","actividadId":"a3"}}
\`\`\`

La segunda corrida no duplicó nada. Para usarlo: con la API local levantada contra dev, \`GIMNASIO_PRUEBA_CLAVE=… pnpm exec ts-node scripts/gimnasio-de-prueba.ts\` desde \`apps/api\`; después, entrar en \`localhost:3001/login\` con el dueño y abrir \`/gimnasio-demo/panel?origen=api\`.`,
    archivos: [
      'apps/api/scripts/gimnasio-de-prueba.ts:68',
      'apps/api/scripts/gimnasio-de-prueba.ts:75',
      'apps/api/scripts/gimnasio-de-prueba.ts:119',
      'apps/api/scripts/gimnasio-de-prueba.ts:57',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: G9, slug: 'clases-como-recursos', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Las clases de la grilla son recursos CLASE: el panel de Gimnasio lee y guarda en la API',
    foco: 'El panel de Gimnasio ya no arma sus datos por su cuenta: se los pide a un origen, la demo o la API de reservas. Crear, cambiar o quitar una clase de la grilla crea, edita o borra su recurso CLASE (cupo, duración, sesión en el horario, y profe y sala en datos). La demo queda igual.',
    que: `Tarea del 09/11 del plan.

- **El origen** (\`datos/origen/\`), con el mismo criterio que Turnos y sin importarlo: el panel pide el negocio, los socios, las inscripciones, el reloj y las acciones, y las pantallas los siguen recibiendo por props. **La demo** (\`demo.ts\`) es el almacén del navegador de siempre; **la API** (\`api.ts\`) lee una ventana de días con \`GET /reservas\` (la agranda si se mira otra fecha) y, después de cada acción, vuelve a leer: lo que se ve es lo que quedó en la base.
- **Las traducciones** (\`mapear.ts\`, puras, con 18 tests): los días (la API cuenta el domingo como 0, el panel el lunes), una clase por sesión, lo de Gimnasio en \`datos.gimnasio\` y, al guardar, qué crear, cambiar y quitar. Las acciones contra la API tienen 11 tests con un cliente falso.
- **La grilla:** "Nueva clase" crea un recurso \`CLASE\` con una sesión semanal; cambiar una clase edita su recurso (si el recurso tuviera varias sesiones, solo la suya); quitarla lo borra o le saca su sesión. Las actividades, las salas y el equipo salen de las clases hasta que el módulo tenga su catálogo (decisión del 16/11).
- **Lo reservado se cuida** (en la demo también): el cupo no baja de los lugares tomados en una fecha que viene, y una clase con lugares por delante no cambia de día, hora ni duración ni se quita.
- **El reloj:** con la API, el día y la hora son los de Argentina (se mueven solos); la demo sigue en su sábado 14/11 a las 10:40.
- **Lo que todavía no guarda:** con la API, las secciones que no son Clases ni Días sin clases lo dicen en una franja y no mandan nada.
- **Para probarlo:** \`/gimnasio-demo/panel?origen=api\` en local, con la sesión del dueño del negocio de prueba.

**Verificado en el navegador contra la API local y la base de dev:** una clase nueva el jueves a las 7 con cupo 10 sale en \`GET /reservas/recursos\` con su sesión \`{"4":[[420,480]]}\`, cupo 10 y profe y sala en \`datos.gimnasio\`. Tests de \`modules/gimnasio\` en verde, typecheck y eslint sin errores, y la demo sin cambios (9 chequeos en el navegador).

${comoQuedo('gimnasio', ['Grilla semanal sobre la API · 1280', 'api-grilla-1280.webp'], ['Grilla semanal sobre la API · 390', 'api-grilla-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/datos/origen/index.ts:78',
      'apps/web/src/modules/gimnasio/datos/origen/index.ts:171',
      'apps/web/src/modules/gimnasio/datos/origen/demo.ts:88',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:177',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:308',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:508',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:94',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:426',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:454',
      'apps/web/src/modules/gimnasio/datos/reloj.ts:76',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:62',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:187',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:614',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:660',
      'apps/web/src/pages/gimnasio-demo/panel.tsx:28',
      'apps/web/src/modules/gimnasio/datos/origen/__tests__/mapear.test.ts:49',
      'apps/web/src/modules/gimnasio/datos/origen/__tests__/api.test.ts:83',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: G10, slug: 'grilla-con-cupo-real', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Las clases de cada día muestran las sesiones reales con cuántos lugares quedan',
    foco: 'Con la API, las clases de cada día salen de las sesiones de los recursos y los lugares tomados, de las reservas que ocupan lugar (también las retenidas que todavía no vencieron), como cuenta el motor. Lo que dice el panel coincide con GET disponibilidad.',
    que: `Tarea del 10/11 del plan.

- **De dónde sale cada número:** las clases de un día son las sesiones de los recursos en ese día de la semana (menos los días sin clases); los lugares tomados son la suma de \`cantidad\` de las reservas confirmadas, pendientes o retenidas que todavía no vencieron, igual que cuenta el motor. Una retenida vencida no ocupa lugar aunque el barrido todavía no la haya marcado.
- **Por qué \`GET /reservas\` y no una llamada a \`GET disponibilidad\` por clase:** la disponibilidad no devuelve lo que ya pasó (el día de ayer, la clase de hace una hora) y el panel lo necesita para la asistencia y el % de la grilla. Con una lectura por ventana de semanas se dibujan todos los días; al reservar, el que manda sigue siendo el motor (si no queda lugar, 409 con su mensaje).
- **Varios lugares por reserva:** una persona que viene acompañada ocupa \`cantidad\` lugares; la barra de cupo y "N lugares libres" los cuentan (en la demo también).
- **La grilla:** el % de cada clase en las últimas cuatro semanas sale de las mismas reservas.

**Verificado:** con la clase de cupo 3 llena (una reserva de 2 lugares y otra de 1), el panel la muestra completa y \`GET /reservas/disponibilidad\` de esa fecha devuelve \`libres: 0, cupo: 3\`. A 390 no hay scroll horizontal.

${comoQuedo('gimnasio', ['Clases de hoy sobre la API · 1280', 'api-clases-dia-1280.webp'], ['Clases de hoy sobre la API · 390', 'api-clases-dia-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:270',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:211',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:365',
      'apps/web/src/modules/gimnasio/datos/index.ts:742',
      'apps/web/src/modules/gimnasio/datos/index.ts:325',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:177',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:219',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:546',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: G11, slug: 'anotar-y-lista-de-espera', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Anotar desde el panel (también a alguien nuevo y con varios lugares) y la lista de espera sobre la API',
    foco: 'En la clase del día se anota a quien ya vino o a alguien nuevo (nombre y celular), con varios lugares si viene acompañado. Con la clase llena el panel ofrece la lista de espera y avisa en qué lugar quedó; al liberarse un lugar, el primero pasa solo.',
    que: `Tarea del 11/11 del plan.

- **Anotar:** el selector de "Anotar" suma "Alguien nuevo…" (nombre y celular, validado como lo pide la API) y, si queda más de un lugar, "Lugares". Con la API es \`POST /reservas\` confirmada, con una clave por intento (dos clics no dan dos lugares) y los datos de la persona; el motor la vincula a la ficha de cliente del negocio por celular o email. En la demo, la persona nueva queda como socio.
- **Con la clase llena:** el botón pasa a "A la lista de espera" y anota con \`POST /reservas/espera\`, una ruta nueva del panel (entrada transversal del mismo día); el aviso dice en qué lugar de la lista quedó (en la demo también).
- **El primero pasa solo:** al liberar un lugar, el motor se lo da al primero que esperaba en la misma transacción, y el aviso dice quién pasó. "Darle el lugar" (\`POST /reservas/espera/:id/lugar\`) queda para cuando aparece un lugar sin que nadie cancele, por ejemplo al subirle el cupo a la clase.
- **Si la clase se llenó mientras se miraba** (alguien reservó desde el sitio), la API contesta 409 "No queda lugar en ese horario.": el panel lo muestra en un aviso de error y vuelve a leer. Mientras se guarda y se relee, la sección no se puede tocar (lo que se ve puede estar viejo).

**Verificado en el navegador contra la API local y la base de dev**, sobre Halterofilia (cupo 3): Lu Paz con 2 lugares y Sol Ríos con 1 llenan la clase; el botón pasa a "A la lista de espera" y Tomás Vera queda primero ("Está en el lugar 1 de la lista."). En la API: 3 de 3 lugares y una persona esperando.

${comoQuedo('gimnasio', ['Clase llena con lista de espera · 1280', 'api-clase-llena-1280.webp'], ['Anotar a alguien nuevo · 390', 'api-clase-detalle-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:308',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:355',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:436',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:486',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:530',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:350',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:427',
      'apps/web/src/modules/gimnasio/datos/origen/demo.ts:47',
      'apps/web/src/modules/gimnasio/admin/piezas.tsx:40',
      'apps/web/src/design-system/reservas/piezas.tsx:240',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: G11, slug: 'espera-desde-el-panel', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el motor de reservas anota en la espera y le da el lugar a quien espera, desde el panel',
    foco: 'Dos rutas nuevas del panel en el backend compartido: POST /reservas/espera (el negocio anota a alguien en un horario lleno, hasta que empieza) y POST /reservas/espera/:id/lugar (darle el lugar, con el mismo candado y la misma cuenta que una reserva nueva). La lista del panel ya no trae el token del enlace personal. Sirve a los tres módulos.',
    que: `Hacía falta para la tarea del 11/11 de Gimnasio y les sirve a Turnos y Alquileres: el panel no tenía cómo anotar a alguien en la espera ni cómo darle un lugar a quien esperaba. **Es lo compartido: hay que avisarles a Mateo y Alan antes de mergear.**

- **\`POST /reservas/espera\`** (\`reservas.manage\`): el mismo \`anotarseEnEspera\` del sitio, en modo panel (un horario de hoy se anota hasta que empieza, sin la anticipación del sitio) y con registro en \`audit_logs\`. Solo con el horario lleno ("Todavía hay lugar en ese horario: reservá directo."). Devuelve la fila y su \`posicion\`.
- **\`POST /reservas/espera/:id/lugar\`** (\`reservas.manage\`): con el recurso tomado (\`SELECT … FOR UPDATE\`) cuenta si entra uno más; si entra, la persona pasa a una reserva confirmada del panel y la espera queda tomada; si no, 409 "No queda lugar en ese horario." y sigue esperando. Repetirlo (dos clics, o una cancelación que la promovió en el medio) devuelve la misma reserva.
- **La espera se reclama antes de crear nada:** \`promoverEspera\` (al cancelar) y darle el lugar usan el mismo camino, que primero marca la fila como tomada con un compare-and-set sobre \`ESPERANDO\`. Si la persona salió de la lista en ese mismo momento, no se crea una reserva para alguien que ya no esperaba (antes podía pasar) y, al cancelar, pasa el siguiente.
- **\`GET /reservas/espera\` ya no devuelve \`tokenAcceso\`:** ese token es el enlace personal de la persona y no tiene por qué viajar al panel. La forma es la de \`Espera\` en \`lib/reservasApi/tipos.ts\`, que ya no lo tenía.
- **El cliente web:** \`panel.anotarEnEspera\` y \`panel.darLugar\` en \`lib/reservasApi\`, y el tipo de lo que devuelve cancelar, arreglado: como intersección con \`Reserva\` se reducía a \`never\`, porque la API pisa \`sena\` con lo que pasó con la seña.

**Verificado:** 5 tests unitarios nuevos del motor (30 en verde), 2 e2e nuevos contra Postgres de dev (17 de 17), entre ellos dos "darle el lugar" a la vez que devuelven la misma reserva, y el aislamiento por negocio en verde. **No está en producción:** va con el próximo \`deploy.sh\` (no lleva migración), cuando Ale lo decida.`,
    archivos: [
      'apps/api/src/reservas/reservas.service.ts:611',
      'apps/api/src/reservas/reservas.service.ts:671',
      'apps/api/src/reservas/reservas.service.ts:834',
      'apps/api/src/reservas/reservas.service.ts:855',
      'apps/api/src/reservas/reservas-panel.controller.ts:164',
      'apps/api/src/reservas/reservas-panel.controller.ts:172',
      'apps/api/src/reservas/reservas-panel.controller.ts:182',
      'apps/api/src/reservas/reservas.types.ts:233',
      'apps/api/src/reservas/README.md:106',
      'apps/api/test/unit/reservas.service.unit-spec.ts:295',
      'apps/api/test/reservas.e2e-spec.ts:315',
      'apps/web/src/lib/reservasApi/cliente.ts:132',
      'apps/web/src/lib/reservasApi/cliente.ts:69',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: G12, slug: 'liberar-presente-ausente', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Liberar un lugar, check-in y faltó desde la clase del día, sobre la API',
    foco: 'La cruz libera el lugar (si había espera, el primero pasa solo y el aviso dice quién), Check-in completa la reserva y Faltó la marca ausente. Con la API son estados finales: se marcan una vez, sobre un lugar reservado y desde que la clase empezó.',
    que: `Tarea del 12/11 del plan.

| En la clase | Con la API | Cuándo se puede |
|---|---|---|
| La cruz al lado de un anotado | \`POST /reservas/:id/cancelar\` | Antes de que la clase termine |
| Check-in | \`POST /reservas/:id/completar\` | Desde que la clase empieza (en la demo, unos minutos antes) |
| Faltó | \`POST /reservas/:id/ausente\` | Cuando la clase terminó |
| La cruz al lado de alguien en espera | \`DELETE /reservas/espera/:id\` | Siempre |

- **Estados finales:** en el motor, presente y ausente no se corrigen (de AUSENTE no se pasa a COMPLETADA). Con la API, el panel ofrece Check-in y Faltó solo sobre un lugar reservado; en la demo se sigue pudiendo corregir. Lo dice el origen (\`puede.corregirAsistencia\`), no la pantalla.
- **Cuándo se abre el check-in:** el motor no deja completar antes de la hora; con la API el detalle dice "El check-in se abre cuando empieza la clase".
- **El aviso:** al liberar un lugar con gente esperando, dice quién pasó de la lista (en la demo también).

**Verificado en el navegador contra la API local y la base de dev:** en Halterofilia, la cruz de Sol Ríos la cancela y Tomás Vera pasa de la espera a confirmado ("Tomás pasó de la lista de espera y ya tiene su lugar."). En una clase que ya terminó, Check-in deja a Ana COMPLETADA y Faltó deja a Beto AUSENTE, y después no queda ningún botón para corregir.

${comoQuedo('gimnasio', ['El primero de la espera toma el lugar · 1280', 'api-espera-pasa-1280.webp'], ['Asistencia de una clase que terminó · 1280', 'api-asistencia-1280.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:387',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:369',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:382',
      'apps/web/src/modules/gimnasio/datos/origen/index.ts:78',
      'apps/web/src/modules/gimnasio/datos/origen/demo.ts:58',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: G12, slug: 'orbi-y-tutoriales-por-modulo', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: Orbi y la lista de tutoriales reciben a los módulos',
    foco: 'Cada módulo escribe su manual para Orbi sin importar a Tienda (lib/manual) y el generador lo junta en el artefacto de la API, aparte de los temas de Tienda: no entra al prompt, no se paga IA por los módulos. La lista de tutoriales distingue el módulo y cada responsable carga la suya con tutoriales_crear.',
    que: `Tarea transversal del 12/11 del plan (sumada el 04/11): que el manual de cada módulo llegue a Orbi y que la lista de tutoriales distinga el módulo.

**El manual de cada módulo:**

- **El vocabulario** (\`lib/manual/bloques.ts\`): los bloques (párrafo, lista, pasos, campos, estados, nota) y el texto plano para Orbi salen del manual de Tienda a una librería que no conoce módulos (eslint lo vigila). Tienda los sigue usando igual.
- **Un manual por módulo** (\`lib/manual/modulos.ts\`): cada uno escribe el suyo en \`modules/<módulo>/manual.ts\`. Gimnasio ya tiene el suyo: las secciones del panel, las clases del día, anotar, la lista de espera, liberar un lugar, check-in y faltas, la grilla semanal y los días sin clases, con los nombres exactos de los botones y un test que falla si un botón no existe en el panel.
- **El generador** (\`modules/orbi/manual/artefacto.ts\`) junta Tienda y los módulos, como el alta conoce a los cuatro. Los temas de los módulos van en \`modulos\` del artefacto, con el módulo adelante del id (\`gimnasio.anotar\`), y **no entran al índice del prompt**: un test de la API lo vigila. Orbi no los usa todavía; quedan escritos y al día.
- **Turnos y Alquileres:** no se tocaron sus módulos. Un test arma el artefacto con un tema de prueba de cada uno y comprueba que llega; cuando Mateo y Alan escriban su manual, lo suman a \`MANUALES_DE_MODULOS\` (está explicado en \`.claude/rules/modulos.md\`).

**La lista de tutoriales:**

- **Columna \`modulo\`** en \`marketing_tutoriales\` (tienda, turnos, alquileres o gimnasio; los 39 que había quedaron en tienda). Migración \`20261116120000_marketing_tutoriales_modulo\`, aditiva e idempotente, **aplicada en dev** (160 de 160) y **no en producción**.
- **El conector:** \`tutoriales_listar\` y \`tutoriales_actualizar\` aceptan \`modulo\`, y **\`tutoriales_crear\`** suma un tutorial a la lista de un módulo (queda en FALTA, al final de su grupo). Las pantallas de un módulo empiezan con el módulo (\`gimnasio/clases\`), así no chocan con las de Tienda. Los títulos no se repiten, ni entre módulos.
- **El panel de Tienda recibe lo mismo de siempre:** "Ver tutorial" pide los videos sin módulo y le llegan solo los de Tienda.
- **Marketing → Videos → Tutoriales:** un filtro por módulo y un chip en los que no son de Tienda.
- **Docs:** \`docs/marketing/FLUJO-PROSPECCION-Y-VIDEOS.md\` § La lista de tutoriales, \`apps/api/DEPLOYMENT.md\`, y las reglas \`.claude/rules/modulos.md\` (§ 4 y § 5) y \`manual.md\`.

**Verificado:** los tests del manual (web y API) y del artefacto (al día, regenerado con \`pnpm manual:generar\`), los de tutoriales y del conector (5 suites, 116 casos) y el typecheck de las dos apps. **No está en producción:** la API necesita la migración (\`prisma-prod.sh migrate deploy\`) y \`deploy.sh\`; la web funciona igual con la API de antes.`,
    archivos: [
      'apps/web/src/lib/manual/bloques.ts:10',
      'apps/web/src/lib/manual/modulos.ts:31',
      'apps/web/src/lib/manual/modulos.ts:42',
      'apps/web/src/lib/manual/contrato.ts:29',
      'apps/web/src/modules/gimnasio/manual.ts:16',
      'apps/web/src/modules/gimnasio/__tests__/manual.test.ts:15',
      'apps/web/src/modules/orbi/manual/artefacto.ts:23',
      'apps/web/src/modules/orbi/manual/artefacto.ts:29',
      'apps/web/src/modules/orbi/manual/artefacto.test.ts:37',
      'apps/web/src/modules/ventas/panel/manual/paraOrbi.ts:34',
      'apps/web/src/modules/ventas/panel/manual/contenido.ts:43',
      'apps/web/eslint.config.mjs:39',
      'apps/api/src/orbi/manual/manual.types.ts:38',
      'apps/api/src/orbi/manual/manual.generated.ts:1055',
      'apps/api/src/orbi/manual/manual.spec.ts:52',
      'apps/api/prisma/schema.prisma:3851',
      'apps/api/prisma/migrations/20261116120000_marketing_tutoriales_modulo/migration.sql:5',
      'apps/api/src/marketing/videos/tutoriales.service.ts:33',
      'apps/api/src/marketing/videos/tutoriales.service.ts:185',
      'apps/api/src/marketing/videos/tutoriales.service.ts:300',
      'apps/api/src/marketing/prospeccion/mcp/mcp-prospeccion.ts:233',
      'apps/api/src/marketing/videos/videos.controller.ts:95',
      'apps/api/test/unit/tutoriales.unit-spec.ts:160',
      'apps/web/src/modules/superadmin/ListaDeTutoriales.tsx:204',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F13, slug: 'dias-sin-clases', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Días sin clases sobre /reservas/bloqueos: el bloqueo saca las sesiones y avisa cuántas reservas quedaron adentro',
    foco: 'Agregar días crea un bloqueo de todo el negocio (del primer día a las 00:00 al final del último) y Quitar lo borra. La API no deja reservar esos días y devuelve cuántas reservas quedaron adentro: el panel lo avisa, porque no se cancelan solas.',
    que: `Tarea del 13/11 del plan.

- **De días a instantes:** el panel guarda los días sin clases como \`[desde, hasta)\`; a la API van como \`fechaDesde\` y \`fechaHasta\` (el último día incluido, hasta las 24). Al leer, un bloqueo que termina a la medianoche no se lleva el día siguiente y uno que termina a mitad de un día lo cuenta entero. Solo los de todo el negocio son "días sin clases"; uno de una sola clase igual tapa esa sesión en la API.
- **El aviso:** \`POST /reservas/bloqueos\` no cancela lo reservado y devuelve \`afectadas\`; el panel dice "2 reservas quedan adentro: no se cancelan solas, avisales.". La demo cuenta lo mismo con sus inscripciones, y el modal ya no dice que quien tenía lugar "lo ve cancelado" (con la API no es así).
- **Las fechas:** el día de hoy es el de verdad con la API, y el selector no deja elegir días que ya pasaron.

**Verificado en el navegador contra la API local y la base de dev:** el miércoles con dos reservas en Halterofilia, Agregar días con el motivo "Mantenimiento del box" avisa "2 reservas quedan adentro"; en la API el bloqueo existe y \`GET /reservas/disponibilidad\` de ese día queda sin sesiones; en Clases ese día se ve "Sin clases" con el motivo. Quitar lo borra de la API.

${comoQuedo('gimnasio', ['Días sin clases sobre la API · 1280', 'api-dias-sin-clases-1280.webp'], ['Días sin clases sobre la API · 390', 'api-dias-sin-clases-390.webp'], ['El día bloqueado en Clases · 1280', 'api-dia-bloqueado-1280.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/configuracion/Bloqueos.tsx:63',
      'apps/web/src/modules/gimnasio/admin/configuracion/Bloqueos.tsx:145',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:142',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:472',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:327',
      'apps/web/src/modules/gimnasio/datos/index.ts:754',
      'apps/api/src/reservas/reservas-catalogo.service.ts:343',
    ],
  }),

  entrada({
    modulo: 'gimnasio', fecha: F16, slug: 'planes-pases-alumnos', tipo: 'decisión', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Planes, pases y alumnos viven en tablas propias de Gimnasio, al lado del motor de reservas',
    foco: 'Tarea del 16/11 del plan. Lo que no es una reserva (los planes, las clases que le quedan a cada alumno y los alumnos mismos) se guarda en tablas gimnasio_* de la API, con su propio módulo, sin tocar el motor compartido.',
    que: `Las clases ya eran reservas en el motor compartido. Faltaba decidir dónde se guarda lo demás antes de conectar Alumnos (17/11), Planes (18/11) y los pases (19/11). Había tres caminos: tablas propias de Gimnasio, los datos sueltos (JSON) de las clases o de la config, o la ficha de cliente de Tienda con campos de más.

**Lo que queda decidido**

1. **\`gimnasio_planes\`:** el tipo (prueba, suelta, pack o membresía), el nombre, el precio, cuántas clases trae (pack), cuántas por semana (membresía; 0 es libre), los días de vigencia, si se ofrece en el sitio y el orden. Es lo que edita Planes y precios.
2. **\`gimnasio_alumnos\`:** el alumno del negocio, enganchado a la ficha de cliente que el motor ya vincula a cada reserva por celular o email, más la nota y el día de alta. Así una reserva hecha desde el sitio cae en su alumno sin pasos de más.
3. **\`gimnasio_suscripciones\`:** el plan de cada alumno: una fila por compra o renovación, con una foto del plan (si después cambia el precio, lo vendido no cambia) y desde y hasta qué día vale. Es el historial que Ingresos armaba a mano.
4. **Las clases usadas de un pack no se guardan aparte: se cuentan de las reservas.** Cada reserva dice con qué se pagó en su campo libre (con el plan, aparte o como clase de prueba), y las usadas de un plan son sus reservas que no se cancelaron. Al cancelar, la clase vuelve sola.

Reservar un lugar con plan pasa por una ruta de Gimnasio: toma el candado del alumno, mira el plan (vigente, tope de la semana, clases del pack) y le pide la reserva al motor. La reserva sigue siendo del motor: el cupo, la espera y el candado del recurso no cambian.

**Corregido el 24/11, al implementarlo.** La propuesta del 16/11 tenía una cuarta tabla, \`gimnasio_movimientos\`, con cada clase descontada o devuelta. Quedó afuera: un contador guardado aparte se puede desfasar de lo reservado, y contando las reservas eso no puede pasar. El campo libre de la reserva lo había sumado Alan al motor el 23/11.

**Lo que queda para después:** el catálogo de actividades y salas y el equipo (el punto 5 de la propuesta) no tiene tarea en el plan todavía. Hasta entonces se siguen escribiendo al cargar una clase.

Se implementa con las tareas del 17 al 19/11. Lleva una migración nueva, que en producción se aplica recién cuando Ale lo diga.`,
    decision: 'Tablas propias de Gimnasio (`gimnasio_planes`, `gimnasio_alumnos` y `gimnasio_suscripciones`) en un módulo propio de la API, al lado del motor de reservas y sin tocarlo; las clases usadas de un pack se cuentan de las reservas. Ale la tomó el 24/11, al retomar el módulo: ante la recomendación de este camino contestó "hacé todo".',
    porque: 'En los datos sueltos de una clase no hay integridad (dos reservas a la vez podrían gastar la misma clase de un pack), ni historial, ni forma de listar o filtrar. En la ficha de cliente de Tienda se mezclaría Tienda con Gimnasio, y el plan y los pases igual necesitarían tablas. Con tablas propias y el candado del alumno, dos reservas a la vez no gastan la misma clase, queda el historial de renovaciones y Turnos y Alquileres no se enteran.',
    archivos: [
      'apps/web/src/modules/gimnasio/datos/index.ts:117',
      'apps/web/src/modules/gimnasio/datos/index.ts:259',
      'apps/web/src/modules/gimnasio/datos/index.ts:325',
      'apps/api/prisma/schema.prisma:649',
      'apps/api/prisma/schema.prisma:4085',
      'apps/api/src/reservas/reservas.service.ts:322',
    ],
  }),
  // Lo que encontró la revisión de Gimnasio sobre la API (pedida por Ale el 16/11) y cómo quedó.
  entrada({
    modulo: 'gimnasio', fecha: F16, slug: 'el-motor-cuida-la-espera-y-las-clases', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el motor de reservas cuida la lista de espera y las clases con lugares tomados',
    foco: 'Cambia para los tres módulos, sin migración: anotarse en la espera, darle el lugar a alguien y editar o borrar un recurso pasan por el mismo candado; nadie recibe un lugar que no puede usar; y el enlace personal de la espera se entrega una sola vez.',
    que: `Ale pidió el 16/11 revisar todo lo que quedó conectado de Gimnasio a la API y arreglar lo que apareciera. Esto es lo que cambió en el motor que comparten Turnos, Alquileres y Gimnasio (\`apps/api/src/reservas\`). **No lleva migración.** Se terminó y se probó el 24/11, ya sobre lo que Alan sumó al motor el 23/11 (el precio de la estadía, el campo \`datos\` y los bloqueos con \`reservas.manage\`).

| Qué | Antes | Ahora |
|---|---|---|
| Anotarse en la lista de espera | Sin teléfono ni email quedaba una fila a la que no se le podía avisar, y dos pedidos a la vez de la misma persona dejaban dos filas | Pide un teléfono o un email (400 si faltan los dos) y busca y crea con el candado del recurso: queda una sola |
| El enlace personal de la espera, en el sitio | \`POST espera\` lo devolvía siempre: con el mail o el celular de alguien que ya esperaba se conseguía su enlace | Se entrega una sola vez. Si ya estaba, la respuesta dice \`yaEstaba: true\`, su lugar en la lista y \`token: null\` |
| Darle el lugar a quien espera (cuando otro cancela, o desde el panel) | Contaba contra el cupo que se había leído antes de tomar el candado y sin el margen entre reservas, y pasaba aunque el horario ya hubiera empezado, estuviera bloqueado o el recurso estuviera pausado | Cuenta como una reserva nueva (el cupo de la fila tomada, con el margen) y no pasa nadie en un horario que ya empezó, que está bloqueado o con el recurso pausado |
| Salir de la lista de espera | Con el lugar ya tomado contestaba que sí y no hacía nada | 409: lo que queda es cancelar la reserva |
| Quiénes esperan (\`GET espera\` sin fecha) | Todos, también los de horarios que ya pasaron | De hoy en adelante; con \`fecha\`, los de ese día |
| Quien esperaba un horario que ya empezó | Quedaba "esperando" para siempre | El job de cada 5 minutos lo saca de la lista |
| Editar una clase (\`PUT recursos/:id\`) | Sin candado: se le podía bajar el cupo por debajo de lo ya reservado o sacarle una sesión con gente | Con candado. En una \`CLASE\`, 400 con la fecha si el cupo baja de lo tomado o si se saca o se mueve una sesión que tiene reservas por delante |
| Borrar un recurso | La cuenta de reservas y el borrado iban sin candado | Los dos con el candado: nadie reserva en el medio |
| La agenda (\`GET /reservas\`) | Hasta 100 por página, ordenada por inicio: las reservas de una clase empiezan todas a la misma hora, y una página podía repetir o saltear una | Hasta 500 por página, ordenada por inicio y por id |
| Un pedido sin \`cliente\` | 500 | 400 con su mensaje |

**Para Turnos y Alquileres, lo que conviene mirar:**

- Si su sitio usa la lista de espera: \`sitio(slug).anotarseEnEspera\` ahora devuelve \`AnotadaEnEspera\` y el \`token\` puede venir en \`null\`. El enlace hay que guardarlo la primera vez.
- Editar un recurso de tipo \`CLASE\` que tiene reservas por delante puede contestar 400: el mensaje ya viene escrito para mostrar. En los demás tipos de recurso no cambia nada.
- Ninguna ruta ni ningún campo que ya usaran cambió de nombre.

El candado quedó en un solo lugar (\`candado.ts\`) y lo usan el motor y el catálogo. El contrato completo está en el README del motor, en las filas "Lista de espera", "El enlace personal de la espera" y "Editar o borrar una clase con lugares tomados".

**Cómo se probó:** los unitarios del motor y de aislamiento, los del dominio y los 22 de punta a punta contra la base de dev (\`test/reservas.e2e-spec.ts\`, con dos personas esperando y un solo lugar nuevo, a la vez). Además, en el navegador con el panel de Gimnasio: una clase de cupo 3 llena, la cuarta persona a la espera, se libera un lugar y pasa quien esperaba.

**Falta:** está en \`main\` pero no en producción hasta el próximo \`deploy.sh\`. Mateo y Alan tienen que enterarse antes de ese deploy (regla de lo compartido).`,
    archivos: [
      'apps/api/src/reservas/candado.ts:15',
      'apps/api/src/reservas/reservas.service.ts:611',
      'apps/api/src/reservas/reservas.service.ts:671',
      'apps/api/src/reservas/reservas.service.ts:737',
      'apps/api/src/reservas/reservas.service.ts:757',
      'apps/api/src/reservas/reservas.service.ts:786',
      'apps/api/src/reservas/reservas.service.ts:855',
      'apps/api/src/reservas/reservas-catalogo.service.ts:142',
      'apps/api/src/reservas/reservas-catalogo.service.ts:173',
      'apps/api/src/reservas/reservas-catalogo.service.ts:222',
      'apps/api/src/reservas/reservas-mantenimiento.service.ts:46',
      'apps/api/src/reservas/reservas-publico.controller.ts:185',
      'apps/api/src/reservas/dto/comunes.dto.ts:78',
      'apps/api/src/reservas/dto/reservas.dto.ts:11',
      'apps/api/src/internal-cron/internal-cron.controller.ts:229',
      'apps/api/src/reservas/README.md:76',
      'apps/api/test/unit/reservas-catalogo.unit-spec.ts:46',
      'apps/api/test/reservas.e2e-spec.ts:28',
      'apps/web/src/lib/reservasApi/tipos.ts:244',
      'apps/web/src/lib/reservasApi/cliente.ts:167',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F16, slug: 'el-panel-sobre-la-api-revisado', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'El panel de Gimnasio sobre la API, revisado: relee solo lo que cambió, avisa cuando algo falla y pregunta antes de liberar un lugar',
    foco: 'Lo que apareció al revisar el panel conectado a la API y cómo quedó: lecturas de a una y solo de lo tocado, una franja cuando los datos pueden estar viejos, confirmación al liberar un lugar, formularios que esperan la respuesta y los días sin clases con sus reservas a la vista.',
    que: `Revisión pedida por Ale el 16/11 sobre las tareas del 09 al 13/11; terminada y probada el 24/11. La demo sigue igual: lo que no es igual en la demo y con la API llega a las pantallas en \`puede\` (Capacidades).

**Cómo lee el panel**

- **Solo lo que cambió.** Después de cada acción se relee lo que esa acción pudo tocar: el día de esa clase, las clases o los días sin clases. Antes se releía la ventana entera en cada clic, y al tomar asistencia (varios clics seguidos) se llegaba al tope de pedidos por minuto de la API.
- **De a una y en orden.** Las lecturas pasan por una cola (\`ColaDeLecturas\`): cada una parte de lo que dejó la anterior, así una respuesta que tarda no pisa a una más nueva, y una que falla no corta la cola.
- **Se actualiza solo.** El día que se está mirando se relee cada minuto y al volver a la pestaña: lo que alguien reserva desde el sitio aparece sin tocar nada.
- **La ventana.** Cinco semanas para atrás y ocho para adelante; mirar otra fecha pide solo los días que faltan, hasta un año para cada lado.

**Cuando algo falla, se dice**

- Si una lectura falla con datos en pantalla, no se borran: una franja avisa "No pudimos actualizar los datos", con el botón Actualizar.
- Lo que rechaza la API se muestra con su mensaje ("No queda lugar en ese horario."). Lo demás (sin conexión, sesión vencida, demasiados pedidos seguidos, el servidor que no contesta en 20 segundos) se dice en castellano, no con el error del navegador.

**Clases**

- Liberar un lugar o sacar a alguien de la lista de espera pide confirmación, y dice que con la API no tiene vuelta atrás (la reserva queda cancelada y a la persona le llega el aviso). En celular la cruz mide un dedo y queda arriba, al lado del nombre.
- Cada lugar se ve con el nombre con el que se anotó: dos personas pueden compartir celular y ficha (una madre que anota a sus dos hijos).
- Los formularios esperan la respuesta: la clase y los días sin clases no se cierran hasta que se guardaron, y si la API rechaza el cambio lo cargado no se pierde. "Anotar" devuelve lo cargado si no se pudo.
- Con la API, la actividad, el profe y la sala se escriben al cargar la clase (viajan adentro de su recurso, porque todavía no hay un catálogo aparte). Tocarle el cupo a una clase no le cambia la duración.
- Un día marcado sin clases deja a la vista las clases que todavía tienen gente, con el aviso de cuántas reservas siguen en pie; ese día no se anota a nadie más.

**Días sin clases:** cada fila dice cuántas reservas siguen en pie, con "Ver el día" para ir a liberarlas, y el formulario lo avisa antes de guardar. Para poder contarlas, el panel lee hasta el último día cerrado que viene.

**Lo demás:** Alumnos, Ingresos, Mensajes, Pagos y Calendarios usan el día del reloj del origen (con la API usaban el día fijo de la demo); Reglas dice qué pasa con la espera al subir el cupo según el origen; el aviso del kit tenía una región viva adentro de otra y el lector de pantalla lo leía dos veces.

**El manual de Orbi** quedó al día con todo esto (Clases, la grilla, Días sin clases y un tema nuevo para el aviso de datos viejos).

**Verificado en el navegador contra la API local y la base de dev, a 1280 y a 390:** anotar a tres personas nuevas en una clase de cupo 3; la cuarta va a la espera y el aviso dice su lugar; "Volver" no libera nada y "Liberar el lugar" deja pasar a quien esperaba; cargar el día como sin clases avisa las 3 reservas antes y después de guardar, y "Ver el día" lleva a ese día; una clase con actividad, profe y sala escritos ahí mismo queda en la grilla; sin conexión aparece la franja, la acción avisa en castellano y, con conexión, Actualizar la saca. Sin scroll horizontal y con los botones de 44 px o más a 390.

${comoQuedo('gimnasio',
    ['Días sin clases con reservas en pie · 1280', 'arreglos-bloqueos-reservas-en-pie-1280.webp'], ['Días sin clases con reservas en pie · 390', 'arreglos-bloqueos-reservas-en-pie-390.webp'],
    ['El día sin clases, con la clase que quedó con gente · 1280', 'arreglos-dia-sin-clases-1280.webp'], ['El día sin clases · 390', 'arreglos-dia-sin-clases-390.webp'],
    ['La pregunta antes de liberar un lugar · 1280', 'arreglos-confirmar-liberar-1280.webp'], ['La pregunta antes de liberar un lugar · 390', 'arreglos-confirmar-liberar-390.webp'],
    ['Una clase con actividad y profe nuevos · 1280', 'arreglos-clase-con-actividad-nueva-1280.webp'], ['Una clase con actividad y profe nuevos · 390', 'arreglos-clase-con-actividad-nueva-390.webp'],
    ['El aviso de datos viejos · 1280', 'arreglos-datos-viejos-1280.webp'], ['El aviso de datos viejos · 390', 'arreglos-datos-viejos-390.webp'],
  )}`,
    archivos: [
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:113',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:205',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:226',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:272',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:449',
      'apps/web/src/modules/gimnasio/datos/origen/index.ts:117',
      'apps/web/src/modules/gimnasio/datos/origen/index.ts:122',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:426',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:188',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:227',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:308',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:488',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:614',
      'apps/web/src/modules/gimnasio/admin/configuracion/Bloqueos.tsx:63',
      'apps/web/src/modules/gimnasio/admin/configuracion/Bloqueos.tsx:123',
      'apps/web/src/modules/gimnasio/admin/configuracion/Reglas.tsx:24',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:89',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:84',
      'apps/web/src/design-system/reservas/piezas.tsx:240',
      'apps/web/src/modules/gimnasio/manual.ts:46',
      'apps/web/src/modules/gimnasio/datos/origen/__tests__/api.test.ts:568',
      'apps/web/src/modules/gimnasio/datos/origen/__tests__/mapear.test.ts:159',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F16, slug: 'tutoriales-se-corrigen-no-se-borran', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: un tutorial cargado con un error se corrige por el conector, y dos altas a la vez no quedan en el mismo lugar',
    foco: 'La lista de tutoriales por módulo, revisada: tutoriales_actualizar también cambia el título y el grupo, los títulos se comparan sin comodines, los grupos sin mirar acentos, y lo que toca un título o un lugar corre de a uno. Sin borrado y sin migración.',
    que: `Revisión pedida por Ale el 16/11 sobre la tarea transversal del 12/11 (la lista de tutoriales recibe a los módulos).

- **Corregir en vez de borrar.** \`tutoriales_actualizar\` acepta también \`titulo\` y \`grupo\` (además de \`modulo\`): renombra, o pasa el tutorial al final del grupo donde queda. No hay borrado, ni por el conector ni desde el panel: lo que sobra se renombra o se reusa.
- **\`grupoNuevo\`.** Crear o mover un tutorial avisa si para eso hubo que abrir un grupo que no existía en ese módulo: un nombre mal escrito no pasa sin que nadie se entere. Los grupos se emparejan sin mirar mayúsculas ni acentos ("Catalogo" entra en "Catálogo").
- **El título, exacto.** Un tutorial se ubica por su título con una comparación exacta sin distinguir mayúsculas. Antes se usaba el modo "insensitive" de Prisma, que arma un ILIKE: "%" y "_" eran comodines y "a_c" encontraba "abc". También en la cola de videos.
- **De a uno.** Lo que toca un título o un lugar de la lista corre en una transacción con un candado de la base: dos altas a la vez ya no leen el mismo "último lugar" ni ven libre el mismo título.
- **Las pantallas.** Fuera de Tienda admiten un tramo más (el primero es el módulo: \`gimnasio/configuracion/equipo\`); en Tienda ninguna puede empezar con el prefijo de otro módulo, tampoco al pasar a Tienda un tutorial con las pantallas que ya tenía.
- **Lo que hay y lo que no.** El conector y la documentación dicen que el botón "Ver tutorial" de los paneles de Turnos, Alquileres y Gimnasio todavía no existe: el link y las pantallas de un tutorial de esos módulos quedan guardados para cuando lo tengan.
- **En el panel** (Marketing → Videos → Tutoriales): el encabezado de un grupo dice "prioridad alta" u "opcionales" solo si lo son todos (si no, un chip por fila), y al cambiar de módulo se ve la carga y no un error.

La documentación está en \`docs/marketing/FLUJO-PROSPECCION-Y-VIDEOS.md\` (§ La lista de tutoriales) y en \`DEPLOYMENT.md\`.

**Cómo se probó:** los unitarios de tutoriales, de videos y del protocolo del conector. **Falta:** la API va con el próximo \`deploy.sh\`, y la columna \`modulo\` (migración del 16/11) todavía no está en producción. El panel anda igual con la API de hoy.`,
    archivos: [
      'apps/api/src/marketing/videos/tutoriales.service.ts:80',
      'apps/api/src/marketing/videos/tutoriales.service.ts:126',
      'apps/api/src/marketing/videos/tutoriales.service.ts:232',
      'apps/api/src/marketing/videos/tutoriales.service.ts:330',
      'apps/api/src/marketing/videos/videos.service.ts:208',
      'apps/api/src/marketing/prospeccion/mcp/mcp-prospeccion.ts:208',
      'apps/api/test/unit/tutoriales.unit-spec.ts:77',
      'apps/web/src/modules/superadmin/ListaDeTutoriales.tsx:137',
      'apps/api/DEPLOYMENT.md:617',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F16, slug: 'la-independencia-y-el-manual-los-cuidan-los-tests', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: que un módulo no importe a otro y que el manual nombre botones que existen ahora lo bloquean los tests',
    foco: 'Dos reglas del ciclo dependían del lint, que en el CI es informativo. Ahora un test falla si Turnos, Alquileres o Gimnasio importan a otro módulo, y otro si el manual de cualquier módulo nombra un botón que no está en sus pantallas.',
    que: `Parte de la revisión que Ale pidió el 16/11: mirar también las reglas del ciclo.

- **Independencia.** \`modules/__tests__/independencia.test.ts\` lee los imports de cada módulo con el parser de TypeScript (los \`import\`, los \`export … from\`, los \`import()\` y los \`require()\`) y falla si uno de los tres importa a otro o al alta, o si lo compartido (\`lib/reservas\`, \`lib/reservasApi\`, \`lib/manual\`, \`design-system/reservas\`) importa a un módulo. Es la misma regla de eslint, pero el lint del CI es informativo y los tests no. Hoy pasa: no había ningún cruce.
- **El manual.** Las guardas de \`artefacto.test.ts\` valen para el manual de cualquier módulo que se sume a \`MANUALES_DE_MODULOS\`: que no importe a otro módulo, que cada \`[[botón]]\` exista en sus pantallas y que sus temas no repitan id. Quien escriba el de Turnos o el de Alquileres queda cubierto sin copiar nada.
- **Un botón que termina en "…".** El contrato comparaba el nombre del manual tal cual contra el texto de la pantalla ya limpio: "Actividad nueva…" nunca coincidía. Ahora los dos se comparan igual (\`botonesQueFaltan\`).
- **Lo compartido suma una carpeta.** \`lib/manual\` (el vocabulario con el que cada módulo escribe su manual) figura en "Lo compartido" de Módulos, y la regla de Orbi manda al manual de cada módulo, no al de Tienda.

**Cómo se probó:** los tests de Módulos, del manual y el de independencia, y la suite completa de la web.`,
    archivos: [
      'apps/web/src/modules/__tests__/independencia.test.ts:19',
      'apps/web/src/modules/orbi/manual/artefacto.test.ts:56',
      'apps/web/src/lib/manual/contrato.ts:56',
      'apps/web/src/modules/gimnasio/__tests__/manual.test.ts:19',
      'apps/web/src/modules/superadmin/modulos/compartido.ts:63',
      'apps/web/src/modules/superadmin/modulos/reglas.ts:43',
      'apps/web/src/lib/reservas/README.md:62',
      'apps/web/eslint.config.mjs:15',
    ],
  }),

  // Las tareas del 17 al 19/11 (hechas el 24 y el 25/11, al retomar el módulo): Alumnos, Planes y los pases sobre la API.
  entrada({
    modulo: 'gimnasio', fecha: G17, slug: 'alumnos-sobre-la-api', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Alumnos sobre la API: se dan de alta con su plan y cada uno dice hasta cuándo vale',
    foco: 'Tarea del 17/11 del plan. Alumnos guarda en la API de Gimnasio: el alta (con o sin plan), el plan que usa hoy con su vencimiento y, para quien reservó sin ser alumno, la ficha de cliente que ya tenía.',
    que: `La decisión del 16/11 dejó a los alumnos en tablas propias de Gimnasio, al lado del motor de reservas. Hecha el 24 y el 25/11.

**En la API** (\`apps/api/src/gimnasio\`, un módulo nuevo que usa el motor por sus servicios)

- **\`gimnasio_alumnos\`:** un alumno es la ficha de cliente que el motor ya vincula a cada reserva por celular o email, más la nota y el día de alta. Uno por ficha: dar de alta a quien ya era alumno devuelve el mismo.
- **\`GET /gimnasio/alumnos\`** trae cada alumno con sus planes que valen hoy o arrancan después, lo que usó y lo que le queda de cada uno, el último que tuvo si hoy no le queda ninguno y si ya tomó la clase de prueba.
- **\`POST /gimnasio/alumnos\`** da de alta con una ficha que ya existe o con nombre y un celular o un email; con \`planId\`, arranca con ese plan.
- Migración \`20261124130000_gimnasio_planes_alumnos\`: tres tablas nuevas, aditiva. Sin permisos nuevos: usa los de reservas.

**En el panel**

- **La lista** muestra a los alumnos de la API y, además, a quienes reservaron una clase sin ser alumnos todavía (por ejemplo, desde el sitio): figuran sin plan hasta que se les asigne uno. Cada fila dice el plan que usa hoy, cuándo vence y lo que le queda.
- **Sumar a alguien** espera la respuesta: el formulario no se cierra hasta que se guardó, y el aviso dice con qué plan quedó y hasta cuándo.
- **La ficha** le asigna un plan a quien solo había reservado (lo da de alta con su misma ficha: sus reservas siguen siendo suyas) y, cuando alguien tiene más de un plan, los muestra todos, cada uno con hasta cuándo vale y lo que le queda.
- **Si la API todavía no tiene Gimnasio** (el panel se publica antes que la API), Alumnos abre igual y avisa que no guarda.

**Cómo se probó:** en el navegador contra la API local y la base de dev, a 1280 en claro y a 390 en claro y en oscuro: el alta con plan, asignarle un plan a quien solo había reservado y la lista con los dos. Además, los 28 tests del servicio sin base, los de punta a punta contra dev (\`test/gimnasio.e2e-spec.ts\`) y los del panel sin red.

**Falta:** la API no está en producción hasta el próximo \`deploy.sh\`, que necesita la migración aplicada allá. Las dos cosas las decide Ale.

${comoQuedo('gimnasio', ['Alumnos sobre la API · 1280', 'alumnos-api-1280.webp'], ['Alumnos sobre la API · 390', 'alumnos-api-390.webp'], ['La ficha, con una membresía y un pack · 1280', 'alumnos-api-ficha-1280.webp'], ['La ficha · 390', 'alumnos-api-ficha-390.webp'])}`,
    archivos: [
      'apps/api/prisma/schema.prisma:4283',
      'apps/api/prisma/migrations/20261124130000_gimnasio_planes_alumnos/migration.sql:1',
      'apps/api/src/gimnasio/gimnasio.service.ts:118',
      'apps/api/src/gimnasio/gimnasio.service.ts:181',
      'apps/api/src/gimnasio/gimnasio-panel.controller.ts:51',
      'apps/api/src/gimnasio/README.md:1',
      'apps/web/src/modules/gimnasio/datos/origen/gimnasioApi.ts:119',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:329',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:349',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:365',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:142',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:399',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:198',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:312',
      'apps/api/test/unit/gimnasio.unit-spec.ts:89',
      'apps/api/test/gimnasio.e2e-spec.ts:113',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F18, slug: 'planes-sobre-la-api', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Planes y precios sobre la API: la clase de prueba, la suelta, los packs y las membresías',
    foco: 'Tarea del 18/11 del plan. Planes y precios guarda en la API de Gimnasio: los cuatro tipos con su precio, cuántos alumnos tiene cada uno y si se ofrece en el sitio, que ya los puede leer sin sesión.',
    que: `Hecha el 24 y el 25/11, junto con Alumnos.

**En la API**

- **\`gimnasio_planes\`:** el tipo (prueba, suelta, pack o membresía), el nombre, el precio, cuántas clases trae un pack, cuántas por semana una membresía (0 es libre), los días de vigencia, si se ofrece en el sitio y el orden. Un plan quitado no se borra: queda fuera de la lista, y quien lo tiene lo sigue usando.
- **\`PUT /gimnasio/planes\`** recibe la lista entera como queda, todo o nada: con \`id\` se cambia, sin \`id\` se crea y lo que no viene se quita. Pide el permiso de configurar reservas. Un pack sin clases, un precio negativo o un plan que no existe son 400 y la lista queda como estaba.
- **\`GET /storefront/:slug/gimnasio/planes\`**, sin sesión: los que el negocio ofrece en su sitio.

**En el panel**

- Un negocio que recién empieza no tiene planes: puede arrancar con los que suele tener su rubro ("Usar los planes sugeridos") y cambiarles el nombre y el precio.
- Se suman con Membresía y Pack. La clase suelta y la de prueba son una de cada una: su botón aparece solo si falta.
- Cada pack y cada membresía dice cuántos alumnos lo tienen hoy.
- "Se ofrece en el sitio" apagado deja de venderlo; quien ya lo tiene lo sigue usando hasta que venza.
- Un plan sin nombre no se guarda: la barra de guardar dice por qué.
- Cambiar el precio o las clases de un plan no toca lo que ya tiene nadie: cada alumno guarda su plan como era cuando se lo asignaron.

**Cómo se probó:** en el navegador contra la API local y la base de dev: los sugeridos, guardar, recargar y ver lo mismo, cambiar un precio, sumar un pack, apagar la clase suelta y el nombre vacío. A 1280 y a 390, sin scroll horizontal. Además, los tests de punta a punta contra dev (la lista entera, los 400 y lo que ve el sitio) y los del panel sin red.

**Falta:** lo mismo que Alumnos: el \`deploy.sh\` de la API y su migración en producción.

${comoQuedo('gimnasio', ['Sin planes: los sugeridos del rubro · 1280', 'planes-api-vacio-1280.webp'], ['Planes guardados en la API · 1280', 'planes-api-1280.webp'], ['Planes y precios · 390', 'planes-api-390.webp'])}`,
    archivos: [
      'apps/api/prisma/schema.prisma:4253',
      'apps/api/src/gimnasio/gimnasio.service.ts:56',
      'apps/api/src/gimnasio/gimnasio.service.ts:71',
      'apps/api/src/gimnasio/gimnasio-panel.controller.ts:34',
      'apps/api/src/gimnasio/gimnasio-publico.controller.ts:55',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:287',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:300',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:345',
      'apps/web/src/modules/gimnasio/admin/configuracion/Planes.tsx:28',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:266',
      'apps/api/test/gimnasio.e2e-spec.ts:113',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F19, slug: 'pases-y-renovacion', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Cada lugar dice cómo se paga: el pack se descuenta al reservar y renovar no pierde días',
    foco: 'Tarea del 19/11 del plan. Al anotar a alguien se dice cómo paga ese lugar (con su plan, aparte o como clase de prueba): el pack descuenta, la membresía cuenta su tope de la semana y, si el plan no alcanza, el panel dice por qué. Renovar la misma membresía la continúa.',
    que: `Hecha el 24 y el 25/11. Es lo que le da sentido a Alumnos y a Planes: que el plan se use.

**Cómo se cuenta un pack (sin tabla de movimientos)**

Cada reserva dice con qué se pagó en su campo libre, que el motor guarda sin interpretar: con el plan del alumno, aparte (se cobra en el gimnasio, como clase suelta) o como clase de prueba. Las clases usadas de un plan **se cuentan de sus reservas**: las que no se cancelaron. No hay un contador guardado aparte, así que no se puede desfasar de lo reservado: si la reserva se cancela, la clase vuelve sola; quien falta sin avisar la usó igual.

**Las reglas, en la API** (\`dominio/planes.ts\`, puras y con su test)

- **Con su plan:** entre los planes que valen ese día se usa primero el que vence antes. Un pack tiene que alcanzar para todos los lugares; una membresía cubre un lugar por clase y, si tiene tope, hasta sus clases de la semana.
- **Si no alcanza, no se reserva:** 409 con el motivo ya escrito para mostrar (venció, no le quedan clases, ya usó las de esa semana). El negocio puede anotarlo igual cobrándolo aparte.
- **Dos pedidos a la vez con la última clase de un pack:** entra uno solo. Anotar con plan, pasar un lugar al plan y asignar un plan toman antes el candado del alumno. Probado con cuatro pedidos simultáneos.
- **Doble clic:** el pedido lleva una clave por intento; repetirlo devuelve la misma reserva sin descontar dos veces.
- **La clase de prueba** es una sola vez por persona; si la cancela, puede volver a pedirla.
- **Renovar:** la misma membresía antes de que venza continúa (arranca al día siguiente de que termina la que tiene: no pierde días); otra membresía reemplaza a la anterior; un pack convive con lo que haya.

**En el panel**

- **Al anotar**, "Cómo paga" ya propone lo que corresponde: su plan si cubre esa clase (dice cuál y, si es un pack, cuántas le quedan); si no, aparte, con el precio de la clase suelta. Si tiene un plan y no se la cubre, una nota dice por qué y qué hacer: renovarlo, o anotarlo con un solo lugar si la membresía no cubre a quien lo acompaña.
- **En la lista de anotados**, un botón por persona dice cómo paga y deja corregirlo. Pasar un lugar del plan a aparte le devuelve la clase.
- **"Sin definir"** es el lugar de quien reservó desde el sitio o pasó solo de la lista de espera: se le dice cómo paga desde su fila. Sin sesión no se descuenta un pack con solo escribir un celular.
- **Dos personas que se llaman igual** se distinguen por el celular en la lista de "Anotar".
- **La ficha** muestra en el historial cómo se pagó cada clase, y "Quitar este plan" saca uno asignado por error (los lugares ya reservados con él siguen reservados).

**El manual que lee Orbi** suma "Cómo paga cada lugar" y los capítulos de Alumnos y de Planes y precios, con los nombres exactos de los botones.

**Cambió en lo compartido:** \`botonesQueFaltan\` (\`lib/manual/contrato.ts\`) acepta varias carpetas, y el contrato de los manuales de los módulos mira también las piezas del kit: la barra de guardar ("Guardar cambios", "Descartar") se ve en los tres paneles y hasta ahora no se podía nombrar en un manual. A Turnos y a Alquileres no les cambia nada de lo que ya tenían.

**Cómo se probó:** en el navegador contra la API local y la base de dev, a 1280 y a 390: definir tres lugares sin definir (con plan, aparte y prueba), anotar con un pack y verlo bajar de 8 a 7, pasarlo a aparte y verlo volver a 8, una membresía con un pack al lado (un lugar va con la membresía; dos, con el pack), la lista de espera que pasa sola y deja el lugar sin definir, renovar sin perder días y quitar un plan. Además, 30 tests de punta a punta contra dev, 110 del panel sin red y 17 del dominio.

**Falta:** el \`deploy.sh\` de la API y su migración en producción.

${comoQuedo('gimnasio',
    ['Anotar: el panel propone cómo paga · 1280', 'pases-anotar-1280.webp'], ['Cada lugar con cómo se paga · 1280', 'pases-clase-1280.webp'],
    ['Lugares sin definir (del sitio o de la espera) · 1280', 'pases-sin-definir-1280.webp'], ['Decir cómo paga un lugar · 1280', 'pases-como-paga-1280.webp'],
    ['Renovar la misma membresía: sigue sin perder días · 1280', 'pases-renovacion-1280.webp'], ['La clase en el celular · 390', 'pases-clase-390.webp'],
    ['Si el plan no cubre la clase, dice por qué · 390', 'pases-no-cubre-390.webp'], ['En oscuro · 390', 'pases-clase-oscuro-390.webp'])}`,
    archivos: [
      'apps/api/src/gimnasio/dominio/planes.ts:70',
      'apps/api/src/gimnasio/dominio/planes.ts:89',
      'apps/api/src/gimnasio/dominio/planes.ts:121',
      'apps/api/src/gimnasio/dominio/planes.ts:157',
      'apps/api/src/gimnasio/gimnasio.service.ts:216',
      'apps/api/src/gimnasio/gimnasio.service.ts:284',
      'apps/api/src/gimnasio/gimnasio.service.ts:339',
      'apps/api/src/gimnasio/gimnasio.service.ts:388',
      'apps/api/src/gimnasio/gimnasio-panel.controller.ts:84',
      'apps/api/src/gimnasio/README.md:20',
      'apps/web/src/modules/gimnasio/datos/index.ts:295',
      'apps/web/src/modules/gimnasio/datos/index.ts:697',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:247',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:518',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:350',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:391',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:75',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:341',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:513',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:198',
      'apps/web/src/modules/gimnasio/manual.ts:86',
      'apps/web/src/modules/gimnasio/manual.ts:169',
      'apps/web/src/lib/manual/contrato.ts:56',
      'apps/web/src/modules/orbi/manual/artefacto.test.ts:56',
      'apps/web/src/modules/gimnasio/datos/__tests__/pagos.test.ts:36',
      'apps/api/test/gimnasio.e2e-spec.ts:113',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F19, slug: 'los-tres-planes-al-dia', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: cómo viene cada plan: lo que espera confirmación y los atrasos, con su porqué',
    foco: 'Tarea del 19/11 del plan, con corte al 25/11. Turnos tiene 15 tareas documentadas sin confirmar y le faltan las tres del sitio; Alquileres muestra 14 atrasos porque fue primero con la estadía, que ya está en producción; Gimnasio quedó al día hasta el 19/11.',
    que: `Revisión de los tres planes de Módulos al **miércoles 25/11**. No toca el plan ni las entradas de Turnos ni de Alquileres: dice cómo están y qué le toca a cada uno.

Cómo se cuenta: una tarea del plan con fecha pasada y sin su entrada es un **atraso**; con su entrada, **espera la confirmación** de su responsable, que la tilda en su navegador.

| Módulo | Tocaban hasta el 25/11 | Con su entrada | Sin entrada |
|---|---|---|---|
| Turnos (Mateo) | 18 | 15 | 3 |
| Alquileres (Alan) | 17 | 3 | 14 |
| Gimnasio (Ale) | 18 | 14 | 4 |

**Turnos**

- Las 15 documentadas van del 05/11 al 19/11 del plan; sus entradas son del 13 al 24/11. El trabajo viene unos días corrido, pero completo y en orden.
- Sin entrada: las tres del sitio (elegir servicio y profesional, el calendario desde la disponibilidad, y retener y confirmar), del 23 al 25/11.
- **Le toca a Mateo:** confirmar las 15, y decir si el sitio mantiene sus fechas o las corre.

**Alquileres**

- Con entrada, las tres del arranque (el mapa, la capa de datos y los negocios de prueba).
- Los 14 atrasos tienen una explicación: **el orden cambió**. El plan iba de canchas (semana 2) a salones (semana 3) y después a la estadía (semana 4), con el sitio en la semana 5. Alan fue primero con la **estadía por noche, de punta a punta y a producción**: el primer negocio real desde Superadmin, su sitio público con el enlace personal, el precio por temporada en el motor y la prueba en producción. Son seis entradas del 18 al 24/11 que no están enlazadas a ninguna tarea del plan.
- Lo que el plan muestra atrasado y no se empezó: canchas (cinco tareas, del 09 al 13/11), salones (cinco, del 16 al 19/11) y la definición de cómo entran al backend los paquetes por salón y el alquiler por mes (06/11).
- Lo que figura atrasado y, por lo que dicen sus entradas, está hecho: las tres de estadía del 23 al 25/11. También hay partes del sitio (30/11 al 03/12) ya adelantadas para la estadía.
- **Reordenar el plan ya es una decisión abierta de Ale** desde el 18/11 ("lo que Alquileres le pide al backend compartido, y cómo se reordena su plan"). Su propuesta ordenaba canchas, salones y después la estadía; pasó al revés, así que ese punto hay que rehacerlo con lo hecho: la estadía primero y ya en producción, y canchas y salones con fechas nuevas. De esa misma decisión, varios puntos ya los resolvió Alan el 23/11 (el precio de la estadía en el servidor, el campo libre de la reserva y de la config, los bloqueos con el permiso de gestionar y las rutas de producción de Alquileres).
- **Le toca a Alan**, cuando el plan quede reordenado: enlazar sus entradas de estadía a las tareas que cubren. Mover una tarea de lugar cambia su número, así que conviene hacerlo de una sola vez.

**Gimnasio**

- Al día hasta el 19/11: Alumnos, Planes y los pases tienen su entrada desde hoy.
- Sin entrada: avisarles a Mateo y a Alan el arranque del ciclo (06/11: falta que los dos confirmen que lo vieron), las dos del sitio (23 y 24/11: el código y sus tests están en \`main\`; falta verlo en un navegador antes de darlas por hechas) y el enlace personal de la clase (25/11).

**Lo que apareció al revisar, y cruza a los tres:** el rubro principal de un negocio decide qué sitio y qué panel ve, y es el mismo campo que una tienda puede escribir a mano en su Configuración. Quedó como decisión abierta de Ale ("El rubro que decide el sitio se puede escribir a mano").

**Cómo se hizo:** contando en \`plan.ts\` las tareas con fecha hasta el 25/11 y cuáles tienen su entrada, y leyendo las entradas de noviembre de cada módulo.`,
    archivos: [
      'apps/web/src/modules/superadmin/modulos/plan.ts:119',
      'apps/web/src/modules/superadmin/modulos/plan.ts:190',
      'apps/web/src/modules/superadmin/modulos/plan.ts:108',
      'apps/web/src/modules/superadmin/modulos/decisiones.ts:345',
      'apps/web/src/modules/superadmin/Modulos.tsx:199',
    ],
  }),

  // ─── Ciclo 2 · Alquileres (Alan) ────────────────────────────────────────────
  entrada({
    modulo: 'alquileres', fecha: F18, slug: 'mapa-sobre-el-backend', tipo: 'tarea', quien: 'Alan',
    titulo: 'El mapa de Alquileres sobre el backend compartido: cada pantalla con su ruta y lo que falta',
    foco: 'Cada sección del panel y cada página del sitio de Alquileres, en sus tres modos (canchas, salones, estadía), con la ruta de /reservas que la cubre, y los 18 faltantes del backend con su propuesta. Lo compartido se habla con Ale antes de tocarlo.',
    que: `Tarea del 05/11 del plan, hecha el 18/11 (casi dos semanas tarde contra el plan). El diseño completo está en \`docs/superpowers/specs/2026-11-18-alquileres-sobre-el-backend-design.md\`; esto es el resumen.

**Panel, común a los tres modos** (rutas \`/api/v1/reservas/...\`, sesión del panel):

| Sección | Lee | Escribe | Estado |
|---|---|---|---|
| Reservas o Calendario | \`GET /reservas\` (en tramos de 90 días), \`GET /:id\` | \`confirmar\`, \`completar\`, \`ausente\`, \`cancelar\`, \`reprogramar\`, \`nota\` | Cubre |
| Nueva reserva a mano | \`GET /disponibilidad\` o \`/noches\` | \`POST /reservas\` | Cubre; el canal → F8 |
| Qué hay libre | \`/disponibilidad\`, \`/rango\`, \`/noches\` | — | Cubre |
| Clientes o Huéspedes | Las reservas, por persona | — | Parcial → F13 |
| Ingresos | \`GET /resumen\` y las reservas | \`POST /:id/pago\` | Parcial: sin canal ni Airbnb |
| Reglas de reserva | \`GET /config\` | \`PUT /config\` | Parcial → F11 |
| Bloqueos | \`GET /bloqueos\` | \`POST\`, \`DELETE /bloqueos\` | Cubre; los del .ics → F9 |
| Recordatorios y mensajes | — | — | Falta → F10 |
| Pagos y señas | \`GET /config\` | \`PUT /config\` | Parcial → F11 y F15 |
| Calendarios (.ics) | — | — | Falta: hoy simulado → F9 |
| Configuración → Equipo | Miembros de Órbita | — | Parcial → F12 |

**Panel, por modo:** canchas, extras y salones cubren (recursos \`CANCHA\` y \`SALON\`; los extras de la demo son del negocio y el motor los tiene por recurso). Faltan los precios por horario (F2), los paquetes (F3), las temporadas (F4) y el alquiler por mes (F5). Las propiedades cubren lo de reservar (\`ALOJAMIENTO\` con check-in, check-out y noches mínimas en \`datos\`).

**Sitio** (\`/api/v1/storefront/:slug/reservas/...\`): portada, reserva de cancha y Mi reserva cubren; la de salón y la de estadía, parciales (F3, F4, F6, F15); Mis reservas con sesión falta (F14). La página \`/mi-reserva/<token>\` no existe todavía y los emails ya apuntan ahí.

**Lo que el backend no cubre.** (c) = compartido: lo decide Ale, está en su decisión abierta del 18/11.

1. **Rubro:** como Turnos, \`industry: "alquileres"\` y \`subrubros\`. Sin migración.
2. **Precios por horario** de las canchas: el cálculo al servidor (c).
3. **Paquetes por salón:** cada paquete es un servicio limitado a su salón. Probablemente sin tocar lo compartido.
4. **Temporadas, fin de semana y limpieza:** el cálculo al servidor (c).
5. **Por mes:** mismo alojamiento con \`modalidad: "mes"\`; lo de menor prioridad (c).
6. **\`datos\` en la reserva** para el evento, los huéspedes, el canal y el depósito (c, migración).
7. **Depósito de garantía:** se registra en \`datos\` de la reserva.
8. **Canal de cada reserva** y el resumen por canal (c).
9. **Calendarios externos de verdad** (c, migración y sincronización).
10. **Plantillas de mensajes:** \`datos\` en la config, igual que pide Turnos (c).
11. **Formas de pago y alias:** en la misma \`datos\`. En la primera versión la seña es un porcentaje del total y se pierde o no.
12. **Roles:** los bloqueos piden \`reservas.config\`; propuesta: pasarlos a \`manage\` (c).
13. **Clientes** y 14. **Mis reservas con sesión:** los mismos faltantes de Turnos, una sola solución (c).
15. **Seña online con Mercado Pago y devolución:** la decisión abierta de Ale del 03/11 (c).
16. **Recordatorio del día anterior:** idem (c).
17. **Ficha de Google Maps:** pieza transversal (c).
18. **Ingresos de Airbnb** por el CSV: tabla propia de Alquileres.

**Lo que falta del lado del front:** las rutas de producción (igual que Turnos, una solución para los tres) y el "hoy" fijo de la demo (\`HOY = 2026-11-14\`).`,
    archivos: [
      'apps/api/src/reservas/reservas-panel.controller.ts:22',
      'apps/api/src/reservas/reservas-publico.controller.ts:29',
      'apps/api/src/reservas/dominio/precio.ts:1',
      'apps/api/src/reservas/reservas-catalogo.service.ts:36',
      'apps/web/src/modules/alquileres/admin/navegacion.ts:1',
      'apps/web/src/modules/alquileres/datos/index.ts:1',
      'apps/web/src/lib/reservas/estadia.ts:1',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F18, slug: 'capa-de-datos-por-origen', tipo: 'tarea', quien: 'Alan',
    titulo: 'El panel de Alquileres lee de un origen: la demo o la API de reservas',
    foco: 'Panel.tsx ya no llama a useNegocio(): le pide sus datos al origen del contexto. Por defecto la demo, así /alquileres-demo queda igual; el origen de la API trae el negocio, los recursos del modo, las reservas y los bloqueos, y por ahora solo lee.',
    que: `Tarea del 06/11 del plan, hecha el 18/11. Mismo patrón que Turnos, sin importarlo (los módulos no se importan entre sí).

- **El origen** (\`datos/origen/index.ts\`): \`useDatos()\` devuelve el negocio, las reservas, los clientes, si ya llegó, el error y las siete escrituras con las mismas firmas que el almacén de la demo. El panel lo toma del contexto; el de un negocio real monta \`<OrigenAlquileresProvider origen={origenApi}>\`.
- **La demo** (\`demo.ts\`) envuelve \`useNegocio()\` tal cual. Hay un test que la compara con el almacén en los tres modos, y se probó a mano en el navegador (los tres modos y quitar un bloqueo).
- **La API** (\`api.ts\`): el negocio y su modo salen de \`/business\` (el primer subrubro de Alquileres); los recursos activos del modo, los servicios (paquetes), los bloqueos y las reservas de medio año para cada lado (también las de un recurso desactivado), en tramos de 90 días pedidos de a uno por el límite de 60 pedidos por minuto. El panel no reescribe la URL hasta que llegan los datos (antes, un link a Propiedades terminaba en Reservas mientras cargaba). Sin config de Alquileres, el panel lo dice y ofrece Reintentar. Las escrituras todavía no llegan a la API: el panel lo avisa arriba.
- **Las traducciones** (\`mapear.ts\`, con 21 tests): fechas de Argentina, estados (VENCIDA no se muestra; AUSENTE va como cancelada hasta que Ingresos lo resuelva), la apertura con el lunes en 0, un bloqueo de todo el negocio repartido en cada unidad, clientes sin ficha por teléfono, email o nombre, y lo que la API no guarda con su valor de fábrica (mensajes, pagos, equipo, calendarios).
- **Para probarlo:** \`/panel/alquileres\` en local (no existe en producción), con los negocios de prueba de la entrada de hoy.
- **Verificado:** typecheck y eslint de \`apps/web\` sin errores, tests de Alquileres en verde (47), y por un script las seis rutas que usa el origen con los tres dueños de prueba. El panel con datos reales no se vio pintado: el navegador de la sesión no dejaba abrir el subdominio ni llamar a la API local.`,
    archivos: [
      'apps/web/src/modules/alquileres/datos/origen/index.ts:1',
      'apps/web/src/modules/alquileres/datos/origen/demo.ts:1',
      'apps/web/src/modules/alquileres/datos/origen/api.ts:58',
      'apps/web/src/modules/alquileres/datos/origen/mapear.ts:256',
      'apps/web/src/modules/alquileres/datos/origen/__tests__/mapear.test.ts:1',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:79',
      'apps/web/src/pages/panel/alquileres.tsx:1',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F18, slug: 'negocios-de-prueba', tipo: 'tarea', quien: 'Alan',
    titulo: 'Un negocio de prueba por modo de Alquileres en la base de dev',
    foco: 'pnpm seed:alquileres-prueba arma en dev canchas-prueba, salones-prueba y cabanas-prueba, con su config de Alquileres, bloqueos y reservas en todos los estados alrededor de hoy. Solo corre contra dev y se puede repetir.',
    que: `Tarea del 05/11 del plan, hecha el 18/11. El plan pedía un negocio con una cancha; como cada negocio tiene un solo modo, son tres:

| Negocio | Subrubro | Qué tiene |
|---|---|---|
| \`canchas-prueba\` | canchas | 4 canchas por hora con extras, unas 800 reservas (60 días atrás y 45 adelante: el panel las trae de a 100 y la API limita a 60 pedidos por minuto) |
| \`salones-prueba\` | salon-cumples | 2 salones por bloque con 2 paquetes cada uno (servicios del salón), unas 220 reservas |
| \`cabanas-prueba\` | cabana | 3 propiedades por noche (check-in 14:00, check-out 10:00, dos noches mínimas), unas 75 estadías |

- Reservas entre 90 días atrás y 90 adelante (canchas, menos), sin pisarse, con seña del 30 %: las pasadas completadas, algunas ausentes o canceladas; las que vienen confirmadas, pendientes o canceladas. No hay retenidas ni vencidas.
- Un par de bloqueos por negocio (uno de todo el negocio en canchas y salones, uno por propiedad en cabañas).
- **Para entrar:** \`dueno@<slug>.invalid\`, con la contraseña de \`ALQUILERES_PRUEBA_PASSWORD\` del \`.env\` local de \`apps/api\` (no se imprime ni se commitea).
- **Verificado:** el seed corrido dos veces contra dev con los mismos números, y login como los tres dueños con las rutas del panel respondiendo.`,
    archivos: [
      'apps/api/prisma/seed-alquileres-prueba.ts:1',
      'apps/api/package.json:22',
      'apps/web/src/pages/panel/alquileres.tsx:1',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F18, slug: 'estadia-para-el-dueno-chico', tipo: 'decisión', quien: 'Alan',
    titulo: 'La estadía apunta al dueño chico: Airbnb por calendario y CSV, Google Maps, seña online y estadísticas',
    foco: 'Para la cabaña o el depto chico (Iguazú y lugares así), un solo panel que junta lo que entra por WhatsApp, Airbnb y el sitio propio, sin channel managers ni Booking. Airbnb no tiene API abierta: va por calendario .ics y el CSV de ganancias.',
    que: `Alan definió el 18/11 hacia dónde va el modo estadía, con una investigación de qué permiten Airbnb y Google. Es lo nuevo que se suma al plan del ciclo (que solo pedía llevar la estadía al backend), así que el cuándo lo ve Ale.

- **Airbnb no tiene API abierta:** solo la usan unas 40 empresas aprobadas, sin admisión abierta. Desde Órbita no se pueden subir fotos, cambiar precios ni leer mensajes de Airbnb. Sí se puede, como cualquier anfitrión: sincronizar el calendario \`.ics\` en las dos direcciones e importar el CSV de ganancias.
- **Google Business Profile sí tiene API:** fotos, reseñas (leer y responder) y métricas (vistas, llamadas, clics al sitio, "cómo llegar"). Pide que Órbita solicite el acceso una vez (unas dos semanas de revisión) y que cada dueño conecte su ficha. Aparecer en el buscador de alojamientos de Google con precio no se puede: no acepta dueños individuales.
- **Mercado Pago** ya está conectado por negocio en Ventas: la seña online reusa eso.`,
    decision: 'La estadía es para el dueño chico y se arma sobre la demo de Alquileres. Airbnb: calendario sincronizado en las dos direcciones y el CSV de ganancias importado; las fotos y precios de Airbnb se siguen editando en Airbnb, y una estadía de Airbnb nunca se carga a mano como reserva. Google Maps: fotos, reseñas y métricas desde el panel, como pieza común de Órbita. Sitio propio: seña online con Mercado Pago; sin Mercado Pago, seña por transferencia que el dueño registra, y una reserva con la seña sin pagar la libera el dueño (no vence sola). Estadísticas: ocupación, ingresos, precio promedio por noche y de dónde vienen las reservas, junto a los números de Google. Fuera: channel managers, Booking y el buscador de alojamientos de Google.',
    porque: 'Un depto chico en Iguazú no está en Booking: como mucho en Airbnb y en Google Maps, y las reservas le llegan por WhatsApp. Un intermediario certificado (lo único que permite manejar Airbnb por API) cobra por propiedad y por mes, y se come el margen de un dueño chico; lo que más le importa, no reservar dos veces lo mismo y ver sus números, sale con lo gratis. La seña la libera el dueño porque un vencimiento automático puede borrar la reserva de alguien que transfirió y el dueño no lo registró a tiempo. Alan pidió que el resto de las decisiones de diseño las tome Claude con sus recomendaciones; están marcadas así en el documento de diseño.',
    archivos: [
      'apps/web/src/modules/alquileres/admin/configuracion/Calendarios.tsx:1',
      'apps/web/src/lib/reservas/ics.ts:1',
      'apps/api/src/mercadopago/mercadopago.service.ts:388',
      'apps/api/src/reservas/reservas.service.ts:100',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F19, slug: 'servicios-sobre-la-api', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Servicios del panel de Turnos guarda en la API: crear, editar, pausar y borrar',
    foco: 'Es la primera sección del panel que escribe en el backend. En el panel de un negocio real, crear, editar, pausar, reanudar y borrar un servicio va a /reservas/servicios, y el panel cambia recién cuando la API dice que sí. Si dice que no (un nombre repetido, sin permiso), el aviso muestra su mensaje y nada cambia. En /turnos-demo todo sigue igual.',
    que: `Tarea del 09/11 del plan, hecha el 19/11.

**El origen guarda** (\`datos/origen/index.ts\`). \`OrigenTurnos\` suma \`servicios\`: crear, editar y borrar. Pausar es editar con \`pausado\`. Cada escritura devuelve el servicio como quedó guardado, y al crear viene con el id que le dio la API.

- **En la demo** (\`demo.ts\`) el servicio vuelve como vino y queda en el estado del panel. Los pausados se siguen anotando en el navegador, porque es lo que lee el sitio de la demo.
- **En la API** (\`api.ts\`) va a \`POST\`, \`PUT\` y \`DELETE /reservas/servicios\`, que piden el permiso \`reservas.config\`. Se mandan siempre todos los campos que maneja el panel (nombre, duración, precio, reserva online y activo), así editar no deja nada viejo. Uno nuevo va con \`orden\` al final de la lista: si no, la API lo deja en 0 y aparecía segundo. Borrar es una baja: las reservas ya dadas conservan la foto del servicio.

**El panel espera a la API** (\`PanelTurnos.tsx\`). Guardar, pausar y borrar esperan la respuesta y recién ahí cambian la lista. Si falla, el aviso dice qué no se hizo con el mensaje de la API ("Ya tenés un servicio con ese nombre.") y la lista queda como estaba. La regla de no pausar el único servicio activo sigue antes de llamar a la API.

**Probado contra la API local**, con el negocio de prueba y la sesión del dueño, con los mismos datos que manda el panel:

- crear "Diseño de barba" (queda al final y con la ñ bien guardada);
- editar duración, precio y reserva online;
- pausar, que lo saca de la lista del sitio, y reanudar, que lo devuelve;
- un nombre repetido sin importar mayúsculas, que da 400;
- borrar, que lo saca también de la lista con los pausados;
- sin sesión, que da 401.

**Lo que queda para otras tareas:**

- **Qué profesional hace cada servicio** (\`recursoIds\`): va con la tarea de Equipo.
- **La descripción y reordenar la lista:** el panel no las tiene todavía.
- **El sitio de Turnos:** sigue con los datos de la demo hasta la semana 4. Lo que el panel guarda ya sale en la lista pública de la API (\`/storefront/:slug/reservas/servicios\`), que es la que va a leer.

**Verificado:** typecheck y eslint de \`apps/web\` sin errores y los tests de Turnos en verde (30, 3 nuevos sobre lo que se manda y lo que vuelve). El panel no se abrió a mano en el navegador.`,
    archivos: [
      'apps/web/src/modules/turnos/datos/origen/index.ts:62',
      'apps/web/src/modules/turnos/datos/origen/demo.ts:51',
      'apps/web/src/modules/turnos/datos/origen/api.ts:117',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:99',
      'apps/web/src/modules/turnos/datos/origen/__tests__/api.test.ts:49',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:342',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F19, slug: 'equipo-y-espacios-sobre-la-api', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Equipo y Espacios de Turnos guardan sus agendas en la API',
    foco: 'En el panel de un negocio real, la agenda de quien atiende (Equipo, en los rubros por profesional) y cada cabina o consultorio (Espacios, por sala) se guardan en /reservas/recursos, con sus días y su horario propio. La disponibilidad del sitio lo respeta en el acto. Lo que la API todavía no guarda (el email, el teléfono, cómo cobra cada uno, los roles y quien no atiende) queda en el panel, y el aviso lo dice.',
    que: `Tareas del 10/11 (Equipo) y del 11/11 (Espacios) del plan, hechas juntas el 19/11 porque las dos son agendas de la misma ruta.

**El origen guarda agendas** (\`datos/origen/index.ts\`, \`agendas\`): crear, editar y borrar, con el rubro (dice si es PROFESIONAL o ESPACIO) y la semana del negocio. En la demo la agenda vuelve como vino; en la API va a \`POST\`, \`PUT\` y \`DELETE /reservas/recursos\`.

**Cómo se traduce una agenda** (\`mapear.ts\`):

- **El horario:** si atiende todos los días que abre el negocio y sin horario propio, va \`null\`. Así un cambio de horario del negocio le llega sola. Si no, va día por día lo que de verdad atiende: el horario del negocio recortado a sus días y a su horario propio. El panel lo vuelve a leer igual.
- **El rol, el color y el rol del equipo** van en \`datos\` (\`rol\`, \`color\`, \`rolId\`), porque la API no los tiene como campos. Al recargar, cada persona vuelve con su rol (aprendiz, colorista, dueño) si es uno de fábrica; si no, como "Profesional".
- **Lo que no se manda al editar:** \`orden\` ni \`memberId\`, así quedan como estaban. Una agenda nueva va al final de la lista.

**El panel espera a la API** (\`PanelTurnos.tsx\`), igual que en Servicios:

- **Sumar o editar a alguien que atiende** guarda su agenda y recién ahí lo muestra.
- **Sacarle la agenda o sacarlo del equipo** borra su agenda. Si tiene turnos por delante, la API no deja: el aviso dice cuántos ("Tiene 70 reservas por delante. Movelas o cancelalas antes de borrarlo.") y nada cambia.
- **Cambiarle el nombre a un rol** actualiza el rótulo en las agendas de quienes lo tienen.
- **Espacios:** crear, editar y borrar un espacio va por el mismo camino.

**Lo que queda en el panel** (faltante 4 del mapa: las cuentas del equipo): el email, el teléfono, cómo cobra cada uno, los roles propios y la gente que no atiende (recepción, encargados). Con la API, el aviso al guardar lo dice: "Su agenda quedó guardada. La invitación y sus datos llegan con las cuentas del equipo.", o "Por ahora queda solo en este panel…" para quien no atiende. En la demo los avisos son los de siempre.

**El negocio de prueba** ahora guarda el rol del equipo en cada agenda: la primera es la del dueño.

**Probado contra la API local**, con el negocio de prueba y los mismos datos que manda el panel:

- **Sumar a alguien con el horario del negocio:** su agenda queda sin horario propio, al final y con su rol en \`datos\`. El sitio le ofrece 16 franjas el martes (de 9 a 19:30).
- **Pasarlo a "martes y jueves de 16 a 20":** el martes quedan 8 franjas, desde las 16, y el miércoles aparece cerrado.
- **Borrar una agenda con turnos por delante:** la API la rechaza con su mensaje.
- **Borrar una agenda sin turnos:** se borra, y el sitio deja de ofrecerla.
- **Espacios:** un espacio (ESPACIO) se crea y se borra.
- **Sin sesión:** la API rechaza el pedido.

**Lo que no entra en esta tarea:**

- **Qué servicios hace cada profesional** (\`recursoIds\` del servicio): el panel todavía no tiene dónde elegirlo.
- **Pausar a alguien sin sacarle la agenda:** tampoco tiene botón. Hoy se le cambian los días que atiende.
- **Un horario distinto en cada día:** sigue sin entrar, porque el panel maneja un solo horario por agenda.

**Verificado:** typecheck y eslint de \`apps/web\` sin errores y los tests de Turnos en verde (33, 3 nuevos). El panel no se abrió a mano en el navegador.`,
    archivos: [
      'apps/web/src/modules/turnos/datos/origen/index.ts:79',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:99',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:110',
      'apps/web/src/modules/turnos/datos/origen/api.ts:136',
      'apps/web/src/modules/turnos/datos/origen/demo.ts:56',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:378',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:411',
      'apps/web/src/modules/turnos/datos/origen/__tests__/api.test.ts:82',
      'apps/api/prisma/seed-turnos-prueba.ts:175',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F23, slug: 'horarios-y-feriados-sobre-la-api', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Horarios, feriados y vacaciones de Turnos guardan en la API',
    foco: 'En un negocio real, Configuración → Horarios guarda la semana en la config de Turnos, y los feriados, los días con otro horario y las vacaciones como bloqueos. La disponibilidad del sitio cambia en el acto. Quien tiene horario propio se recorta al del negocio, porque la API no los cruza, y si alguien se quedaría sin días no se guarda nada. Los turnos ya dados en un día cerrado no se cancelan: el aviso lo dice.',
    que: `Tarea del 12/11 del plan, hecha el 23/11.

**La semana** va a \`PUT /reservas/config\`. La API usa el horario propio de una agenda tal cual, sin cruzarlo con el del negocio, y el panel promete que el propio va "dentro" del otro. Entonces, al guardar:

- **Se recortan** día por día las agendas con horario propio. Si el sábado pasa a abrir solo a la mañana, a quien atendía el sábado a la tarde se le saca ese día.
- **Si alguien se quedaría sin ningún día,** no se escribe nada y el aviso dice quién y qué hacer. La API no acepta una agenda sin días.
- **El recorte no vuelve solo:** si después el negocio agranda el horario, esa agenda hay que volver a abrirla desde Equipo. Resolverlo de fondo es cruzar los dos horarios en la disponibilidad, que es código compartido: queda para hablar con Ale.

**Feriados y vacaciones** van a \`/reservas/bloqueos\`, sin recurso (tapan a todas las agendas):

| En la pantalla | En la API |
|---|---|
| Cerrado | Un bloqueo de 00:00 a 24:00 |
| Otro horario | Dos bloqueos: lo de antes y lo de después de ese horario |
| Vacaciones | Un bloqueo de varios días, con el aviso en el motivo (marca \`Vacaciones · \`) |

- **"Otro horario" solo achica.** Un bloqueo saca horas, no agrega: tiene que estar dentro de lo que abre ese día, y un día cerrado no se puede abrir así. El panel lo avisa antes de guardar.
- **Se reemplaza solo lo que cambió,** creando primero y borrando después: si algo falla en el medio, sobra un cierre en lugar de quedar abierto un feriado. En ese caso la pantalla vuelve a traer lo guardado.
- **Los bloqueos que no tienen una de estas formas** (de un solo recurso, un rato suelto) no se muestran ni se tocan.
- **Los turnos ya dados** en un día que se cierra no se cancelan. El aviso dice que hay que moverlos o cancelarlos desde la Agenda.

**En la demo** no cambia nada: la semana sigue en el navegador y los días especiales en memoria.

**Probado contra la API local**, con el código real del panel y el negocio de prueba:

- **Sábado solo a la mañana:** Martín pasa de 16 a 8 franjas. Nico, que atendía de 16 a 20, queda de lunes a viernes y el sábado cerrado.
- **Un horario que dejaría a Nico sin días:** no se guarda, el aviso lo nombra y la config queda intacta.
- **Feriado:** el martes queda sin franjas.
- **Otro horario de 10 a 12:** el miércoles quedan 4 franjas, de 10:00 a 11:30.
- **Vacaciones de tres días:** sin franjas.
- **Al volver a leer** aparecen igual, y guardar sin cambios no toca los bloqueos.
- **Quitar el feriado y las vacaciones** devuelve las 16 franjas.

**Lo que queda para otras tareas:**

- **El aviso de vacaciones en el sitio:** la API pública no expone los bloqueos. Se resuelve con el sitio, en la semana 4.
- **La agenda del panel** todavía no pinta los feriados ni avisa cuáles turnos caen adentro: va con la tarea de la agenda.

**Verificado:** typecheck y eslint de \`apps/web\` sin errores y los tests de Turnos en verde (45, 12 nuevos). El panel no se abrió a mano en el navegador.`,
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/Horarios.tsx:95',
      'apps/web/src/modules/turnos/admin/configuracion/Horarios.tsx:180',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:603',
      'apps/web/src/modules/turnos/datos/origen/index.ts:105',
      'apps/web/src/modules/turnos/datos/origen/api.ts:146',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:82',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:142',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:207',
      'apps/web/src/modules/turnos/datos/origen/__tests__/horarios.test.ts:1',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F23, slug: 'reglas-sobre-la-api', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Reglas de reserva de Turnos guardan en la API',
    foco: 'En un negocio real, Reglas de reserva lee y guarda en la config de Turnos lo que la API ya sabe aplicar: anticipación, margen, confirmación, seña en porcentaje, cancelación, reprogramación, tope por persona y lista de espera. Una reserva del sitio las respeta en el acto. Lo que la API no tiene (la grilla, la seña fija, elegir profesional, la tolerancia, los datos pedidos, la cuenta de clientes) queda sin guardar, y la pantalla lo dice. Con esto se cierra la semana 2 del plan.',
    que: `Tarea del 13/11 del plan, hecha el 23/11.

**Qué se guarda en la API** (\`PUT /reservas/config\`, sin tocar el horario):

| En la pantalla | En la config |
|---|---|
| Anticipación mínima y máxima | \`anticipacionMinimaMinutos\`, \`anticipacionMaximaDias\` |
| Margen entre turnos | \`margenMinutos\` |
| Confirmación | \`confirmacion\` |
| Seña en porcentaje | \`senaPorcentaje\` (sin seña es 0) |
| Se cancela sin cargo | \`cancelacionHastaHoras\` |
| Reprogramar: hasta cuándo y cuántas veces | \`reprogramacionHastaHoras\`, \`reprogramacionesMaximas\` (sin reprogramar es 0) |
| Turnos activos por persona | \`maximoActivasPorCliente\` |
| Lista de espera | \`listaDeEspera\` |

**Lo que todavía no se guarda** (faltante 2 del mapa, lo decide Ale): cada cuánto arrancan los horarios, la seña de monto fijo, pedir seña a quien faltó, elegir profesional y "Cualquiera", el tiempo para aceptar un lugar de la lista de espera, qué pasa con la seña fuera de plazo, la tolerancia, los datos del paciente y la cuenta de clientes. Con la API:

- La barra de guardar y el aviso dicen qué no se guarda.
- La seña de monto fijo no deja guardar, porque el sitio cobraría otra cosa.
- Estos valores no se escriben en el navegador, para que un negocio real no se mezcle con la demo.

**Alcance en salud** (decisión del 15/11): "Motivo de la consulta" ahora arranca apagado en los 11 rubros de salud, también en la demo, y su ayuda pide que no se escriba un diagnóstico.

**Probado contra la API local**, con el código real del panel y el negocio de prueba:

- **Guardar** anticipación de 2 días a 21, margen, seña del 30%, confirmación manual, sin reprogramar y sin lista de espera: la config pública del sitio las muestra y el horario no cambia.
- **Retener para mañana:** rechazado ("Hay que reservar con al menos 2 días de anticipación.").
- **Retener a 30 días:** rechazado ("Se puede reservar hasta 21 días adelante.").
- **Retener a 17 días:** entra, con precio de $12.000 y seña de $3.600.
- **Al terminar** se restauraron las reglas originales y se volvió a sembrar el negocio.

**Verificado:** typecheck y eslint de \`apps/web\` sin errores y los tests de Turnos en verde (48, 3 nuevos). El panel no se abrió a mano en el navegador.`,
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/Reservas.tsx:82',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:254',
      'apps/web/src/modules/turnos/datos/origen/index.ts:115',
      'apps/web/src/modules/turnos/datos/origen/api.ts:186',
      'apps/web/src/modules/turnos/datos/origen/__tests__/reglas.test.ts:1',
    ],
  }),

  // ─── Alquileres en producción (Alan, 23/11) ─────────────────────────────────
  entrada({
    modulo: 'alquileres', fecha: F23, slug: 'demo-en-produccion-para-superadmin', tipo: 'tarea', quien: 'Alan',
    titulo: 'La demo de Alquileres se puede ver en producción, solo como superadmin',
    foco: 'Las seis páginas de /alquileres-demo dejaron de dar 404 en producción y pasan por una compuerta: en desarrollo se ven sin más; en producción piden sesión de superadmin. Llevan noindex y están fuera de robots.txt.',
    que: `Etapa 0 del plan para probar Alquileres en producción (\`docs/superpowers/plans/2026-11-23-alquileres-en-produccion.md\`), pedido de Alan del 23/11.

- **La compuerta** (\`modules/alquileres/demo/SoloEquipo.tsx\`): envuelve las seis páginas. En producción (y en staging) usa \`RequireAuth\` de superadmin: sin sesión, el servidor devuelve solo la pantalla de carga y manda al login.
- **Buscadores:** \`noindex\` en todas y \`/alquileres-demo\` en el \`Disallow\` de \`robots.txt\`.
- **Cómo entrar:** el botón "Abrir la demo" de esta pantalla (Módulos → Alquileres), o \`/alquileres-demo\`.
- **Resguardo:** un test recorre \`pages/alquileres-demo\` y falla si una página no pasa por la compuerta.
- **Verificado:** con un build de producción y en orbita.site sin sesión, el HTML no trae nada de la demo. La entrada con sesión de superadmin no se probó en la sesión de trabajo: la confirma Alan.

Si Turnos o Gimnasio quieren abrir la suya, es la misma pieza.`,
    archivos: [
      'apps/web/src/modules/alquileres/demo/SoloEquipo.tsx:1',
      'apps/web/src/modules/alquileres/demo/acceso.ts:1',
      'apps/web/src/modules/alquileres/demo/__tests__/acceso.test.ts:1',
      'apps/web/src/pages/alquileres-demo/panel.tsx:1',
      'apps/web/src/pages/robots.txt.ts:36',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F23, slug: 'negocio-real-de-estadia', tipo: 'tarea', quien: 'Alan',
    titulo: 'El primer negocio real de Alquileres: se crea desde Superadmin y su panel guarda en la API',
    foco: 'Desde Módulos → Alquileres se crea un negocio de alojamiento por noche (oculto de buscadores, con cortesía). Su dueño entra a <slug>.orbita.site/panel y carga propiedades, precios, reglas, reservas a mano y bloqueos, que se guardan en el motor de reservas. El alta pública sigue en "Próximamente".',
    que: `Etapa 1 del plan para probar Alquileres en producción, pedido de Alan del 23/11. Ale aprobó tocar \`/panel\` (dato de Alan).

**Crear el negocio** (solo superadmin): \`POST /platform/businesses/alquileres\`. Arma lo mismo que el alta (sucursal, roles con permisos, dueño, configs) con \`industry: "alquileres"\` y el rubro en \`subrubros\`, \`hiddenFromSearch\`, cortesía por un año y la config de reservas con confirmación manual. Queda en el log de superadmin, sin la contraseña. Por ahora, solo rubros de alojamiento por noche.

**Rutas:** \`/panel\` manda a los negocios de Alquileres a \`/panel/alquileres\` (\`lib/reservas/destinoPanel.ts\`); para Tienda no cambia nada. Turnos y Gimnasio pueden sumar su rubro en ese mismo archivo.

**El panel escribe** (\`datos/origen/escribir.ts\` y \`escriturasDe\` en \`api.ts\`):

| Sección | Qué guarda |
|---|---|
| Propiedades | Crear, editar y quitar recursos \`ALOJAMIENTO\` |
| Precios | El precio por noche de cada propiedad |
| Reglas de reserva | Plazo de cancelación, noches mínimas, entrada y salida |
| Pagos y señas | Porcentaje de seña y si se devuelve |
| Calendario | Reserva a mano (con "ya pagó la seña"), registrar seña y saldo, confirmar, marcar realizada y cancelar |
| Bloqueos | Bloquear y liberar fechas |

Después de cada escritura el panel vuelve a cargar; si la API rechaza algo (noches recién tomadas, fechas bloqueadas), muestra su mensaje en vez de "guardado".

**Lo que el panel real todavía no muestra:** Mensajes, Calendarios (.ics), Configuración y Equipo, alquiler por mes, temporadas, recargo de fin de semana, limpieza y la carga de fotos (va una de ejemplo). El precio es fijo por noche porque es lo que el servidor calcula hoy; lo demás llega con los cambios del motor. Canchas y salones siguen en la demo.

**Decisiones de esta etapa:**
- El dueño entra con la contraseña que elige el superadmin, sin cambio forzado: esa pantalla hoy vive en el panel de Tienda (Mi perfil).
- Un bloqueo de fechas ocupa lo mismo que una estadía (de la hora de entrada del primer día a la de salida del último): quien sale el día que empieza el bloqueo no choca, y el último día queda libre para que entre otro.
- El panel real usa el día de hoy; la demo sigue con su día fijo.

**Verificado:** tests del front (1.392) y de la API en verde; contra la base de dev, un negocio creado con el servicio y, como su dueño, todas las escrituras del panel por la API (propiedad, config, reserva de 3 noches a $270.000 con seña de $135.000, 409 al pisar noches, pago, confirmar, bloqueo, cancelar). En local, con un Chrome sin ventana a 390 px: el dueño entra, \`/panel\` lo lleva a \`/panel/alquileres\`, agrega una propiedad, ve "Cambios guardados" y la propiedad sigue ahí al recargar. En producción lo prueba Alan.`,
    archivos: [
      'apps/api/src/platform/negocios-alquileres.service.ts:1',
      'apps/api/src/platform/platform.controller.ts:222',
      'apps/api/test/unit/platform.negocio-alquileres.unit-spec.ts:1',
      'apps/web/src/modules/superadmin/CrearNegocioAlquileres.tsx:1',
      'apps/web/src/lib/reservas/destinoPanel.ts:1',
      'apps/web/src/pages/panel/alquileres.tsx:1',
      'apps/web/src/modules/alquileres/datos/origen/escribir.ts:1',
      'apps/web/src/modules/alquileres/datos/origen/api.ts:117',
      'apps/web/src/modules/alquileres/admin/navegacion.ts:43',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F23, slug: 'sitio-publico-de-estadia', tipo: 'tarea', quien: 'Alan',
    titulo: 'El sitio público de un negocio de estadía reserva de verdad',
    foco: 'En <slug>.orbita.site, un negocio de Alquileres muestra su sitio de reservas en lugar de la tienda: propiedades con su precio y sus noches ocupadas, pedido de reserva sin registrarse y un enlace personal para verla o cancelarla. Todavía no cobra online: la reserva queda pendiente y el dueño la confirma desde el panel cuando recibe la seña.',
    que: `Etapa 2 del plan para probar Alquileres en producción (\`docs/superpowers/plans/2026-11-23-alquileres-en-produccion.md\`). Solo alojamiento por noche.

**Qué ve cada negocio.** La config pública del sitio (\`GET /storefront/:slug\`) ahora trae el rubro (\`industry\` y \`subrubros\`). Con "alquileres", la portada es el sitio de reservas; con cualquier otro rubro, o si el dato no llegó, la tienda de siempre. \`/reserva\` y \`/mi-reserva/<token>\` dan 404 en un negocio que no es de Alquileres.

**Las pantallas son las de la demo** (\`modules/alquileres/storefront\`), con otro origen de datos y otros links: un contexto (\`rutas.ts\`) le dice a cada una si está en la demo o en un sitio real.

| En el sitio | De dónde sale |
|---|---|
| Nombre, logo, WhatsApp y alias | La config pública de la tienda |
| Seña, cancelación y si confirma el dueño | \`GET .../reservas/config\` |
| Propiedades | \`GET .../reservas/recursos\` |
| Noches ocupadas | \`GET .../reservas/disponibilidad/noches\`, hasta un año, en pedidos de 180 días |
| Reservar | \`POST .../reservas/reservar\`, con una clave por intento |
| Mi reserva y cancelar | \`GET .../reservas/mi/:token\` y \`POST .../mi/:token/cancelar\` |

El sitio no conoce las reservas de otros: las noches ocupadas entran como bloqueos sin nombre.

**Decisiones de esta etapa:**
- **Reserva en un paso** (\`reservar\`) y no retener y después confirmar: en una cabaña casi no hay disputa por las fechas, y así no quedan retenciones abandonadas tapando el calendario del dueño. La clave del intento evita duplicar con un doble toque o un reintento; un 409 vuelve a elegir fechas con el calendario al día.
- **Sin paso de pago.** Todavía no se cobra online: la confirmación dice que el negocio la confirma al recibir la seña y ofrece escribirle por WhatsApp. Si el negocio tiene alias cargado, se muestra.
- **Sin "Mis reservas".** No hay cuenta: cada reserva se ve con su enlace personal. El navegador recuerda la última para ofrecer "Mi reserva" en el menú.
- **Cuántos huéspedes vienen va en la nota**, hasta que la reserva tenga dónde guardarlo (etapa 3).
- El precio es el fijo por noche, igual que en el panel: es lo que cobra el servidor.

**Lo que todavía no hace:**
- Cambiar las fechas desde "Mi reserva": la disponibilidad pública no deja excluir la reserva propia, así que por ahora se le pide al negocio.
- Canchas y salones en el sitio real (siguen en la demo).
- El aviso de cookies es el de la plataforma y habla de "tienda" y "carrito".
- El negocio de Alquileres todavía no carga su teléfono ni su alias desde su panel: sin esos datos, el sitio dice que el negocio se va a comunicar.
- \`plan.ts\` no cambió: las tareas del 30/11 al 03/12 quedan a medias (falta canchas, salones, reprogramar y revisar los emails).

**De paso:** \`claveDeIntento\` (el cliente compartido de reservas) ya no depende de \`crypto.randomUUID\`, que no existe por http en un subdominio de desarrollo; y el tipo de la respuesta de cancelar estaba mal declarado (\`sena\` es qué pasó con la seña, no un monto). Le sirve también a Turnos y a Gimnasio.

**Verificado:** tests del front y de la API en verde. En local contra la base de dev, con un Chrome sin ventana a 390 px y a 1280 px: portada, ficha, pedido de reserva de 3 noches ($270.000, seña de $135.000) que queda pendiente, "Mi reserva", cancelación y enlace inexistente; un negocio de Tienda sigue mostrando su tienda y da 404 en \`/reserva\`. El email de la reserva no se revisó.`,
    archivos: [
      'apps/api/src/storefront/storefront.service.ts:395',
      'apps/web/src/pages/tienda/[slug]/index.tsx:1',
      'apps/web/src/pages/tienda/[slug]/reserva.tsx:1',
      'apps/web/src/pages/tienda/[slug]/mi-reserva/[token].tsx:1',
      'apps/web/src/lib/storefront/forceSSR.ts:358',
      'apps/web/src/lib/reservas/destinoPanel.ts:21',
      'apps/web/src/modules/alquileres/storefront/SitioReal.tsx:1',
      'apps/web/src/modules/alquileres/storefront/rutas.ts:1',
      'apps/web/src/modules/alquileres/storefront/MiReserva.tsx:1',
      'apps/web/src/modules/alquileres/datos/origen/sitio.ts:1',
      'apps/web/src/modules/alquileres/datos/origen/mapear.ts:348',
      'apps/web/src/lib/reservasApi/cliente.ts:41',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F23, slug: 'motor-precio-de-estadia-y-campos-libres', tipo: 'tarea', quien: 'Alan',
    titulo: 'El motor de reservas cobra la estadía por temporada y guarda lo propio de cada módulo',
    foco: 'Tres cambios en el motor que comparten Turnos, Alquileres y Gimnasio: una estadía se cobra noche por noche (temporadas, recargo de viernes y sábado, limpieza); la reserva y la config tienen un campo libre `datos`; y bloquear fechas pide gestionar reservas, no configurarlas. En Alquileres vuelve Temporadas y precios, y el dueño carga el WhatsApp y el alias para coordinar la seña.',
    que: `Etapa 3 del plan para probar Alquileres en producción. Son los puntos 3 (solo la estadía), 4 y 7 de la decisión "lo que Alquileres le pide al backend compartido", aprobados por Ale según Alan (23/11).

**1. El precio de una estadía, en el servidor** (\`dominio/estadia.ts\`). Es la misma cuenta que \`apps/web/src/lib/reservas/estadia.ts\`, con los mismos casos de prueba:

- Cada noche vale el precio del recurso o el de su temporada; si dos temporadas se pisan, manda la más corta.
- Viernes y sábado llevan el recargo, redondeado a los cien.
- La limpieza se suma una vez por estadía.
- La tarifa se lee de \`datos.tarifa\` del recurso, con cuidado: una temporada sin fechas o con precio negativo no se aplica.
- **Sin tarifa cargada, un alojamiento vale lo de antes** (precio por noches). Canchas, salones, turnos y clases no cambian.

**2. Campo libre \`datos\`** en \`Reserva\` y en \`ReservaConfig\` (migración \`20261124120000_reservas_datos\`: dos columnas opcionales, sin default). El motor lo guarda sin interpretar.

| Dónde | Tope | Quién lo ve |
|---|---|---|
| Reserva (\`datos\` del pedido) | 2.000 caracteres: también llega desde el sitio | El panel y quien tiene el enlace de la reserva |
| Config (\`PUT /reservas/config\`) | 20.000 caracteres | El panel entero; el sitio, solo lo que esté en \`datos.publico\` (sale como \`publico\`) |

**3. Bloqueos:** \`POST\` y \`DELETE /reservas/bloqueos\` piden \`reservas.manage\` en lugar de \`reservas.config\`, para que un encargado pueda cerrar un día.

**Qué usa Alquileres de esto:**
- **Temporadas y precios** vuelve al panel real con todo: precio base, fin de semana, limpieza y temporadas. El sitio muestra el detalle noche por noche y el total coincide con el de la reserva.
- **Pagos y señas** suma "Para coordinar la seña": WhatsApp para reservas, alias y titular. Van a \`datos.publico\` de la config, y el sitio los muestra en la confirmación y en "Mi reserva".
- **Cuántos huéspedes vienen** va en \`datos\` de la reserva (\`{ huespedes, canal }\`), ya no mezclado en la nota.

**Para Turnos y Gimnasio:** no tienen que hacer nada. Si quieren usar \`datos\`, ya está en \`lib/reservasApi/tipos.ts\` (\`Config.datos\`, \`ConfigPublica.publico\`, \`Reserva.datos\`, \`Pedido.datos\`).

**Lo que quedó afuera:** precios por horario de canchas, alquiler por mes, cambiar las fechas desde "Mi reserva", calendarios externos y seña online. Una reserva con precio puesto a mano que se reprograma se recalcula con la tarifa, como ya pasaba.

**Verificado:** tests de la API y del front en verde. Contra la base de dev, por la API: viernes a lunes da $316.000 (dos noches con 20 % de recargo, una base y $10.000 de limpieza) con seña de $158.000; dos noches en temporada, $310.000; los dos topes rechazan; lo interno de la config no sale al sitio. En pantalla, con un Chrome sin ventana: el panel guarda el alias y sigue ahí al recargar, y el sitio muestra el mismo total y el alias en la confirmación. El permiso nuevo de bloqueos no se probó con un encargado real.`,
    archivos: [
      'apps/api/src/reservas/dominio/estadia.ts:1',
      'apps/api/src/reservas/dominio/estadia.spec.ts:1',
      'apps/api/src/reservas/reservas.service.ts:165',
      'apps/api/prisma/migrations/20261124120000_reservas_datos/migration.sql:1',
      'apps/api/src/reservas/dto/comunes.dto.ts:15',
      'apps/api/src/reservas/reservas.types.ts:174',
      'apps/api/src/reservas/reservas-panel.controller.ts:116',
      'apps/api/src/reservas/README.md:72',
      'apps/web/src/lib/reservasApi/tipos.ts:53',
      'apps/web/src/modules/alquileres/datos/origen/escribir.ts:60',
      'apps/web/src/modules/alquileres/admin/configuracion/Pagos.tsx:64',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F24, slug: 'prueba-en-produccion-de-estadia', tipo: 'tarea', quien: 'Alan',
    titulo: 'Prueba en producción de Alquileres: de crear el negocio a cancelar una reserva',
    foco: 'El recorrido completo de un alojamiento por noche funciona en producción, con un negocio de prueba (prueba-alquileres, oculto de buscadores). Apareció un error: el panel mostraba un código de reserva distinto al que recibe el huésped. Quedó corregido.',
    que: `Hecha en producción el 24/11, con la sesión de superadmin de Alan y un negocio creado para la prueba.

| Paso | Resultado |
|---|---|
| \`/alquileres-demo\` con sesión de superadmin | Abre el panel y el sitio de ejemplo |
| Crear el negocio desde Módulos → Alquileres | Creado; el dueño entra y llega a \`/panel/alquileres\` |
| Cargar una propiedad | Guardada, sigue ahí al recargar |
| Temporadas y precios: $90.000, +20 % el fin de semana, $10.000 de limpieza y una temporada alta | Guardado |
| Pagos y señas: WhatsApp, alias y titular | Guardado |
| Sitio público | Con \`noindex\`, la propiedad, su precio y el pie con el contacto |
| Reservar de viernes a lunes | Total $316.000 y seña $94.800 (30 %), igual en el sitio y en el panel |
| Confirmación y "Mi reserva" | Con el alias, el botón de WhatsApp, los huéspedes y la nota |
| El enlace con la forma de los emails (\`/mi-reserva/<token>\`) | Abre la misma reserva |
| Registrar la seña en el panel | La reserva pasa a confirmada; el huésped lo ve |
| Cancelar desde "Mi reserva" | Cancelada, con "te devuelven la seña" |

**Lo que apareció:**
- **El código de la reserva no coincidía:** el huésped recibió uno y el panel mostraba otro, armado con el id interno. Ahora el panel usa el código de la API (\`codigoDe\`).
- **Guardar tarda unos segundos y el panel no decía nada** mientras tanto: ahora avisa "Guardando…".
- La ficha de una reserva futura ofrece "Marcar realizada" (el servidor lo rechaza hasta que pase la fecha). Queda anotado.
- El aviso de cookies sigue hablando de "tienda" y "carrito".

**No se probó:** el email de la reserva (se reservó sin email), el permiso de bloqueos con un encargado y el celular (la prueba fue en escritorio; en dev se había probado a 390 px).

El negocio de prueba queda creado, con una propiedad y sin reservas activas.`,
    archivos: [
      'apps/web/src/modules/alquileres/datos/index.ts:775',
      'apps/web/src/modules/alquileres/datos/origen/mapear.ts:199',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:522',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:183',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F24, slug: 'donde-vive-lo-que-el-motor-no-tiene', tipo: 'decisión', quien: 'Mateo',
    titulo: 'Dónde vive lo que el motor no tiene: horario propio, reglas extra y equipo',
    foco: 'Mateo resolvió los tres pendientes de Turnos sobre el backend. En Turnos, el horario propio de una agenda va dentro del del negocio, y lo cruza el motor. Las reglas extra van en `datos` de la config: lo que ve el sitio en `publico`, lo del panel en `turnos`. El equipo también va en `datos` hasta que existan las cuentas del equipo, que van sobre Member. Del motor compartido solo cambió el cruce de horario, y solo para PROFESIONAL y ESPACIO: Alquileres y Gimnasio quedan igual.',
    que: `Pedido de Mateo el 24/11: "los pendientes con Ale, hacelo vos con la mejor recomendación, prácticas y escalabilidad". Implementado y probado el mismo día contra la API local.

**1. El horario propio va dentro del del negocio, y lo cruza el motor.**

- **Qué cambió en el motor:** \`horarioEfectivo\` (\`dominio/horario.ts\`) cruza día por día el horario propio de una agenda PROFESIONAL o ESPACIO con el del negocio, al dar disponibilidad y al reservar. CANCHA, SALON, ALOJAMIENTO y CLASE siguen usando el suyo tal cual: una cancha o una clase pueden abrir cuando el negocio "no abre".
- **Qué cambió en el panel:** ya no recorta ni reescribe agendas al guardar Horarios. Guarda cada agenda como es (sus días, y su horario o "todo el día") y avisa quién se queda sin días.
- **Por qué:** el recorte del panel se perdía. Si el negocio achicaba y después volvía a agrandar, la agenda no volvía sola. Ahora la regla vive en un solo lugar, el motor, y vale igual para el panel, el sitio y cualquier cliente futuro de la API.
- **Probado:** con el sábado solo a la mañana, Nico (16 a 20) queda cerrado el sábado sin que se toque su agenda. Al volver a abrir el sábado a la tarde, recupera sus 8 franjas.

**2. Las reglas extra van en \`datos\` de la config.**

Usa el campo libre que sumó Alan (\`ReservaConfig.datos\`, 23/11), sin migración propia. Lo de Turnos se lee y se escribe en \`datos/origen/datosConfig.ts\`:

- **\`datos.publico\`** (lo ve el sitio, en la config pública): elegir profesional y "Cualquiera", qué datos del paciente se piden (DNI, obra social, motivo), tolerancia, qué pasa con la seña fuera de plazo y la cuenta de clientes con sus beneficios.
- **\`datos.turnos\`** (solo el panel): la grilla. El motor ya la sabe aplicar: se escribe como \`pasoMinutos\` de cada agenda, y una agenda nueva arranca con ella.
- **Cómo se escribe:** el motor reemplaza \`datos\` entero, así que cada pantalla lee lo último guardado y cambia solo su parte (\`conCambios\`). Las claves que no son de Turnos se conservan. Lo que se lee se valida campo por campo y lo que no tiene forma vale lo de fábrica.
- **Lo que no se guardó, a propósito:**
  - **La seña de monto fijo** sigue sin dejar guardar, porque el motor cobra en porcentaje y el sitio cobraría otra cosa. Sumarla es una columna del motor, para cuando un rubro la pida de verdad.
  - **"Pedir seña a quien faltó" y "tiempo para aceptar un lugar"** no se muestran con la API: el motor no los hace (le da el lugar al primero de la lista en el acto). Una opción que no hace nada confunde más que no tenerla.
- **Probado:** con la grilla de 15, Martín pasa de 16 a 30 franjas el martes y las tres agendas quedan con paso 15. La config pública muestra \`publico\` y al releer vuelve igual.

**3. El equipo va en \`datos\` ahora, y sobre Member cuando haya cuentas.**

- **Ahora (fase A):** las personas, los roles y cómo cobra cada uno se guardan en \`datos.turnos.equipo\`. El panel lo guarda solo cuando cambia, con medio segundo de espera para juntar cambios seguidos. Al leer, quien apunta a una agenda borrada la suelta, y una agenda sin persona suma a quien atiende ahí. Con esto Ganancias deja de estar vacía con la API.
- **Por qué no una tabla nueva ya:** un negocio de Turnos tiene pocas personas (entra holgado en el tope de 20.000 caracteres) y todavía nadie del equipo entra con su cuenta. Una tabla propia sería un segundo sistema de personas al lado de Member.
- **Fase B (las cuentas del equipo):**
  - Cada persona pasa a ser un \`Member\` del negocio, con la invitación que ya existe (\`/aceptar-invitacion\`), y su agenda la apunta con \`memberId\`.
  - Los roles de Turnos pasan a \`Role\` con permisos nuevos de alcance "lo propio" (ver solo su agenda, sus clientes y sus ganancias), aplicados en la API y no solo en el panel.
  - Cómo cobra cada uno sale de \`datos\` a un lugar que solo lean quienes tienen permiso de ver ganancias. Hoy \`datos\` lo lee cualquiera con \`reservas.view\`, y hoy eso es solo el dueño. **Tiene que estar resuelto antes de invitar al primer empleado.**

**Del motor compartido** cambió solo el cruce de horario (con sus tests), y el README de reservas lo dice. Lo demás usa lo que ya existía (\`datos\`, \`pasoMinutos\`). El negocio de prueba ahora vuelve a las reglas de fábrica y sin \`datos\` en cada corrida del seed.`,
    decision: 'En Turnos, el horario propio de una agenda va dentro del horario del negocio y lo cruza el motor (solo PROFESIONAL y ESPACIO). Las reglas que el motor no tiene van en datos de la config: lo que ve el sitio en datos.publico y la grilla en datos.turnos, que se aplica como paso de cada agenda. El equipo va en datos.turnos.equipo hasta las cuentas del equipo, que van sobre Member con permisos de alcance propio. La seña fija y las reglas que el motor no hace no se ofrecen con la API.',
    porque: 'Decidido por Mateo el 24/11/2026: delegó los pendientes pidiendo la mejor práctica y que escale. Cada regla vive en un solo lugar: lo que aplica el motor, en el motor; lo que es de Turnos, en su espacio de la config, sin un sistema de personas paralelo a Member. El cambio al motor compartido es chico, va con tests y no cambia nada para Alquileres ni Gimnasio.',
    archivos: [
      'apps/api/src/reservas/dominio/horario.ts:46',
      'apps/api/src/reservas/disponibilidad.service.ts:74',
      'apps/api/src/reservas/dominio/horario.spec.ts:1',
      'apps/web/src/modules/turnos/datos/origen/datosConfig.ts:1',
      'apps/web/src/modules/turnos/datos/origen/api.ts:1',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:1',
      'apps/web/src/modules/turnos/admin/configuracion/Reservas.tsx:1',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:1',
      'apps/web/src/modules/turnos/datos/origen/__tests__/datosConfig.test.ts:1',
      'apps/api/prisma/seed-turnos-prueba.ts:161',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F24, slug: 'agenda-sobre-la-api', tipo: 'tarea', quien: 'Mateo',
    titulo: 'La agenda de Turnos da, cambia, mueve y cobra turnos en la API',
    foco: 'En un negocio real la agenda del panel ya opera sobre la API. Dar un turno (a alguien de la lista o nuevo), confirmarlo, marcarlo atendido o ausente, cancelarlo, moverlo y registrar la seña van a /reservas, y el turno queda como lo devolvió la API. Si la API dice que no (el horario se ocupó, todavía no es la hora), el aviso trae su mensaje y nada cambia. Falta de la semana 3: el "ahora" real de la agenda, ver el historial en el detalle del turno y la lista de espera.',
    que: `Tareas del 17/11 (dar un turno) y del 18/11 (cambiar y mover), y la seña de la del 19/11, hechas el 24/11.

**El origen opera turnos** (\`datos/origen/index.ts\`, \`turnos\`): crear, cambiar de estado, mover y registrar la seña. Cada acción devuelve el turno como quedó. La demo no lo tiene, así que en \`/turnos-demo\` todo sigue en el estado del panel.

| En la agenda | En la API |
|---|---|
| Nuevo turno | \`POST /reservas\` con el servicio, la agenda, el día, la hora, la nota interna y una clave de intento (dos clics no dan dos turnos) |
| A alguien con ficha | Por su \`clienteId\` |
| A alguien sin ficha o nuevo | Con su nombre y su teléfono: la API la encuentra o la arma |
| Confirmar, atendido, ausente | \`confirmar\`, \`completar\`, \`ausente\` |
| Cancelar | \`cancelar\`, y se vuelve a leer la reserva (la respuesta dice qué pasó con la seña, no cómo quedó) |
| Mover | \`reprogramar\` con la fecha y la hora nuevas: es el mismo turno, no uno nuevo |
| Registrar la seña | \`pago\` por lo que falta de la seña |

**El panel** (\`PanelTurnos.tsx\`) espera a la API y pone el turno devuelto en lugar del que trajo la carga. Si la API dice que no, el aviso trae su mensaje: "Ese horario se acaba de ocupar. Elegí otro." o "Todavía no es la hora: no se puede marcar como atendida ni ausente."

**Probado contra la API local**, con el código real del panel y el negocio de prueba, con la seña al 30%:

- Un turno sin confirmar para alguien nuevo, con la nota.
- El mismo horario otra vez: rechazado por la API.
- Confirmarlo y registrar la seña: queda pagado $3.600.
- Moverlo a otro día: es el mismo turno.
- Marcarlo atendido antes de hora: rechazado.
- Cancelarlo: el historial queda con cada cambio.
- Uno de hoy que ya había empezado: marcado como atendido.

**Lo que falta de la semana 3:**

- **El "ahora" de la agenda** (la línea de la hora y "en curso") sigue en la hora fija de la demo.
- **El detalle del turno** todavía no muestra su historial (la API ya lo da en \`GET /reservas/:id\`).
- **La lista de espera del panel.**
- **Pagos**, que todavía calcula la seña con la del rubro de la demo y no con la config.

**Verificado:** typecheck y eslint de \`apps/web\` sin errores y los tests de Turnos en verde (62, 7 nuevos). El panel no se abrió a mano en el navegador.`,
    archivos: [
      'apps/web/src/modules/turnos/datos/origen/index.ts:138',
      'apps/web/src/modules/turnos/datos/origen/api.ts:221',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:267',
      'apps/web/src/modules/turnos/datos/origen/__tests__/turnos.test.ts:1',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F24, slug: 'agenda-real-historial-y-espera', tipo: 'tarea', quien: 'Mateo',
    titulo: 'La agenda de Turnos con el día y la hora reales, la seña de las reglas y el historial de cada turno',
    foco: 'En un negocio real el panel ya no vive en el sábado 26/09 a las 10:40 de la demo: usa el día y la hora de Argentina, y los actualiza solos. La seña sale de las reglas del negocio y no del rubro. El detalle de cada turno muestra su historial. La lista de espera del panel está hecha, pero el motor no deja anotar a nadie en Turnos: se arregla en el backend compartido.',
    que: `Tareas del 16/11 (la agenda del día) y del 19/11 (pagos y el detalle con su historial), y la vista de la lista de espera, hechas el 24/11.

**El día y la hora reales** (\`horario.ts\`, \`fijarReloj\`). Con la API, el panel tomaba el día de la semana, las fechas y la hora de la demo. Una agenda de un martes mostraba los horarios de un sábado de septiembre y la línea de "ahora" estaba a las 10:40.

- **Cómo:** ahora el reloj es uno solo, con exports vivos: \`AHORA\`, \`HOY_DIA\`, \`HOY_TXT\` y \`HOY_FECHA\`. En la demo vale la hora de siempre. Con la API, el panel lo fija con la hora de Argentina al cargar.
- **Qué lo usa:** la agenda, el resumen, los espacios y el detalle del turno lo leen sin cambiar, y lo mismo las fechas de la agenda (\`fechaDe\`, \`indiceDia\`, \`fechaLarga\`).
- **Cómo avanza:** se actualiza cada minuto. Si cambia el día, el panel vuelve a cargar, porque los días se cuentan desde el de la carga.
- **El sitio público** sigue con la hora de la demo hasta la semana 4.

**La seña de las reglas.** Con la API, la seña del panel (Pagos, el detalle, el aviso al registrarla) es la de la config del negocio y no la típica del rubro. Cada turno trae el monto exacto que calculó el motor.

**El historial del turno.** El detalle muestra cada cambio, del más nuevo al más viejo: qué pasó (dado, confirmado, movido, cancelado…), quién (el cliente, el negocio o automático), cuándo y el motivo si lo hay. En salud, la "ficha del paciente" de ejemplo (con alergias y motivo inventados) ya no se muestra con la API: Turnos en salud no guarda nada clínico (decisión del 15/11).

**Cancelar con lista de espera.** Si alguien esperaba ese horario, la API le da el lugar en el acto. El panel ahora muestra ese turno nuevo y avisa a quién le tocó. Antes el horario se veía libre estando tomado.

**La lista de espera del panel** (\`ListaEspera.tsx\`) aparece arriba de la Agenda cuando hay alguien esperando. Muestra quién espera, qué día, a qué hora, con quién y su teléfono si el rol lo deja ver. Tiene dos acciones, "Darle el lugar" y "Quitar", que se apagan mientras guardan.

**Lo que encontré en el motor compartido:** en Turnos no se puede anotar a nadie en la lista de espera. La API calcula la duración por el servicio, y la espera no guarda el servicio: anotarse siempre responde "Elegí un servicio." (\`disponibilidad.service.ts:58\`). Arreglarlo es una columna nueva en la espera (\`servicioId\`, opcional, así Gimnasio y Alquileres no cambian) y usarla al anotar, al darle el lugar y al cancelar. Es la próxima tarea. Hasta entonces la lista del panel no se llena en Turnos.

**Probado contra la API local**, con el código real del panel y el negocio de prueba:

- **Mover y cancelar:** el historial muestra "Cancelado" y "Movido", con quién y la hora.
- **La espera:** vuelve vacía sin romper nada.
- **Darle el lugar a alguien que no está:** trae el mensaje de la API.
- **El reloj:** con un test, el martes 24/11 da martes, las fechas siguen desde ese día, y sin reloj real vuelve el sábado de la demo.

**Verificado:** typecheck y eslint de \`apps/web\` sin errores y los tests de Turnos en verde (66). El panel no se abrió a mano en el navegador.`,
    archivos: [
      'apps/web/src/modules/turnos/horario.ts:54',
      'apps/web/src/modules/turnos/datos/agenda.ts:46',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:144',
      'apps/web/src/modules/turnos/admin/Turnos.tsx:203',
      'apps/web/src/modules/turnos/admin/ListaEspera.tsx:1',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:448',
      'apps/web/src/modules/turnos/__tests__/reloj.test.ts:1',
      'apps/api/src/reservas/disponibilidad.service.ts:58',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F24, slug: 'lista-de-espera-en-turnos', tipo: 'tarea', quien: 'Mateo',
    titulo: 'La lista de espera funciona en Turnos: la espera guarda el servicio',
    foco: 'En Turnos no se podía anotar a nadie en la lista de espera: el motor calcula la duración de un turno por el servicio, y la espera no lo guardaba. Ahora la espera guarda el servicio, como dato opcional para que Gimnasio y Alquileres no cambien. Al pasarle el lugar a alguien, su turno sale con ese servicio, su precio y su seña. Probado con los e2e de reservas contra Postgres y con el panel contra la API.',
    que: `Tarea del 19/11 (la lista de espera del panel), terminada el 24/11 con un arreglo en el motor compartido.

**Lo que pasaba:** anotarse en la espera de un turno respondía siempre "Elegí un servicio." (\`disponibilidad.service.ts:58\`). Y si alguien llegaba a tomar el lugar, la reserva salía con el precio del recurso, que en Turnos es 0. La lista del panel (\`ListaEspera.tsx\`, del mismo día) no se podía llenar nunca.

**El arreglo en el motor** (compartido, aditivo):

- **Migración** \`20261124180000_reservas_espera_servicio\`: \`reservas_espera.servicio_id\`, opcional y sin default. Lo que ya existe no cambia.
- **Al anotarse,** \`servicioId\` es opcional en \`AnotarseEnEsperaDto\`, para el panel y para el sitio. Si viene, la franja se busca con la duración de ese servicio y se guarda en la espera.
- **Al tomar el lugar** (por una cancelación o con "Darle el lugar"), la reserva sale con ese servicio: su id, la foto con el nombre, la duración y el precio, y la seña calculada sobre ese precio. Si el servicio ya no está, el precio del recurso, como antes.
- **Para el panel y el sitio:** la espera devuelve \`servicioId\`, y el cliente de la web (\`lib/reservasApi/tipos.ts\`) lo tiene.
- **Gimnasio y Alquileres** no mandan servicio y siguen igual.

**Probado:**

- **Unitario:** Turnos se anota con su servicio, la disponibilidad se pide con él, la espera lo guarda y la reserva que toma el lugar sale con el servicio, el precio y la seña (\`reservas.service.unit-spec.ts\`). Los 46 tests del servicio de reservas pasan.
- **E2E contra Postgres de dev:** los 22 de reservas pasan, con los de concurrencia (seis a la vez por una cancha, ocho por tres lugares de una clase) y el de la lista de espera de una clase.
- **El panel contra la API local,** con el negocio de prueba y la seña al 30%:
  - Anotarse sin servicio sigue respondiendo "Elegí un servicio." y con servicio se anota.
  - "Darle el lugar" con el horario lleno: "No queda lugar en ese horario."
  - Al cancelar al titular, el lugar pasa al primero de la lista: "Corte clásico", $12.000, seña de $3.600, confirmado. Su historial dice "Tomó el lugar desde la lista de espera."
  - Quitar al otro de la lista lo saca.

**Lo que queda dicho para más adelante:** la espera es por horario exacto. Un lugar que se libera pasa solo a quien esperaba ese mismo inicio y ese mismo fin, y en Turnos los servicios duran distinto. Si se libera un turno de 45 minutos y alguien esperaba uno de 30 en ese horario, no pasa solo: queda "Darle el lugar" desde el panel, que mira si entra.

**Del motor compartido** cambió solo esto (aditivo, con su migración) y el README de reservas lo dice.`,
    archivos: [
      'apps/api/prisma/migrations/20261124180000_reservas_espera_servicio/migration.sql:1',
      'apps/api/prisma/schema.prisma:4188',
      'apps/api/src/reservas/dto/reservas.dto.ts:249',
      'apps/api/src/reservas/reservas.service.ts:878',
      'apps/api/src/reservas/reservas.types.ts:216',
      'apps/api/test/unit/reservas.service.unit-spec.ts:316',
      'apps/web/src/lib/reservasApi/tipos.ts:353',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F25, slug: 'calendario-de-airbnb', tipo: 'tarea', quien: 'Alan',
    titulo: 'El calendario de Airbnb se sincroniza de verdad, en las dos direcciones',
    foco: 'Un alojamiento conecta el .ics de su aviso de Airbnb: lo que le reservan allá se bloquea acá cada 30 minutos, y Órbita publica un .ics por propiedad para que Airbnb bloquee lo de acá. Si entran dos reservas para las mismas noches, el panel lo avisa con el código. Toca el motor compartido: una tabla nueva y cuatro columnas en los bloqueos.',
    que: `Etapa 4 del plan de Alquileres en producción (\`docs/superpowers/plans/2026-11-25-alquileres-airbnb-calendario.md\`). Es el faltante F9 del mapa y el punto 5 de la decisión "lo que Alquileres le pide al backend compartido". Solo alojamiento por noche.

**De Órbita a Airbnb.** \`GET /storefront/:slug/reservas/ical/<recurso>.ics\`, público: las reservas que ocupan y los bloqueos del dueño como eventos de día entero. Solo fechas, sin nombres ni montos, y nunca lo que vino de Airbnb.

**De Airbnb a Órbita.** El dueño pega el enlace del aviso en la pantalla nueva **Airbnb** del panel. Cada sincronización baja el archivo y reemplaza los bloqueos de ese calendario. El motor ya respetaba cualquier bloqueo al reservar, así que el sitio deja de ofrecer esas noches sin tocar nada más.

| Qué pasa | Qué hace |
|---|---|
| Airbnb tiene una reserva | Bloquea esas noches, siempre |
| Airbnb devuelve como "no disponible" lo que importó de Órbita (el eco) | No bloquea: se reconoce por las fechas exactas de algo que el .ics de Órbita mostró en los últimos 60 días |
| Se cancela, se mueve o se desbloquea acá algo que Airbnb ya había importado | Las noches quedan libres acá aunque Airbnb las siga publicando |
| El dueño cierra noches a mano en Airbnb y después carga esa reserva en su panel | Puede: un "no disponible" de Airbnb no tapa al panel. Una reserva de Airbnb, sí |
| Airbnb no responde, o responde otra cosa | Se guarda el motivo, se muestra, y los bloqueos anteriores no se tocan |
| Entran dos reservas para las mismas noches entre una sincronización y la otra | Aviso arriba del calendario y en Airbnb, con el código. No se cancela nada solo |
| El dueño quiere quitar a mano un bloqueo que vino de Airbnb | No se puede: se va cuando Airbnb libera o al desconectar |

**Tres cosas distintas del diseño del 18/11:**
- **Sin token** en el enlace que se exporta: muestra lo mismo que el sitio ya publica, y \`datos\` del recurso (donde iba el token) es público.
- **El eco también vale para lo cancelado.** En foros de anfitriones se ve que Airbnb reexporta lo que importó y a veces no lo libera. El costo: si el dueño cierra a mano en Airbnb exactamente las noches de una reserva que canceló acá, ese cierre no bloquea.
- **Solo enlaces de Airbnb**, por lista fija de dominios, sin seguir redirecciones, con 8 segundos y 1 MB como máximo. El servidor baja una dirección que escribe un usuario: no se abre a otros sitios sin revisar \`calendarios/descarga.ts\`.

**Para Turnos y Gimnasio** (motor compartido): migraciones \`20261125120000_reservas_calendarios_externos\`, \`20261125120100_rls_reservas_calendarios_externos\` y \`20261125120200_reservas_ical_exportadas\` (dos tablas nuevas y cuatro columnas en los bloqueos). Ningún bloqueo existente cambia: todos quedan con origen \`DUENO\`. El paso nuevo del job de 5 minutos baja hasta 5 calendarios por corrida. Cuando un alojamiento rechaza noches bloqueadas, el mensaje ahora habla de noches; para turnos y canchas es el de siempre.

**Lo que falta y por qué:**
- **Probarlo con un aviso real de Airbnb.** No se pudo verificar cómo titula hoy sus eventos ni cada cuánto relee el calendario de Órbita. Lo hace Alan con la propiedad de prueba de producción.
- Importar las ganancias de Airbnb por CSV, otros sitios, calendarios para canchas y salones, y avisar un conflicto por email.

**Revisión:** un revisor independiente leyó toda la rama. Sin problemas de seguridad; sí seis puntos que se corrigieron antes de subir (el principal: la memoria del eco ahora es lo que el .ics mostró, no lo que hay hoy en la base). El detalle y lo que quedó anotado sin corregir están al final del plan.

**Verificado:** tests de la API y del front en verde. Contra la base de dev, con un Airbnb de mentira en la misma máquina: el .ics exportado no trae datos de nadie; el eco no bloquea; reservar en el sitio noches de Airbnb se rechaza; el conflicto aparece con su código; cancelar libera aunque el eco siga; una caída no libera nada. En pantalla, a 1280 y a 390 px: conectar, sincronizar, desconectar y el rechazo de un enlace ajeno.`,
    archivos: [
      'apps/api/src/reservas/dominio/ics.ts:1',
      'apps/api/src/reservas/calendarios/descarga.ts:1',
      'apps/api/src/reservas/calendarios/reservas-calendarios.service.ts:1',
      'apps/api/test/unit/reservas.calendarios.unit-spec.ts:1',
      'apps/api/prisma/migrations/20261125120000_reservas_calendarios_externos/migration.sql:1',
      'apps/api/src/reservas/reservas-publico.controller.ts:119',
      'apps/api/src/internal-cron/internal-cron.controller.ts:211',
      'apps/api/src/reservas/README.md:1',
      'apps/web/src/modules/alquileres/admin/configuracion/Airbnb.tsx:1',
      'apps/web/src/lib/reservasApi/cliente.ts:1',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F25, slug: 'sitio-sobre-la-api', tipo: 'tarea', quien: 'Mateo',
    titulo: 'El sitio de Turnos reserva de verdad: servicios, días, horarios y confirmación desde la API',
    foco: 'La reserva del sitio de un negocio real sale de la API pública de reservas. Los servicios, las agendas, el horario, la seña y la política son los del negocio. Los días y los horarios libres son los de verdad, y confirmar retiene el horario y lo confirma con una clave por intento: dos clics no dan dos turnos. Si alguien lo toma en el medio, la persona vuelve a elegir con el mensaje de la API. La demo sigue igual.',
    que: `Tareas del 23/11 (servicio y profesional), del 24/11 (calendario y horarios) y del 25/11 (retener y confirmar), hechas el 25/11.

**El calendario con fechas reales** (\`reserva/calendario.ts\`). El sitio tenía un calendario de ejemplo con septiembre y octubre de 2026, "hoy" fijo en el 26/09 y horarios libres inventados. Ahora una fecha se cuenta desde enero del año de "hoy" (13 es enero del año siguiente) y se calcula con el calendario de verdad. En la demo todo sigue en el sábado 26/09. Con la API, "hoy" y la hora son los de Argentina (\`fijarHoy\` y el reloj del panel).

**El origen del sitio** (\`storefront/origenSitio.ts\`), sobre \`/storefront/:slug/reservas\`, sin sesión:

- **Lo del negocio:** los servicios que se reservan online (en su orden, con duración y precio), las agendas del modo del rubro, el horario, la seña y la política de la config: plazo para cancelar, y la tolerancia y la seña fuera de plazo si el negocio las puso en Reglas.
- **Los días** salen de \`disponibilidad/rango\` y los horarios del día que se mira, de \`disponibilidad\`. Con "Cualquiera" se pregunta a todas las agendas y en cada horario gana la primera libre.
- **Reservar** es \`retener\` y después \`confirmar\` con el nombre, el teléfono, el email y la nota. La clave se arma al elegir el horario: repetir el pedido devuelve la misma reserva.

**El flujo** (\`Reserva.tsx\`):

- **Pantallas:** las mismas de siempre, con los datos de la API.
- **Con quién:** ya no muestra "próximos libres" inventados.
- **Día y hora:** muestra "Buscando horarios libres…" mientras llegan.
- **Si el horario se ocupó en el medio (409),** vuelve a elegir con los horarios traídos de nuevo y el mensaje de la API.
- **La confirmación** muestra el código de verdad y, si el negocio confirma a mano, que lo va a confirmar.
- **La seña** todavía no se cobra en línea: con la API no hay paso de pago, y la confirmación dice que se coordina con el negocio.

**Para probarla:** \`localhost:3001/turnos-demo/reserva-api\` (\`?slug=\` para otro negocio), con la API local y el negocio de prueba sembrado. Solo existe en local.

**Probado contra la API local**, con el código real del sitio y el negocio de prueba:

- **Lo que trae:** 5 servicios con sus precios, 3 agendas (Nico solo de 16 a 20), la política (24 h) y hoy en 25/11.
- **Días y horarios:** los lugares de cada día de la semana, con el domingo cerrado, y los horarios libres de hoy después de la hora actual.
- **Reservar:** da la reserva LSQXFW, confirmada.
- **El mismo intento otra vez:** devuelve la misma reserva.
- **Otra persona al mismo horario:** "Ese horario se acaba de ocupar. Elegí otro."
- **Ese horario después:** queda ocupado.

**Lo que falta de la semana 4:**

- **El enlace personal del turno** (\`/mi-turno/<token>\`) con cancelar y reprogramar (26/11).
- **La seña en línea y los emails** de confirmación y cancelación (27/11).
- **La portada del sitio** (próximo libre, la semana) y "Mis turnos" siguen con los datos de ejemplo.
- **La marca del sitio** (nombre, colores, fotos) sigue siendo la de la demo del rubro hasta que estén las rutas de producción.

**Verificado:** typecheck y eslint de \`apps/web\` sin errores y los tests de Turnos en verde (74: el calendario, el origen del sitio y lo anterior). El sitio no se abrió a mano en el navegador.`,
    archivos: [
      'apps/web/src/modules/turnos/storefront/origenSitio.ts:47',
      'apps/web/src/modules/turnos/storefront/Reserva.tsx:254',
      'apps/web/src/modules/turnos/storefront/reserva/calendario.ts:29',
      'apps/web/src/modules/turnos/storefront/reserva/PasoFecha.tsx:23',
      'apps/web/src/modules/turnos/storefront/reserva/Confirmacion.tsx:41',
      'apps/web/src/modules/turnos/storefront/__tests__/origenSitio.test.ts:1',
      'apps/web/src/modules/turnos/storefront/__tests__/calendario.test.ts:1',
      'apps/web/src/pages/turnos-demo/reserva-api.tsx:1',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F25, slug: 'mi-turno', tipo: 'tarea', quien: 'Mateo',
    titulo: 'El enlace personal del turno: ver, cambiar el horario y cancelar',
    foco: 'El enlace que va en los emails de un turno (<slug>.orbita.site/mi-turno/<token>) daba 404: la ruta no existía. Ahora abre el turno con su estado, cuándo, con quién y cuánto sale, y deja cambiar el horario o cancelarlo según la política del negocio. Si la política no lo deja, dice por qué. Es una ruta de producción y solo existe en el sitio de un negocio de Turnos.',
    que: `Tarea del 26/11 del plan, hecha el 25/11.

**La ruta** \`pages/tienda/[slug]/mi-turno/[token].tsx\` es la misma que arma el motor para los emails (\`RUTA_MI_RESERVA.TURNOS\`). La sirve \`getServerSidePropsMiTurno\` (\`lib/storefront/forceSSR.ts\`): en un negocio que no es de Turnos da 404, con la misma guarda que usa Alquileres para su "mi reserva". El rubro se reconoce por \`industry: "turnos"\` (\`esDeTurnos\`, en \`lib/reservas/destinoPanel.ts\`).

**La página** (\`storefront/MiTurno.tsx\`) tiene un marco propio con el kit de reservas: no depende de la portada de Turnos, que todavía no tiene sus rutas de producción. El token es la única llave.

- **Arriba,** en qué está el turno (confirmado, esperando que el negocio lo confirme, cancelado…) y su código.
- **Después,** el servicio, el día, la hora, con quién, el precio y la seña (pagada o a coordinar).
- **Cambiar el horario:** los días con lugar y los horarios libres de la misma persona y el mismo servicio, con cuántos cambios le quedan. Si el horario se ocupó en el medio, se vuelven a traer los de ese día.
- **Cancelar:** pide confirmación, porque no se deshace, y dice qué pasa con la seña si hay una pagada.
- **Lo que no se deja** (fuera de plazo, ya cancelado) muestra el motivo de la API.

**Probado contra la API local**, con el negocio de prueba:

- **Abrir el turno recién reservado:** "Barbería de Prueba", con Lucas, y la política (cancelar hasta un día antes, 2 cambios).
- **Pasarlo a otro día:** queda movido, con 1 cambio hecho, y el horario de antes queda libre.
- **Un token inventado:** "Esa reserva no existe."
- **Cancelar:** queda cancelado y ya no se puede volver a cancelar. Repetir el pedido no rompe nada.

**Verificado:** typecheck y eslint de \`apps/web\` sin errores y los tests de Turnos en verde. La página no se abrió a mano en el navegador.`,
    archivos: [
      'apps/web/src/pages/tienda/[slug]/mi-turno/[token].tsx:1',
      'apps/web/src/modules/turnos/storefront/MiTurno.tsx:44',
      'apps/web/src/lib/storefront/forceSSR.ts:408',
      'apps/web/src/lib/reservas/destinoPanel.ts:18',
      'apps/web/src/modules/turnos/storefront/__tests__/miTurno.test.ts:1',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F25, slug: 'sena-y-emails', tipo: 'tarea', quien: 'Mateo',
    titulo: 'La seña y los emails del turno dicen lo mismo que la config',
    foco: 'El sitio y los emails ahora dicen lo mismo sobre la seña: cuánto es (el mismo cálculo que el motor), si ya está pagada o se coordina con el negocio, y si se devuelve y hasta cuándo, según la config. Los emails dicen "confirmada" y "cancelada" cuando corresponde, y en psicología no nombran el servicio. El cobro de la seña en línea (Mercado Pago) sigue pendiente.',
    que: `Tarea del 27/11 del plan, hecha el 25/11.

**La seña en el sitio** (\`Reserva.tsx\`). El monto ya era el mismo que calcula el motor (el porcentaje sobre el precio, redondeado igual). Con la API, el texto del paso del servicio ahora dice que la seña se coordina con el negocio y, según la config, si se devuelve y hasta cuántas horas antes: "Si cancelás hasta 24 horas antes, se devuelve." o "Si cancelás, la seña no se devuelve." (\`senaDevolucionTxt\`, con \`senaReembolsable\` y \`cancelacionHastaHoras\`).

**Los emails** (\`reservas-avisos.service.ts\`, compartido):

- **La seña** dice si está pagada o a pagar ("la coordinás con el negocio") y si se devuelve, con las mismas reglas que el sitio. Va en la confirmación y en el aviso de "pendiente".
- **Concordancia:** "Tu reserva … está confirmada" y "fue cancelada" en Alquileres (antes decía "confirmado" y "cancelado"). Turnos y Gimnasio siguen en masculino.
- **Psicología:** el email no nombra el servicio, solo con quién, el día y el lugar ("Turno con Lic. Sosa"). Es el alcance en salud del 15/11.

**Probado:**

- **Unitario:** un test nuevo de los emails (\`reservas-avisos.unit-spec.ts\`, 5 casos): la seña a pagar con su devolución, la pagada que no se devuelve, psicología sin el servicio, la concordancia en Alquileres y que sin email no se manda nada.
- **Los emails de verdad,** con la API local en modo de prueba del correo (sin clave de Resend), reservando y cancelando desde el sitio con la seña al 30%. Salieron "Tu turno en Barbería de Prueba está confirmado" (con Corte clásico, Lucas, el día, la hora, el total y la seña) y "fue cancelado". Una dirección \`.invalid\` no manda nada, porque el correo la descarta como de la demo, así que la prueba se hizo con una de \`example.com\`.

**Lo que queda:**

- **El cobro de la seña en línea:** Mercado Pago, faltante 8 del mapa (toca plata, lo decide Ale).
- **El recordatorio** antes del turno: semana 6, con Recordatorios y mensajes.

**Del motor compartido** cambió solo el texto de los emails. La API se despliega con este cambio.`,
    archivos: [
      'apps/api/src/reservas/reservas-avisos.service.ts:77',
      'apps/api/test/unit/reservas-avisos.unit-spec.ts:1',
      'apps/web/src/modules/turnos/storefront/Reserva.tsx:93',
      'apps/web/src/modules/turnos/storefront/origenSitio.ts:42',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F25, slug: 'grilla-de-ocupacion', tipo: 'diseño', quien: 'Alan',
    titulo: 'El calendario de alojamiento muestra todas las propiedades en una grilla',
    foco: 'Calendario, en alojamiento: una fila por propiedad y una columna por noche, con cada estadía como una barra (huésped y canal), 7, 14 o 30 días y hoy marcado. La vista de una propiedad por mes sigue en "Por propiedad". Componente nuevo compartido en design-system/reservas.',
    que: `Pedido de Alan: una vista tipo hotel para ver de un vistazo qué está libre y cuándo hay recambio, coordinada con la sesión de planificación de Alquileres. Solo alojamiento (por noche y por mes); canchas y salones siguen como estaban.

**Qué se ve.** Calendario arranca en **Todas**: una fila por propiedad, una columna por noche, desde ayer (para ver quién salió hoy). Se elige **7 días**, **14 días** o **30 días**; las flechas mueven la ventana entera y **Hoy** vuelve. La cabecera de días y la columna de nombres quedan fijas, y la grilla scrollea adentro de su caja, nunca la página.

**Las barras.** Cada estadía es una barra de la noche de entrada a la anterior a la salida: el día de salida queda libre, así dos estadías seguidas quedan una al lado de la otra. Dice el huésped y, cuando el dato llegue del mapeo, el canal (Directo o Sitio). Los tonos: confirmada, seña pendiente, ya se fue, reservado en Airbnb (sin nombre: el .ics solo trae fechas), cerrado en Airbnb y bloqueada por vos. La leyenda nombra solo los que se ven.

**Qué se toca.** Una reserva abre su detalle. Un bloqueo abre el modal de fechas bloqueadas de siempre: los de Airbnb no se quitan a mano y nunca abren Agendar a mano. Una noche libre (de hoy en adelante) abre **Agendar a mano** con la propiedad, la entrada y el mínimo de noches (o de meses) ya puestos; el precio lo sigue calculando ese modal.

**Compartido.** \`GrillaOcupacion\` es nueva en \`design-system/reservas\`, pura y controlada (filas, barras, ventana y qué pasa al tocar), sin nada de Alquileres: la pueden usar Turnos o Gimnasio. La cuenta de dónde cae cada barra está aparte, con tests (\`ocupacion.ts\`). **Hay que avisarles a Mateo y a Ale** antes de que la toquen.

**El canal y Airbnb:** la grilla usa \`Reserva.canal\` (Directo o Sitio) y \`Bloqueo.externoTipo\` (reservado o cerrado en Airbnb), que copia el mapeo de la API. La demo no carga canal en sus reservas, así que ahí las barras van sin etiqueta.

**Lo que falta:** el manual de Alquileres para Orbi todavía no existe (tarea del 21/12): cuando se escriba, nombrar **Todas**, **Por propiedad** y **Hoy**.`,
    archivos: [
      'apps/web/src/design-system/reservas/GrillaOcupacion.tsx:115',
      'apps/web/src/design-system/reservas/ocupacion.ts:50',
      'apps/web/src/design-system/reservas/ocupacion.test.ts:1',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:483',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:502',
      'apps/web/src/modules/alquileres/admin/Reservas.tsx:531',
    ],
    antes: { 1280: 'grilla-ocupacion-antes-1280.webp', 390: 'grilla-ocupacion-antes-390.webp' },
    despues: { 1280: 'grilla-ocupacion-despues-1280.webp', 390: 'grilla-ocupacion-despues-390.webp' },
  }),
  entrada({
    modulo: 'alquileres', fecha: F25, slug: 'airbnb-probado-en-produccion-y-sus-menores', tipo: 'tarea', quien: 'Alan',
    titulo: 'El calendario de Airbnb, probado en producción y con sus pendientes menores corregidos',
    foco: 'La pantalla de Airbnb se probó en producción con el negocio de prueba (conectar, sincronizar, desconectar y el rechazo de un enlace ajeno) y se corrigió lo que había quedado anotado: el enlace viaja al panel sin su clave, dos sincronizaciones a la vez no duplican, y un error se ve como error.',
    que: `Después de subir la etapa 4, se probó en \`prueba-alquileres.orbita.site\`: la pantalla muestra el enlace del .ics, rechaza un enlace que no es de Airbnb, y conecta, sincroniza y desconecta (con un enlace de Airbnb inventado, que Airbnb contesta con 404). El negocio quedó sin calendarios. **No se probó una descarga exitosa en producción:** hace falta un aviso real.

Esa prueba mostró dos cosas más, y con ellas se corrigió todo lo que la revisión había dejado anotado:

| Qué estaba mal | Qué quedó |
|---|---|
| Un rechazo salía con el ícono de éxito | El aviso es de error |
| "Sincronizar ahora" decía "Calendario sincronizado" aunque Airbnb no lo hubiera dejado bajar | Dice que no se pudo y por qué. Los botones dicen qué están haciendo mientras tanto |
| El campo del enlace se vaciaba aunque la API lo rechazara | Se vacía recién cuando conectó |
| La campanita decía "sincronizado" con un calendario caído | Dice "no se pudo sincronizar", con el motivo |
| El panel escondía cualquier falla al traer los calendarios como "no hay calendarios" | Solo si la API todavía no los tiene (404) |
| La API devolvía el enlace de Airbnb con su clave a quien pudiera ver reservas | Lo devuelve sin la clave |
| Dos sincronizaciones a la vez podían duplicar bloqueos | Entran de a una, con el candado del recurso |
| Un calendario que fallaba al guardar trababa la cola | Pasa al final |
| El mismo aviso por \`.com\` y por \`.com.ar\` contaba doble | No se conecta dos veces |
| Un dominio de país que redirige al \`.com\` fallaba | Se sigue esa redirección, una vez y solo dentro de Airbnb |
| Las noches a liberar al desconectar podían quedar cortas | Las cuenta el servidor |

**Para Turnos y Gimnasio** (motor compartido): sin migraciones. La sincronización de un calendario ahora toma el candado del recurso (el mismo de \`candado.ts\`), solo en alojamientos con Airbnb conectado.

**Para la grilla de ocupación** (otra tarea en curso): el panel ahora sabe, de cada bloqueo de Airbnb, si allá es una reserva o un cierre a mano (\`externoTipo\`), y de cada reserva, si la cargó el negocio o entró por el sitio (\`canal\`).

**Verificado:** tests de la API y del front en verde, y la pantalla contra la base de dev con un Airbnb de mentira, a 1280 y a 390 px.`,
    archivos: [
      'apps/api/src/reservas/calendarios/reservas-calendarios.service.ts:1',
      'apps/api/src/reservas/calendarios/descarga.ts:1',
      'apps/api/test/unit/reservas.calendarios.unit-spec.ts:1',
      'apps/web/src/modules/alquileres/admin/acciones.ts:1',
      'apps/web/src/modules/alquileres/admin/configuracion/Airbnb.tsx:1',
      'apps/web/src/modules/alquileres/datos/origen/api.ts:1',
      'apps/web/src/modules/alquileres/datos/origen/aviso.ts:1',
      'apps/web/src/modules/alquileres/datos/origen/mapear.ts:1',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F26, slug: 'alta-real', tipo: 'tarea', quien: 'Mateo',
    titulo: 'El alta real de Turnos crea el negocio con su agenda armada',
    foco: 'El alta de Turnos crea el negocio de verdad por el mismo camino que una tienda: plan y pago (o un código del 100%) y confirmAndCreate. El negocio nace con su config de reservas (horario y seña), la agenda del dueño (o el primer espacio) y los servicios que cargó, y /panel lo lleva a su panel de Turnos. Para el público sigue en "Próximamente" hasta que el sitio esté entero: se prende con NEXT_PUBLIC_ALTA_TURNOS=true.',
    que: `Tarea del 30/11 del plan, hecha el 26/11.

**El mismo camino que Tienda.** El alta real ya no se queda en la demo: al terminar "Tu cuenta" pasa al wizard y a la pantalla de plan y pago de siempre (\`/onboarding/plan\`), con \`rubro: "turnos"\` y el rubro de Turnos en \`subrubros\` (\`["barberia"]\`), como se decidió el 15/11. Lo propio de Turnos viaja en \`wizard.turnos\` (\`altaTurnos.ts\`): el horario de "Tu negocio" en la forma del motor (0 = domingo), la seña, la primera agenda y los servicios (sin ninguno cargado, los típicos del rubro). Los planes y los precios son los mismos de Tienda, y se manejan desde el superadmin como siempre. Los precios propios de Turnos se definen cuando esté el modelo de negocio.

**Lo que crea la API** (\`OnboardingService.sembrarTurnos\`, en una transacción):

- **La config de reservas de Turnos,** con el horario y la seña del alta. El resto de las reglas, con los valores de fábrica. Sin esta config el motor contesta 404 en todo el módulo.
- **La primera agenda:** la del dueño (PROFESIONAL, con su memberId y \`rolId: "dueno"\`, como la arma Equipo) o, en los rubros por sala, el primer espacio.
- **Los servicios,** en el orden del alta y en todas las agendas.

Se hace una sola vez: si el negocio ya tiene config de Turnos, no se toca nada, así un reintento del pago no duplica. La llama \`confirmAndCreate()\` (el alta paga y la del código del 100%) y \`POST /onboarding/turnos\` (el atajo de desarrollo, apagado en producción como \`register-business\`). De paso se arregló el log de \`confirmAndCreate\`, que nombraba mal la tarea que fallaba cuando el negocio no tiene local.

**El panel en producción.** \`/panel\` lleva a un negocio de Turnos a \`/panel/turnos\` (\`destinoDelPanel\`), que ahora es ruta de producción: el rubro es el del negocio y no el \`?rubro=\` de la demo, el nombre es el suyo, y un negocio que no es de Turnos vuelve a su panel. Para eso \`GET /auth/me\` trae los \`subrubros\`. Un negocio de Turnos es el de rubro "turnos" con un rubro de Turnos en subrubros, igual que Gimnasio: "turnos" escrito a mano como rubro de una tienda no la cambia de panel.

**Probado:**

- **Unitarios:** 4 de la API (lo que se crea, el espacio sin dueño, el reintento que no duplica y el horario inválido) y 3 del alta (el horario, la seña, la agenda y los servicios que viajan), más el ruteo de /panel y la lista de rubros copiada.
- **Contra la API local y la base de dev, por el camino real:** el checkout con un código del 100% de prueba y la confirmación crearon el negocio (psicología, sin seña, tres días) con su config, la agenda "Lic. Sosa" y su servicio, y el sitio público ya los lista. \`/auth/me\` devuelve \`industry: "turnos"\` y \`subrubros: ["psico"]\`. Un \`wizard.turnos\` inválido da 400 en el checkout.

**Lo que queda:**

- **El sitio público del negocio** (portada y reserva en \`<slug>.orbita.site\`): la portada usa las rutas y los datos de la demo. Va con la tarea de sacar lo que quedó de la demo. Hasta entonces el alta de Turnos sigue en "Próximamente" para el público.
- **La forma del sitio, la cuenta del cliente y las zonas** que pide el alta todavía no se guardan: el sitio real no las lee.
- **Los precios propios de Turnos** en el superadmin, cuando esté el modelo de negocio.`,
    archivos: [
      'apps/web/src/modules/onboarding/alta/altaTurnos.ts:17',
      'apps/web/src/modules/onboarding/alta/Alta.tsx:366',
      'apps/web/src/modules/onboarding/alta/modelo.ts:71',
      'apps/api/src/onboarding/onboarding.service.ts:476',
      'apps/api/src/onboarding/dto/alta-turnos.dto.ts:41',
      'apps/api/src/subscriptions/subscriptions.service.ts:1017',
      'apps/web/src/lib/reservas/destinoPanel.ts:33',
      'apps/web/src/pages/panel/turnos.tsx:30',
      'apps/api/test/unit/onboarding-alta-turnos.unit-spec.ts:27',
      'apps/web/src/modules/onboarding/alta/__tests__/altaTurnos.test.ts:11',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F26, slug: 'estadisticas-y-ganancias-de-airbnb', tipo: 'tarea', quien: 'Alan',
    titulo: 'Estadísticas de la estadía, con las ganancias de Airbnb importadas',
    foco: 'En alojamiento, "Ingresos" pasa a ser "Estadísticas": ocupación, ingresos por canal, precio por noche e ingreso por noche disponible, contando lo de Airbnb. El dueño importa el archivo de ganancias que descarga de Airbnb y esa plata, esas noches y esos huéspedes entran a sus números, una sola vez.',
    que: `Etapa 5 del plan de Alquileres en producción (\`docs/superpowers/plans/2026-11-26-alquileres-estadisticas-y-csv-airbnb.md\`, con su diseño al lado). Es el faltante F18 del mapa y los puntos 7.2 y 7.6 del diseño del 18/11.

**Por qué hacía falta.** El calendario de Airbnb trae fechas, no plata ni huésped. Y cuando una estadía termina Airbnb deja de publicarla: al día siguiente esas noches desaparecían del panel. Sin las ganancias, los números de un dueño que alquila sobre todo por Airbnb quedaban a la mitad.

**Importar las ganancias** (pantalla Airbnb, solo en un alojamiento real). El dueño elige el archivo CSV que descarga de Airbnb, ve qué trae (cuántas estadías, de qué fechas, cuánto por moneda, qué filas quedaron afuera y por qué), dice a qué propiedad corresponde cada aviso y lo importa. La unión de cada aviso con su propiedad se recuerda.

| Qué pasa | Qué hace Órbita |
|---|---|
| Se importa dos veces el mismo archivo | No duplica: cada fila del archivo es un movimiento y se reconoce |
| Se importa el archivo de otro período, con otra cuota o un ajuste de una estadía ya importada | Se suma a lo que estaba, en cualquier orden. No lo pisa |
| Al archivo le falta una columna, o no es el de Airbnb | No guarda nada y dice qué falta |
| Una reserva pagada en partes, o con un ajuste | Se suma en una sola estadía |
| Una devolución total | Se guarda, y las estadísticas no la cuentan |
| Un aviso que no es de este negocio | Se marca "no importar" |
| Se subió el archivo equivocado | "Borrar todo lo importado", con confirmación |

El archivo se lee **por nombre de columna** (en inglés o en castellano), nunca por posición, porque Airbnb no documenta el formato y el anfitrión elige qué columnas baja. El texto del archivo no se guarda.

**Estadísticas** (reemplaza a Ingresos en alojamiento; canchas y salones siguen con Ingresos):

- Ocupación, ingresos, precio por noche e ingreso por noche disponible, en total y por propiedad, contra el período anterior.
- De dónde vienen: directo, el sitio propio y Airbnb.
- Estadía promedio y anticipación (días entre que reservan y entran).
- Por cobrar y llegadas y salidas, como antes.

Las reglas de las cuentas, que son las que evitan números engañosos:

- **Todo se mide por noches, del inicio del período hasta hoy.** La plata de cada estadía se reparte entre sus noches. Lo ya reservado para el resto del período va en una línea aparte. Un período que no terminó se compara contra los mismos días del anterior.
- **Una noche que está por dos lados cuenta una vez** (el bloqueo de Airbnb y su estadía importada).
- **Pesos y dólares no se suman.** Lo que Airbnb pagó en otra moneda se muestra aparte, con su moneda, y no entra en los promedios.
- Lo que el dueño bloqueó, o cerró a mano en Airbnb, no cuenta como noche disponible.
- Si una estadía importada pisa noches de una reserva propia, se avisa con el código y con qué reserva es. No se descuenta nada solo.

**Las noches de Airbnb que ya pasaron se conservan.** La sincronización del calendario ya no borra los bloqueos de estadías terminadas: quedan como historia. La ficha de un bloqueo de Airbnb muestra el huésped y lo cobrado cuando hay una estadía importada con sus fechas.

**Para Turnos y Gimnasio** (motor compartido): dos migraciones, \`20261126120000_alquileres_ingresos_externos\` y \`20261126120100_alquileres_ingresos_movimientos\`, con dos tablas nuevas de Alquileres que no tocan ninguna otra. Del motor cambia una sola cosa, en la sincronización de un calendario de Airbnb (qué bloqueos borra), que solo corre en alojamientos con Airbnb conectado. El módulo nuevo de la API, \`apps/api/src/alquileres/\`, vive al lado del motor como el de Gimnasio.

**Revisión:** un revisor independiente leyó toda la rama. Sin problemas de seguridad ni de aislamiento; sí dos defectos que se corrigieron antes de subir (importar un archivo parcial pisaba el total de una estadía; una propiedad pausada sumaba plata pero no noches) y varios menores. El detalle está al final del plan.

**Verificado:** tests de la API y del front en verde. Contra la base de dev, por API y en pantalla a 1280 y a 390 px: vista previa, importar, reimportar sin duplicar, los rechazos sin guardar nada, las estadísticas con pesos y dólares, la ficha del bloqueo con su huésped, y una estadía ya terminada que sigue contando después de que Airbnb la deja de publicar.

**Sin verificar:** un archivo real de Airbnb. El formato en castellano se armó con los nombres de columna más probables; si un archivo real no se entiende, la importación lo dice y no guarda nada, y se ajusta la lista de nombres.

${comoQuedo('alquileres', ['Estadísticas · 1280', 'estadisticas-1280.webp'], ['Estadísticas · 390', 'estadisticas-390.webp'], ['Importar ganancias de Airbnb · 1280', 'ganancias-airbnb-1280.webp'])}`,
    archivos: [
      'apps/api/src/alquileres/dominio/csv-airbnb.ts:1',
      'apps/api/src/alquileres/alquileres-ingresos.service.ts:1',
      'apps/api/src/alquileres/alquileres-panel.controller.ts:1',
      'apps/api/src/alquileres/README.md:1',
      'apps/api/prisma/migrations/20261126120000_alquileres_ingresos_externos/migration.sql:1',
      'apps/api/src/reservas/calendarios/reservas-calendarios.service.ts:1',
      'apps/web/src/modules/alquileres/datos/estadisticas.ts:1',
      'apps/web/src/modules/alquileres/admin/Estadisticas.tsx:1',
      'apps/web/src/modules/alquileres/admin/configuracion/GananciasAirbnb.tsx:1',
      'apps/web/src/modules/alquileres/datos/origen/alquileresApi.ts:1',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F27N, slug: 'ganancias-de-airbnb-en-el-menu', tipo: 'tarea', quien: 'Alan',
    titulo: 'Las ganancias de Airbnb, con su propia entrada en el menú',
    foco: 'Importar las ganancias de Airbnb dejó de ser el tercer bloque de la pantalla Airbnb, abajo de todo, y pasó a ser una sección del menú, al lado de Estadísticas. El primer día en producción no se encontró.',
    que: `**Qué pasó.** La etapa 5 salió a producción el 27/11 con la importación de ganancias adentro de la pantalla **Airbnb**, debajo de los dos bloques del calendario. En una pantalla común quedaba fuera de la vista. Alan la buscó como "la pantalla de ganancias" y no la encontró: quien busca la plata no baja hasta el fondo de la pantalla del calendario.

**Qué cambió** (solo el frontend; la API no se tocó):

- **Ganancias de Airbnb** es una sección del menú, en el grupo de arriba, justo después de **Estadísticas**, que es donde se ve esa plata. La dirección es \`?vista=ganancias\`. El botón "Elegir archivo" queda a la vista sin bajar.
- Solo aparece en un alojamiento real: ni la demo ni canchas ni salones la tienen. Si la API no tiene la ruta de ganancias, la sección no se ofrece.
- Cuando ya hay algo importado, la pantalla arranca con **Lo que ya importaste** (cuántas estadías, hasta qué fecha, cuándo fue la última vez), con "Ver en Estadísticas" y "Borrar todo lo importado". Abajo, **Importar otro archivo**.
- La pantalla **Airbnb** vuelve a ser solo el calendario, con un atajo ("Importar ganancias") para quien la busque ahí. El atajo de Estadísticas lleva a la sección nueva.
- El buscador del panel (Ctrl K) la encuentra por "ganancias".

No cambia nada de cómo se importa: el mismo archivo, la misma vista previa, las mismas uniones de aviso con propiedad.

**Verificado:** en el panel real local contra la base de dev, a 1280 y a 390 px: entrar desde el menú, la vista previa, importar, el resumen, ir a Estadísticas, borrar todo, el atajo desde Airbnb y el buscador. Sin scroll horizontal y sin errores de red. Tests del menú en verde.

${comoQuedo('alquileres', ['Ganancias de Airbnb, en el menú · 1280', 'ganancias-menu-1280.webp'], ['Ganancias de Airbnb · 390', 'ganancias-menu-390.webp'], ['Airbnb, solo el calendario · 1280', 'airbnb-sin-ganancias-1280.webp'])}`,
    archivos: [
      'apps/web/src/modules/alquileres/admin/navegacion.ts:56',
      'apps/web/src/modules/alquileres/admin/Panel.tsx:104',
      'apps/web/src/modules/alquileres/admin/configuracion/GananciasAirbnb.tsx:1',
      'apps/web/src/modules/alquileres/admin/configuracion/Airbnb.tsx:1',
      'apps/web/src/modules/alquileres/admin/navegacion.test.ts:92',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F28N, slug: 'menores-de-estadia', tipo: 'tarea', quien: 'Alan',
    titulo: 'Los cinco pendientes menores de la estadía',
    foco: 'Lo que había quedado anotado sin corregir al cerrar la etapa 5: una cancelación de Airbnb que podía quedar como ocupada, la campanita, un aviso de error equivocado, cómo sacar lo importado de un solo aviso y la semilla de dev.',
    que: `Al cerrar la etapa 5 quedaron cinco cosas anotadas como menores. Están las cinco.

**1 · Una cancelación de Airbnb que quedaba como noches ocupadas.** Las estadías de Airbnb que ya terminaron se conservan como historia (Airbnb las deja de publicar y sin eso la ocupación bajaría sola). El hueco: si el calendario no se podía bajar desde antes de una cancelación hasta después de la fecha de salida, ese bloqueo ya había "terminado" y quedaba como historia de algo que no pasó, y nadie lo podía sacar. Ahora cada corrida anota cuándo vino el bloqueo por última vez en el archivo, y uno que terminó **sin haberse visto nunca empezado** no se conserva. No se sabe si pasó o se canceló, así que no se afirma: si pasó, sus noches vuelven con las ganancias importadas. Toca la sincronización del motor compartido (solo los bloqueos que vienen de un calendario externo).

**2 · La campanita contaba lo que ya pasó.** "Airbnb: sincronizado · N fechas bloqueadas" contaba también las estadías de Airbnb terminadas. Cuenta solo las que siguen por delante.

**3 · "No se pudo guardar" cuando sí se había guardado.** Si una escritura salía bien y lo que fallaba era volver a traer el panel (se corta la conexión justo ahí), el aviso decía "No se pudo guardar" y, al importar, la vista previa quedaba abierta invitando a reintentar. Ahora dice lo que pasó: "Se guardó, pero no pudimos actualizar la pantalla", y al importar, "Ganancias importadas" con la cuenta y el pedido de recargar. Vale para todas las escrituras del panel real, no solo para importar.

**4 · Sacar lo importado de un solo aviso.** Elegir "no importar" para un aviso no borra lo que ya se había importado de él, y la única salida era borrar todo. Ahora **Lo que ya importaste** lista cada aviso de Airbnb con la propiedad a la que está unido y cuántas estadías tiene; con más de uno, cada uno tiene su "Borrar", que además olvida la unión (es la salida de haberlo unido a la propiedad equivocada). Y al elegir "no importar" se dice que lo que ya estaba queda como está. Ruta nueva: \`POST /alquileres/ingresos/airbnb/borrar-aviso\`.

**5 · La semilla de dev.** \`seed-alquileres-prueba.ts\` fallaba al rearmar un negocio de prueba que tuviera un calendario conectado o algo importado. Borra también eso.

**Verificado:** tests primero en cada uno (los de la sincronización, los de ingresos, los del origen del panel y los de la pantalla). En el panel real local contra dev, a 1280 y a 390: importar dos avisos, la lista por aviso, "no importar" con algo ya importado, importar con la recarga cortada a propósito, borrar un aviso y borrar todo (dev quedó limpio). La campanita no se pudo mirar en el navegador (el negocio de prueba no tiene un calendario conectado): queda cubierta por su test.

${comoQuedo('alquileres', ['Lo importado, por aviso · 1280', 'ganancias-por-aviso-1280.webp'], ['Lo importado, por aviso · 390', 'ganancias-por-aviso-390.webp'], ['Importó, pero no pudo volver a traer el panel · 1280', 'ganancias-recarga-caida-1280.webp'])}`,
    archivos: [
      'apps/api/src/reservas/calendarios/reservas-calendarios.service.ts:258',
      'apps/api/src/alquileres/alquileres-ingresos.service.ts:264',
      'apps/api/prisma/seed-alquileres-prueba.ts:132',
      'apps/web/src/modules/alquileres/admin/acciones.ts:43',
      'apps/web/src/modules/alquileres/datos/origen/api.ts:137',
      'apps/web/src/modules/alquileres/admin/configuracion/ganancias.ts:38',
      'apps/web/src/modules/alquileres/admin/configuracion/GananciasAirbnb.tsx:1',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F28N, slug: 'canchas-panel-real', tipo: 'tarea', quien: 'Alan',
    titulo: 'Canchas C1: un negocio real por hora, creado desde Superadmin y con su panel guardando',
    foco: 'El segundo modo de Alquileres empieza el mismo camino que la estadía: Superadmin ya crea negocios por hora (canchas, salas, boxes) y su panel guarda en la API canchas, extras, horario, reglas, turnos a mano y días bloqueados.',
    que: `**Qué se puede hacer ahora.** En Superadmin, "Crear negocio de Alquileres" ofrece también los seis rubros por hora (complejo de canchas, salas de ensayo, boxes, estudio, coworking, sala de reuniones). El negocio nace oculto de buscadores, con cortesía y abierto todos los días de 9 a 24. Su dueño entra al panel y guarda en la base:

- **Canchas** (o salas, boxes): crear, editar y quitar, cada una con su precio por hora.
- **Extras**, **Reglas de reserva** (cómo se arma un turno y hasta cuándo se cancela) y **Pagos y señas**.
- **Horarios**, que en el panel real es una sección propia, y ahí mismo la dirección del complejo.
- **Un turno a mano**, de uno o varios turnos seguidos, con extras. El total lo calcula el servidor.
- **Días bloqueados**, en una cancha o en todas. Bloquear o desbloquear todas es una sola operación, con un solo aviso.

Registrar la seña o el saldo, marcar realizada y cancelar ya andaban: no dependen del modo.

**Lo que se decidió** (diseño \`docs/superpowers/specs/2026-11-28-alquileres-canchas-design.md\`, § 6):

- **Un largo de turno y un horario para todo el complejo**, como la demo. Un complejo con fútbol (60 minutos) y pádel (90) todavía no se configura bien: es lo primero de la etapa siguiente a los precios.
- **El turno y los extras son del negocio** y viven en la config de reservas (un negocio nuevo no tiene ninguna cancha). A cada cancha se copian al guardar, porque el motor los quiere por cancha.
- **Lo que se guarda es el precio de un turno, redondeado a cien.** El dueño carga el precio por hora; si el turno no dura una hora, Canchas dice al lado cuánto sale. Así el total que muestra el panel y el que cobra el servidor son siempre el mismo número (probado con 37.500 la hora y turnos de 90 minutos: $56.300 el turno).
- **"Precios por horario" no aparece en el panel real** hasta que el servidor sepa calcularlo (etapa C3). Tampoco Mensajes, Calendarios, Datos del negocio ni Equipo.
- **La seña, como en la estadía:** la reserva queda pendiente hasta que el dueño la registra.

**Dos cosas que salieron al probar.**

- **Guardar varias veces seguidas dejaba el panel sin poder recargar.** Cada guardado volvía a pedir todo el panel: en el negocio de prueba (800 reservas) eran unos 16 pedidos, y la API corta a los 60 por minuto. Ahora las reservas se piden de a 500 y no se vuelven a pedir cuando lo guardado no las toca (la config, lo que se alquila, un bloqueo). Vale también para la estadía. Y **tocar una reserva** (agendar, registrar una seña, cancelar) ya no vuelve a pedir nada: la API devuelve la reserva como quedó y el panel la cambia en el lugar. Agendar es un pedido; registrar la seña, dos; cancelar, uno. Si la última carga completa tiene más de dos minutos se trae todo, así entra lo que se reservó por otro lado.
- **Un guardado que falla por la mitad** (se crearon dos canchas de tres) recarga y avisa "Se guardó una parte": antes, volver a guardar duplicaba lo que ya había entrado. Si lo que quedó a medias es un cambio del turno o de los extras, el panel avisa arriba cuántas canchas quedaron con lo de antes y ofrece "Terminar de guardar"; cualquier guardado posterior también las termina. Y "Guardar cambios" ya no manda dos veces lo mismo con un doble clic. Vale para la estadía también, igual que registrar un pago cuando el paso siguiente falla (antes, reintentar anotaba la seña dos veces).

**Lo que no entra todavía:** salones, precios por horario, "no vino", mover un turno, turnos fijos, bloquear por horas, y el sitio público de un negocio por hora (etapa C2). La seña estimada antes de reservar puede diferir en menos de $50 de la del servidor (pasa igual en la estadía).

**Verificado:** tests primero en cada pieza. En el panel real local contra dev, con el negocio de prueba \`canchas-prueba\`, a 1280 y a 390: agregar y quitar una cancha, cambiar el horario y la dirección, pasar el turno a 90 minutos y volver, agregar un extra, agendar dos turnos seguidos con un extra (total del panel $77.000, el mismo que devolvió la API), registrar la seña, cancelar, y bloquear y desbloquear un día en todas las canchas. Sin errores de la API, sin scroll horizontal, y dev quedó como estaba. También, cortando a propósito la tercera cancha de un cambio de turno: el aviso "Se guardó una parte", el aviso de arriba con las canchas que quedaron atrás y "Terminar de guardar" (reescribe solo esas dos); un doble clic en "Guardar cambios" manda una sola escritura; y con el turno pasado a 1 h 30 la agenda sigue mostrando las reservas ya tomadas con su horario. La demo de canchas y el panel real de la estadía, sin cambios. **Sin verificar:** crear el negocio por hora desde Superadmin (tiene sus tests; en producción lo crea Alan), y nada de esto está en producción todavía.

${comoQuedo('alquileres', ['Canchas, en el panel real · 1280', 'canchas-panel-real-1280.webp'], ['Canchas, en el panel real · 390', 'canchas-panel-real-390.webp'], ['Horarios y la dirección · 1280', 'canchas-horarios-1280.webp'], ['Un guardado a medias: "Terminar de guardar" · 1280', 'canchas-terminar-de-guardar-1280.webp'])}`,
    archivos: [
      'apps/api/src/platform/negocios-alquileres.service.ts:14',
      'apps/web/src/modules/superadmin/negocioAlquileres.ts:7',
      'apps/web/src/modules/alquileres/datos/origen/escribir.ts:66',
      'apps/web/src/modules/alquileres/datos/origen/api.ts:197',
      'apps/web/src/modules/alquileres/datos/origen/mapear.ts:267',
      'apps/web/src/modules/alquileres/admin/navegacion.ts:61',
      'apps/web/src/modules/alquileres/admin/configuracion/Horarios.tsx:1',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F30N, slug: 'canchas-sitio-real', tipo: 'tarea', quien: 'Alan',
    titulo: 'Canchas C2: el sitio de un negocio por hora reserva de verdad',
    foco: 'El sitio público de un complejo de canchas (o una sala, un box) muestra los horarios libres que da el servidor, deja reservar uno o varios turnos seguidos con extras, y la reserva se ve y se cancela con su enlace personal.',
    que: `**Qué se puede hacer ahora.** En \`<slug>.orbita.site\` de un negocio por hora:

- **La portada** lista las canchas con su precio por hora y los próximos horarios libres de hoy.
- **Reservar:** cancha, día y horario (uno o varios turnos seguidos), extras y datos. El total es el que calcula el servidor. Queda confirmada al instante o pendiente, según lo que tenga configurado el negocio.
- **Mi reserva** (el enlace personal, que también llega por email): el día, el horario, los extras, el total, y cancelar según la política del negocio.
- En el panel, la reserva aparece en la agenda; y al volver a la pestaña del panel después de un rato se pone al día sola, sin recargar la página.

**Lo que se decidió** (diseño \`docs/superpowers/specs/2026-11-28-alquileres-canchas-design.md\`, etapa C2):

- **Los horarios salen del servidor, no del navegador.** El sitio no conoce las reservas de otros ni los bloqueos: pide los horarios de una cancha en un día recién cuando hacen falta (uno por cancha al entrar a la portada, uno al elegir un día) y no repite lo ya pedido.
- **La reserva es en un paso, sin retención**, como la estadía. Si el horario se ocupa mientras la persona escribe sus datos, el sitio lo dice con el mensaje del servidor, vuelve al paso del horario y ese horario ya figura tomado.
- **No se cobra nada al reservar.** La seña se coordina después; los textos del sitio real lo dicen así.
- **Sin mapa:** un negocio por hora carga su dirección (en Horarios) pero no sus coordenadas. El sitio muestra la dirección con un enlace para abrirla en Google Maps.
- **El flujo es el de la demo** (primero la cancha, después el día y el horario). Buscar por horario entre todas las canchas queda para la etapa siguiente.

**Lo que salió al mirar las capturas.** La portada decía "56 horarios libres hoy" con el día bloqueado: ese número se calculaba en el navegador. Ahora sale del servidor (ese día dice 0), y hasta saberlo muestra los días que abre. Y "Cómo funciona" hablaba de confirmar pagando la seña: se corrigió para el sitio real. Y la revisión final marcó que el refresco del panel al volver a la pestaña volvía a montar los formularios, con lo que se perdía lo que el dueño estaba escribiendo: ahora trae los datos sin tocar los formularios, y una recarga vieja que llega tarde no pisa lo que se guardó después.

**Lo que no entra todavía:** buscar por horario, reprogramar desde Mi reserva, la seña online, los precios por horario (C3) y el sitio de los salones.

**Verificado:** tests primero en lo puro (el pedido de un turno, las franjas del servidor, qué se muestra hoy, cuándo se refresca el panel). En local contra dev, con el negocio de prueba \`canchas-prueba\`, a 1280 y a 390: la portada (ocho pedidos a la API con cuatro canchas: uno de horarios por cancha); la grilla de horarios igual a la que devolvió el servidor; reservar dos turnos seguidos con un extra (total $95.000 y seña $28.500, los mismos que devolvió la API); ese horario ya no se ofrece al volver a entrar; el horario que se ocupa en el medio (se reservó por la API desde afuera con la página en el paso de datos: "Ese horario se acaba de ocupar. Elegí otro."); Mi reserva con día y horario; cancelar; y la reserva cancelada a la vista en el panel. Sin scroll horizontal y sin errores. El sitio de la estadía, sin cambios. Dev quedó sin reservas de prueba en pie. **Sin verificar:** el email con el enlace (en local no se manda), el refresco del panel al volver a la pestaña (tiene su test, no se miró en pantalla) y nada de esto está en producción.

${comoQuedo('alquileres', ['El sitio de un complejo de canchas · 1280', 'canchas-sitio-1280.webp'], ['El sitio de un complejo de canchas · 390', 'canchas-sitio-390.webp'], ['Elegir día y horario, con lo que da el servidor · 1280', 'canchas-sitio-reserva-1280.webp'])}`,
    archivos: [
      'apps/web/src/modules/alquileres/storefront/SitioReal.tsx:1',
      'apps/web/src/modules/alquileres/storefront/horarios.ts:1',
      'apps/web/src/modules/alquileres/storefront/Reserva.tsx:1',
      'apps/web/src/modules/alquileres/storefront/Home.tsx:1',
      'apps/web/src/modules/alquileres/storefront/MiReserva.tsx:1',
      'apps/web/src/modules/alquileres/datos/origen/sitio.ts:1',
      'apps/web/src/modules/alquileres/datos/origen/api.ts:1',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F01D, slug: 'canchas-fotos-y-sitio-por-hora', tipo: 'tarea', quien: 'Alan',
    titulo: 'Fotos de las canchas y de las propiedades, y lo que faltaba del sitio por hora',
    foco: 'Desde el panel real se sube la foto de cada cancha y las de cada propiedad. El sitio de un negocio por hora toma el turno, los extras y la seña de cada cancha tal como los cobra el servidor.',
    que: `**Fotos.** En Canchas (panel real) cada cancha tiene "Subir foto", "Cambiar foto" y "Quitar foto". En Propiedades, "Agregar foto", quitar cada una y "Primera" para elegir la de portada. La subida es la misma de Apariencia en Tienda (el servidor la pasa a webp; hasta 10 MB, JPG, PNG o WebP) y queda guardada al tocar "Guardar cambios". Una cancha o una propiedad nueva nace sin foto (antes nacía con la de ejemplo), y cuando falta no queda una imagen rota ni un hueco: la portada toma la primera foto que haya, la ficha de una propiedad sin fotos arranca por sus datos y Qué hay libre muestra un recuadro vacío. Una foto que termina de subir se suma sin pisar lo que el dueño editó mientras subía.

**Lo que faltaba del sitio por hora** (los pendientes menores de la revisión de C2):

- El turno, los turnos seguidos y los extras salen de cada cancha, que es lo que cobra el servidor, y no de un valor del negocio que podía haber quedado viejo.
- La seña estimada se redondea al peso, igual que el servidor (antes podía diferir en menos de $50).
- Si al reservar se corta la conexión, el sitio no tira los horarios que ya tenía y ofrece "Probar de nuevo", anunciado para lectores de pantalla. Si el servidor rechaza la reserva y el horario ya no se ofrece (pasó la hora, el negocio bloqueó el día), "Confirmar" vuelve a Cuándo con el aviso, en lugar de quedar sin hacer nada.
- Los textos de un negocio que deja tomar un solo turno por reserva ya no hablan de turnos seguidos.
- **Vaciar el detalle de una cancha o de una propiedad** ahora se guarda: antes, borrar el texto no mandaba nada. Para eso el tipo compartido \`GuardarRecurso.descripcion\` de \`lib/reservasApi\` acepta \`null\`; Turnos y Gimnasio no cambian.

**Verificado:** tests primero (lo que se puede subir, la seña al peso, el detalle vacío, lo propio de cada cancha, el pedido sin conexión). En local contra dev, con el negocio de prueba \`canchas-prueba\`: subir una foto de prueba a una cancha (la API respondió 201), verla en el panel y en la portada del sitio, y quitarla; y en las reservas de prueba de los precios por horario, la seña del sitio igual a la de la API ($10.800 y $24.300); un rechazo del servidor simulado en el paso de datos vuelve a Cuándo con "Ese horario ya pasó."; y Qué hay libre con una cancha sin foto, sin imagen vacía ni avisos en la consola. Sin errores, y dev quedó sin la foto de prueba. **Sin verificar en pantalla:** las fotos de las propiedades (el mismo componente), vaciar el detalle y "Probar de nuevo" sin conexión; tienen sus tests. Nada de esto está en producción todavía.

${comoQuedo('alquileres', ['Canchas con su foto, en el panel real · 1280', 'canchas-fotos-panel-1280.webp'], ['Canchas con su foto, en el panel real · 390', 'canchas-fotos-panel-390.webp'], ['La foto en el sitio · 1280', 'canchas-fotos-sitio-1280.webp'])}`,
    archivos: [
      'apps/web/src/modules/alquileres/admin/configuracion/SubirFoto.tsx:1',
      'apps/web/src/modules/alquileres/admin/configuracion/fotos.ts:1',
      'apps/web/src/modules/alquileres/admin/configuracion/Canchas.tsx:50',
      'apps/web/src/modules/alquileres/admin/configuracion/Propiedades.tsx:85',
      'apps/web/src/modules/alquileres/storefront/Reserva.tsx:111',
      'apps/web/src/modules/alquileres/datos/index.ts:776',
      'apps/web/src/modules/alquileres/datos/origen/sitio.ts:59',
      'apps/web/src/lib/reservasApi/tipos.ts:1',
    ],
  }),
  entrada({
    modulo: 'alquileres', fecha: F01D, slug: 'canchas-precios-por-horario', tipo: 'tarea', quien: 'Alan',
    titulo: 'Canchas C3: precios por horario, cobrados por el servidor',
    foco: 'Un negocio por hora carga en su panel real descuentos y recargos por franja horaria; el sitio muestra el precio de cada horario y el servidor cobra exactamente ese número.',
    que: `**Qué se puede hacer ahora.** En el panel real de un negocio por hora, "Precios por horario" (entre Extras y Horarios): franjas con sus días, desde, hasta y un ajuste de −30 % a +30 %, y debajo "Así queda", lo que vale cada hora de una cancha en un día. En el sitio, cada horario con ajuste muestra el porcentaje y el resumen da el total con el descuento o el recargo. La reserva la cobra el servidor con las mismas franjas.

**Lo que se decidió** (plan \`docs/superpowers/plans/2026-12-01-alquileres-canchas-c3.md\`):

- **Las franjas son del negocio**, como el turno y los extras: se guardan en la config (\`datos.alquileres.reglasPrecio\`) y se copian a cada cancha (\`datos.reglasPrecio\`), que es de donde las leen el servidor y el sitio. Una cancha que quedó sin las franjas cuenta como desfasada y el próximo guardado la termina (el mismo "Terminar de guardar" de C1).
- **El motor compartido calcula el precio** (\`apps/api/src/reservas/dominio/precio-por-horario.ts\`) con el mismo algoritmo y el mismo redondeo que el panel y el sitio: el ajuste de cada turno sobre su tramo, redondeado a cien. Solo cuenta en los recursos \`CANCHA\`: Turnos y Gimnasio no cambian, y una cancha sin franjas cobra lo de antes. Una franja mal guardada se ignora y no rompe la reserva. Es un cambio del motor compartido: Mateo y Ale se enteran antes de que llegue a \`main\`.
- Los días: el panel guarda 0 = lunes y el motor convierte desde su 0 = domingo.
- Al reprogramar no se recalcula el precio (política del motor: solo los alojamientos).

**Verificado:** tests primero en el motor (la función pura, y \`resolverPedido\` con −20 % de 10 a 12 los martes, turnos que cruzan el borde, sin franjas, un recurso que no es cancha y el precio a mano) y en el panel (guardar, quitar todas, la cancha desfasada, el menú). Los tests de la API y de Alquileres, en verde. En local contra dev, con el negocio de prueba \`canchas-prueba\`: cargar −20 % de 9 a 11 (se guardaron la config y las cuatro canchas); el sitio mostró −20 % en 09:00 y 10:00 y $45.000 en 11:00; reservar 09:00 (el sitio decía $36.000 con seña de $10.800 y la API cobró lo mismo) y 10:00 por dos turnos, que cruza el borde ($81.000 = $36.000 + $45.000 con seña de $24.300, lo mismo en la API). Las dos reservas se cancelaron y la franja se quitó: dev quedó como estaba. Sin errores y sin scroll horizontal a 390. **Sin verificar:** turnos de 90 minutos en pantalla (tienen su test). Nada de esto está en producción todavía.

${comoQuedo('alquileres', ['Precios por horario, en el panel real · 1280', 'canchas-precios-panel-1280.webp'], ['Precios por horario, en el panel real · 390', 'canchas-precios-panel-390.webp'], ['El descuento en el sitio · 1280', 'canchas-precios-sitio-1280.webp'], ['El descuento en el sitio · 390', 'canchas-precios-sitio-390.webp'])}`,
    archivos: [
      'apps/api/src/reservas/dominio/precio-por-horario.ts:1',
      'apps/api/src/reservas/reservas.service.ts:194',
      'apps/web/src/modules/alquileres/admin/configuracion/Precios.tsx:1',
      'apps/web/src/modules/alquileres/datos/origen/escribir.ts:81',
      'apps/web/src/modules/alquileres/datos/origen/api.ts:212',
      'apps/web/src/modules/alquileres/datos/origen/mapear.ts:284',
      'apps/web/src/modules/alquileres/admin/navegacion.ts:49',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F30N, slug: 'sitio-real', tipo: 'tarea', quien: 'Mateo',
    titulo: 'El sitio público de un negocio real de Turnos, sin nada inventado',
    foco: 'El subdominio de un negocio de Turnos muestra su página y /reserva reserva sobre la API. Lo que el negocio no cargó no se muestra: nunca se completa con los datos de ejemplo. De paso se corrigió que la dirección del cliente no llegaba en los turnos a domicilio. Por ahora es la página simple; el sitio completo queda pendiente.',
    que: `Hecho el 30/11, después del alta real: un negocio de Turnos ya tiene panel y sitio. Adelanta la parte del sitio de la tarea del 03/12 (sacar lo que quedó de la demo), que sigue abierta.

**El sitio** (\`SitioReal.tsx\`). Sigue el patrón de Alquileres: las mismas pantallas de la demo, con un proveedor que da los links del negocio (\`useRuta\`), su día y su hora. \`sitioDelNegocio\` manda la portada y /reserva de un negocio de Turnos a su sitio. La marca y el WhatsApp salen de la config de su tienda; el horario, la seña, los servicios y las agendas, de la API de reservas. Los legales son los de su tienda. "Mis turnos" no aparece (falta la cuenta del cliente): cada turno se maneja desde su enlace personal. Se quitó la página local /turnos-demo/reserva-api, que esto reemplaza.

**Dónde atiende** (API, compartida). La config pública de un negocio de Turnos suma si atiende en un local o a domicilio. La dirección sale solo si atiende en un local: la de quien trabaja a domicilio puede ser su casa. Los demás rubros no cambian.

**Lo que se encontró al probarlo con un negocio de dev.** Los tipos y los tests pasaban, pero la pantalla mostraba como propios datos que el negocio nunca cargó:

- **Teléfono, dirección, barrio, zonas e Instagram** se completaban con los de ejemplo: alguien podía escribirle a un desconocido. Con \`IdentidadDemo.real\`, lo que falta no se muestra. Un test lo cuida en los 23 rubros.
- **"Abierto ahora"** usaba el reloj fijo de la demo. Ahora usa la hora de Argentina y se actualiza cada minuto.
- **Fotos de modelos** como si fueran quienes atienden, fotos de archivo en los servicios, la etiqueta "Más elegido" y un recordatorio por WhatsApp que no existe: en un sitio real no están. Las agendas muestran sus iniciales.
- **Un turno pendiente decía "Confirmado".** Ahora dice "Por confirmar".
- **El QR** llevaba una dirección armada con el nombre, que podía ser el subdominio de otro negocio. Ahora abre el enlace personal del turno. Con ese enlace no entraba en el QR y fallaba la pantalla de confirmación (se vio antes de publicarlo): se agregó la versión 5 (hasta 106 bytes) y, si aun así no entra, el QR no se muestra. Se comprobó escaneándolo con OpenCV, también en el límite.
- **El archivo de calendario** tenía fijo el año 2026, así que un turno de enero salía con una fecha inválida, y todos llevaban el código de la demo. Ahora usa la fecha y el código del turno.

**La dirección del cliente.** En un turno a domicilio el formulario la pide, pero no se mandaba. Ahora va en las notas del turno ("A domicilio: …"), que es donde la muestra el panel. Además, el panel junta la nota del cliente con la del equipo: antes la del equipo tapaba la otra.

**Probado:**

- **Unitarios:** el sitio (9), el QR (2) y, en la API, cuándo sale la dirección (3).
- **Contra la API local y la base de dev:** con dos negocios (una barbería y el consultorio creado con el alta real) se dibujaron la portada, los pasos de servicio, profesional y datos, y la confirmación, buscando restos de la demo. Se reservó un turno con dirección, se verificó en la base que llegó y se canceló.
- **Falta verlo en el navegador,** en celular y en escritorio.

**Lo que queda:**

- **El sitio completo** (equipo, galería, opiniones): su portada todavía usa datos de ejemplo. Hasta entonces, todos los negocios tienen la página simple, aunque en el alta hayan elegido la web.
- **La foto de portada** es una de archivo del rubro hasta que el dueño pueda subir la suya.
- **"Abierto ahora" no conoce los feriados ni las vacaciones:** sale del horario semanal. La reserva sí los respeta.
- **Un campo propio para la dirección del cliente** en la reserva, en lugar de las notas (toca el motor compartido).`,
    archivos: [
      'apps/web/src/modules/turnos/storefront/SitioReal.tsx:78',
      'apps/web/src/modules/turnos/storefront/piezas.tsx:64',
      'apps/web/src/modules/turnos/storefront/tema.ts:380',
      'apps/web/src/modules/turnos/storefront/reserva/PasoDatos.tsx:30',
      'apps/web/src/modules/turnos/storefront/reserva/Confirmacion.tsx:73',
      'apps/web/src/modules/turnos/_shared/components/QR.tsx:21',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:379',
      'apps/web/src/lib/reservas/destinoPanel.ts:66',
      'apps/api/src/storefront/storefront.service.ts:401',
      'apps/web/src/modules/turnos/storefront/__tests__/sitioReal.test.ts:15',
      'apps/web/src/modules/turnos/_shared/__tests__/qr.test.ts:11',
      'apps/api/test/unit/storefront.turnos-donde-atiende.unit-spec.ts:16',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F30N, slug: 'mis-turnos', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Mis turnos: el cliente con cuenta ve los suyos, y nunca los de otro',
    foco: 'El sitio de un negocio de Turnos tiene /mis-turnos, con la misma cuenta de cliente de Tienda: los próximos y los anteriores. Un turno queda en la cuenta al reservar con la sesión abierta o al guardarlo desde su enlace. No se usa la ficha del negocio, que se busca por email o teléfono y puede ser de otra persona. Suma una columna a las reservas (cuenta_id).',
    que: `Tarea del 01/12 del plan, hecha el 30/11. Cierra el faltante 6 del mapa.

**La cuenta es la de Tienda.** Se usan su ingreso, su registro y Google, sin cambios. Sin sesión, la página explica para qué sirve la cuenta y ofrece ingresar o crearla, sin redirigir: para reservar no hace falta. Con sesión se ve de quién es la cuenta y se puede cerrar ahí mismo (el equipo puede ser compartido). Cada turno se abre en /mi-turno, que es donde se cambia o se cancela.

**Por qué no alcanzaba con la ficha (clienteId).** El motor asocia cada reserva a una ficha del negocio buscando por email y, si no está, por teléfono. Sirve para la agenda, pero no prueba de quién es: en la prueba, el turno de un cliente quedó en la ficha de otro que tenía el mismo teléfono. Mostrar los turnos por la ficha le habría dejado ver uno ajeno.

**Cómo queda un turno en la cuenta** (\`cuentaId\`, aparte de la ficha). Se escribe en un solo lugar, \`guardarEnCuenta\`, que pide el enlace personal (prueba que el turno es suyo) y la sesión (dice de qué cuenta). La primera cuenta que lo guarda se lo queda, también si dos lo intentan a la vez. Hay dos formas:

- **Al reservar con la sesión abierta:** el sitio lo guarda apenas se confirma. Va aparte de la reserva: si falla, la reserva ya está hecha. Las rutas de reservar no cambiaron (tampoco para Alquileres y Gimnasio): funcionan sin cuenta, así que con un acceso vencido seguirían como anónimas sin avisar. La de guardar exige la sesión, y por eso el acceso vencido se renueva.
- **Desde el enlace del turno:** "Guardar en Mis turnos". Si hay que ingresar antes, el secreto del enlace no viaja en la URL: espera en esa pestaña, se usa una sola vez y vence a los 15 minutos.

**La API** (motor compartido):

- **GET mias:** las próximas y las anteriores (de a 20), sin notas ni datos de contacto: en un turno a domicilio, las notas llevan la dirección.
- **POST mi/:token/guardar:** guarda el turno en la cuenta. Las dos rutas exigen la sesión de un cliente de ese negocio.
- **GET mi/:token:** suma si el turno está guardado, nunca por quién.
- **Migración \`20261130210000_reservas_cuenta\`:** una columna opcional, un índice y la referencia a la cuenta. Lo que ya existe no cambia.

**Probado:**

- **Unitarios:** 14 de la API y 9 del sitio.
- **Contra la API local y la base de dev, con sesiones de clientes reales** (dos de ese negocio con el mismo teléfono y una de otro negocio): 25 chequeos. Una persona no ve el turno de la otra ni se lo queda con el enlace; sin sesión da 401; con la de otro negocio, 401 o 403; si dos cuentas lo guardan a la vez, gana una sola; al cancelarlo pasa a anteriores. Los turnos de prueba quedaron cancelados.
- **Falta verlo en el navegador:** ingresar (también con Google) y volver, en celular y escritorio.

**Lo que queda:**

- **Los turnos que carga el negocio y los de la lista de espera** no aparecen solos: se guardan desde el enlace personal. Para eso, el cliente tiene que haberlo recibido (por email).
- **El formulario de reserva** todavía no se completa con los datos de la cuenta: resuelto el 05/12 (entrada "reserva-con-cuenta-y-resumen-al-dia").
- **Los beneficios de la cuenta** (sellos, bienvenida) siguen siendo de la demo.`,
    archivos: [
      'apps/api/src/reservas/reservas.service.ts:297',
      'apps/api/src/reservas/reservas-publico.controller.ts:175',
      'apps/api/src/reservas/reservas.types.ts:262',
      'apps/api/prisma/migrations/20261130210000_reservas_cuenta/migration.sql:4',
      'apps/web/src/modules/turnos/storefront/MisTurnosReal.tsx:43',
      'apps/web/src/modules/turnos/storefront/cuenta.ts:16',
      'apps/web/src/modules/turnos/storefront/MiTurno.tsx:151',
      'apps/web/src/modules/turnos/storefront/Reserva.tsx:284',
      'apps/web/src/lib/reservasApi/cliente.ts:86',
      'apps/web/src/pages/tienda/[slug]/mis-turnos.tsx:8',
      'apps/api/test/unit/reservas-mis-turnos.unit-spec.ts:33',
      'apps/web/src/modules/turnos/storefront/__tests__/cuenta.test.ts:24',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F01D, slug: 'resumen-sobre-la-api', tipo: 'tarea', quien: 'Mateo',
    titulo: 'El Resumen del panel sale de la API y coincide con la agenda',
    foco: 'Los indicadores de hoy, de la semana y la ocupación vienen de GET /reservas/resumen, que ahora también trae lo de cada agenda. Si entra una reserva desde el sitio, el panel vuelve a traer la agenda para que los dos digan lo mismo. Los feriados, las vacaciones y los bloqueos se descuentan en todo el panel. Sin migración.',
    que: `Tarea del 02/12 del plan, hecha el 01/12.

**La API** (motor compartido). GET resumen suma \`porRecurso\`; los campos que ya estaban no cambian y dan lo mismo.

- **Por cada agenda y estado:** cuántas reservas hay, cuántos minutos ocupan, cuánto valen y cuánto se pagó. Todo sale de una sola lectura, así el total y lo de cada agenda no se contradicen.
- **Minutos abiertos:** el horario de la agenda dentro del horario del negocio, sin lo bloqueado. Un feriado no baja la ocupación. Las clases y los alojamientos no se miden por tiempo y llevan null; las canchas y los salones, sí.
- **Una agenda pausada o borrada** va solo si tiene reservas en esos días, sin minutos abiertos.

**La pantalla:**

- **Hoy:** turnos, ocupación, ausencias e ingresos estimados, contra el mismo día de la semana pasada. La ocupación ocupa el lugar de "Huecos libres"; las horas libres pasaron a "Huecos para ofrecer".
- **Esta semana (nueva):** lo mismo, de lunes a domingo, al lado de la semana pasada. No lleva porcentaje: comparar una semana empezada con una entera daría siempre una baja.
- **Quien ve solo su agenda** ve sus números, y sin permiso no ve los ingresos: por eso los datos van por agenda y se suman al mostrarlos.
- **Mientras llegan,** una silueta, no ceros. **Si la API falla,** un aviso con "Reintentar"; no se reemplazan con una cuenta hecha en el navegador.
- **La demo** usa la misma cuenta, con sus turnos de ejemplo.

**Para que coincida con la agenda.** Los indicadores se piden al abrir el Resumen y después de cada cambio. Si cuentan otros turnos que los del panel (hoy o en la semana), el panel vuelve a traer la agenda sin cerrar nada. Si en el medio se hace otro cambio, esa respuesta se descarta y se pide de nuevo.

**Lo que se corrigió en un negocio real:**

- **Feriados, vacaciones y bloqueos:** el panel no los miraba y ofrecía horarios que la API después rechazaba. Ahora se descuentan en el Resumen, la Agenda, Nuevo turno, Equipo y Espacios.
- **"En curso"** quedaba como al abrir el panel; ahora sigue la hora.
- **"Compartir" los huecos** mandaba a los clientes el enlace de la demo; ahora lleva el de la reserva del negocio.
- **La fecha del encabezado** estaba fija en la de la demo.
- **Al cambiar el día con el panel abierto,** lo que se había hecho antes quedaba corrido un día.

**Probado:**

- **Unitarios:** 14 de la API y 20 del panel. Uno compara las dos cuentas, agenda por agenda, con los siete estados de una reserva y un feriado en el medio.
- **Contra la API local y la base de dev,** con dos negocios creados para la prueba y borrados al final: 16 chequeos. Los importes dan exactos. Otro negocio y otro módulo no se mezclan; sin sesión da 401 y sin permiso, 403. El código real del panel y la API coinciden en los cuatro períodos, y siguen coincidiendo después de una ausencia, una cancelación, un feriado y un bloqueo. La prueba encontró restos de centavos en la cuenta del navegador: ya se redondea.
- **Falta verlo en el navegador,** en celular y escritorio, en claro y oscuro. La prueba e2e se actualizó y no se corrió.

**Lo que queda:**

- **Con el Resumen abierto y sin tocar nada,** no se actualiza solo: hay que hacer un cambio o volver a entrar. Resuelto el 05/12 (entrada "reserva-con-cuenta-y-resumen-al-dia").
- **Una agenda con horas distintas según el día:** la API las respeta, pero el panel maneja un solo horario por agenda, así que los huecos pueden no ser exactos.
- **Los ingresos son estimados** (lo que valen los turnos). Lo cobrado va en Ganancias, el 09/12.`,
    archivos: [
      'apps/api/src/reservas/reservas.service.ts:660',
      'apps/api/src/reservas/dominio/ocupacion.ts:14',
      'apps/api/src/reservas/reservas.types.ts:272',
      'apps/web/src/modules/turnos/datos/resumen.ts:40',
      'apps/web/src/modules/turnos/datos/origen/api.ts:159',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:188',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:474',
      'apps/web/src/modules/turnos/admin/KPIs.tsx:111',
      'apps/web/src/modules/turnos/horario.ts:106',
      'apps/web/src/modules/turnos/datos/agenda.ts:125',
      'apps/api/test/unit/reservas-resumen.unit-spec.ts:30',
      'apps/api/src/reservas/dominio/ocupacion.spec.ts:10',
      'apps/web/src/modules/turnos/datos/__tests__/resumen.test.ts:64',
      'apps/web/src/modules/turnos/admin/__tests__/resumen.test.ts:33',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F03D, slug: 'sin-restos-de-la-demo', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Las secciones conectadas del panel ya no muestran nada de la demo',
    foco: 'En un negocio real, Reglas de reserva, Pagos, los avisos de cada turno, la campanita y los servicios pausados ya no toman datos del navegador de la demo ni prometen lo que el negocio no tiene (cobro con Mercado Pago, avisos por WhatsApp, recordatorios, beneficios de cuenta). Lo que sigue siendo demo está en secciones sin conectar, anotado abajo.',
    que: `Tarea del 03/12 del plan. Sin cambios en la API.

**Lo que tenía de la demo un negocio real, y cómo queda:**

- **Reglas de reserva:**
  - Lo que el negocio nunca guardó (la política de cancelación, la cuenta) se completaba con lo que hubiera quedado en ese navegador desde la demo. Ahora toma los valores de fábrica.
  - El ejemplo de la seña y la vista previa usaban un servicio y unos días de ejemplo. Ahora usan sus servicios y la fecha de hoy.
  - Ya no promete lo que no tiene: la seña "se coordina con el negocio" en lugar de pagarse con Mercado Pago, la confirmación manual llega "por email" en lugar de por WhatsApp, y se cambia desde el email de confirmación porque todavía no hay recordatorios.
  - La tarjeta de cuenta y beneficios (bienvenida, sellos, promos) pasa a decir lo que hay: se reserva sin registrarse, y quien quiera usa la cuenta de la tienda y ve sus turnos en "Mis turnos".
  - El texto de la política para copiar dice lo mismo.
- **Pagos:** quedan las señas por cobrar, que son reales. Mercado Pago "conectado", los medios de pago y un CBU de ejemplo eran de la demo y no se guardaban; en su lugar se explica cómo se cobra hoy. El cobro online lo decide Ale.
- **"Le avisamos a…":** al confirmar, mover, cancelar o dar un lugar de la lista de espera, el panel decía que se le avisó al cliente. La API avisa solo por email, y solo si lo dejó. Ahora el aviso dice cuál de los dos casos es ("Le avisamos por email" o "No dejó email: avisale vos").
- **La campanita** decía "Turno nuevo" por cualquier turno tocado en el panel (confirmado, movido). Ahora solo por los que se dieron ahí: a mano o desde la lista de espera.
- **Servicios pausados:** si en ese navegador se había pausado un servicio de la demo con el mismo nombre, el panel real lo mostraba pausado. Ahora eso es solo de la demo.

**La demo no cambia.** Sigue igual, con sus datos de ejemplo.

**Probado:**

- **Unitarios:** 6 nuevos. Dibujan Reglas y Pagos como los ve un negocio real y como los ve la demo, y prueban que cada turno y cada persona en espera digan si dejaron email. Se actualizaron 2 que ya existían.
- **Revisión:** tipos y ESLint de \`modules/turnos\` sin errores. Quedan 14 avisos por usar \`<img>\`.
- **Falta verlo en el navegador.**

**Lo que sigue siendo demo en un negocio real** (secciones sin conectar todavía):

- **Para esta semana y la que viene:** Recordatorios y mensajes (07/12; el WhatsApp se simula), Ganancias (09/12; cálculos en el panel) y Clientes (10/12; la ficha se arma con las reservas, pero lo que se agrega a mano no se guarda).
- **Configuración:** Negocio, Apariencia, Dominio y Suscripción no guardan en el negocio. Sus avisos dicen "Demo".
- **Avanzado:** usa el negocio de la demo.
- **Equipo:** los roles, cómo cobra cada uno y la invitación esperan las cuentas del equipo.
- **Reglas → Datos del paciente** (DNI, obra social): se guarda, pero el sitio todavía no los pide.`,
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/Reservas.tsx:23',
      'apps/web/src/modules/turnos/admin/configuracion/Pagos.tsx:7',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:322',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:145',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:188',
      'apps/web/src/modules/turnos/datos/negocio.ts:220',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:411',
      'apps/web/src/modules/turnos/admin/__tests__/sinDemo.test.ts:18',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F03D, slug: 'oscuro-y-390', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Pasada en oscuro y a 390 px de las secciones conectadas',
    foco: 'Revisado en el código: Agenda, Servicios, Equipo, Espacios y Pagos no tienen colores fijos que se rompan en oscuro, y su CSS no deja nada más ancho que 390 px. Se corrigieron la lista de espera (botones de 44 px y nombres largos) y el historial del turno (motivos largos). Falta mirarlo en el navegador.',
    que: `Tarea del 04/12 del plan, hecha el 03/12.

**Cómo se revisó.** Sin abrir el navegador (las pruebas visuales las hace Mateo): se buscaron en el código los colores fijos y los anchos que no se achican.

**Colores en oscuro.** Las cinco secciones usan los colores del tema. Quedan fijos tres casos, a propósito:

- **El color de cada agenda:** lo elige el dueño, y el azul de respaldo solo aparece si una agenda no tiene uno.
- **Los puntos de estado:** verde, ámbar, azul, gris y rojo medios, que se leen igual en claro y en oscuro.
- **Las piezas compartidas del panel:** el fondo tiene su versión oscura; los velos y sombras son negros con transparencia; el punto de los interruptores y las iniciales de cada persona van en blanco sobre color.

**A 390 px.** Lo que es más ancho se acomoda antes de llegar a 390. Las grillas de tarjetas pasan a una columna, la tabla de Pagos pasa a tarjetas y la lista de turnos cambia según su propio ancho. La agenda muestra una sola columna, y la semana y el mes se deslizan dentro de su recuadro, no la página. Se corrigió:

- **Lista de espera:** los botones medían 40 px en celular; ahora miden 44 y ocupan todo el ancho. Un nombre largo sin espacios ya no empuja el ancho.
- **Historial del turno:** un motivo largo sin espacios, como un enlace, ya no ensancha el detalle.

**Falta mirarlo en el navegador,** a 390 px y en oscuro: la Agenda (día, semana y mes), la lista de espera con alguien anotado, Pagos con señas por cobrar, el detalle de un turno con historial, y Equipo y Espacios con tres o más agendas. No se agregaron tests: los cambios son de estilo.`,
    archivos: [
      'apps/web/src/modules/turnos/admin/ListaEspera.tsx:20',
      'apps/web/src/modules/turnos/admin/Turnos.tsx:221',
      'apps/web/src/modules/turnos/admin/Agenda.tsx:136',
      'apps/web/src/modules/turnos/admin/Espacios.tsx:42',
      'apps/web/src/modules/turnos/datos/index.ts:259',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F03D, slug: 'whatsapp-desde-el-turno', tipo: 'tarea', quien: 'Mateo',
    titulo: 'WhatsApp desde el turno, con las plantillas del negocio',
    foco: 'Desde el detalle de un turno, "WhatsApp" abre el WhatsApp del dueño con el número del cliente y el mensaje armado con la plantilla de ese estado. Las plantillas (cinco, una por estado) se editan en Recordatorios y mensajes y se guardan en la config. En un negocio real esa pantalla ya no muestra los mensajes automáticos de la demo, porque no existen.',
    que: `Tarea del 07/12 del plan, hecha el 03/12. Sin cambios en la API.

**Desde el turno.** El mensaje es la plantilla del estado del turno, con sus datos: nombre, servicio, cuándo, el negocio y el link para reservar.

- **Sin confirmar:** pedir que confirme.
- **Confirmado:** recordatorio. Un turno en curso usa este mismo.
- **Atendido:** gracias por venir.
- **Ausente:** ofrecerle otro horario.
- **Cancelado:** el link para reservar otro.

**Abrir WhatsApp.** Antes era un envío simulado. Ahora abre el WhatsApp del dueño con el número y el texto, y lo manda él. El número se pasa al formato de Argentina (549 + código de área + número). Si no se puede saber cuál es (sin código de área, con el 15 en el medio, de otro país), WhatsApp se abre igual para elegir el contacto: es mejor eso que escribirle a otro.

**El link es el de reservar en el sitio, no el del turno.** El enlace personal del turno se le da una sola vez al cliente y el panel no lo tiene, a propósito.

**Recordatorios y mensajes, en un negocio real:**

- **Hoy:** cómo vino la confirmación de los turnos del día. Sale de la agenda.
- **Qué les llega solo:** los emails que ya manda la API (al reservar, confirmar, cambiar y cancelar), a quien dejó su email. Dice que los recordatorios automáticos todavía no están.
- **Mensajes por WhatsApp:** las cinco plantillas, con vista previa y "Volver al texto sugerido". Se guardan solo las que el dueño cambió, en la parte de la config que es del panel. Las demás siguen la de fábrica.
- **Lo que era de la demo** (mensajes automáticos, canales, "Número verificado", "el recordatorio salió ayer") ya no aparece. La demo sigue igual.

**Probado:**

- **Unitarios:** 13 nuevos. Cubren el número en sus formas comunes y las que no se pueden leer, cómo se arma el mensaje, qué se acepta de lo guardado y que guardar no pisa las reglas, la grilla ni lo que puso otro. También dibujan la ventana de WhatsApp y la pantalla, como las ve un negocio real y como las ve la demo.
- **Falta verlo en el navegador:** que WhatsApp se abra con el número y el texto, en celular y en escritorio.

**Lo que sigue:** los recordatorios automáticos por WhatsApp. Meta ya aprobó la cuenta de WhatsApp Business, pero hacen falta plantillas aprobadas por Meta, conectar el número desde el panel de Turnos y el envío programado. Además, Mateo y Ale tienen que decidir quién paga cada mensaje y desde qué número sale.`,
    archivos: [
      'apps/web/src/modules/turnos/datos/mensajes.ts:28',
      'apps/web/src/modules/turnos/datos/mensajes.ts:64',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:414',
      'apps/web/src/modules/turnos/admin/piezasPanel.tsx:396',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:296',
      'apps/web/src/modules/turnos/datos/origen/api.ts:278',
      'apps/web/src/modules/turnos/datos/origen/datosConfig.ts:94',
      'apps/web/src/modules/turnos/datos/__tests__/mensajes.test.ts:17',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F03D, slug: 'recordatorio-por-email', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Recordatorio automático por email, a elección del negocio',
    foco: 'El negocio elige en Recordatorios y mensajes si quiere recordatorio y por dónde: sin recordatorio o por email (gratis), y cuántas horas antes. WhatsApp aparece explicado y todavía no se elige: pide conectar el número y una tarjeta en Meta. La API manda el email sola, una vez por turno confirmado. Lleva una migración.',
    que: `Fuera del plan: pedido de Mateo del 03/12 ("los recordatorios por WhatsApp pueden ser opcionales; en configuración, si quiere recordar por WhatsApp o por email"). Es la base de los recordatorios por WhatsApp.

**Cómo se elige.** Recordatorios y mensajes → Recordatorio automático.

- **Sin recordatorio.**
- **Por email,** con cuándo sale: 2 días, 24, 12, 3 o 2 horas antes.
- **Por WhatsApp:** dice "Próximamente" y qué pide (conectar el WhatsApp Business del negocio y cargar una tarjeta en Meta, que cobra cada mensaje).

Se guarda en la config del motor: \`recordatorioCanal\` y \`recordatorioHoras\`. Es del motor compartido, así que Alquileres y Gimnasio lo pueden usar igual. La API rechaza WhatsApp hasta que esté.

**Cómo sale.** Lo manda la API desde el disparo de cada 5 minutos que ya existe, sin un trabajo nuevo de Cloud Scheduler.

- **A quién:** solo a reservas confirmadas, a quien dejó email, dentro de las horas elegidas.
- **Una sola vez:** cada reserva se reclama antes de mandar (\`recordatorioEnviadoEn\`), así dos corridas a la vez no mandan dos.
- **Reservada sobre la hora:** no se le manda, porque acaba de recibir la confirmación.
- **Si se reprograma:** el recordatorio vuelve a salir para el horario nuevo.
- **El email:** dice qué, cuándo y dónde, y lleva el enlace para cancelar o cambiar. En psicología no nombra el servicio, como los demás.

**Valores por defecto.** Los negocios que ya existen quedan sin recordatorio: nadie empieza a recibir emails sin que el dueño lo elija. Un alta nueva de Turnos arranca con el recordatorio por email.

**Migración \`20261203120000_reservas_recordatorio\`:**

- **La config:** suma el canal (\`NINGUNO\` por defecto) y las horas (24 por defecto).
- **La reserva:** suma cuándo salió su recordatorio.
- **Índice:** por estado e inicio.

Aplicada en dev. Va en producción antes de desplegar la API.

**Probado:**

- **Unitarios:** 10 de la API y 5 del panel. Cubren qué reservas se buscan, que se reclamen antes de mandar, una reclamada por otra corrida, la reservada sobre la hora, el email, que WhatsApp se rechaza y el disparo de cada 5 minutos aunque falle. En el panel, la tarjeta y lo que guarda.
- **Contra la API local y la base de dev,** con un negocio creado para la prueba y borrado al final: 14 chequeos. Sale solo el que corresponde (no el de otro horario, sin email, pendiente, pasado ni reservado sobre la hora). La corrida siguiente no repite, tres corridas a la vez mandan uno solo y, al reprogramar, sale de nuevo.
- **Falta:** verlo en el navegador y que llegue un email real (en local el correo es simulado).

**Lo que sigue:** el recordatorio por WhatsApp. Usa la conexión de WhatsApp Business que ya existe en Tienda (Órbita es Tech Provider) y necesita plantillas aprobadas por Meta en la cuenta de cada negocio. Después, Orbi atendiendo los WhatsApp de un negocio de Turnos.`,
    archivos: [
      'apps/api/src/reservas/reservas-recordatorios.service.ts:38',
      'apps/api/prisma/migrations/20261203120000_reservas_recordatorio/migration.sql:6',
      'apps/api/src/reservas/reservas-avisos.service.ts:156',
      'apps/api/src/reservas/reservas-catalogo.service.ts:71',
      'apps/api/src/reservas/reservas.service.ts:501',
      'apps/api/src/internal-cron/internal-cron.controller.ts:268',
      'apps/api/src/onboarding/onboarding.service.ts:484',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:375',
      'apps/api/test/unit/reservas-recordatorios.unit-spec.ts:27',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F03D, slug: 'conectar-whatsapp', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Conectar WhatsApp Business desde el panel de Turnos',
    foco: 'En Recordatorios y mensajes, un negocio de Turnos conecta su WhatsApp Business con el botón de Meta, ve qué número quedó y lo puede desconectar. Es la misma conexión que la bandeja de Tienda. Todavía no se manda nada por ese número: es la base del recordatorio por WhatsApp y de Orbi.',
    que: `Fuera del plan: pedido de Mateo del 03/12 (integrar WhatsApp Business ahora que Meta aprobó a Órbita como proveedor de tecnología). Sin cambios en la API.

**Cómo es.** Una tarjeta "WhatsApp Business" en Recordatorios y mensajes, con el mismo botón de Meta (Embedded Signup) y las mismas rutas que la bandeja de Tienda: \`/whatsapp/connection\` y \`/whatsapp/embedded-signup\`, solo dueño o admin. En producción WhatsApp está habilitado para todos los negocios (\`WHATSAPP_NEGOCIOS_HABILITADOS: "*"\`).

- **Sin conectar:** pide el número de la app WhatsApp Business, avisa que Meta cobra los mensajes que manda el negocio (con una tarjeta en su cuenta de Meta) y ofrece conectar. Conectar no cuesta nada.
- **Conectado:** muestra el número y deja desconectarlo en dos toques. La app del celular sigue igual.
- **No disponible, cargando o con error:** lo dice, y el error se puede reintentar.

**El número de la app, a propósito.** Turnos todavía no tiene bandeja de chats. Con el número de la app (coexistencia), los mensajes le siguen llegando al celular. Si conecta uno que no está en la app, lo que le escriban no lo vería en ningún lado: se le avisa apenas termina de conectar. La API no guarda ese dato; solo lo dice al conectar.

**Probado:**

- **Unitarios:** 6 nuevos, que dibujan la tarjeta en cada estado.
- **Falta probarlo con una cuenta real de Meta:** conectar, ver el número y desconectar.

**Lo que sigue:**

- **El recordatorio por WhatsApp:** plantillas aprobadas por Meta en la cuenta de cada negocio y el envío desde el disparo de cada 5 minutos.
- **Orbi atendiendo los WhatsApp de un negocio de Turnos:** las herramientas para servicios, horarios libres y turnos. Las de Tienda son de productos y pedidos.`,
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/WhatsappTurnos.tsx:52',
      'apps/web/src/modules/turnos/admin/configuracion/WhatsappTurnos.tsx:105',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:398',
      'apps/web/src/modules/ventas/panel/mensajes/whatsapp/useConexionIntegrada.ts:17',
      'apps/api/src/whatsapp/whatsapp.controller.ts:40',
      'apps/web/src/modules/turnos/admin/__tests__/whatsappTurnos.test.ts:14',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F03D, slug: 'recordatorio-por-whatsapp', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Recordatorio automático por WhatsApp, con email de respaldo',
    foco: 'Con el WhatsApp Business conectado, el negocio puede elegir el recordatorio por WhatsApp. Órbita crea la plantilla del mensaje en su cuenta de Meta, pregunta cada 5 minutos si la aprobaron y, aprobada, manda el recordatorio desde su número. Mientras no lo está, o si el celular no se lee, sale por email. Lleva una migración.',
    que: `Fuera del plan: pedido de Mateo del 03/12 (recordatorio opcional por WhatsApp o por email). Sigue a "Conectar WhatsApp Business desde el panel de Turnos".

**Por qué una plantilla.** WhatsApp solo deja escribirle a alguien que no escribió en las últimas 24 h con un mensaje que Meta aprobó antes. El recordatorio es eso.

- **Una por módulo y por cuenta:** \`orbita_recordatorio_turno\` (o \`_reserva\`, \`_clase\`), categoría utilidad, en español de Argentina.
- **El texto:** "Hola {nombre}, te recordamos tu turno en {negocio}: {qué y cuándo}. Si no podés ir, cancelalo o cambialo desde el botón…"
- **El botón:** lleva al enlace personal del turno.

**Cómo funciona:**

- **Elegirlo:** en Recordatorios y mensajes, "Por WhatsApp" se puede elegir recién con el número conectado (la API también lo exige). Al guardar, se crea la plantilla en la cuenta del negocio; si ya estaba, se usa esa.
- **La revisión de Meta:** el disparo de cada 5 minutos pregunta cómo va. Así no hace falta configurar nada en el panel de Meta. El panel muestra el estado: en revisión, aprobada, rechazada (con el motivo) o pausada.
- **El envío:** el mismo disparo manda los recordatorios, con las mismas reglas que el de email (una vez por turno, no al reservado sobre la hora y de nuevo si se reprograma).
  - **Por WhatsApp:** con la plantilla aprobada y un celular que se lee (549 + área + número).
  - **Por email:** si la plantilla no está aprobada, el celular no se lee o Meta rechaza el envío, a quien dejó su email.
  - **Ni uno ni otro:** a quien no dejó ni celular ni email no se le manda nada.
- **El costo:** cada mensaje lo cobra Meta a la cuenta del negocio.

**Migración \`20261203150000_whatsapp_plantillas\`:** una tabla con las plantillas de cada cuenta y su estado en Meta, con RLS como el resto. Aplicada en dev. Va en producción antes de desplegar la API.

**Probado:**

- **Unitarios:** 17 de la API y 2 del panel. Cubren las reglas de Meta para la plantilla y el número; crearla una vez, tomar la que ya existía y volver a pedir una rechazada; la revisión en Meta; el envío; el respaldo por email en cada caso; y que sin WhatsApp conectado no se elige. En el panel, que la plantilla se crea antes de guardar el canal y lo que dice cada estado.
- **Contra la API local y la base de dev:** 13 chequeos. La API arranca con el módulo de WhatsApp usando el de reservas. Sin conexión no se crea ni se elige; con conexión y la plantilla aprobada, salió por WhatsApp a quienes tenían celular, por email a quien no lo tenía o no se leía, y nada se repitió. El envío a Meta fue simulado.
- **Falta probarlo con una cuenta real de Meta:** que Meta apruebe la plantilla (puede pedir cambios en el texto) y que el mensaje llegue con su botón.`,
    archivos: [
      'apps/api/src/whatsapp/whatsapp-recordatorios.service.ts:30',
      'apps/api/src/whatsapp/plantillas.ts:31',
      'apps/api/src/whatsapp/whatsapp.service.ts:778',
      'apps/api/src/whatsapp/whatsapp.service.ts:815',
      'apps/api/src/whatsapp/whatsapp.service.ts:845',
      'apps/api/src/whatsapp/whatsapp.controller.ts:76',
      'apps/api/src/reservas/reservas-recordatorios.service.ts:55',
      'apps/api/prisma/migrations/20261203150000_whatsapp_plantillas/migration.sql:6',
      'apps/web/src/modules/turnos/admin/configuracion/Mensajes.tsx:310',
      'apps/api/test/unit/whatsapp-recordatorios.unit-spec.ts:122',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F05D, slug: 'orbi-en-whatsapp', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Orbi atiende los WhatsApp de un negocio de Turnos',
    foco: 'Con el WhatsApp conectado y el paquete Avanzado, Orbi contesta los mensajes de un negocio de Turnos: servicios, precios y horarios libres, y pasa el link para reservar. No da turnos ni ve los de nadie, y ante la duda deriva. Se prende desde Recordatorios y mensajes. La tienda sigue igual.',
    que: `Fuera del plan: pedido de Mateo del 03/12 ("integrar Orbi también a WhatsApp, como está en tienda online"). Sin migración.

**Cómo es.** Es el mismo Orbi de la bandeja de Tienda: el mismo flujo (cuándo contesta, el cupo, derivar y avisar al dueño por email) y el mismo número. Con un negocio de Turnos (\`industry: turnos\`) cambia lo que puede consultar y lo que sabe:

- **Servicios:** los que se reservan online, cuánto duran, cuánto salen y con quién se hacen.
- **Horarios libres:** de un servicio un día, por profesional. Son los mismos que ofrece la reserva del sitio (anticipación, ventana, bloqueos y turnos ya dados).
- **Datos del negocio:** horario, dirección (solo si atiende en un local), seña, hasta cuándo se cancela y el link para reservar.
- **Derivar a una persona.**

**Lo que sabe.** Lo que sabe sale de \`promptDeTurnos\`: la fecha de hoy (para "mañana" o "el jueves"), que no da ni guarda turnos (pasa el link), que no ve los turnos de nadie (el teléfono de una reserva lo escribió quien reservó: el mismo criterio que Mis turnos), que no da consejos de salud, y cuándo derivar.

**Sin el menú ni los pedidos de la tienda,** aunque estén elegidos: son de catálogo y pedidos.

**En el panel.** En Recordatorios y mensajes, con el WhatsApp conectado, la tarjeta "Orbi en WhatsApp" lo prende y lo apaga y guarda indicaciones; también muestra el cupo del mes. Contesta en todos los chats y solo conversando: sin bandeja de chats, no hay cómo elegir chats. Lo que escribe se ve en la app WhatsApp Business del dueño.

**Pide el paquete Avanzado, como en Tienda.** El precio de Turnos todavía no se decidió; para probar, el Superadmin lo puede dar de cortesía.

**Probado:**

- **Unitarios:** 14 de la API y 5 del panel. Cubren las herramientas (solo lo que se reserva online, los horarios con las reglas del sitio, los errores del motor sin datos internos, la dirección solo con local), lo que sabe Orbi, que el flujo use las de Turnos solo con un negocio de Turnos (sin menú ni pedidos) y que la tienda siga igual. En el panel, la tarjeta en cada estado.
- **Contra la API local y la base de dev:** 10 chequeos, con la IA y el envío por WhatsApp simulados. Sin el paquete no se prende y con él sí; Orbi usó las herramientas de Turnos, solo ofreció el servicio reservable con la profesional activa, no ofreció el horario ya dado, contestó por WhatsApp y quedó registrado.
- **Falta probarlo con un número real y la IA de verdad.**

**Lo que queda:**

- **Instagram:** un negocio de Turnos todavía se atiende con las herramientas de la tienda.
- **Dar el turno desde el chat:** pide un paso de confirmación, como los pedidos de Tienda.
- **Un chat derivado** no se puede volver a encender desde Turnos: no hay bandeja.`,
    archivos: [
      'apps/api/src/orbi/atencion/turnos.ts:20',
      'apps/api/src/orbi/atencion/turnos.ts:77',
      'apps/api/src/orbi/atencion/turnos.ts:193',
      'apps/api/src/orbi/atencion/atencion-de-orbi.ts:141',
      'apps/api/src/whatsapp/whatsapp-bot.service.ts:54',
      'apps/web/src/modules/turnos/admin/configuracion/OrbiTurnos.tsx:31',
      'apps/api/test/unit/orbi-turnos.unit-spec.ts:161',
      'apps/web/src/modules/turnos/admin/__tests__/orbiTurnos.test.ts:22',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F05D, slug: 'ganancias-sobre-la-api', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Ganancias de un negocio real: el calendario de hoy, lo cobrado y los pagos al equipo',
    foco: 'En un negocio real, Ganancias cuenta con el calendario de hoy (la semana desde el lunes, el mes desde el 1 y el mes pasado entero), trae de la API lo facturado y lo cobrado de cada período, y guarda los pagos al equipo. La demo sigue igual.',
    que: `Tarea 09/12 del plan: "Ganancias sobre /reservas/resumen por período y por profesional". Criterio: "Ganancias del mes coincide con la suma de los pagos registrados". Sin migración: la API ya mandaba lo pagado de cada agenda y estado.

**Lo que estaba mal en un negocio real.**

- **Los períodos estaban fijos en la fecha de la demo** (el sábado 26/09): "Este mes" eran siempre 26 días para atrás y "Mes pasado" iba del día -56 al -26, cayera donde cayera.
- **No había nada de lo cobrado:** lo facturado salía de los turnos atendidos y nada más.
- **Un pago al equipo se perdía al recargar:** la persona volvía a figurar con el pago pendiente.

**Cómo queda.**

- **Períodos (\`rangoDe\`).** Hoy, la semana desde el lunes, el mes desde el 1 y el mes pasado con los días que tuvo, febrero bisiesto incluido. En la demo dan los mismos números de antes.
- **El último cierre** de quien no tiene pagos registrados también sigue al calendario: el domingo pasado, el 15 o el último del mes pasado, según cada cuánto cobra.
- **Facturado y Cobrado de la API.** Ganancias pide \`/reservas/resumen\` del período, y otra vez con cada cambio de un turno.
  - **Facturado:** lo que valen los turnos atendidos.
  - **Cobrado:** lo que se registró como pagado en los turnos del período (señas y pagos), en cualquier estado. La seña de una ausencia o de una cancelación también entró, y la API no devuelve plata.
  - **"Cobrado" ocupa el lugar de "Queda para el negocio",** que sigue en "Cómo se reparte". Si la API no contesta, la tarjeta lo dice con "Reintentar"; mientras tanto, lo facturado es el de la agenda (son los mismos turnos).
- **Pagos al equipo.** "Registrar pago" (o el cobro de un alquiler) se guarda en \`datos\` de la config, con el monto y hasta qué día deja a la persona al día. Quedan los últimos 300. Al cargar, cada uno está al día hasta el último pago que lo cubre. Si no se guarda, el panel lo dice y no lo da por pagado.
- **Por profesional.** Las filas siguen saliendo de la agenda del panel, que trae dos meses para cada lado, así que el mes pasado entra entero. Contra la API dieron lo mismo en cada período.

**Probado:**

- **Unitarios:** 10 del panel.
  - Los períodos en la demo y con fechas reales: un lunes, el 1, febrero bisiesto y enero mirado desde marzo.
  - El último cierre y el último pago de cada uno.
  - Leer y guardar los pagos sin tocar el resto de \`datos\`.
  - Lo cobrado de la API: la suma de lo pagado en todos los estados, al centavo.
  - La pantalla, con la API y en la demo.
- **Contra la API local y la base de dev:** un negocio con 313 turnos de dos meses, en todos los estados y con pagos parciales. En hoy, la semana, el mes y el mes pasado, lo cobrado dio exactamente la suma de lo pagado de las reservas del período, y lo facturado y los turnos atendidos dieron lo mismo que la agenda. Un pago registrado desde el panel sumó al mes en el acto. Los pagos al equipo quedaron guardados, y guardar el equipo después no los borró ni tocó lo demás de \`datos\`.
- **No se miró en el navegador.**

**Lo que queda:**

- **Deshacer un pago y la lista de pagos hechos:** resuelto el mismo día (entrada "deshacer-pagos-y-unir-fichas").
- **Lo cobrado es lo registrado en Órbita.** Lo que se cobró en el local y no se marcó no aparece.`,
    archivos: [
      'apps/web/src/modules/turnos/datos/equipo.ts:316',
      'apps/web/src/modules/turnos/datos/equipo.ts:402',
      'apps/web/src/modules/turnos/datos/equipo.ts:425',
      'apps/web/src/modules/turnos/datos/resumen.ts:140',
      'apps/web/src/modules/turnos/datos/origen/api.ts:205',
      'apps/web/src/modules/turnos/datos/origen/api.ts:342',
      'apps/web/src/modules/turnos/admin/Ganancias.tsx:131',
      'apps/web/src/modules/turnos/admin/Ganancias.tsx:216',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:733',
      'apps/web/src/modules/turnos/datos/__tests__/ganancias.test.ts:105',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F05D, slug: 'clientes-con-todo-su-historial', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Clientes de un negocio real con todo su historial',
    foco: 'La lista de Clientes y la ficha de cada uno salen de todas las reservas del negocio, no solo de los dos meses de la agenda: visitas, última visita, ausencias, lo gastado y la lista de sus turnos. Dos rutas nuevas de solo lectura en /reservas. La demo sigue igual.',
    que: `Tarea 10/12 del plan: "Clientes de Turnos a partir de las reservas reales (historial por cliente)". Criterio: "La ficha de un cliente lista sus turnos y su última visita". Sin migración.

**Lo que pasaba.** Los clientes salían de las reservas que trae la agenda, dos meses para cada lado:

- **Quien vino hace tres meses** y no volvió no aparecía.
- **Con un turno próximo,** su "última visita" decía "—" aunque hubiera venido diez veces antes.
- **La ficha** mostraba solo los turnos de esos dos meses.

**En la API (solo lectura, permiso reservas.view).**

- **\`GET /reservas/clientes?modulo=\`:** una fila por persona, con todo lo que reservó en el módulo.
  - **Qué trae:** visitas (las atendidas), ausencias, la fecha de la última atendida y lo pagado en lo atendido.
  - **Nombre y teléfono:** los de su reserva más nueva.
  - **Límites:** sin las vencidas y hasta 2000 personas, las de reserva más reciente primero.
- **\`GET /reservas/clientes/historial?modulo=&clave=\`:** todo lo que reservó una persona, de lo más nuevo a lo más viejo (hasta 300).
- **La clave** es la misma con la que el panel ya juntaba las reservas de alguien (\`clienteKey\`): la ficha si tiene cuenta; si no, el teléfono con 6 dígitos o más (sin espacios ni signos); si no, el email en minúsculas; y si no dejó nada, la reserva sola. Si cambia una, tiene que cambiar la otra: las dos llevan el aviso.
- **Aislamiento:** las dos filtran por el negocio del token y por el módulo.

**En el panel.**

- **La lista** usa lo de la API. Quien reservó recién y la API todavía no contó va igual, con lo de la agenda. Si la API no contesta, o es una anterior (la web sale unos minutos antes), queda lo de la agenda, como antes.
- **Al abrir una ficha** se piden todos sus turnos (y otra vez con cada cambio de un turno); mientras llegan, se ven los de la agenda.
  - **El historial dice cuántos son** ("14 turnos"), sin "en dos meses".
  - **Un turno de otro año** lleva el año ("31/10/25").
  - **Un turno de antes de la agenda** se ve pero no se abre: la agenda no lo tiene.
- **"Última visita" va siempre en la ficha.** Antes, quien veía los números veía "Gastado" en su lugar; ahora van las dos. Quien ve solo su agenda ve solo los turnos que atendió.

**Probado:**

- **Unitarios:** 8 del panel. Cubren la lista con lo de siempre (la última visita de otro año, con el año), quien reservó recién, sin la API, la clave, el historial (solo atendidos y ausencias, en orden) y la ficha (con y sin la API, con y sin los números, los turnos que no se abren).
- **Contra la API local y la base de dev:** dos negocios, con 7 formas en que llega una persona: con cuenta, el mismo teléfono escrito de dos formas, solo email (en mayúsculas y en minúsculas), un teléfono corto y sin nada. Hay turnos de hace un año, de hace tres meses y de la ventana, en todos los estados, y de otro módulo.
  - **Claves:** cada reserva de la agenda tiene su clave en la lista de la API, o sea que las dos claves dan igual.
  - **Cada persona:** visitas, ausencias, última visita, lo gastado y su historial completo dieron lo calculado a mano.
  - **Lo viejo:** quien vino hace más de dos meses figura, con su última visita.
  - **Lo que no entra:** las vencidas y el otro módulo no cuentan.
  - **Permisos:** otro negocio no ve nada del primero, ni con su encabezado. Sin sesión da 401 y sin el permiso, 403. Sin módulo o sin clave da 400. Una clave con comillas no trae nada.
- **No se miró en el navegador.**

**Lo que queda:**

- **Juntar fichas** (la misma persona con dos teléfonos): resuelto el mismo día (entrada "deshacer-pagos-y-unir-fichas").
- **La obra social** no está en la API.
- **Lo gastado** es lo registrado en Órbita.`,
    archivos: [
      'apps/api/src/reservas/reservas.service.ts:35',
      'apps/api/src/reservas/reservas.service.ts:901',
      'apps/api/src/reservas/reservas.service.ts:924',
      'apps/api/src/reservas/reservas-panel.controller.ts:201',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:504',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:520',
      'apps/web/src/modules/turnos/datos/origen/api.ts:115',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:473',
      'apps/web/src/modules/turnos/admin/Clientes.tsx:255',
      'apps/web/src/modules/turnos/admin/__tests__/clientes.test.ts:30',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F05D, slug: 'deshacer-pagos-y-unir-fichas', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Ganancias y Clientes: deshacer un pago al equipo y unir dos fichas de la misma persona',
    foco: 'Lo que quedaba de Ganancias y Clientes (pedido de Mateo del 05/12). La liquidación de cada persona lista los pagos hechos y el último se puede deshacer. Dos fichas de la misma persona se unen desde la ficha y se pueden separar. Sin migración.',
    que: `Fuera del plan: lo que había quedado en "Lo que queda" de las entradas de Ganancias y de Clientes del mismo día.

**Ganancias: los pagos al equipo.**

- **La lista.** La liquidación de cada persona lista los pagos registrados (o los cobros del alquiler), del más nuevo al más viejo, con hasta qué día dejó al día cada uno y el monto. Se ven 4, con "Ver los N".
- **Deshacer.** Solo el último se puede deshacer: los anteriores ya no mueven hasta cuándo está al día. Al deshacerlo, vuelve a figurar como pendiente lo que cubría, y si no queda ninguno, cuenta el último cierre según cada cuánto cobra.
  - Lo ve y lo usa quien puede liquidar. Quien mira lo suyo ve la lista sin deshacer.
  - Si no se guarda, el panel lo dice y no lo da por deshecho.
- **Cada pago tiene ahora un id.** Los pagos van en el estado del panel también en la demo, así que la lista y el deshacer andan igual en los dos (en la demo, sin guardar).

**Clientes: unir fichas.**

- **El caso.** La misma persona puede llegar con dos claves: reservó con dos teléfonos, o una vez con email y otra con teléfono.
- **Cómo se une.** Desde la ficha, "Unir con otra ficha": se busca la otra por nombre o teléfono, se confirma y la elegida pasa a ser parte de la abierta.
  - Se suman las visitas, las ausencias y lo gastado, y queda la última visita más nueva.
  - El historial trae los turnos de las dos, y en la agenda sus turnos son de la ficha que queda.
- **Separar.** La ficha muestra las unidas con su nombre y su teléfono, y "Separar" las deja como estaban.
- **Dónde vive.** Las uniones van en \`datos\` de la config (\`turnos.unidos\`, la clave que se une → la que queda); la API no se entera.
  - Las cadenas (A en B, B en C) se siguen hasta la que queda.
  - Unir al revés dos fichas ya unidas no se puede.
- **Quién puede.** Solo con la API, y quien ve todos los clientes y puede dar turnos.

**Probado:**

- **Unitarios:** 10 del panel. Cubren los pagos de cada uno en orden, deshacer el último y quedarse sin ninguno, la lista en la liquidación (con y sin permiso, alquiler), las uniones (cadenas, vueltas, la suma en la lista de la API y en la de la agenda, guardarlas y leerlas) y la ficha con las unidas.
- **Contra la API local y la base de dev:**
  - **Unir:** se unió una ficha de teléfono con una de email; la que queda sumó las visitas y lo gastado y la otra salió de la lista. Al volver a cargar seguía unida, y el historial trajo los turnos de las dos.
  - **Al revés:** unir en sentido contrario no se pudo.
  - **Separar:** dejó las dos como estaban.
  - **Deshacer:** el último pago al equipo volvió al anterior, y quedó guardado.
- **No se miró en el navegador.**`,
    archivos: [
      'apps/web/src/modules/turnos/admin/Ganancias.tsx:420',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:744',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:470',
      'apps/web/src/modules/turnos/datos/origen/mapear.ts:480',
      'apps/web/src/modules/turnos/datos/origen/api.ts:194',
      'apps/web/src/modules/turnos/admin/Clientes.tsx:342',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:637',
      'apps/web/src/modules/turnos/datos/__tests__/clientes.test.ts:61',
      'apps/web/src/modules/turnos/admin/__tests__/ganancias.test.ts:47',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F05D, slug: 'reserva-con-cuenta-y-resumen-al-dia', tipo: 'tarea', quien: 'Mateo',
    titulo: 'La reserva se completa con la cuenta y el Resumen se pone al día solo',
    foco: 'Dos pendientes chicos de tareas ya hechas (Mis turnos y Resumen). Con sesión, la reserva arranca con el nombre y el email de la cuenta. El Resumen abierto se vuelve a pedir cada 2 minutos y al volver a la pestaña. Sin cambios en la API.',
    que: `Fuera del plan: dos cosas que habían quedado en "Lo que queda" de las entradas de Mis turnos y del Resumen.

**La reserva con la cuenta.**

- **Qué cambia.** En el sitio real, quien reserva con la sesión de su cuenta encuentra el nombre y apellido y el email ya escritos.
  - Solo se completa lo vacío. Si ya había escrito otro nombre (reserva para otra persona), queda el suyo.
  - El celular no: la cuenta no lo tiene.
- **La sesión puede llegar tarde.** Se completa en el render en que aparece, sin un effect.
- **En la demo** no cambia nada: la cuenta de ejemplo sigue como estaba.

**El Resumen al día.**

- **Antes:** con el Resumen abierto y sin tocar nada, lo que entraba desde el sitio o desde otra computadora no aparecía.
- **Ahora:** con la API, los indicadores se vuelven a pedir cada 2 minutos mientras la pestaña está a la vista, y apenas se vuelve a ella. Si cuentan otros turnos que los del panel, se trae la agenda de nuevo, como ya pasaba después de cada cambio.
- **Si traer la agenda falla,** se reintenta en el pulso siguiente.

**Probado:**

- **Unitarios:** 2 nuevos de la cuenta (nombre y apellido, y completar sin pisar lo escrito).
- **El pulso del Resumen** no tiene test propio: el panel no tiene tests de render. Typecheck y eslint sin errores.
- **No se miró en el navegador.**`,
    archivos: [
      'apps/web/src/modules/turnos/storefront/cuenta.ts:33',
      'apps/web/src/modules/turnos/storefront/SitioReal.tsx:91',
      'apps/web/src/modules/turnos/storefront/Reserva.tsx:150',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:532',
      'apps/web/src/modules/turnos/storefront/__tests__/cuenta.test.ts:79',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F06D, slug: 'manual-de-turnos', tipo: 'tarea', quien: 'Mateo',
    titulo: 'El manual de Turnos para Orbi: cada pantalla del panel y del sitio, con los botones exactos',
    foco: 'Tarea del 21/12, adelantada. 29 temas en 9 capítulos (panel, agenda, clientes, servicios, equipo, ganancias, reservas, configuración y sitio), con los nombres exactos de los botones y lo que todavía no guarda dicho como tal. Artefacto regenerado. De paso, la pantalla de invitar dejaba de mentir en un negocio real.',
    que: `Tarea del 21/12 del plan, hecha el 06/12. Sin cambios en la API más allá del artefacto regenerado.

**Qué es.** El manual que lee Orbi, igual que el de Gimnasio: \`modules/turnos/manual.ts\`, sumado a los manuales de módulos del artefacto. Orbi todavía no lo usa en el panel (los módulos no usan Orbi); queda escrito y al día.

**Qué cubre.** 29 temas en 9 capítulos:

- **Panel:** las secciones, qué ve cada persona del equipo, el Resumen.
- **Agenda:** verla, dar un turno, los estados, confirmar o atender, mover o cancelar, la seña y la lista de espera.
- **Clientes:** la lista y la ficha, y unir fichas.
- **Servicios, Equipo y espacios, Ganancias:** crear, pausar, sumar gente, roles, liquidar y deshacer un pago.
- **Reservas:** las reglas, el recordatorio automático, WhatsApp y Orbi, los mensajes de cada turno y las señas.
- **Configuración:** el horario, los feriados y las vacaciones.
- **El sitio:** cómo reserva un cliente, cómo cambia o cancela su turno, y Mis turnos.

**Cómo se escribió.** Contra el negocio real, no contra la demo:

- Los textos de cada pantalla se sacaron con el parser, igual que lo hace el contrato.
- Cada afirmación dudosa se miró en el código: cuándo aparece cada botón del turno, qué guarda el equipo, qué contesta Orbi.
- **Lo que todavía no guarda se dice:** Datos del negocio, Apariencia, Dominio, Suscripción y Avanzado, la invitación por email al equipo, la seña de monto fijo y el cobro online.
- Un botón cuyo texto lleva un dato (por ejemplo, "Marcar como pagado · $…") va en negrita y no entre corchetes, porque el contrato no lo puede ver.

**Arreglado de paso.** En un negocio real, "Invitar miembro" decía "Le mandamos un email con el acceso al panel" y mostraba una contraseña temporal inventada. No se mandaba nada. Ahora el formulario se llama "Sumar al equipo" y la pantalla que sigue dice que quedó en el equipo y que la invitación llega con las cuentas del equipo. La demo sigue igual.

**Probado:**

- **El contrato:** cada botón del manual existe en el panel, en el sitio o en el kit de reservas.
- **Para Orbi:** los temas tienen ids únicos y texto plano, y están los de cada sección.
- **Invitar:** en un negocio real no promete un email ni una contraseña, y la demo sigue como estaba.
- **La suite:** el artefacto regenerado y la suite web en verde.
- **No se miró en el navegador.**`,
    archivos: [
      'apps/web/src/modules/turnos/manual.ts:19',
      'apps/web/src/modules/turnos/manual.ts:28',
      'apps/web/src/modules/turnos/manual.ts:223',
      'apps/web/src/modules/orbi/manual/artefacto.ts:24',
      'apps/web/src/modules/turnos/__tests__/manual.test.ts:16',
      'apps/web/src/modules/turnos/admin/InvitarPersona.tsx:88',
      'apps/web/src/modules/turnos/admin/__tests__/sinDemo.test.ts:86',
      'apps/api/src/orbi/manual/manual.generated.ts:1',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F06D, slug: 'qa-responsive-y-oscuro', tipo: 'tarea', quien: 'Mateo',
    titulo: 'QA de Turnos a 390, 768 y 1280 y en oscuro, con datos reales: seis fallas encontradas y arregladas',
    foco: 'Tareas del 14 al 17/12, adelantadas. Un navegador sin ventana recorrió las 15 pantallas del panel y las 4 del sitio en cinco pasadas, contra la base de dev con la barbería de prueba llena de turnos. Ninguna pantalla desborda a lo ancho. Se arreglaron las seis fallas; dos cosas quedan para decidir.',
    que: `Tareas del 14, 15, 16 y 17/12 del plan, hechas el 06/12.

**Cómo se hizo.** API y web locales contra la base de **dev**, con la barbería de prueba (\`pnpm seed:turnos-prueba\`: tres barberos, cinco servicios y unos 500 turnos alrededor de hoy). Se le sumaron 30 turnos para hoy (era domingo y la barbería no abre los domingos), nombres largos, una nota larga y tres personas en lista de espera.

Un Chromium sin ventana (Playwright) entró como el dueño y recorrió en cada pasada:

- **El panel:** las 10 secciones y las 5 pestañas de Configuración.
- **El sitio:** la portada, la reserva, Mis turnos y la página de un turno.

Pasadas: 390 en claro, 768 en claro, 1280 en claro, 1280 en oscuro y 390 en oscuro. En cada página:

- midió si algo desborda a lo ancho (con el criterio de que un elemento dentro de un contenedor con scroll propio no cuenta);
- juntó los errores de consola;
- sacó una captura de la página entera, que se revisó una por una.

**Resultado.** Ninguna página desborda a lo ancho en ninguna pasada. Las fallas fueron de diseño y de datos, no de ancho:

1. **Servicios, en celular:** el nombre del servicio quedaba pegado a la derecha, con media tarjeta vacía. La regla del kit para las celdas sin rótulo le ganaba a la de la primera celda. Se arregló en el kit de reservas (\`rv-tabla\`), así que también quedan bien las tablas de Alquileres y de Gimnasio que se vuelven tarjetas.
2. **Equipo y Ganancias:** los barberos figuraban como **"Dueño · No se liquida"**. Una agenda que llegó sin su ficha del equipo no tiene forma de pago guardada, y el panel leía eso como "es el dueño". Ahora:
   - figura **"Cómo cobra: sin definir"**, con **Definir**, en Equipo;
   - figura **Sin definir** en Ganancias, con **Definir cómo cobra** en su liquidación;
   - mientras tanto no se le liquida nada, igual que antes. El dueño sigue como "No se liquida".
3. **Agenda:** la lista de espera aparecía antes del título de la página. Ahora va debajo del título, antes de la grilla.
4. **El sitio, en celular:** "Mis turnos" se partía en dos renglones en el encabezado. Ahora va en uno, y el nombre del negocio se corta con puntos suspensivos.
5. **Apariencia:** la vista previa quedaba vacía en todo negocio real. El iframe pide la demo (\`/turnos-demo/…\`) en el subdominio del negocio, y ahí se reescribía al storefront y daba 404. Ahora \`/turnos-demo\` pasa tal cual también en un subdominio, con \`X-Robots-Tag: noindex\` para que no se indexe como parte de la tienda.
6. **Cuando la API corta por exceso de pedidos:** el panel mostraba "No pudimos abrir el panel · ThrottlerException: Too Many Requests". Ahora dice "Hubo demasiados pedidos seguidos. Esperá un minuto y probá de nuevo". El arreglo está en \`mensajeDeError\`, que comparten todos los paneles. Un 429 con mensaje propio, como el tope diario de fotos, se sigue mostrando como viene.

**Para decidir:**

- **La página de un turno.** La página (\`/mi-turno/…\`, el link del email) usa el kit genérico en claro, aunque el sitio del negocio sea oscuro. Es así desde que se hizo: no es una regresión. Vestirla con el tema del negocio es una tarea aparte.
- **El límite de pedidos.** La API acepta 60 pedidos por minuto por IP, para toda la plataforma. Una carga entera del panel de Turnos hace unos 9 pedidos. Navegar dentro del panel no recarga todo, así que una persona sola no llega al límite. Varias personas del mismo local, con la misma conexión, recargando seguido, sí podrían llegar. No se tocó porque es de toda la plataforma.

**Probado:**

- **Cada falla, otra vez en el navegador sin ventana:** después del arreglo.
- **Sin definir:** un barbero sin pago guardado queda "sin definir"; el dueño sigue siendo el dueño; con pago cargado no está "sin definir".
- **El manual de Turnos:** dice dónde va la lista de espera y qué es "Sin definir". El artefacto está regenerado y el contrato de botones en verde.
- **El mensaje del 429:** el del límite se traduce; uno con mensaje propio se respeta; los demás errores siguen igual.
- **Las páginas que chocaron con el límite durante la QA** (el script recargaba todo en cada página): se repitieron despacio y salieron bien.
- **La suite:** web en verde, typecheck limpio.`,
    archivos: [
      'apps/web/src/design-system/reservas/estilo.tsx:187',
      'apps/web/src/modules/turnos/datos/equipo.ts:249',
      'apps/web/src/modules/turnos/admin/Equipo.tsx:153',
      'apps/web/src/modules/turnos/admin/Ganancias.tsx:272',
      'apps/web/src/modules/turnos/admin/Ganancias.tsx:345',
      'apps/web/src/modules/turnos/admin/Agenda.tsx:277',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:849',
      'apps/web/src/modules/turnos/storefront/estilos.ts:251',
      'apps/web/src/middleware.ts:155',
      'apps/web/src/lib/api.ts:64',
      'apps/web/src/lib/__tests__/mensajeDeError.test.ts:6',
      'apps/web/src/modules/turnos/datos/__tests__/ganancias.test.ts:131',
      'apps/web/src/modules/turnos/manual.ts:276',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F11D, slug: 'configuracion-real', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Configuración de Turnos guarda de verdad: Datos del negocio, Apariencia, Dominio y Suscripción',
    foco: 'Las cuatro pestañas que quedaban de demo ya leen y guardan en el negocio. Los datos van donde los lee el sitio, la apariencia va en la config de reservas, y Dominio y Suscripción son las pantallas reales de la tienda. En Turnos solo queda de demo Avanzado.',
    que: `Pedido de Mateo.

- **Datos del negocio:** el nombre, la descripción y el logo se guardan en la tienda del negocio; el WhatsApp, el email y el Instagram, en su contacto; la dirección, en su sucursal principal. El link y el QR son los de su subdominio.
- **Apariencia:** la plantilla, sus ajustes y el diseño de la página simple van en \`datos.publico\` de la config de reservas, y el sitio los usa. La foto de portada se sube al storage. Lo que el sitio real no usa (tipo de página, estilo del botón, textos) no se muestra.
- **Dominio y Suscripción:** se reusan las pantallas de la tienda, que ya eran reales. No hay una segunda versión para mantener.

**Probado:** tests de lectura y guardado de los datos y la apariencia, typecheck limpio y el manual al día. No se recorrió en el navegador.

**Límite:** en Dominio, el botón de soporte lleva a una sección que el panel de Turnos no tiene.`,
    archivos: [
      'apps/web/src/modules/turnos/datos/origen/negocioApi.ts:60',
      'apps/web/src/modules/turnos/datos/origen/negocioApi.ts:113',
      'apps/web/src/modules/turnos/admin/configuracion/Negocio.tsx:185',
      'apps/web/src/modules/turnos/admin/configuracion/Apariencia.tsx:92',
      'apps/web/src/modules/turnos/admin/configuracion/Cuenta.tsx:19',
      'apps/web/src/modules/turnos/datos/origen/__tests__/negocioApi.test.ts:1',
      'apps/web/src/modules/turnos/manual.ts:368',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F11D, slug: 'cuentas-del-equipo', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Cuentas del equipo: quien se suma recibe el email y entra al panel con su usuario',
    foco: 'Sumar a alguien con email le crea su cuenta en el negocio, con un rol propio de Turnos, y ve solo lo que ese rol le permite. Cambiar su rol o sacarlo cambia también su cuenta. Queda para decidir si lo de "ve solo lo suyo" tiene que cortarlo también la API.',
    que: `Pedido de Mateo.

- **La cuenta:** es la misma de todo Órbita (Member), con su invitación por email y su contraseña temporal, que vence a las 24 horas.
- **El rol:** cada rol de Turnos tiene el suyo en el negocio ("Turnos · Profesional"), con los permisos de la API que necesita. Al cambiar los permisos en el panel, se actualiza.
- **Al entrar:** el panel busca la ficha de esa persona y aplica su rol. Si no tiene ficha, no ve nada.
- **Si algo falla:** si la invitación no sale, la persona queda en el equipo y el aviso dice por qué. Si su cuenta de Turnos ya existía, se usa esa.

**Corregido al revisarlo:**

- Editar la ficha de alguien con cuenta le borraba el vínculo: se lo volvía a invitar y la cuenta quedaba suelta.
- El email con el que entra se podía editar en la ficha sin que cambiara en su cuenta. Ahora queda fijo.
- El permiso "Configuración, sitio y suscripción" no alcanzaba para guardar los datos del negocio.

**Para decidir:**

- **"Solo lo suyo" lo aplica el panel, no la API.** Quien tiene permiso para ver reservas puede pedirle a la API las de todos, y también la config, que incluye cómo cobra cada persona y sus emails. No se ve en pantalla, pero alguien con conocimientos técnicos podría leerlo. Cerrarlo pide que la API conozca la ficha de cada cuenta.
- **Solo el dueño o un administrador del negocio puede invitar.** Un rol de Turnos con permiso para manejar el equipo ve las pantallas, pero la API le rechaza la invitación.

**Probado:** seis casos de las cuentas en la suite, typecheck limpio. Falta la prueba con una invitación real y en el navegador.`,
    archivos: [
      'apps/web/src/modules/turnos/datos/origen/cuentasApi.ts:44',
      'apps/web/src/modules/turnos/datos/origen/cuentasApi.ts:79',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:216',
      'apps/web/src/modules/turnos/admin/PanelTurnos.tsx:699',
      'apps/web/src/modules/turnos/admin/Equipo.tsx:222',
      'apps/web/src/modules/turnos/admin/InvitarPersona.tsx:84',
      'apps/web/src/modules/turnos/datos/origen/__tests__/cuentasApi.test.ts:18',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F11D, slug: 'sena-fija-y-cobro-online', tipo: 'tarea', quien: 'Mateo',
    titulo: 'La seña puede ser un monto fijo y se puede pagar online con Mercado Pago',
    foco: 'El negocio elige porcentaje o monto fijo, y puede cobrar la seña online con su propia cuenta de Mercado Pago. El pago se anota solo en el turno, una sola vez aunque el aviso llegue repetido. Dos migraciones nuevas, aplicadas en dev. Falta el primer cobro real.',
    que: `Pedido de Mateo, que decidió hacerlo dentro de Turnos.

**Monto fijo.** La columna \`sena_monto\` de la config: si es mayor a 0 manda sobre el porcentaje, y nunca pasa del precio. El motor la calcula igual al reservar y al pasar a alguien de la lista de espera.

**Cobro online.**

- **Se activa en Pagos**, con Mercado Pago conectado. La plata va directo a la cuenta del negocio.
- **El cliente la paga** al terminar la reserva o desde el link de su turno.
- **Se acredita por dos caminos:** el aviso de Mercado Pago y la vuelta del cliente al sitio. El que llegue primero la suma; el otro no suma nada.
- **Lo que se acredita** se le pregunta siempre a Mercado Pago: estado, monto y a qué reserva corresponde. No se confía en lo que viene en la URL.

**Cómo quedó, para revisar:**

- Pagar la seña **no confirma** un turno que el negocio confirma a mano.
- Un turno sin seña paga **no se libera** solo.
- Cancelar un turno **no devuelve** la seña: se devuelve a mano desde Mercado Pago.
- Un pago en efectivo queda pendiente en Mercado Pago, y mientras tanto el botón de pagar sigue a la vista.

**Corregido al revisarlo:** al volver de Mercado Pago sin pagar no aparecía ningún aviso, y un pago aprobado que todavía no se había acreditado se mostraba como rechazado.

**Probado:**

- **Contra Postgres de dev**, con Mercado Pago simulado: el aviso y dos vueltas del cliente a la vez suman el pago una sola vez, con la seña de monto fijo. Los 24 casos del e2e de reservas en verde.
- **Unitarios:** pago pendiente, de otra reserva, de otro negocio, en otra moneda, repetido y por encima del precio.
- **Falta** un pago real con una cuenta conectada.`,
    archivos: [
      'apps/api/src/reservas/reservas-sena.service.ts:53',
      'apps/api/src/reservas/reservas-sena.service.ts:74',
      'apps/api/src/reservas/dominio/precio.ts:23',
      'apps/api/src/mercadopago/mercadopago.service.ts:656',
      'apps/api/src/mercadopago/mercadopago.service.ts:679',
      'apps/api/prisma/schema.prisma:4269',
      'apps/api/test/reservas.e2e-spec.ts:218',
      'apps/api/test/unit/reservas-sena-online.unit-spec.ts:1',
      'apps/web/src/modules/turnos/admin/configuracion/Pagos.tsx:176',
      'apps/web/src/modules/turnos/admin/configuracion/Reservas.tsx:291',
      'apps/web/src/modules/turnos/storefront/PagarSena.tsx:1',
      'apps/web/src/modules/turnos/storefront/MiTurno.tsx:61',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F12D, slug: 'cada-uno-ve-lo-suyo-en-la-api', tipo: 'tarea', quien: 'Mateo',
    titulo: 'Cada empleado alcanza solo lo suyo también en la API, no solo en el panel',
    foco: 'La API reconoce la ficha y el rol de cada cuenta de Turnos, y corta ahí: agenda, clientes, teléfonos, cobros, equipo y configuración. El dueño y los administradores no cambian, y Alquileres y Gimnasio tampoco. Sin migración.',
    que: `Cierra lo que quedó para decidir el 11/12 en las cuentas del equipo.

**Qué ve cada uno:**

- **Turnos, resumen y lista de espera:** las agendas que su rol le deja ver. El turno de otra persona responde como si no existiera.
- **Clientes:** con "solo los suyos", quienes reservaron en su agenda. Sin permiso de contacto, el teléfono y el email llegan tapados, y la búsqueda no los mira.
- **Equipo y pagos:** lo que cobra el resto, sus contactos y sus pagos no se mandan a quien no los puede ver.

**Qué puede cambiar:** dar, mover y cancelar turnos solo en las agendas que maneja; cobrar, servicios, agendas, días cerrados y reglas piden el permiso de cada cosa.

**Al guardar el equipo o la configuración,** la API cambia solo las partes que el rol permite, sobre lo último guardado: lo que a esa persona le llegó tapado no se borra. Nadie puede dar, ni darse, permisos que no tiene.

**En el panel:** quien maneja el equipo sin ver las ganancias ya no ve "Cómo cobra", y unir fichas pide ver los teléfonos.

**Límites:**

- El precio de cada turno viaja con el turno: lo ve quien ve esa agenda.
- El rol "Ver los números del negocio" recibe los turnos de todos, sin el nombre del cliente si no ve esa agenda.

**Probado:** 15 casos de las reglas y 7 contra la base de dev con dos empleados de prueba que piden lo ajeno directo a la API. No se recorrió en el navegador.`,
    archivos: [
      'apps/api/src/reservas/dominio/alcance-turnos.ts:64',
      'apps/api/src/reservas/dominio/alcance-turnos.ts:122',
      'apps/api/src/reservas/dominio/alcance-turnos.ts:193',
      'apps/api/src/reservas/reservas-alcance.service.ts:61',
      'apps/api/src/reservas/reservas-panel.controller.ts:41',
      'apps/api/src/reservas/dominio/alcance-turnos.spec.ts:1',
      'apps/api/test/reservas-alcance.e2e-spec.ts:1',
      'apps/web/src/modules/turnos/admin/Equipo.tsx:80',
    ],
  }),
  // ─── Gimnasio · el sitio real (23 al 25/11) y la revisión del 29/11 ──────────
  entrada({
    modulo: 'gimnasio', fecha: F23, slug: 'sitio-grilla-desde-la-api', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'El sitio del gimnasio muestra la grilla real: clases, lugares libres y días cerrados',
    foco: 'Tarea del 23/11 del plan. La portada y Reservar del sitio de un gimnasio real salen de la API: las clases que se pueden reservar en los próximos días, con su cupo y los lugares que quedan, en un solo pedido.',
    que: `Código del 24 y el 25/11; visto en el navegador el 29/11, con el negocio de prueba de dev (\`gimnasio-prueba\`), a 1280 y a 390, claro y oscuro.

**La grilla, en un pedido.** \`GET /storefront/:slug/gimnasio/grilla\` arma de una vez las sesiones de todas las clases entre dos días (hasta 35), con el cupo y los lugares libres, y los días que el negocio cerró con su motivo. Ya viene con las reglas del sitio: no trae la clase que empezó ni la que está por empezar. El sitio no pregunta clase por clase (sus pedidos se cuentan por IP).

**La portada** (\`HomeReal\`): lo que queda de hoy, los próximos días (cada clase lleva a Reservar con la clase elegida), los planes que el negocio ofrece en el sitio, cómo funciona y los horarios. Del negocio se muestra solo lo que tiene cargado: nunca el nombre, la dirección o las fotos del negocio de ejemplo.

**Verificado:** el sitio muestra las mismas sesiones y los mismos cupos que el panel (el criterio de la tarea).

**Lo que se corrigió el 29/11** (revisión completa, ver la entrada de ese día):
- En el celular, "Reservar clase" se partía en dos renglones y el nombre del negocio quedaba cortado; ahora el link se va cuando abajo está el botón fijo y el nombre entra entero.
- De la portada a Reservar y vuelta ya no se piden otra vez las cinco cosas ni se pasa por "Cargando…": lo leído vale dos minutos y solo se vuelven a pedir los lugares.
- Con la API recién despertada (la config no llega a tiempo al servidor), la portada de un gimnasio mostraba la tienda vacía y su /reserva la de Alquileres: ahora el navegador averigua el rubro.
- La tira de días tiene flechas para el mouse; sin profe dice la palabra del rubro ("Coach a confirmar"); el "desde" del hero ya no redondea para arriba ($1.500 decía $2k); los días sin clases lo dicen; el contacto ofrece escribir por WhatsApp; el aviso de cookies va con los colores del sitio (antes, azul con 3,7:1 y siempre claro).

${comoQuedo('gimnasio', ['La portada del sitio real · 1280', 'sitio-portada-1280.webp'], ['La portada del sitio real · 390', 'sitio-portada-390.webp'], ['Reservar: la tira de días y la clase · 1280', 'sitio-reserva-clase-1280.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/storefront/HomeReal.tsx:31',
      'apps/web/src/modules/gimnasio/datos/origen/sitio.ts:221',
      'apps/web/src/modules/gimnasio/datos/origen/sitio.ts:195',
      'apps/api/src/gimnasio/gimnasio-publico.controller.ts:49',
      'apps/api/src/reservas/disponibilidad.service.ts:195',
      'apps/web/src/lib/storefront/sitioDelNavegador.ts:13',
      'apps/web/src/modules/gimnasio/storefront/Sitio.tsx:70',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F24, slug: 'sitio-reservar-y-lista-de-espera', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Reservar desde el sitio: el lugar se guarda al continuar, se confirma con los datos y, con la clase llena, la lista de espera',
    foco: 'Tarea del 24/11 del plan. Retener al tocar Continuar, confirmar con nombre y celular, la misma clave mientras se pide la misma clase (un doble toque no reserva dos lugares) y la lista de espera con la clase completa.',
    que: `Código del 24 y el 25/11; visto en el navegador el 29/11 de punta a punta, a 1280 y a 390.

**El camino.** Elegir el día y la clase → "Continuar" guarda el lugar unos minutos (nunca al abrir la página) → nombre y celular (el email es opcional) → "Confirmar reserva" lo deja firme con un código. Con la clase completa y la lista de espera prendida, el mismo camino anota en la lista sin tomar nada. Cómo se paga no se elige en el sitio: el lugar llega al panel sin definir.

**Lo que no puede pasar:** un doble toque o un reintento después de un corte no toman dos lugares (la misma clave mientras se pide la misma clase); si el tiempo se venció, se dice y se toma de nuevo; si la clase se llenó en el medio, se vuelve a elegir con los lugares al día. El flujo está sin React en \`datos/origen/sitio.ts\`, con sus tests.

**Lo que se corrigió el 29/11:**
- El gesto de volver del celular sacaba del sitio con lo cargado: "Tus datos" entra al historial y volver vuelve a elegir la clase, con los datos.
- Un celular con la hora corrida daba el lugar por vencido apenas tomado y pedía otro, una y otra vez: ahora se mide con la hora del servidor (la API manda \`ahora\`).
- Un lugar guardado y no usado quedaba tapado hasta vencerse: se suelta al elegir otra clase, al ir a la lista de espera y al salir de la pantalla (antes la API no dejaba soltarlo).
- Los errores salían en inglés ("Failed to fetch", "ThrottlerException"): ahora en castellano; el nombre y el celular tienen los topes de la API.
- Al terminar, "Ver o cancelar tu lugar" (o "Ver tu lugar en la lista") lleva al enlace personal, también a quien no dejó email.
- Seguridad: desde el sitio se reserva un lugar por pedido y cada visitante puede tener a lo sumo tres lugares guardados sin confirmar (ver la entrada transversal del 29/11).

${comoQuedo('gimnasio', ['Elegir la clase · 390', 'sitio-reserva-clase-390.webp'], ['Tus datos, con el lugar guardado · 390', 'sitio-reserva-datos-390.webp'], ['Reservado, con el enlace personal · 1280', 'sitio-reserva-listo-1280.webp'], ['Reservado · 390', 'sitio-reserva-listo-390.webp'], ['En la lista de espera · 1280', 'sitio-espera-listo-1280.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/storefront/ReservaReal.tsx:71',
      'apps/web/src/modules/gimnasio/datos/origen/sitio.ts:342',
      'apps/web/src/modules/gimnasio/datos/origen/sitio.ts:457',
      'apps/web/src/modules/gimnasio/datos/origen/sitio.ts:484',
      'apps/api/src/reservas/reservas-publico.controller.ts:143',
      'apps/api/src/reservas/retenciones-por-ip.ts:23',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F25, slug: 'mi-clase-y-emails', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Mi clase: el enlace de los emails abre el lugar y deja cancelarlo; los emails, revisados',
    foco: 'Tarea del 25/11 del plan. /mi-clase/<token> daba 404 desde cada email de una reserva de Gimnasio: ahora muestra el lugar con su código, deja cancelarlo según la política del negocio y, para la lista de espera, dice en qué lugar está y deja salir.',
    que: `Hecha el 29/11.

**La página** (\`<slug>.orbita.site/mi-clase/<token>\`, la de \`RUTA_MI_RESERVA\` en el motor). El token es la única llave: no hay cuenta ni búsqueda por código. Muestra la clase, el día y la hora, la sala, el profe, a nombre de quién y el código, y lo que se puede hacer:
- **Cancelar mi lugar**, con confirmación, hasta las horas de anticipación del negocio ("Podés cancelar desde acá hasta el lunes 30 de noviembre a las 17:00"). Después, dice por qué ya no se puede y ofrece escribirle al negocio por WhatsApp.
- **Agregar al calendario** y **Reservar otra clase**. Gimnasio no se reprograma desde el sitio: para cambiar de clase se cancela y se reserva otra (un lugar pagado con el plan tiene que volver a pasar por sus reglas).
- Cancelada, ya pasada, ausente o sin terminar: cada una con su texto.
- **La lista de espera** usa la misma página (\`?espera=1\`): en qué lugar está, salir de la lista y, si se liberó un lugar y pasó a ser suyo, el link a su reserva.
- Funciona aunque el negocio esté pausado (quien reservó maneja lo suyo); en otro rubro, la ruta es un 404.

**Los emails, revisados en STUB:** "Tu lugar en Gimnasio de prueba está confirmado", con la clase, el día, el horario y el código; el pie dice "Ver o cancelar tu lugar" (antes "Ver, cancelar o reprogramar", y reprogramar no existe en Gimnasio). El nombre que escribió la persona no se vuelve un link en el correo y el motivo de una cancelación va solo si lo escribió el negocio.

**El manual que lee Orbi** suma "El enlace de cada reserva (Mi clase)".

${comoQuedo('gimnasio', ['Mi clase · 1280', 'mi-clase-1280.webp'], ['Mi clase · 390', 'mi-clase-390.webp'], ['Cancelar, con confirmación · 390', 'mi-clase-cancelar-390.webp'], ['El lugar en la lista de espera · 1280', 'mi-clase-espera-1280.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/storefront/MiClase.tsx:53',
      'apps/web/src/modules/gimnasio/storefront/MiClase.tsx:258',
      'apps/web/src/pages/tienda/[slug]/mi-clase/[token].tsx:14',
      'apps/web/src/lib/storefront/forceSSR.ts:426',
      'apps/web/src/modules/gimnasio/datos/origen/sitio.ts:534',
      'apps/api/src/reservas/reservas-avisos.service.ts:114',
      'apps/web/src/modules/gimnasio/manual.ts:437',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F29N, slug: 'seguridad-del-motor-y-gimnasio', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: auditoría de seguridad de Gimnasio y del motor de reservas compartido',
    foco: 'Pedido de Ale del 29/11 ("hacé test de seguridad"). Gimnasio y el motor compartido revisados como lo haría alguien de afuera: las fallas graves del sitio público y de los emails, cerradas, con 22 ataques probados en vivo y sus tests.',
    que: `Se revisó el código del sitio público, del panel de Gimnasio y del motor compartido (lo que usa Gimnasio): aislamiento entre negocios, permisos, lo que llega de afuera, los tokens, los emails y lo que pasa con dos pedidos a la vez.

**Lo que se cerró**

| Lo que se podía | Cómo se cerró |
|---|---|
| Desde el sitio, marcar el propio lugar como pagado con un plan o como clase de prueba, las veces que se quisiera | El motor saca de lo que llega por el sitio (y por la ruta del motor en el panel) lo que escribe un módulo con sus reglas: \`datos.gimnasio\` lo escribe solo GimnasioService |
| Ver el plan y la suscripción de un alumno, o su ficha de cliente, desde el enlace personal | La respuesta pública no los trae |
| Tomar todos los lugares de una clase sin dar datos (hasta 50 por pedido) | Desde el sitio, un lugar por pedido; y hasta tres lugares guardados sin confirmar por visitante (el cuarto, 429) |
| Mover desde el sitio un lugar pagado con el plan a una fecha fuera del plan | Gimnasio no se reprograma desde el sitio |
| Mandar emails con texto propio a nombre del negocio | El motivo de una cancelación va solo si lo escribió el negocio; el nombre, sin nada que el correo vuelva un link |
| Dos clases de prueba con dos pedidos a la vez | La de prueba se mira con el candado del alumno, como un plan |
| Un lugar soltado por el sitio seguía tapado hasta vencerse | Quien lo tomó lo suelta con su token |

**Qué les cambia a Turnos y Alquileres.** Las reglas nuevas de cupo, retenciones y reprogramar son solo de Gimnasio. Para los tres: la respuesta pública ya no trae el id de la ficha del cliente (ningún sitio lo usaba), se puede soltar una retenida con su token, y los emails cuidan el nombre y el motivo. El tope de retenidas se suma a Turnos y Alquileres cuando su sitio suelte el lugar al cambiar de horario (\`MODULOS_CON_TOPE\`). Detalle en \`apps/api/src/reservas/README.md\`.

**Cómo se probó:** 22 ataques en vivo contra la API local con la base de dev (todos bloqueados), tests unitarios nuevos del motor, de los emails y de Gimnasio, y los de punta a punta de Gimnasio y del motor contra dev (74 en verde).

**Queda para decidir** (una tarjeta de decisión por tema en esta Auditoría, y Jira RBT-700): el sitio vincula una reserva a la ficha que ya tenga ese celular o ese email sin verificar que sea la misma persona; un tope de emails por destinatario y un captcha en el sitio; que asignar o quitar planes pida \`reservas.manage\` y no \`reservas.config\`; y si el tope de lugares guardados se suma a Turnos y Alquileres. Mientras tanto, en Gimnasio, "Cómo paga" avisa antes de usar el plan de la ficha con un lugar que vino del sitio.`,
    archivos: [
      'apps/api/src/reservas/dominio/datos-del-modulo.ts:22',
      'apps/api/src/reservas/retenciones-por-ip.ts:23',
      'apps/api/src/reservas/reservas.service.ts:129',
      'apps/api/src/reservas/reservas.service.ts:220',
      'apps/api/src/reservas/reservas.service.ts:353',
      'apps/api/src/reservas/reservas.service.ts:990',
      'apps/api/src/reservas/reservas.types.ts:251',
      'apps/api/src/reservas/reservas-avisos.service.ts:44',
      'apps/api/src/gimnasio/gimnasio.service.ts:321',
      'apps/api/test/unit/reservas-seguridad.unit-spec.ts:23',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F29N, slug: 'revision-completa-panel-y-sitio', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Revisión completa de Gimnasio: lo que fallaba en el panel y en el sitio, arreglado',
    foco: 'Pedido de Ale del 29/11: revisar Gimnasio entero (panel, sitio y API) y arreglar las fallas visuales y funcionales. Adelanta lo previsto para la QA del 14 al 16/12, con los datos de prueba de dev.',
    que: `Tres revisiones del código (panel, sitio y seguridad) y un recorrido en el navegador de cada sección del panel y del sitio a 390, 768 y 1280, en claro y en oscuro, con una revisión automática de desbordes, botones partidos, textos cortados, contraste y nombres accesibles.

**En el panel** (con la API):
- **Ingresos inventaba ventas:** proyectaba una renovación por mes hacia atrás y usaba el precio de hoy. Ahora suma las ventas de verdad (el plan de cada alumno, con su precio y su día) y las clases sueltas con su precio, en el período elegido; una nota dice lo que todavía no se ve (los planes que vencieron y se reemplazaron).
- **Horarios no guardaba:** con el horario de fábrica (lunes a viernes de 9 a 18) un gimnasio real no podía crear una clase a las 7 ni un sábado. Ahora Configuración → Horarios guarda en la API.
- **Se colaba el negocio de ejemplo:** el rubro salía de la URL y el dueño, la dirección y el alias eran los de ejemplo. Ahora son los del negocio de la sesión.
- **Acciones que la API rechazaba:** "Darle el lugar" y la lista de espera ya no se ofrecen con la clase empezada ni en un día sin clases, y la demo pasa a la espera igual que la API.
- La barra de guardar quedaba prendida después de guardar; Reglas mostraba otro valor que el guardado; "Con su plan" se ofrecía y la API lo rechazaba (tope de la semana); la lista de espera apagada se respetaba solo a medias. Arreglado.
- **"Cómo paga" con un lugar del sitio:** la reserva queda en la ficha que tenga ese celular o ese email, sin verificar que sea la misma persona, y el modal proponía el plan de esa ficha sin decir nada. Ahora, si se elige "Con su plan", avisa que hay que mirar que sea esa persona.
- Accesibilidad (check-in y "Faltó" con el nombre, la grilla con el día, interruptores con nombre), textos y plurales, búsqueda por celular sin espacios, estados vacíos, planes apagados que se podían asignar, números que no se podían borrar, y la demo (renombrar una sala o quitar un plan rompía datos).
- El manual que lee Orbi suma los temas que faltaban (Ingresos, Equipo, Actividades y salas, Reglas, Mensajes, Pagos, Calendarios, Datos del negocio, Horarios y Mi clase).

**En el sitio:** lo de las entradas del 23, el 24 y el 25/11 (encabezado en el celular, volver del navegador, hora del servidor, lugares que quedaban tapados, errores en castellano, API en frío, el enlace personal que daba 404) y la seguridad (entrada transversal del 29/11).

**Verificado:** 1.856 tests de la web, el typecheck de la web y de la API, los unitarios de reservas y Gimnasio, 74 de punta a punta contra dev y el recorrido en el navegador.

**Queda abierto:** el azul de los botones principales del panel (el de Órbita) da 3,7:1 con el texto blanco, debajo de AA: es del kit y de Tienda, lo decide Ale (tarjeta "azul primario"). Los sitios de reservas no se indexan en Google (la API pide un producto publicado): hay que decidirlo antes del alta real (tarjeta del 29/11).

${comoQuedo('gimnasio', ['Ingresos con las ventas de verdad · 1280', 'panel-ingresos-reales-1280.webp'], ['Ingresos · 390', 'panel-ingresos-reales-390.webp'], ['Horarios guarda en la API · 1280', 'panel-horarios-en-la-api-1280.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/ingresosDelPeriodo.ts:27',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:63',
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:82',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:144',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:186',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:70',
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:567',
      'apps/web/src/modules/gimnasio/datos/negocio.ts:183',
      'apps/web/src/modules/gimnasio/datos/index.ts:705',
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:218',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F07D, slug: 'panel-de-gimnasio-con-su-ruta', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio entra a su panel: /panel/gimnasio',
    foco: 'Un negocio de Gimnasio que inicia sesión, en el navegador o en la app, cae en su panel y ya no en el de Tienda.',
    que: `Hasta ahora el panel de Gimnasio solo se veía desde la demo (\`/gimnasio-demo/panel?origen=api\`), y quien entraba con su cuenta caía en el panel de Tienda.

- **\`/panel/gimnasio\`** (\`pages/panel/gimnasio.tsx\`): la misma pantalla, con la API de reservas y la sesión del dueño, sin la barra de la demo. Va bajo \`/panel\` por lo mismo que Turnos y Alquileres: ahí el subdominio usa la sesión del dueño.
- **La regla de a dónde va cada uno** (\`lib/reservas/destinoPanel.ts\`) manda a los negocios de Gimnasio a esa ruta. Es la que usan \`/panel\` y la entrada de la app (\`lib/app/destino.ts\`), así que vale para los dos.
- Un negocio que no es de Gimnasio y abre esa ruta vuelve a \`/panel\`, que lo lleva a su panel de siempre.

**Cómo se probó:** con el negocio de prueba de la app en la base de desarrollo, entrar desde la app termina en \`/panel/gimnasio\`. Ese negocio no tiene un gimnasio armado, así que el panel muestra "No pudimos abrir el panel"; desde ahí se puede cerrar sesión. Con datos, la pantalla es la misma que ya se revisó el 29/11.

**Queda abierto:** el alta real sigue mostrando Gimnasio como "Próximamente" hasta que Ale lo decida; esto solo le da su ruta al panel.`,
    archivos: [
      'apps/web/src/pages/panel/gimnasio.tsx:1',
      'apps/web/src/lib/reservas/destinoPanel.ts:7',
      'apps/web/src/lib/app/destino.ts:69',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F21D, slug: 'main-al-dia-y-bloqueo-de-la-app', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: lo de main en la rama de Ale y el superadmin en el celular',
    foco: 'Pedido de Ale del 21/12. Se trajeron los 240 commits de main encima del trabajo sin subir (Gimnasio y Sitio web). De paso cambió algo de Turnos y de lo compartido, que es lo que Mateo y Alan tienen que saber.',
    que: `**Lo que se trajo.** Los 240 commits de \`main\` (Turnos real, canchas, captación, WhatsApp, espacios de una misma cuenta) quedaron debajo del trabajo de Ale que todavía no subió. Chocaban 27 archivos; se resolvieron a mano, sin descartar nada de ninguno de los dos lados.

**Lo que cambió en lo compartido**

- **Motor de reservas** (\`apps/api/src/reservas\`): el sitio público recibe la seña online y el Avanzado de Turnos, y además el tope de retenciones por IP y el filtro que no deja entrar \`datos.gimnasio\` desde afuera. En \`reservas.service.ts\` el ajuste del Avanzado parte de los datos ya filtrados. El recordatorio por email usa el mismo nombre saneado que los otros avisos.
- **El panel compartido** (\`LayoutPanel.tsx\`): el menú de la cuenta muestra los otros espacios (lo de Mateo) y abajo "Cerrar sesión", con la línea que los separa solo cuando hay algo arriba.
- **El sitio público** (\`pages/tienda/[slug]\`): cuando la config no llega al servidor, el navegador averigua de qué rubro es el negocio. Ahora también resuelve el rubro de Turnos, que su sitio necesita para dibujarse.

**El superadmin en el celular.** Las tablas se leen como tarjetas (el estándar \`ds-tabla\` del panel), los números van de a dos, los filtros y los botones tienen tamaño de dedo, y el menú y los cuadros se cierran con el botón atrás del celular.

**Verificado:** web 2.338 pruebas y tipos en cero; API tipos en cero y sus pruebas (las 8 suites de \`fetch\` siguen fallando solo en esta máquina, por Node 26). Las 19 secciones del superadmin a 390 px, sin desbordes.

${comoQuedo('gimnasio', ['Una tabla del superadmin como tarjetas · 390', 'superadmin-tarjetas-390.webp'])}`,
    archivos: [
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:630',
      'apps/web/src/lib/storefront/sitioDelNavegador.ts:1',
      'apps/web/src/modules/superadmin/ui.tsx:290',
      'apps/web/src/modules/superadmin/Shell.tsx:1',
      'apps/api/src/reservas/reservas.service.ts:264',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F22D, slug: 'navidad-y-anio-nuevo-sin-tocar-la-marca', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: Navidad y Año Nuevo sin tocar la marca, en todas las pantallas y con un detalle en el panel',
    foco: 'Pedido de Ale de la noche del 21 al 22/12, con lo que marcaron Mateo y su compañero: una Navidad que no cambie los colores de Órbita, que se sienta en todas las pantallas y no solo en la portada, y algo en el panel de los negocios que no moleste. Sin commit ni producción: Ale lo revisa primero.',
    que: `**Las temáticas de fábrica quedaron en tres:** Órbita original, Navidad y Año Nuevo. Las otras 16 (Reyes, San Valentín, Hot Sale, Día de la Madre…) se sacaron, con sus fechas del calendario y sus íconos. Están en la rama local \`respaldo/trabajo-local-21-12\` por si alguna vuelve.

**Las dos fiestas no cambian los colores de la marca.** No traen color propio: el título, el planeta y los botones siguen en el azul de Órbita. La fecha va en el ambiente:

- **el efecto de fondo**, en suave: nieve en Navidad, fuegos artificiales en Año Nuevo (salen en azul y blanco);
- **un adorno nuevo, «Esferas y estrellas»**: hilos finos de distinto largo, más cortos en el centro para no tapar el saludo, con esferas y estrellas en azul y plata. En el celular la tira se achica entera;
- **el saludo** («Feliz Navidad», «Feliz año nuevo») en la insignia del hero y en la barra de anuncio. Una insignia corta ahora va más grande: los 8,5 px que hacen falta para que la frase larga entre en un celular dejaban el saludo ilegible.

Se probaron y se descartaron, a pedido: tres Navidades de color (dorada, polar y de pino, con una guirnalda y una aurora), la Navidad roja de las bombitas y unas cajitas de regalo colgando.

**Dónde se ve cada cosa**

- **La portada** lleva todo.
- **/planes, /nosotros, /tiendas y las legales** llevan el anuncio y el efecto. El adorno ya no: cuelga hasta 134 px y en esas páginas pisaba el título (pasaba con cualquier adorno desde el 29/11). \`PaginaV2\` lo dibuja solo si recibe \`adorno\`, que pasa la portada.
- **La entrada, el alta y sus pasos, recuperar la contraseña, aceptar una invitación y /demo** llevan solo el efecto. Antes no sabían nada de la temática: al tocar «Crear tu espacio» la Navidad se cortaba. Lo monta \`_app.tsx\` con un import dinámico y solo en esas rutas, así que las tiendas y los paneles no cargan ese código. Como cada pantalla tiene su diseño, el efecto mira qué fondo hay pintado para dibujar el copo blanco o gris azulado.
- **El panel de los negocios** lleva solo una tirita de esferas y estrellas en el borde de arriba del encabezado, quieta, que no ocupa lugar ni recibe clics. Sin nieve ni anuncio: es donde la gente trabaja. Va en el panel de Tienda (\`layouts/components/Header.tsx\`) y en el compartido de Turnos, Alquileres y Gimnasio (\`LayoutPanel.tsx\`), y la prende el interruptor nuevo «Detalle en el panel de los negocios» de la temática.
- **Las tiendas de los negocios, sus dominios, el superadmin y la entrada de la app** no llevan nada. Adentro de la app del celular el efecto no se dibuja (ahí nada decorativo se anima sin parar) y la tirita no se mueve.
- **El dominio de un negocio, tampoco en las páginas de Órbita.** Tres de las pantallas con efecto (restablecer la contraseña, aceptar una invitación y activar una prueba) también se sirven bajo el subdominio y el dominio propio de un negocio. Ahí no va. Un dominio propio no se reconoce por el nombre, así que el efecto pregunta si el host es el de la plataforma (\`esHostDePlataforma\` en \`lib/tenant.ts\`) y no si es una tienda.

**La vista previa del editor aguanta la navegación.** Al tocar «Crear tu espacio» adentro de la previa y volver, se veía el sitio publicado y parecía que la temática se había ido (le pasó a Ale). El marco ahora lleva un nombre y la página sabe que sigue en la previa aunque cambie de dirección.

**Mateo y Alan:** de lo de ustedes se tocó una línea en el encabezado de \`LayoutPanel.tsx\` (el panel compartido) y nada más. No cambia ninguna pantalla de Turnos ni de Alquileres.

**De paso:** \`/demo\` muestra en local un aviso de Next («Hydration failed») que ya venía de \`main\`: \`pages/demo.tsx\` dibuja la entrada recién cuando el router está listo, y en el navegador eso pasa antes que en el servidor. No se tocó; es de quien hizo esa pantalla.

**Verificado:** web 2.347 pruebas y tipos en cero, y la build de producción compila. Servida así, pasan los chequeos de borde: dónde tiene que verse y dónde no (la tienda de un negocio y su dominio propio, el superadmin, la app), «menos movimiento», y que ningún botón quede tapado, en el panel de Tienda y en los de Turnos, Gimnasio y Alquileres. Con una cuenta del equipo de prueba en la base de desarrollo, el circuito entero del editor: la galería con las tres, cargar Navidad y Año Nuevo, la vista previa navegando al alta y volviendo, guardar como plantilla, publicar, el sitio público como visitante (portada, alta y vuelta), programar Año Nuevo del 26/12 al 1/1, volver a la original, el historial y Navidad programada desde hoy. Capturas de cada pantalla en computadora y celular, en claro y en oscuro, y del panel adentro de la app. La base de desarrollo quedó como estaba. No se probó en un teléfono real ni en producción.

${comoQuedo('gimnasio', ['La portada con Navidad · 1280', 'fiestas-portada-1280.webp'], ['La portada con Año Nuevo · 1280', 'fiestas-anio-nuevo-1280.webp'], ['El alta con la nieve · 390', 'fiestas-alta-390.webp'], ['El detalle del panel, ampliado, en claro y en oscuro · 1280', 'fiestas-panel-1280.webp'], ['El editor con Navidad cargada · 1280', 'fiestas-editor-1280.webp'])}`,
    archivos: [
      'apps/web/src/lib/sitio/tematicas.ts:1',
      'apps/web/src/lib/sitio/fechas.ts:1',
      'apps/web/src/lib/sitio/tipos.ts:100',
      'apps/web/src/lib/sitio/fondo.ts:1',
      'apps/web/src/lib/tenant.ts:70',
      'apps/web/src/lib/sitio/previa.ts:36',
      'apps/web/src/modules/landing/components/v2/tematica/AdornoTematica.tsx:1',
      'apps/web/src/modules/landing/components/v2/tematica/EfectoEnOtrasPantallas.tsx:1',
      'apps/web/src/modules/landing/components/v2/PaginaV2.tsx:26',
      'apps/web/src/modules/landing/components/sections/HeroCinematic.tsx:60',
      'apps/web/src/design-system/temporada/DetalleDeTemporada.tsx:1',
      'apps/web/src/layouts/components/Header.tsx:30',
      'apps/web/src/design-system/reservas/LayoutPanel.tsx:47',
      'apps/web/src/pages/_app.tsx:41',
      'apps/web/src/modules/superadmin/sitio/FormTematica.tsx:118',
      'apps/api/src/sitio/README.md:1',
    ],
  }),
  entrada({
    modulo: 'turnos', fecha: F22D, slug: 'los-precios-dentro-de-la-app-ya-no-aplican', tipo: 'decisión', quien: 'Ale',
    titulo: 'La cuenta de Turnos no esconde nada dentro de la app: la app ya no muestra el panel',
    foco: 'Estaba abierto qué veía en Configuración → Cuenta quien abría el panel de Turnos desde la app. Ya no hay nada que decidir: la app es solo del equipo de Órbita.',
    que: `La decisión abierta del 07/12 («La pantalla de la cuenta de Turnos muestra precios dentro de la app») se cierra sin cambios en Turnos. La app de celular dejó de mostrar el panel de los negocios, así que la pantalla de la cuenta se ve siempre en el navegador, con sus precios y su botón para pagar.`,
    decision: 'No se esconde nada en la pantalla de la cuenta de Turnos. Queda como está.',
    porque: 'El 22/12 Ale definió que la app es solo para el equipo de Órbita (el superadmin). Las tiendas de apps no permiten ofrecer un pago adentro de una app, pero el panel de un negocio ya no se abre ahí: va al navegador. Lo mismo vale para cualquier pantalla nueva de Turnos, Alquileres o Gimnasio.',
    archivos: [
      'apps/web/src/modules/turnos/admin/configuracion/Cuenta.tsx:1',
      'apps/mobile/src/navegacion/clasificar.ts:144',
    ],
  }),
  // ─── Gimnasio · el plan puesto al día con lo que ya está hecho (24/12) ───────
  entrada({
    modulo: 'gimnasio', fecha: F04D, slug: 'pasada-en-oscuro-y-a-390-px-de-gimnasio', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Pasada en oscuro y a 390 px de Gimnasio',
    foco: 'Clases, Alumnos, Planes y el check-in se usan en oscuro y a 390 px sin scroll horizontal y sin colores fijos. Se hizo el 29/11 contra la API y se repitió el 24/12.',
    que: `| Sección de la tarea | En oscuro | A 390 px |
|---|---|---|
| Clases (día y grilla semanal) | Bien | Sin scroll horizontal; la tira de días se desliza dentro de su lugar |
| Alumnos y su ficha | Bien | Sin scroll horizontal; los filtros se deslizan dentro de su lugar |
| Planes y precios | Bien | Sin scroll horizontal |
| Check-in | Bien | Está dentro de la clase del día y entra entero |

**Colores fijos.** Ninguno en esas secciones: salen todos del tema. Los que están escritos a mano en el módulo son a propósito: la vista previa de WhatsApp (con su versión oscura), la paleta del sitio, los colores que se eligen para cada coach y actividad, y la barra de la demo.

**Cómo se hizo.** El 29/11, con el negocio de prueba contra la API de desarrollo. El 24/12 se volvió a medir con los datos de la demo, sumando lo que se abre encima: la clase del día, la ficha del alumno y los formularios.

Las otras secciones y sus fallas están en las entradas de QA del 14, 15 y 16/12.`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Clases.tsx:216',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:94',
      'apps/web/src/modules/gimnasio/admin/configuracion/Planes.tsx:28',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:40',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F09D, slug: 'el-recordatorio-automatico-ya-esta-en-el-motor-compartido', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el recordatorio automático ya está en el motor compartido',
    foco: 'El recordatorio sale solo, una vez por reserva, por email o por WhatsApp. Lo hizo Mateo el 03/12 en el motor que usan los tres módulos; el panel de Gimnasio todavía no lo ofrece.',
    que: `Esta entrada no es trabajo nuevo: deja anotado que la tarea ya está resuelta, por quién y dónde.

| Qué pedía la tarea | Cómo quedó |
|---|---|
| Que salga una sola vez por reserva | Cada reserva se marca como avisada antes de mandar, así dos corridas a la vez no mandan dos |
| El día anterior | Las horas antes que elija cada negocio |
| Colgado del cron de las 22 h | Va con el disparo de cada 5 minutos, porque cada negocio elige cuántas horas antes |

**Quién lo hizo.** Mateo, el 03/12, para Turnos. El detalle está en la Auditoría de Turnos: «Recordatorio automático por email, a elección del negocio» y «Recordatorio automático por WhatsApp, con email de respaldo».

**Lo que falta.** En el panel de Gimnasio, «Recordatorios y mensajes» arma los textos pero no prende este recordatorio, y no se probó con un negocio de Gimnasio. Según las entradas de Mateo, también falta ver llegar un email y un WhatsApp de verdad.`,
    archivos: [
      'apps/api/src/reservas/reservas-recordatorios.service.ts:19',
      'apps/api/src/internal-cron/internal-cron.controller.ts:120',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:1',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F10D, slug: 'el-cobro-online-de-la-sena-ya-esta-en-el-motor-compartido', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: el cobro online de la seña ya está en el motor compartido',
    foco: 'El negocio cobra la seña con su propia cuenta de Mercado Pago y el pago se anota solo en la reserva. Lo hicieron Mateo (11/12) y Alan (23/12). Gimnasio no lo ofrece y falta el primer cobro real.',
    que: `Esta entrada no es trabajo nuevo: deja anotado que la tarea ya está resuelta, por quién y dónde.

| Qué pedía la tarea | Cómo quedó |
|---|---|
| Pagar la seña con Mercado Pago | El cliente paga desde el sitio a la cuenta del negocio. El pago se anota una sola vez, aunque el aviso llegue repetido |
| Que el pago confirme la reserva | En Alquileres, pagar la seña entera la confirma. En Turnos no, a propósito: si el negocio confirma cada turno a mano, sigue decidiendo él. Para un gimnasio valdría lo mismo que en Turnos |

**Quién lo hizo.** Mateo, el 11/12 (Auditoría de Turnos: «La seña puede ser un monto fijo y se puede pagar online con Mercado Pago»), y Alan, el 23/12, en Alquileres.

**Lo que falta.** El primer cobro con plata de verdad: la entrada de Mateo dice que se probó con Mercado Pago simulado. El panel de Gimnasio no ofrece cobrar una seña, porque el lugar se paga con el plan o en el mostrador. Si hace falta o no, lo decide Ale.

**Queda una decisión:** si la seña se devuelve sola al cancelar a tiempo. Está en la tarjeta «Transversal: lo que el backend compartido de reservas deja para decidir».`,
    archivos: [
      'apps/api/src/reservas/reservas-sena.service.ts:110',
      'apps/web/src/modules/gimnasio/admin/configuracion/Pagos.tsx:1',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F11D, slug: 'gimnasio-conectado-al-backend-antes-demo-y-despues-api', tipo: 'diseño', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'Gimnasio conectado al backend: antes (demo) y después (API)',
    foco: 'El panel y el sitio de Gimnasio dejaron los datos de ejemplo de la demo y pasaron a leer y guardar en la API de reservas. Las capturas muestran la misma pantalla antes y después.',
    que: `| Parte | Antes (demo) | Después (API) |
|---|---|---|
| Panel: clases del día | El gimnasio de ejemplo, «Box Norte», guardado en el navegador | El negocio de prueba, con sus clases, cupos y lugares tomados de la API |
| Panel: alumnos, planes y pases | En el navegador | En tablas propias de Gimnasio en la API |
| Sitio: grilla y reserva | Clases de ejemplo | Las mismas clases y cupos que el panel, con el lugar retenido mientras se completa la reserva y lista de espera |

Las capturas de antes y después de más abajo son del panel. Estas son del sitio:

![Sitio, antes · 1280](/auditoria/modulos/gimnasio/sitio-1280.webp)
![Sitio, después · 1280](/auditoria/modulos/gimnasio/sitio-portada-1280.webp)

![Reserva, antes · 390](/auditoria/modulos/gimnasio/reserva-390.webp)
![Reserva, después · 390](/auditoria/modulos/gimnasio/sitio-reserva-clase-390.webp)

El detalle de cada paso está en las entradas del 05 al 25/11, y «Mis clases» con sesión, en la del 26/11.`,
    antes: { 1280: 'clases-despues-1280.webp', 390: 'clases-despues-390.webp' },
    despues: { 1280: 'api-clases-dia-1280.webp', 390: 'api-clases-dia-390.webp' },
    archivos: [
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:82',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:144',
      'apps/web/src/modules/gimnasio/storefront/Sitio.tsx:1',
      'apps/api/src/gimnasio/gimnasio-panel.controller.ts:45',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F14D, slug: 'qa-de-gimnasio-a-390-px', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'QA de Gimnasio a 390 px',
    foco: 'Panel y sitio revisados a 390 px, en claro y en oscuro, con el negocio de prueba contra la API. Sin scroll horizontal. De cinco fallas, cuatro están arregladas y una es de la barra que comparten los tres paneles.',
    que: `| Falla a 390 px | Dónde | Estado |
|---|---|---|
| «Reservar clase» se partía en dos renglones y el nombre del negocio se cortaba | Sitio, encabezado | Arreglada el 29/11 |
| Los interruptores no decían su nombre a un lector de pantalla | Panel: Planes, Mensajes y Pagos | Arreglada el 29/11 |
| El título de la barra de arriba se corta con puntos suspensivos | Panel: «Recordatorios y mensajes» y «Datos del negocio» | Queda así: es la barra de los tres paneles, y el título entero está en la página, justo debajo |
| El aviso de planes por vencer tenía el ícono pegado al texto y el botón «Ver» suelto | Panel: Alumnos | Arreglada el 24/12 |
| Los estados de cada clase («En curso», «en espera») caían debajo de la hora | Panel: Clases | Arreglada el 24/12 |

**Qué se recorrió.** Del sitio, la portada y la reserva. Del panel, las 13 pantallas y lo que se abre encima: la clase del día, la ficha del alumno y los formularios.

**Cuándo.** El 29/11, adelantada, con el negocio de prueba contra la API de desarrollo. El 24/12 se repitió el panel con los datos de la demo, y ahí aparecieron las dos últimas fallas. El detalle de los arreglos está en «Correcciones finales de Gimnasio».`,
    archivos: [
      'apps/web/src/modules/gimnasio/storefront/Sitio.tsx:1',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:144',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:1',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F15D, slug: 'qa-de-gimnasio-a-768-px', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'QA de Gimnasio a 768 px',
    foco: 'Panel y sitio revisados a 768 px, en claro y en oscuro. Sin scroll horizontal, botones partidos ni textos cortados. La única falla, el aviso de planes por vencer de Alumnos, está arreglada.',
    que: `| Falla a 768 px | Dónde | Estado |
|---|---|---|
| El aviso de planes por vencer tenía el ícono pegado al texto y el botón «Ver» solo en el renglón de abajo | Panel: Alumnos | Arreglada el 24/12 |

**Por qué pasaba.** La nota compartida mete todo en un solo bloque de texto, así que el ícono, el texto y el botón dejaban de ir en fila. La nota de Pagos con «Ver mensaje» estaba armada igual. Se arreglaron las dos dentro de Gimnasio, sin tocar lo compartido.

**Qué se recorrió.** Del sitio, la portada y la reserva (29/11, contra la API de desarrollo). Del panel, las 13 pantallas, la grilla semanal y siete ventanas (24/12, con los datos de la demo).

**Corrección.** La entrada del 29/11 dice que el panel se había recorrido también a 768. No fue así: ese día se hizo a 390 y a 1280. A 768 se hizo recién el 24/12.`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:144',
      'apps/web/src/modules/gimnasio/admin/configuracion/Pagos.tsx:90',
      'apps/web/src/design-system/reservas/piezas.tsx:393',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F16D, slug: 'qa-de-gimnasio-a-1280-px-y-en-oscuro', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'QA de Gimnasio a 1280 px y en oscuro',
    foco: 'Panel y sitio revisados a 1280 px y en oscuro, con el negocio de prueba contra la API. Sin scroll horizontal ni textos cortados. Quedan dos contrastes, de piezas que comparten los tres paneles y con su tarjeta de decisión.',
    que: `| Falla a 1280 px o en oscuro | Dónde | Estado |
|---|---|---|
| Se cortaba el texto que acompaña a «Tu sitio», al pie del menú | Panel | Arreglada el 29/11 |
| La tira de días no tenía flechas para moverla con el mouse | Sitio, reserva | Arreglada el 29/11 |
| Los botones azules dan 3,7:1 con el texto blanco, en claro (lo recomendado es 4,5) | Panel | En decisión: es el azul de Órbita («azul primario») |
| El número del menú (Clases y Alumnos) da 4,3:1 en claro | Panel | En decisión: es de los tres paneles («pedidos del kit que quedaron sin tomar») |
| La firma de la vista previa de WhatsApp daba 4,2:1 en oscuro | Panel: Recordatorios y mensajes | Arreglada el 25/12: da 5,4:1 |
| El aviso de planes por vencer tenía el ícono pegado al texto | Panel: Alumnos | Arreglada el 24/12 |

**Una falsa alarma.** La revisión automática del 29/11 marcaba bajo contraste en los números de las barras de Ingresos, en oscuro. Mirado de cerca, el número va arriba de la barra, sobre la tarjeta, y se lee bien.

**Qué se recorrió.** Del sitio, la portada y la reserva. Del panel, las 13 pantallas, la grilla semanal y siete ventanas.

**Cuándo.** El 29/11, adelantada, con el negocio de prueba contra la API de desarrollo. El 24/12 se repitió el panel con los datos de la demo.`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/Panel.tsx:92',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:56',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:144',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F17D, slug: 'qa-del-superadmin-modulos-y-auditoria-a-390-768-y-1280', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale', transversal: true,
    titulo: 'Transversal: QA del superadmin (Módulos y Auditoría) a 390, 768 y 1280',
    foco: 'Módulos, la vista de Gimnasio (Plan, Auditoría y Resumen) y la Auditoría general, medidas en producción a los tres anchos: sin scroll horizontal y, a 390, tarjetas en una columna y listas en vez de tablas.',
    que: `| Pantalla | 390 | 768 | 1280 |
|---|---|---|---|
| Módulos | Bien | Bien | Bien |
| Gimnasio · Plan | Bien | Bien | Bien |
| Gimnasio · Auditoría | Bien | Bien | Bien |
| Gimnasio · Resumen | Bien | Bien | Bien |
| Auditoría general | Bien | Bien | Bien |

**Qué se miró.** Que la página no sea más ancha que la pantalla, que no quede nada afuera y que no haya partes que se deslicen de costado. Las de 390 se miraron además a ojo.

**Cuándo.** El 24/12, en orbita.site. Las vistas de Turnos y de Alquileres son la misma pantalla con otros datos; no se midieron aparte.`,
    archivos: [
      'apps/web/src/modules/superadmin/Modulos.tsx:457',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F21D, slug: 'el-manual-de-gimnasio-en-orbi', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'El manual de Gimnasio en Orbi',
    foco: 'El manual que lee Orbi tiene cada pantalla del panel y del sitio de Gimnasio con los nombres exactos de los botones: once capítulos y 27 temas. Es solo texto: nada de Gimnasio llama a Orbi.',
    que: `**Qué cubre.** Las doce secciones del menú del panel y Horarios, la reserva desde el sitio con la lista de espera, «Mi clase», la página a la que lleva el email, y «Mis clases», la cuenta de quien entrena.

**Cómo se sabe que está bien.** Un test falla si el manual nombra un botón que no existe en el panel, y otro si el archivo que lee Orbi quedó viejo. Los dos pasan (25/12).

**Cuándo.** Se fue escribiendo con cada parte del módulo, y los temas que faltaban se sumaron en la revisión del 29/11.

**Sin gasto de IA.** No se agregó ninguna herramienta ni ninguna llamada al modelo.`,
    archivos: [
      'apps/web/src/modules/gimnasio/manual.ts:21',
      'apps/web/src/modules/gimnasio/__tests__/manual.test.ts:1',
      'apps/api/src/orbi/manual/manual.generated.ts:1',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F24D, slug: 'el-plan-de-gimnasio-al-cierre-del-ciclo', tipo: 'tarea', confirmada: '2026-12-24', quien: 'Ale',
    titulo: 'El plan de Gimnasio al cierre del ciclo',
    foco: 'Revisión tarea por tarea del plan de Gimnasio, al 25/12: 32 de las 39 están hechas y tienen su entrada. Las 7 que quedan dependen de una persona, no de escribir código.',
    que: `Se marcó solo lo que cumple el criterio que dice cada tarea.

**Las que siguen sin hacer**

| Día | Tarea | Qué falta | De quién depende |
|---|---|---|---|
| 06/11 | Avisar a Mateo y Alan el arranque del ciclo | Saber si los dos confirmaron que lo vieron | Ale |
| 02/12 | El alta única crea Turnos y Alquileres | Turnos ya se crea; el alta de Alquileres no está hecha | Alan |
| 03/12 | Cuándo sale cada módulo de «Próximamente» | Contestar la tarjeta: ya tiene la propuesta | Ale |
| 18/12 | Correcciones de la QA y prueba cruzada | Las correcciones están. Falta que cada uno reserve en el sitio de los otros dos | Los tres |
| 22/12 | Cierre del ciclo de los tres módulos | Las entradas de cierre de Turnos y de Alquileres | Mateo y Alan |
| 22/12 | Tutoriales de Gimnasio | La lista está armada. Falta cargarla y grabarlos | Ale |
| 23/12 | Retro y plan del ciclo siguiente | Contestar la tarjeta: ya tiene lo que quedó y una propuesta | Ale |

**Sin choques con Turnos ni con Alquileres**

- Gimnasio no usa código de los otros dos, ni los otros dos usan código de Gimnasio.
- El motor de reservas que comparten pasó sus pruebas contra la base de desarrollo: Gimnasio 42 de 42, el alta 9 de 9, reservas 24 de 24 y permisos de Turnos 7 de 7.
- Lo compartido que se tocó solo suma casos de Gimnasio: el proceso de cada 5 minutos, el alta, las suscripciones, los datos públicos del sitio y la entrada de sus páginas. Hay que contárselo a Mateo y a Alan antes de subirlo.

**En producción y en la rama.** En producción está lo publicado el 22/12: el panel, el sitio con la reserva y «Mi clase». Lo del 24 y el 25/12 (Mis clases, el check-in, el alta, Ingresos y las correcciones) está en la rama, sin subir. Ningún negocio puede darse de alta como gimnasio todavía.`,
    archivos: [
      'apps/web/src/modules/superadmin/modulos/plan.ts:258',
      'apps/web/src/modules/superadmin/modulos/decisiones.ts:1',
      'apps/api/src/onboarding/modulos-alta.ts:21',
      'apps/api/test/gimnasio.e2e-spec.ts:44',
      'apps/api/test/onboarding-gimnasio.e2e-spec.ts:61',
    ],
  }),
  // ─── Gimnasio · lo que faltaba del plan, hecho en la rama el 24 y 25/12 ─────
  entrada({
    modulo: 'gimnasio', fecha: F26, slug: 'mis-clases-quien-tiene-cuenta-ve-juntas-sus-clases-futuras-y', tipo: 'tarea', confirmada: '2026-12-25', quien: 'Ale',
    titulo: 'Mis clases: quien tiene cuenta ve juntas sus clases futuras y pasadas',
    foco: 'El sitio de un gimnasio tiene /mis-clases, con la misma cuenta de cliente de Tienda: las próximas y las anteriores, cada una con su estado. Reservar y cancelar sigue sin pedir cuenta.',
    que: `| Qué pedía la tarea | Cómo quedó |
|---|---|
| Un alumno logueado ve sus clases futuras y pasadas | En \`<slug>.orbita.site/mis-clases\` están las próximas y, abajo, las anteriores, cada una como reservada, por confirmar, fuiste, ausente o cancelada. Al tocar una se abre su enlace, que es donde se cancela |

**Cómo llega una clase a la cuenta**

- **Al reservar con la sesión abierta,** sola. Va aparte de la reserva: si eso falla, la reserva ya está hecha.
- **Desde el enlace del email,** con «Guardar en Mis clases». Sin sesión, lleva a ingresar y la guarda al volver. El enlace personal no viaja en esa dirección.
- **Las que anota el negocio desde el panel,** cuando la persona abre el enlace que le llega y las guarda.

**Lo que se decidió**

- **No se busca por celular ni por email:** la ficha podría ser de otra persona. La primera cuenta que guarda una clase se la queda.
- **No muestra el plan** ni cuántas clases le quedan, por lo mismo. Eso lo ve el negocio en Alumnos.
- **La lista de espera no aparece** hasta que la persona tiene su lugar. Mientras tanto, su enlace le dice en qué puesto está.

**La API no cambió.** El motor ya tenía las rutas, que hizo Mateo para Mis turnos.

**Lo compartido que se tocó, para avisarles a Mateo y a Alan:** \`forceSSR.ts\` suma la entrada de las páginas que son solo de Gimnasio. Lo de Turnos, Alquileres y Tienda no cambia.

**Cómo se probó.** Cuatro pruebas contra la base de desarrollo y los tests de la web. La página se miró a 390, 768 y 1280, en claro y en oscuro, con datos de ejemplo. Falta recorrerla en un navegador contra la API.

${comoQuedo('gimnasio', ['Mis clases · 1280', 'mis-clases-con-cuenta-1280.webp'], ['Mis clases · 390', 'mis-clases-con-cuenta-390.webp'], ['Guardar una clase desde su enlace · 390', 'mis-clases-guardar-390.webp'])}`,
    archivos: [
      'apps/web/src/pages/tienda/[slug]/mis-clases.tsx:12',
      'apps/web/src/modules/gimnasio/storefront/MisClasesReal.tsx:35',
      'apps/web/src/modules/gimnasio/storefront/EnMisClases.tsx:24',
      'apps/web/src/modules/gimnasio/storefront/cuenta.ts:20',
      'apps/web/src/lib/storefront/forceSSR.ts:444',
      'apps/api/test/gimnasio.e2e-spec.ts:581',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F27N, slug: 'control-del-ciclo-como-esta-cada-modulo', tipo: 'tarea', confirmada: '2026-12-25', quien: 'Ale', transversal: true,
    titulo: 'Transversal: control del ciclo, cómo está cada módulo',
    foco: 'El control era del 27/11 y no se había hecho. Se hizo el 25/12, con el estado de ese día: qué anda de verdad en cada módulo, qué le falta y dónde quedó anotado cada atraso.',
    que: `| Módulo | Tareas con su entrada | Qué anda de verdad | Qué falta |
|---|---|---|---|
| Turnos · Mateo | 33 de 39 | Alta, panel, sitio, Mis turnos, cuentas del equipo, seña online, recordatorios por email y WhatsApp, y su manual | El antes y después, la prueba cruzada, las correcciones finales, la propuesta de salida, el cierre y los tutoriales |
| Alquileres · Alan | 8 de 38 | Alojamiento por noche y canchas, en producción: el negocio se crea desde Superadmin, con su panel, su sitio, Airbnb y la seña online | Los salones, el alta, el manual, la QA y el cierre. Y vincular en el plan lo que ya está hecho |
| Gimnasio · Ale | 32 de 39 | Alta, panel, sitio, Mis clases y check-in. Lo último está en la rama, sin publicar | Lo que depende de una persona: está en «El plan de Gimnasio al cierre del ciclo» |

**Lo que el plan no muestra.** Alquileres parece el más atrasado y no lo es tanto: hay trabajo de alojamiento y de canchas ya publicado, con su entrada, que no está vinculado a su tarea.

**Los atrasos.** No se reasignó ninguna tarea, porque eso lo decide Ale con cada responsable. Quedaron en la tarjeta «Transversal: qué se hace con lo que quedó del ciclo y cómo sigue el próximo», con una propuesta.

**De dónde sale.** Del plan y las entradas que están en el código al 25/12. Lo que cada uno marcó en su navegador no se ve desde acá.`,
    archivos: [
      'apps/web/src/modules/superadmin/modulos/plan.ts:43',
      'apps/web/src/modules/superadmin/modulos/entradas.ts:207',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F30N, slug: 'check-in-buscando-a-la-persona-con-aviso-si-el-plan-esta-ven', tipo: 'tarea', confirmada: '2026-12-25', quien: 'Ale',
    titulo: 'Check-in buscando a la persona, con aviso si el plan está vencido',
    foco: 'Arriba de las clases de hoy hay un buscador: se escribe el nombre o el celular y se le da el presente sin abrir la clase. Si el plan venció, lo dice y se renueva ahí mismo.',
    que: `| Qué pedía la tarea | Cómo quedó |
|---|---|
| Buscar un alumno registra su ingreso | La persona aparece con lo que reservó para hoy y su botón de check-in, uno por clase si tiene más de una |
| Con plan vencido, avisa y ofrece renovar | Dice qué plan venció y qué día, con «Renovar» al lado. Antes de renovar pide confirmación |

**También resuelve a quien llega sin reserva.** «Anotar» le busca lugar en las clases que quedan de hoy y dice cómo paga. Si la clase ya abrió el check-in, entra con el presente dado.

**Desde cuándo.** Media hora antes de la clase. Hasta que la clase empieza, su lugar sigue ocupado y el panel ya lo muestra presente. Cuando empieza, la reserva pasa sola a realizada.

**Lo que no hace, a propósito**

- Un presente dado por error no se deshace.
- La media hora es fija: no se cambia desde Reglas de reserva.

**Lo compartido que se tocó, para avisarles a Mateo y a Alan:** el proceso que corre cada 5 minutos suma un paso (\`completarLlegadas\`). Mira solo reservas de Gimnasio.

**Cómo se probó.** Contra la base de desarrollo y con los tests de la API y de la web. Los recorridos se hicieron en el navegador con los datos de la demo: presente, sin reserva, plan vencido y clase de más tarde.

${comoQuedo('gimnasio', ['El buscador, arriba de las clases de hoy · 1280', 'check-in-hoy-1280.webp'], ['El buscador · 390', 'check-in-hoy-390.webp'], ['Con el plan vencido · 390', 'check-in-plan-vencido-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/CheckIn.tsx:71',
      'apps/web/src/modules/gimnasio/admin/quienLlega.ts:25',
      'apps/web/src/modules/gimnasio/admin/anotar.ts:8',
      'apps/api/src/gimnasio/dominio/ingreso.ts:19',
      'apps/api/src/gimnasio/gimnasio.service.ts:443',
      'apps/api/src/reservas/reservas-mantenimiento.service.ts:115',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F01D, slug: 'el-alta-real-de-gimnasio-crea-el-negocio-con-su-config-y-sus', tipo: 'tarea', confirmada: '2026-12-25', quien: 'Ale',
    titulo: 'El alta real de Gimnasio crea el negocio con su config y sus clases',
    foco: 'El alta de orbita.site arma un gimnasio de verdad: horario, actividades, clases de la semana, planes, foto y dirección, con los días gratis. Está en la rama y sigue en «Próximamente».',
    que: `| Lo que se carga en el alta | Lo que queda creado |
|---|---|
| Qué días abre y a qué hora | El horario del negocio y las reglas de un gimnasio: se reserva hasta 14 días adelante y se cancela hasta 2 horas antes |
| Cada actividad, con sus días y horas | Una clase por día y hora, en la grilla y en el sitio. Una actividad sin horarios queda en la lista para armarle la grilla después |
| Los planes y sus precios | Los planes del panel, en el mismo orden |
| Nombre, descripción, teléfono, dirección y foto | La portada del sitio. Si todavía no hay clases, en lugar de reservar ofrece escribir por WhatsApp |

**El mismo camino que Tienda y Turnos.** Lo cargado se revisa antes de crear nada. Al confirmar los días gratis nacen la cuenta, el negocio y el gimnasio, y confirmar dos veces no crea dos.

**Cómo se probó.** Nueve pruebas de punta a punta contra la base de desarrollo: de pedir los días gratis a la primera reserva desde el sitio, que el dueño ve en su panel. No quedó nada de la prueba en la base. El alta y el sitio se miraron a 390, 768 y 1280.

**Lo compartido que se tocó, para avisarles a Mateo y a Alan:** el alta, las suscripciones y los datos públicos del sitio suman el caso de Gimnasio. Tienda y Turnos siguen igual. Además, el email de bienvenida de los módulos lleva al panel de Tienda: a un gimnasio ahora lo redirige al suyo, y a Turnos y Alquileres les falta.

**Lo que queda antes de abrirla**

- Publicar la API.
- Decidir cuánto paga un gimnasio después de los días gratis: hoy le tocaría el precio de Tienda. Tiene su tarjeta.
- Que el panel deje cambiar el nombre, el teléfono, la descripción, la dirección y la foto. Por ahora quedan como se cargaron en el alta.

${comoQuedo('gimnasio', ['El paso de actividades, con sus días y horas · 1280', 'alta-real-actividades-1280.webp'], ['El paso de actividades · 390', 'alta-real-actividades-390.webp'], ['El sitio recién creado · 1280', 'alta-real-sitio-1280.webp'], ['El sitio recién creado · 390', 'alta-real-sitio-390.webp'], ['Sin clases todavía · 390', 'alta-real-sin-clases-390.webp'])}`,
    archivos: [
      'apps/api/src/onboarding/alta-gimnasio.ts:78',
      'apps/api/src/onboarding/onboarding.service.ts:556',
      'apps/api/src/onboarding/modulos-alta.ts:21',
      'apps/api/src/subscriptions/subscriptions.service.ts:1235',
      'apps/api/test/onboarding-gimnasio.e2e-spec.ts:61',
      'apps/web/src/modules/gimnasio/onboarding/cuando.tsx:25',
      'apps/web/src/modules/gimnasio/onboarding/pasos.tsx:17',
      'apps/web/src/modules/gimnasio/storefront/HomeReal.tsx:35',
      'apps/web/src/modules/ventas/panel/AdminSeccionShell.tsx:153',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F07D, slug: 'ingresos-por-plan-y-por-mes-con-todas-las-ventas', tipo: 'tarea', confirmada: '2026-12-25', quien: 'Ale',
    titulo: 'Ingresos por plan y por mes, con todas las ventas',
    foco: 'Ingresos suma todo lo vendido en el período, también los planes que ya vencieron o se cambiaron por otro, y lo compara con los mismos días del mes anterior.',
    que: `| Qué pedía la tarea | Cómo quedó |
|---|---|
| Ingresos del mes coincide con la suma de pagos y renovaciones | Cada plan vendido o renovado suma una vez, el día en que arranca y con el precio que tenía. Las clases sueltas suman el día de la clase |
| Comparación honesta contra el mes anterior | Se comparan los mismos días: del 1 al 14 contra del 1 al 14. Si no hay historia para comparar, lo dice en lugar de mostrar un porcentaje |

**Qué estaba mal.** La API devolvía solo los planes que cada persona tiene hoy. Si un plan vencía y se reemplazaba por otro, dejaba de sumar y el total quedaba corto. Ahora hay un historial de ventas, y cada plan sabe a cuál continúa o reemplaza.

**Qué cuenta y qué no**

- Un plan quitado porque se asignó por error no cuenta.
- Es lo vendido, no la caja: los cobros se anotan aparte.

**Sin cambios en la base:** no hay migración. Las membresías que se cambiaron por otra antes de esto no guardaron a cuál reemplazaban y no aparecen; hoy solo hay datos de prueba.

**Cómo se probó.** Contra la base de desarrollo, con renovaciones, cambios de plan y planes quitados, y con los tests de la API y de la web.

${comoQuedo('gimnasio', ['Ingresos del mes · 1280', 'ingresos-por-ventas-1280.webp'], ['Ingresos del mes · 390', 'ingresos-por-ventas-390.webp'])}`,
    archivos: [
      'apps/api/src/gimnasio/dominio/planes.ts:114',
      'apps/api/src/gimnasio/gimnasio.service.ts:280',
      'apps/api/test/gimnasio.e2e-spec.ts:214',
      'apps/web/src/modules/gimnasio/admin/ingresosDelPeriodo.ts:30',
      'apps/web/src/modules/gimnasio/admin/Ingresos.tsx:66',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F21D, slug: 'correcciones-finales-de-gimnasio', tipo: 'tarea', confirmada: '2026-12-25', quien: 'Ale',
    titulo: 'Correcciones finales de Gimnasio',
    foco: 'Las fallas que habían quedado abiertas en las pasadas a 390, 768 y 1280 están arregladas. Las que son de una pieza compartida por los tres paneles tienen su tarjeta de decisión.',
    que: `| Falla | Dónde | Estado |
|---|---|---|
| El aviso con el ícono pegado al texto y el botón suelto | Panel: Alumnos y Pagos | Arreglada |
| En el celular, los estados de cada clase («En curso», «en espera») caían debajo de la hora | Panel: Clases | Arreglada |
| La firma de la vista previa de WhatsApp, en oscuro, se leía poco | Panel: Recordatorios y mensajes | Arreglada: pasó de 4,2:1 a 5,4:1 |
| Reglas de reserva no guardaba con un negocio real | Panel | Arreglada: guarda hasta cuándo se reserva y hasta cuándo se cancela |
| Los botones azules con texto blanco dan 3,7:1 | Todo Órbita | En decisión: «azul primario» |
| El número del menú da 4,3:1 en claro | Los tres paneles | En decisión: «pedidos del kit que quedaron sin tomar» |
| El título de la barra de arriba se corta en «Recordatorios y mensajes» y «Datos del negocio», a 390 | Los tres paneles | Queda así: el título entero está en la página, justo debajo |

**Lo que todavía no guarda.** Equipo, Actividades y salas, Recordatorios y mensajes, Pagos, Calendarios y Datos del negocio avisan arriba que no guardan. No es una falla suelta sino trabajo del próximo ciclo, y está en su propuesta.

**Para avisarle a Alan:** Alquileres tiene catorce avisos armados igual que los que se corrigieron acá.

**Cómo se probó.** Las 13 secciones del panel a 390, 768 y 1280, en claro y en oscuro, con los datos de la demo: sin scroll horizontal, sin botones partidos y sin errores.

${comoQuedo('gimnasio', ['El aviso de Alumnos · 1280', 'correcciones-aviso-de-alumnos-1280.webp'], ['El aviso de Alumnos · 390', 'correcciones-aviso-de-alumnos-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/admin/piezas.tsx:82',
      'apps/web/src/modules/gimnasio/admin/Socios.tsx:144',
      'apps/web/src/modules/gimnasio/admin/configuracion/Pagos.tsx:90',
      'apps/web/src/modules/gimnasio/admin/configuracion/Reglas.tsx:58',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:56',
      'apps/web/src/modules/gimnasio/datos/origen/mapear.ts:183',
    ],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F22D, slug: 'la-lista-de-tutoriales-de-gimnasio-armada-para-cargar', tipo: 'tarea', confirmada: '2026-12-25', quien: 'Ale',
    titulo: 'La lista de tutoriales de Gimnasio, armada para cargar',
    foco: 'Trece tutoriales en cuatro grupos, cada uno con la pantalla donde se ofrece. La lista está armada; falta cargarla en Marketing → Videos → Tutoriales y grabarlos.',
    que: `| Grupo | Tutorial | Pantalla |
|---|---|---|
| Arrancar | Conocé tu panel de Gimnasio | \`gimnasio/clases\` |
| Arrancar | Armá la grilla de clases de la semana | \`gimnasio/clases\` |
| Arrancar | Cargá los planes y precios de tu gimnasio | \`gimnasio/planes\` |
| Arrancar | Poné las reglas para reservar y cancelar clases | \`gimnasio/reglas\` |
| El día a día | Hacé el check-in de quien llega | \`gimnasio/clases\` |
| El día a día | Anotá a alguien en una clase y decí cómo paga | \`gimnasio/clases\` |
| El día a día | Usá la lista de espera de una clase llena | \`gimnasio/clases\` |
| El día a día | Cargá un feriado o unas vacaciones en tu gimnasio | \`gimnasio/bloqueos\` |
| Alumnos y ventas | Sumá un alumno y asignale su plan | \`gimnasio/socios\` |
| Alumnos y ventas | Renová un plan que está por vencer | \`gimnasio/socios\` |
| Alumnos y ventas | Mirá cuánto vendió tu gimnasio en el mes | \`gimnasio/ingresos\` |
| Para tus alumnos | Cómo reserva una clase tu alumno | \`gimnasio/clases\` |
| Para tus alumnos | Mis clases: la cuenta de quien entrena | \`gimnasio/clases\` |

Los dos últimos son opcionales: sirven para mandárselos a un alumno.

**Por qué no están cargados.** La lista se carga con el conector de Órbita, que escribe en producción, y cada video se graba y se sube a YouTube a mano.

**Cuándo conviene grabarlos.** Cuando esté decidido el diseño nuevo del panel: si las pantallas cambian, hay que grabarlos de nuevo.`,
    archivos: [
      'apps/web/src/modules/superadmin/ListaDeTutoriales.tsx:1',
      'apps/api/src/marketing/videos/tutoriales.service.ts:144',
      'apps/web/src/modules/gimnasio/manual.ts:17',
    ],
  }),
  // ─── Gimnasio · las tres decisiones del cierre y el primer paso de lo que sigue (25/12) ───
  entrada({
    modulo: 'gimnasio', fecha: F25D, slug: 'cuando-sale-cada-modulo-de-proximamente', tipo: 'decisión', confirmada: '2026-12-25', quien: 'Ale', transversal: true,
    titulo: 'Transversal: los módulos salen de «Próximamente» de a uno',
    foco: 'Primero Turnos, después Gimnasio y por último Alquileres, con unas dos semanas entre uno y otro. Cada uno sale cuando cumple su condición, no en una fecha fija.',
    que: `| Orden | Módulo | Qué tiene que pasar antes |
|---|---|---|
| 1 | Turnos (Mateo) | La prueba cruzada y la entrada de cierre de Mateo |
| 2 | Gimnasio (Ale) | Publicar la API, tener su suscripción y que el panel guarde los datos del negocio |
| 3 | Alquileres (Alan) | El alta. Puede abrir para alojamiento y canchas, y sumar los salones después |

Abrir un módulo es prender su interruptor en Superadmin → Wizard. Hoy no se abrió ninguno.`,
    decision: 'De a uno y en ese orden, con un par de semanas entre uno y otro.',
    porque: 'Deja tiempo para atender lo que aparezca con los primeros negocios de cada módulo, y Turnos no espera al último. La alternativa era abrir los tres juntos. Ale aprobó la propuesta el 25/12.',
    archivos: ['apps/api/src/onboarding/modulos-alta.ts:21', 'apps/web/src/modules/superadmin/AltaModulos.tsx:17'],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F25D, slug: 'cuanto-paga-un-gimnasio', tipo: 'decisión', confirmada: '2026-12-25', quien: 'Ale',
    titulo: 'Un gimnasio paga un solo precio, el mismo que Tienda',
    foco: 'Un precio con todo incluido, sin Avanzado, y con su propia pantalla de suscripción. Se revisa con los primeros diez gimnasios.',
    que: `Queda definido el precio. Falta hacer la pantalla de suscripción en el panel del gimnasio: qué paga, desde cuándo y cómo darse de baja. No cambian los precios de Tienda ni los de Turnos.`,
    decision: 'Un solo precio, igual al de Tienda, sin Avanzado. Se revisa con los primeros diez gimnasios.',
    porque: 'Es lo que ya dice el alta y no hay que explicar tamaños. Avanzado trae cosas que son para tiendas. La alternativa era cobrar por cantidad de alumnos, como los tamaños de Turnos. Ale aprobó la propuesta el 25/12.',
    archivos: ['apps/web/src/pages/onboarding/plan.tsx:67', 'apps/api/src/subscriptions/subscriptions.service.ts:1235'],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F25D, slug: 'como-sigue-el-proximo-ciclo', tipo: 'decisión', confirmada: '2026-12-25', quien: 'Ale', transversal: true,
    titulo: 'Transversal: qué pasa al próximo ciclo y en qué orden sigue Gimnasio',
    foco: 'Gimnasio sigue con cuatro pasos: que el panel guarde todo, el diseño nuevo, las rutinas por QR y la suscripción. Falta la fecha de arranque.',
    que: `**Gimnasio, en este orden**

| Paso | Qué | Estado |
|---|---|---|
| 1 | Que el panel guarde los datos del negocio con su foto, actividades y salas, equipo, pagos y mensajes | Hecho, sin publicar |
| 2 | El diseño nuevo del panel y del sitio, con las plantillas que elija Ale | Falta |
| 3 | Las rutinas que el alumno ve sin cuenta, con un QR | Falta |
| 4 | La suscripción del gimnasio y su salida de «Próximamente» | Falta |

Se suma una tarea: **que el equipo entre al panel con permisos propios.** Con los de hoy, un profe vería a todos los alumnos y los ingresos.

**Los otros dos módulos.** Turnos pasa lo que le queda tal cual. En Alquileres, primero se vincula en el plan lo que ya está hecho. Cada responsable confirma lo suyo.

**Lo que falta definir:** el día de arranque. Hasta entonces, el plan sigue mostrando el ciclo que terminó el 23/12.`,
    decision: 'Lo que quedó pasa al próximo ciclo, y Gimnasio avanza en ese orden.',
    porque: 'Un gimnasio real no puede usar un panel que no guarda, así que eso va primero. El diseño va antes que las rutinas para no hacer sus pantallas dos veces. Ale aprobó la propuesta el 25/12.',
    archivos: ['apps/web/src/modules/superadmin/modulos/plan.ts:51'],
  }),
  entrada({
    modulo: 'gimnasio', fecha: F25D, slug: 'el-panel-guarda-los-datos-el-equipo-los-pagos-y-los-mensajes', tipo: 'tarea', quien: 'Ale',
    titulo: 'El panel guarda los datos del negocio, las actividades, el equipo, los pagos y los mensajes',
    foco: 'Cinco secciones que avisaban «todavía no guarda» ya guardan con un negocio real. Solo queda Calendarios.',
    que: `| Sección | Qué guarda | Dónde se ve |
|---|---|---|
| Datos del negocio | Nombre, descripción, logo, foto de portada, WhatsApp y dirección | En el sitio |
| Actividades y salas | La lista entera. Un cambio de nombre, color o duración pasa a todas sus clases | En la grilla y en el sitio |
| Equipo | Quién da las clases, con sus actividades. Una baja deja sus clases sin profe | En la grilla y en el sitio |
| Recordatorios y mensajes | Si sale el recordatorio por email y cuántas horas antes | En el email del alumno |
| Pagos | Efectivo, transferencia, alias, titular y CBU | Al terminar una reserva |

**Lo que no hace todavía, y la pantalla no lo ofrece**

- El equipo queda cargado, pero no recibe invitación ni entra al panel.
- Los mensajes salen solo por email, no por WhatsApp.
- Se cobra en el lugar: no hay cobro online.

**Límites conocidos**

- Cambiarle el nombre a una actividad hace un pedido por clase. Con unas 60 o más puede cortarse: se guarda de nuevo un minuto después y sigue desde donde quedó.
- Si dos personas guardan en el mismo instante, puede quedar solo lo de una.

**Cómo se probó.** En un navegador, con una API simulada: cada sección guarda y la demo sigue igual. A 390, 768 y 1280, en claro y en oscuro, sin scroll horizontal ni errores. **Falta** probarlo contra la API real.

${comoQuedo('gimnasio', ['Datos del negocio · 1280', 'guarda-negocio-1280.webp'], ['Datos del negocio · 390', 'guarda-negocio-390.webp'], ['Recordatorios y mensajes · 1280', 'guarda-mensajes-1280.webp'], ['Recordatorios y mensajes · 390', 'guarda-mensajes-390.webp'])}`,
    archivos: [
      'apps/web/src/modules/gimnasio/datos/origen/api.ts:1',
      'apps/web/src/modules/gimnasio/datos/origen/negocioApi.ts:1',
      'apps/web/src/modules/gimnasio/datos/origen/datosConfig.ts:1',
      'apps/web/src/modules/gimnasio/admin/configuracion/Negocio.tsx:1',
      'apps/web/src/modules/gimnasio/admin/configuracion/Mensajes.tsx:1',
      'apps/web/src/modules/gimnasio/storefront/ReservaReal.tsx:1',
    ],
  }),
]
