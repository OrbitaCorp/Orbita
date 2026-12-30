// ─── El estilo del panel de plataforma ──────────────────────────────────────
//
// Todo lo visual que comparten las secciones vive acá, en una sola hoja que
// dibuja el Shell (y las dos páginas que van sin menú). Las reglas del diseño:
//
//  1. Lo normal no se marca; lo que hay que mirar, sí. Un negocio al día no
//     lleva pastilla verde: el color queda para lo pausado, lo vencido y lo que
//     espera una respuesta.
//  2. Una hoja, no una pila de cajas. Las secciones se separan con aire y con
//     una línea fina; no hay sombras ni tarjetas adentro de tarjetas.
//  3. Una sola letra. Los números van con cifras del mismo ancho, sin pasar a
//     letra de máquina.
//  4. El azul de Órbita es para lo que se toca y para el número del mes.
//  5. En el celular es una aplicación: barra abajo, título arriba, listas que
//     se recorren con el pulgar y cuadros que suben desde abajo.
//
// Los colores son los mismos nombres de siempre (--color-*), redefinidos solo
// mientras el panel de plataforma está en pantalla: las secciones no tienen que
// saber nada y el panel de los negocios no cambia. Va con :has() sobre <html>
// para que también valga para lo que se dibuja colgado del <body>.

import { ESTILO_CLIENTES } from './estiloClientes'
import { ESTILO_COSTOS } from './estiloCostos'
import { ESTILO_MENSAJES } from './estiloMensajes'
import { ESTILO_MARKETING } from './estiloMarketing'
import { ESTILO_PRODUCTO } from './estiloProducto'
import { CIELO, ESTILO_HORIZONTE } from './cielo'

/** Hasta acá se navega como en una aplicación (barra abajo): teléfonos y tabletas paradas. */
export const ANCHO_APP = 900

const CIELO_DE_RESUMEN = `
.sa-cielo .sa-horizonte { --flecha: 68px; --anillo: 24px; --suelo: var(--sa-suelo); }
@media (max-width: ${ANCHO_APP}px) { .sa-cielo .sa-horizonte { --flecha: 40px; --anillo: 20px; } }
@media (max-width: 768px) { .sa-cielo .sa-horizonte { --flecha: 24px; --anillo: 18px; } }
`

export const ESTILO = `
:root:has(.sa-panel) {
  color-scheme: light;
  --color-bg: #FFFFFF;
  --color-surface: #F6F7F9;
  --color-surface-alt: #EDEFF3;
  --color-border: #E4E7EC;
  --color-border-strong: #CDD3DB;
  --color-text: #0F131A;
  --color-body: #343C49;
  --color-muted: #586170;
  --color-subtle: #6A7382;
  --color-primary: #2563EB;
  --color-primary-h: #1D4ED8;
  --color-primary-bg: #EAF0FE;
  --color-success: #0E8F62;
  --color-success-bg: #E6F5EE;
  --color-warning: #C26A0A;
  --color-warning-bg: #FCF2E2;
  --color-error: #D0343A;
  --color-error-bg: #FCEBEB;
  --color-info: #2563EB;
  --color-info-bg: #EAF0FE;
  --chip-primary-fg: #1D4ED8;
  --chip-success-fg: #0B6B49;
  --chip-warning-fg: #8D4B06;
  --chip-error-fg: #A4262B;
  --color-violet-bg: #F0ECFB;
  --chip-violet-fg: #5A3FC0;
  --color-on-primary: #FFFFFF;
  --shadow-card: none;
  --shadow-card-hover: 0 16px 40px rgba(15,19,26,0.16), 0 2px 6px rgba(15,19,26,0.06);
  --chart-1: #2563EB;
  --chart-2: #14265C;
  --chart-grid: #ECEEF2;
  --chart-axis: #586170;
  --sa-suelo: #FFFFFF;
  --sa-ficha-fondo: #E6EDFC;
  --sa-ficha-tinta: #1E3F92;
  --sa-campo-azul: #1D4FD0;
  --sa-radio: 12px;
  --sa-boton: 36px;
  --sa-boton-chico: 30px;
  --sa-campo: 38px;
}
html.dark:has(.sa-panel) {
  color-scheme: dark;
  --color-bg: #0A0F1B;
  --color-surface: #070B15;
  --color-surface-alt: #161E30;
  --color-border: #1B2439;
  --color-border-strong: #34405C;
  --color-text: #F3F6FC;
  --color-body: #C3CBDB;
  --color-muted: #97A2B8;
  --color-subtle: #8591A9;
  --color-primary: #62A0FF;
  --color-primary-h: #8DBAFF;
  --color-primary-bg: rgba(59,130,246,0.17);
  --color-success: #3CC48F;
  --color-success-bg: rgba(60,196,143,0.13);
  --color-warning: #F0A548;
  --color-warning-bg: rgba(240,165,72,0.14);
  --color-error: #F2787C;
  --color-error-bg: rgba(242,120,124,0.13);
  --color-info: #62A0FF;
  --color-info-bg: rgba(59,130,246,0.17);
  --chip-primary-fg: #9CC3FF;
  --chip-success-fg: #6FDCB0;
  --chip-warning-fg: #F5BC74;
  --chip-error-fg: #F79DA0;
  --color-violet-bg: rgba(160,140,245,0.16);
  --chip-violet-fg: #BFAFFB;
  --color-on-primary: #050A18;
  --shadow-card: none;
  --shadow-card-hover: 0 20px 48px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.05);
  --chart-1: #4B8DFA;
  --chart-2: #DCE8FF;
  --chart-grid: #182035;
  --chart-axis: #97A2B8;
  --sa-suelo: #0A0F1B;
  --sa-ficha-fondo: #14244C;
  --sa-ficha-tinta: #A9C8FF;
  --sa-campo-azul: #1C50C9;
}
html:has(.sa-panel), html:has(.sa-panel) body { background: var(--sa-suelo); }

.sa-panel {
  display: flex; min-height: 100vh; min-height: 100dvh;
  background: var(--sa-suelo); color: var(--color-body);
  font-size: 14px; line-height: 1.5; font-variant-numeric: tabular-nums;
}
.sa-panel :focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.sa-panel button, .sa-panel select, .sa-panel [role="button"] { cursor: pointer; }
.sa-panel button:disabled { cursor: default; opacity: 0.5; }
.sa-panel ::selection { background: var(--color-primary-bg); }
.sa-panel select, .sa-panel input:placeholder-shown { text-overflow: ellipsis; }

/* ─── Menú lateral ─────────────────────────────────────────────────────────── */
.sa-lateral {
  position: sticky; top: 0; height: 100vh; height: 100dvh; width: 232px; flex: none;
  display: flex; flex-direction: column;
  background: var(--color-surface); border-right: 1px solid var(--color-border);
}
.sa-marca { display: flex; align-items: center; gap: 10px; height: 56px; padding: 0 18px; flex: none; }
.sa-logo-aro { stroke: #2563EB; }
.sa-logo-satelite { fill: #93C5FD; }
.sa-logo-planeta { fill: #1E3A8A; }
html.dark .sa-logo-planeta { fill: #fff; }
.sa-marca strong { font-size: 16px; font-weight: 650; letter-spacing: -0.015em; color: var(--color-text); }
.sa-menu { flex: 1; overflow-y: auto; padding: 0 10px 10px; scrollbar-width: thin; scrollbar-color: var(--color-border-strong) transparent; }
.sa-grupo + .sa-grupo { margin-top: 10px; }
.sa-grupo h2 { margin: 0; padding: 0 10px 2px; font-size: 12px; font-weight: 500; line-height: 18px; color: color-mix(in srgb, var(--color-subtle) 82%, var(--color-text)); }
.sa-item {
  display: flex; align-items: center; gap: 10px; width: 100%; height: 30px; padding: 0 10px;
  border: 0; border-radius: 8px; background: transparent; color: var(--color-body);
  font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1; text-align: left;
}
.sa-item > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.4; }
.sa-item > .sa-estado { flex: none; }
.sa-item svg { flex: none; color: var(--color-subtle); }
.sa-item[aria-current="page"] { background: var(--color-bg); color: var(--color-text); font-weight: 600; box-shadow: 0 0 0 1px var(--color-border), 0 1px 2px rgba(15,19,26,0.05); }
.sa-item[aria-current="page"] svg { color: var(--color-primary); }
@media (hover: hover) { .sa-item:not([aria-current="page"]):hover { background: var(--color-surface-alt); color: var(--color-text); } }
.sa-cuenta-n {
  display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px;
  background: var(--color-primary); color: var(--color-on-primary); font-size: 12px; font-weight: 650; line-height: 1; flex: none; font-style: normal;
}
.sa-item > .sa-chevron { display: none; }
.sa-pie { flex: none; border-top: 1px solid var(--color-border); padding: 10px; }
.sa-pie-caja { display: flex; align-items: center; }
.sa-persona { flex: 1; display: flex; align-items: center; gap: 10px; min-width: 0; padding: 4px 2px 4px 8px; }
.sa-marca-mas { display: none; }
.sa-persona > div { flex: 1; min-width: 0; }
.sa-persona b { display: block; font-size: 13.5px; font-weight: 600; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.35; }
.sa-persona > div > div { display: block; font-size: 12px; color: var(--color-muted); line-height: 1.35; }
.sa-salir { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 8px; background: transparent; color: var(--color-muted); flex: none; }
.sa-salir span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (hover: hover) { .sa-salir:hover { background: var(--color-surface-alt); color: var(--color-text); } }
.sa-cerrar-menu { display: none; }

/* En la compu el menú está en el espacio y la hoja es el planeta: la misma escena que orbita.site, en claro y en oscuro. */
@media (min-width: ${ANCHO_APP + 1}px) {
  .sa-lateral { background: ${CIELO.fondo}; border-right: 0; }
  html.dark .sa-lateral { border-right: 1px solid #1A2338; }
  .sa-lateral :is(.sa-marca-nombre, .sa-persona b) { color: #fff; }
  .sa-lateral .sa-logo-aro { stroke: #3B82F6; }
  .sa-lateral .sa-logo-planeta { fill: #fff; }
  .sa-marca-nombre { font-size: 20px !important; font-weight: 800 !important; letter-spacing: -0.045em !important; }
  .sa-lateral .sa-grupo h2 { color: #7C8DB5; }
  .sa-lateral .sa-item { color: #C3CEE8; }
  .sa-lateral .sa-item svg { color: #8496C0; }
  .sa-lateral .sa-item[aria-current="page"] { background: transparent; box-shadow: none; color: #fff; font-weight: 700; }
  .sa-lateral .sa-item[aria-current="page"] svg { color: #fff; }
  .sa-lateral .sa-item[aria-current="page"] .sa-sat { color: #60A5FA; }
  .sa-lateral .sa-item:not([aria-current="page"]):hover { background: #0F1A36; color: #fff; }
  .sa-lateral .sa-cuenta-n { background: #fff; color: ${CIELO.fondo}; }
  .sa-lateral .sa-pie { border-top-color: #17213C; }
  .sa-lateral .sa-persona > div > div { color: #8B9BC2; }
  .sa-lateral .sa-salir { color: #8B9BC2; }
  .sa-lateral .sa-salir:hover { background: #0F1A36; color: #fff; }
  /* Adentro de la app, en una tableta: las notificaciones van en su renglón, arriba de la cuenta, y todo se toca con el dedo. */
  .sa-panel[data-app] .sa-item { height: 42px; font-size: 15px; }
  .sa-panel[data-app] .sa-salir { width: 42px; height: 42px; }
  .sa-pie-caja:has(> .sa-item) { flex-wrap: wrap; row-gap: 4px; }
  .sa-panel[data-app] .sa-pie-caja > .sa-item { order: -1; display: grid; grid-template-columns: 34px minmax(0, 1fr); align-content: center; column-gap: 10px; height: 52px; padding: 0 8px; }
  .sa-pie-caja > .sa-item > svg { grid-row: 1 / 3; place-self: center; }
  .sa-pie-caja > .sa-item > .sa-estado { grid-column: 2; gap: 6px; font-size: 13px; color: #AFC0E6; }
  .sa-pie-caja > .sa-item > .sa-estado[data-tono="amber"] { color: #F6C26B; }
  .sa-pie-caja > .sa-item > .sa-estado[data-tono="green"] i { color: #34D399; }
  .sa-menu { scrollbar-color: #26345C transparent; }
}

/* ─── Contenido ────────────────────────────────────────────────────────────── */
.sa-cuerpo { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.sa-contenido { width: 100%; max-width: 1240px; margin: 0 auto; padding: 32px 40px 72px; }
.sa-barra, .sa-pestanas { display: none; }

.sa-encabezado { display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; flex-wrap: wrap; }
.sa-encabezado > div:first-child { min-width: 0; flex: 1 1 320px; }
.sa-encabezado h1 { margin: 0; font-size: 40px; font-weight: 800; line-height: 1.05; letter-spacing: -0.052em; color: var(--color-text); }
.sa-encabezado p { margin: 6px 0 0; font-size: 14px; line-height: 1.45; color: var(--color-muted); max-width: 66ch; text-wrap: pretty; }

/* Una sección: título, y abajo lo suyo. */
.sa-bloque { min-width: 0; border-top: 1px solid var(--color-border-strong); }
.sa-bloque-cab { display: flex; align-items: baseline; justify-content: space-between; gap: 8px 16px; flex-wrap: wrap; padding: 14px 0 0; }
.sa-bloque-cab > div:first-child { min-width: 0; flex: 1 1 150px; }
.sa-bloque-cab h2 { margin: 0; font-size: 18px; font-weight: 750; line-height: 1.3; letter-spacing: -0.032em; color: var(--color-text); }
.sa-bloque-cab p { margin: 2px 0 0; font-size: 13px; line-height: 1.45; color: var(--color-muted); text-wrap: pretty; }
.sa-bloque-cuerpo { padding: 16px 0 0; }
.sa-bloque-cuerpo.sa-al-ras { padding: 0; }
.sa-bloque-cab + .sa-al-ras { padding-top: 6px; }
/* Sin título y al ras: es la lista de la pantalla. Va abierta, sin caja. */
.sa-abierto-bloque { border: 0; border-radius: 0; background: transparent; overflow: visible; }

/* ─── Números ──────────────────────────────────────────────────────────────── */
.sa-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(168px, 1fr)); gap: 24px 0; overflow: hidden; }
.sa-kpi { min-width: 0; padding: 2px 24px; margin-left: -1px; border-left: 1px solid var(--color-border); }
.sa-grid > .sa-kpi:first-child { padding-left: 0; }
.sa-kpi-rotulo { font-size: 13px; font-weight: 500; line-height: 1.35; color: var(--color-muted); }
.sa-kpi-valor { margin-top: 4px; font-size: 32px; font-weight: 800; line-height: 1.12; letter-spacing: -0.048em; font-variant-numeric: normal; color: var(--color-text); overflow-wrap: anywhere; }
.sa-kpi-acento .sa-kpi-valor { color: var(--color-primary); }
.sa-kpi-nota { margin-top: 4px; font-size: 12.5px; line-height: 1.4; color: var(--color-muted); }

/* ─── Tabla (en la compu) y lista (en el teléfono) ─────────────────────────── */
.sa-tabla-marco { overflow-x: auto; }
.sa-tabla { width: 100%; border-collapse: collapse; font-size: 14px; }
.sa-tabla th { padding: 10px 12px; font-size: 12.5px; font-weight: 500; color: var(--color-muted); text-align: left; white-space: nowrap; border-bottom: 1px solid var(--color-border); }
.sa-tabla td { padding: 12px; color: var(--color-body); vertical-align: middle; line-height: 1.4; border-bottom: 1px solid var(--color-border); }
.sa-tabla tr:last-child td { border-bottom: 0; }
.sa-tabla th:first-child, .sa-tabla td:first-child { padding-left: 0; }
.sa-tabla th:last-child, .sa-tabla td:last-child { padding-right: 0; }
.sa-bloque-cuerpo:not(.sa-al-ras) .sa-tabla :is(th, td):first-child { padding-left: 0; }
.sa-bloque-cuerpo:not(.sa-al-ras) .sa-tabla :is(th, td):last-child { padding-right: 0; }
.sa-tabla .sa-apagado { white-space: nowrap; }
.sa-tabla .sa-fuerte { overflow-wrap: normal; }
.sa-abierto-bloque .sa-tabla th:first-child, .sa-abierto-bloque .sa-tabla td:first-child { padding-left: 0; }
.sa-abierto-bloque .sa-tabla th:last-child, .sa-abierto-bloque .sa-tabla td:last-child { padding-right: 0; }
.sa-abierto-bloque .sa-tabla tr:last-child td { border-bottom: 1px solid var(--color-border); }
.sa-tabla .sa-der { text-align: right; }
.sa-tabla tr[data-toca] { cursor: pointer; }
@media (hover: hover) { .sa-tabla tr[data-toca]:hover td { background: var(--color-surface); } }
.sa-tabla tr[data-toca]:focus-visible { outline-offset: -2px; }
.sa-vacia { padding: 40px 16px; text-align: center; font-size: 14px; color: var(--color-muted); }
.sa-total { padding: 14px 0 0; font-size: 13px; color: var(--color-muted); }

.sa-lista { display: none; margin: 0; padding: 0; list-style: none; }
.sa-fila { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 64px; padding: 11px 16px; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; }
.sa-fila-texto { flex: 1; min-width: 0; }
.sa-fila-titulo { font-size: 16px; font-weight: 550; line-height: 1.3; letter-spacing: -0.01em; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.sa-fila-cab { display: flex; align-items: baseline; gap: 10px; }
.sa-fila-cab .sa-fila-titulo { flex: 1; min-width: 0; }
.sa-fila-detalle { display: block; margin-top: 2px; font-size: 14px; line-height: 1.35; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sa-fila-derecha { flex: none; max-width: 45%; text-align: right; font-size: 14px; color: var(--color-body); }
.sa-fila > .sa-flecha { flex: none; color: var(--color-border-strong); margin-right: -4px; }
.sa-bloque-cuerpo:not(.sa-al-ras) .sa-fila { padding-left: 0; padding-right: 0; }
.sa-lista li + li .sa-fila { box-shadow: inset 0 1px 0 var(--color-border); }
.sa-lista li + li .sa-fila[data-imagen] { box-shadow: none; }
.sa-lista li + li .sa-fila[data-imagen] .sa-fila-texto, .sa-lista li + li .sa-fila[data-imagen] .sa-fila-derecha { position: relative; }
.sa-lista li + li .sa-fila[data-imagen]::before { content: ''; position: absolute; left: 68px; right: 0; top: 0; height: 1px; background: var(--color-border); }
.sa-lista li { position: relative; }
.sa-fila:is(button):active { background: var(--color-surface-alt); }
.sa-fila:has(.sa-fila-detalle ~ .sa-fila-detalle) > .sa-avatar { align-self: flex-start; margin-top: 3px; }
.sa-abierto-bloque .sa-lista { border-bottom: 1px solid var(--color-border); }
@media (min-width: 769px) {
  .sa-abierto-bloque .sa-fila { padding-left: 4px; padding-right: 4px; }
  .sa-abierto-bloque .sa-fila[data-imagen] + .sa-fila-pie { padding-left: 58px; }
  .sa-abierto-bloque .sa-lista li + li .sa-fila[data-imagen]::before { left: 58px; }
}
/* Una tabla que no entra (una tablet, media ventana) deja su lugar a la lista. Queda en su sitio, sin verse, para saber cuándo vuelve a entrar. */
.sa-tabla-marco[data-no-entra] { height: 0; overflow: hidden; visibility: hidden; }
.sa-tabla-marco[data-no-entra] + .sa-lista { display: block; }
/* Con el menú puesto y la ventana angosta, los botones van abajo del texto: al lado lo dejarían en una tirita. */
@media (min-width: 769px) and (max-width: 900px), (min-width: 1101px) {
  .sa-tabla-marco[data-no-entra] + .sa-lista li:has(> .sa-fila-pie[data-botones]) { display: flex; align-items: center; }
  .sa-tabla-marco[data-no-entra] + .sa-lista .sa-fila:has(+ .sa-fila-pie[data-botones]) { flex: 1; min-width: 0; width: auto; padding-bottom: 11px; }
  .sa-tabla-marco[data-no-entra] + .sa-lista .sa-fila[data-imagen] + .sa-fila-pie[data-botones] { flex: none; padding: 0 4px 0 16px; }
}
@media (hover: hover) { .sa-fila:is(button):hover { background: var(--color-surface); } }

/* ─── Estado, etiqueta, persona ────────────────────────────────────────────── */
.sa-estado { display: inline-flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 500; line-height: 1.35; color: var(--color-body); white-space: nowrap; }
.sa-estado i { width: 8px; height: 8px; border-radius: 50%; background: currentColor; flex: none; }
.sa-estado[data-tono="blue"] i { color: var(--color-primary); }
.sa-estado[data-tono="gray"] { color: var(--color-muted); }
.sa-estado[data-tono="amber"] { color: var(--chip-warning-fg); }
.sa-estado[data-tono="amber"] i { color: var(--color-warning); }
.sa-estado[data-tono="red"] { color: var(--chip-error-fg); }
.sa-estado[data-tono="red"] i { color: var(--color-error); }
.sa-etiqueta { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 6px; font-size: 12.5px; font-weight: 500; line-height: 1; white-space: nowrap; background: var(--color-surface-alt); color: var(--color-body); }
.sa-etiqueta[data-tono="amber"] { background: var(--color-warning-bg); color: var(--chip-warning-fg); }
.sa-etiqueta[data-tono="red"] { background: var(--color-error-bg); color: var(--chip-error-fg); }
.sa-avatar { position: relative; display: inline-grid; place-items: center; flex: none; border-radius: 27%; font-weight: 700; letter-spacing: -0.03em; line-height: 1; background: var(--sa-ficha-fondo); color: var(--sa-ficha-tinta); }
.sa-avatar[data-persona] { border-radius: 50%; background: var(--color-surface-alt); color: var(--color-body); }
.sa-avatar[data-estado]::after { content: ''; position: absolute; right: -4px; bottom: -4px; width: 9px; height: 9px; border-radius: 50%; border: 2.5px solid var(--color-bg); background: var(--color-warning); }
.sa-tabla .sa-avatar[data-estado]::after { display: none; }
.sa-avatar[data-estado="draft"]::after { background: var(--color-bg); box-shadow: inset 0 0 0 2px var(--color-subtle); }
.sa-quien { display: flex; align-items: center; gap: 13px; min-width: 0; }
.sa-quien > div { min-width: 0; }
.sa-quien b { display: block; font-weight: 600; color: var(--color-text); line-height: 1.35; }
.sa-quien small, .sa-dos small { display: block; font-size: 12.5px; color: var(--color-muted); line-height: 1.4; overflow-wrap: anywhere; }
/* Notebooks: las columnas se acercan un poco antes de dejarle el lugar a la lista. */
@media (max-width: 1560px) {
  .sa-tabla :is(th, td) { padding-left: 9px; padding-right: 9px; }
  .sa-tabla .sa-al-final { gap: 6px; }
  .sa-tabla .sa-dos[data-entera] small { max-width: 272px; white-space: normal; overflow-wrap: break-word; }
  .sa-tabla .sa-al-final button { padding: 0 9px !important; font-size: 13px !important; }
}
@media (max-width: 1400px) { .sa-tabla :is(th, td) { padding-left: 8px; padding-right: 8px; } .sa-tabla { font-size: 13.5px; } }
@media (min-width: 769px) { .sa-tabla :is(.sa-quien, .sa-dos):not([data-entera]) small { max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .sa-tabla .sa-dos small { max-width: 240px; } }
@media (min-width: 769px) and (max-width: 1560px) { .sa-tabla .sa-quien:not([data-entera]) small { max-width: 236px; } }
@media (min-width: 769px) and (max-width: 1400px) { .sa-tabla .sa-quien:not([data-entera]) small { max-width: 196px; } .sa-tabla .sa-dos small { max-width: 200px; } }
/* Donde sobra lugar, el email y lo que lo acompaña se leen enteros. */
@media (min-width: 1200px) { .sa-panel:is([data-seccion="duenos"], [data-seccion="seguimiento"]) .sa-tabla .sa-quien:not([data-entera]) small { max-width: 262px; } }
@media (min-width: 1401px) { .sa-panel:is([data-seccion="duenos"], [data-seccion="seguimiento"]) .sa-tabla .sa-quien:not([data-entera]) small { max-width: 316px; } .sa-panel[data-seccion="negocios"] .sa-tabla .sa-quien:not([data-entera]) small { max-width: 258px; } }
.sa-dos b { display: block; font-weight: 500; color: var(--color-text); line-height: 1.35; }

/* ─── Botones, campos, filtros ─────────────────────────────────────────────── */
.sa-panel .ds-field, .sa-cuadro .ds-field { transition: border-color 120ms ease, box-shadow 120ms ease; }
.sa-panel .ds-field::placeholder, .sa-cuadro .ds-field::placeholder { color: var(--color-subtle); opacity: 1; }
.sa-panel select, .sa-cuadro select { appearance: none; -webkit-appearance: none; padding-right: 32px !important; background-repeat: no-repeat !important; background-position: right 11px center !important; background-size: 14px !important; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%237a8393' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E") !important; }
.sa-segmentos { display: inline-flex; gap: 2px; padding: 3px; border-radius: 10px; background: var(--color-surface-alt); }
.sa-segmentos button { height: 30px; padding: 0 12px; border: 0; border-radius: 7px; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1; white-space: nowrap; }
.sa-segmentos button[aria-pressed="true"], .sa-segmentos button[aria-selected="true"] { background: var(--color-bg); color: var(--color-text); font-weight: 600; box-shadow: 0 1px 2px rgba(15,19,26,0.12); }
html.dark .sa-segmentos button[aria-pressed="true"], html.dark .sa-segmentos button[aria-selected="true"] { background: var(--color-border-strong); }
@media (hover: hover) { .sa-segmentos button:hover { color: var(--color-text); } }
.sa-solapas { display: flex; gap: 22px; border-bottom: 1px solid var(--color-border); overflow-x: auto; scrollbar-width: none; }
.sa-solapas::-webkit-scrollbar { display: none; }
.sa-solapas button { position: relative; display: inline-flex; align-items: center; gap: 7px; height: 42px; padding: 0; border: 0; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 14px; font-weight: 500; line-height: 1; white-space: nowrap; flex: none; }
.sa-punto { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--color-success); }
.sa-punto[data-tono="gray"] { background: transparent; box-shadow: inset 0 0 0 1.5px var(--color-subtle); }
.sa-punto[data-tono="amber"] { background: var(--color-warning); }
.sa-punto[data-tono="red"] { background: var(--color-error); }
.sa-oculto { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.sa-solapas button em[data-aviso] { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--color-primary); color: var(--color-on-primary); font-size: 12px; font-weight: 600; line-height: 18px; text-align: center; opacity: 1; }
.sa-solapas > i { flex: none; align-self: center; width: 1px; height: 18px; background: var(--color-border-strong); }
/* Un segundo nivel de solapas, con más opciones de las que entran en un teléfono. */
.sa-segmentos[data-muchas] { align-self: flex-start; max-width: 100%; overflow-x: auto; scrollbar-width: none; }
.sa-segmentos[data-muchas]::-webkit-scrollbar { display: none; }
/* Tildar una opción. */
.sa-panel input:is([type="checkbox"], [type="radio"]) { width: 17px; height: 17px; margin: 0; flex: none; accent-color: var(--color-primary); }
.sa-tilde { display: flex; align-items: flex-start; gap: 10px; padding: 5px 0; font-size: 14px; line-height: 1.45; color: var(--color-text); cursor: pointer; }
.sa-tilde input { margin-top: 1.5px !important; }
.sa-tilde:has(input:disabled) { color: var(--color-subtle); cursor: default; }
.sa-opciones { display: flex; flex-direction: column; border: 0; margin: 0; padding: 0; min-width: 0; }
.sa-opciones[data-adentro] { padding-left: 27px; }
/* Conectar algo: sin conectar llama la atención; conectado es un renglón. */
.sa-conexion { border: 1px solid var(--color-border); border-radius: var(--sa-radio); padding: 14px 20px; }
.sa-conexion[data-falta] { border-color: transparent; background: var(--color-primary-bg); padding: 20px; }
.sa-conexion-fila { display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; flex-wrap: wrap; }
.sa-conexion-fila > div:first-child { flex: 1 1 320px; min-width: 0; }
.sa-conexion h2 { display: inline; margin: 0 10px 0 0; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-text); }
.sa-conexion[data-falta] h2 { display: block; font-size: 18px; font-weight: 650; letter-spacing: -0.02em; }
.sa-conexion-fila p { margin: 4px 0 0; max-width: 72ch; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
.sa-pasos { display: grid; gap: 14px; margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--color-border); font-size: 14px; line-height: 1.55; color: var(--color-body); }
.sa-conexion[data-falta] .sa-pasos { border-color: color-mix(in srgb, var(--color-primary) 22%, transparent); }
.sa-pasos ol { margin: 0; padding: 0; list-style: none; counter-reset: paso; display: grid; gap: 9px; }
.sa-pasos li { counter-increment: paso; position: relative; padding-left: 26px; max-width: 76ch; }
.sa-pasos li::before { content: counter(paso) '.'; position: absolute; left: 0; font-weight: 600; color: var(--color-text); }
.sa-suelta { margin: 0; padding: 0; border: 0; list-style: none; counter-reset: paso; gap: 10px; }
.sa-pasos p { margin: 0; max-width: 82ch; }
.sa-pasos[data-solos] { margin-top: 0; padding-top: 0; border-top: 0; }
.sa-pasos b { font-weight: 600; color: var(--color-text); }
.sa-direccion { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sa-direccion code { flex: 1 1 280px; min-width: 0; padding: 9px 12px; border-radius: 9px; border: 1px solid var(--color-border-strong); background: var(--color-bg); color: var(--color-text); font-family: inherit; font-size: 13.5px; font-weight: 500; overflow-wrap: anywhere; }
/* Escribir un correo: los datos como renglones y el mensaje abajo, como en cualquier programa de correo. */
.sa-redactar { display: flex; flex-direction: column; }
.sa-redactar-fila { display: grid; grid-template-columns: 62px minmax(0, 1fr); align-items: center; border-bottom: 1px solid var(--color-border); font-size: 14px; color: var(--color-muted); }
.sa-redactar-fila :is(input, select) { width: 100%; height: 44px; padding: 0 4px; border: 0; background: transparent; color: var(--color-text); font-family: inherit; font-size: 14px; outline: none; }
.sa-redactar-fila select { appearance: none; font-weight: 500; text-overflow: ellipsis; padding-right: 22px; background: no-repeat right 4px center / 14px url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23727B8A' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E"); }
.sa-redactar-fila option { background: var(--color-bg); }
.sa-redactar-fila:focus-within { box-shadow: 0 1px 0 0 var(--color-primary); border-color: var(--color-primary); }
.sa-redactar-fila small { grid-column: 2; padding: 0 4px 9px; margin-top: -6px; font-size: 12.5px; line-height: 1.4; color: var(--color-muted); }
.sa-redactar-fila small[data-tono="amber"] { color: var(--chip-warning-fg); }
.sa-redactar textarea { width: 100%; min-height: 300px; padding: 14px 4px; border: 0; background: transparent; color: var(--color-text); font-family: inherit; font-size: 14.5px; line-height: 1.6; resize: vertical; outline: none; }
.sa-redactar-pie { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding-top: 14px; border-top: 1px solid var(--color-border); }
.sa-redactar-pie .sa-nota { flex: 1 1 220px; }
.sa-correo { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
@media (min-width: 901px) {
  /* Lo que se escribe y cómo llega terminan a la misma altura. */
  .sa-pantalla > .sa-correo { align-items: stretch; }
  .sa-pantalla > .sa-correo > .sa-bloque, .sa-pantalla > .sa-correo > .sa-bloque > .sa-bloque-cuerpo, .sa-pantalla > .sa-correo .sa-redactar { display: flex; flex-direction: column; }
  .sa-pantalla > .sa-correo > .sa-bloque > .sa-bloque-cuerpo, .sa-pantalla > .sa-correo .sa-redactar, .sa-pantalla > .sa-correo .sa-redactar textarea { flex: 1; }
}
.sa-hoja { display: block; width: 100%; height: 520px; border: 1px solid var(--color-border); border-radius: 10px; background: #fff; }
.sa-lectura { margin: 0; font-size: 14.5px; line-height: 1.6; color: var(--color-body); white-space: pre-wrap; overflow-wrap: anywhere; }
.sa-lectura.sa-separada { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--color-border); }
/* Dos o tres precios de lo mismo, uno al lado del otro. */
.sa-precios { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 12px; margin: 0; }
.sa-precios dt { font-size: 12.5px; line-height: 1.35; color: var(--color-muted); }
.sa-precios dd { margin: 2px 0 0; font-size: 15px; font-weight: 600; color: var(--color-text); }
.sa-grupo-campos > legend small { font-weight: 400; }
.sa-campos[data-tres] { align-items: end; }
.sa-precios dd small { display: block; font-size: 12.5px; font-weight: 400; color: var(--color-muted); }
/* Campos en la misma línea de un formulario. */
.sa-campos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
.sa-campos[data-tres] { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.sa-grupo-campos { display: flex; flex-direction: column; gap: 10px; border: 0; margin: 0; padding: 0; min-width: 0; }
/* float: el título baja del borde y queda como un renglón más del grupo. */
.sa-grupo-campos > legend { float: left; width: 100%; padding: 0; font-size: 15px; font-weight: 600; color: var(--color-text); }
.sa-grupo-campos + .sa-grupo-campos { padding-top: 16px; border-top: 1px solid var(--color-border); }
/* Qué va a cambiar, antes de guardar. */
.sa-cambios { margin: 0; padding: 12px 14px; list-style: none; border-radius: 10px; background: var(--color-surface); display: grid; gap: 5px; font-size: 13.5px; color: var(--color-body); }
.sa-cambios s { color: var(--color-muted); }
.sa-cambios b { font-weight: 600; color: var(--color-text); }
.sa-error { margin: 0; font-size: 13.5px; line-height: 1.45; color: var(--chip-error-fg); }
.sa-pie-bloque { margin: 0; padding: 14px 20px; border-top: 1px solid var(--color-border); font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
.sa-pie-bloque b { font-weight: 600; color: var(--color-text); }
/* ─── Sitio web ────────────────────────────────────────────────────────────── */
.st-barra { display: flex; align-items: center; gap: 12px 20px; flex-wrap: wrap; padding: 12px 14px 12px 18px; border: 1px solid var(--color-border); border-radius: var(--sa-radio); background: var(--color-bg); }
.st-barra[data-pendiente] { border-color: transparent; background: var(--color-primary-bg); }
.st-barra > div { flex: 1 1 260px; min-width: 0; }
.st-barra b { display: block; font-size: 14px; font-weight: 600; line-height: 1.4; color: var(--color-text); }
.st-barra > div > span { display: block; font-size: 13px; line-height: 1.4; color: var(--color-body); }
.st-barra > span { display: flex; gap: 8px; flex-wrap: wrap; }
.st-caja { display: flex; flex-direction: column; gap: 14px; padding: 16px; border: 1px solid var(--color-border); border-radius: var(--sa-radio); background: var(--color-bg); }
.st-plegables { border: 1px solid var(--color-border); border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
.st-plegable + .st-plegable { border-top: 1px solid var(--color-border); }
.st-plegable h3 { margin: 0; }
.st-plegable h3 button { display: flex; align-items: center; gap: 13px; width: 100%; min-height: 58px; padding: 9px 16px; border: 0; background: transparent; color: var(--color-text); font-family: inherit; text-align: left; }
.st-plegable h3 button > span { flex: 1; min-width: 0; }
.st-plegable h3 svg { flex: none; color: var(--color-subtle); }
.st-plegable h3 b { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; line-height: 1.4; }
.st-plegable h3 small { display: block; font-size: 13px; font-weight: 400; line-height: 1.4; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.st-plegable .st-flecha { transition: transform 180ms ease; }
.st-plegable[data-abierta] .st-flecha { transform: rotate(180deg); }
.st-plegable > .sa-formulario { padding: 4px 16px 20px; }
@media (hover: hover) { .st-plegable h3 button:hover { background: var(--color-surface); } }
.st-grupo { display: flex; flex-direction: column; gap: 14px; padding-top: 16px; border-top: 1px solid var(--color-border); }
.st-opciones { display: flex; flex-wrap: wrap; gap: 6px; }
.st-opciones button { height: var(--sa-boton-chico); padding: 0 12px; border: 1px solid var(--color-border-strong); border-radius: 8px; background: var(--color-bg); color: var(--color-body); font-family: inherit; font-size: 13.5px; font-weight: 500; }
.st-opciones button[aria-checked="true"] { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--chip-primary-fg); font-weight: 600; }
.st-orden { list-style: none; margin: 0 -10px; padding: 0; }
.st-orden > li + li { border-top: 1px solid var(--color-border); }
.st-orden[data-preguntas] { margin: 0; }
.st-orden[data-preguntas] > li { display: flex; flex-direction: column; gap: 12px; padding: 16px 0; }
.st-orden[data-preguntas] > li:first-child { padding-top: 0; }
.st-grilla { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 28px 20px; }
.st-tarjeta { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.st-tarjeta > :first-child { height: 132px !important; }
.st-tarjeta[data-en-uso] > :first-child { outline: 2px solid var(--color-primary); outline-offset: 3px; }
.st-tarjeta h4 { display: flex; align-items: center; gap: 8px; margin: 0 0 2px; font-size: 14.5px; font-weight: 600; color: var(--color-text); }
.st-tarjeta .st-botones { margin-top: auto; }
.st-botones { display: flex; flex-wrap: wrap; gap: 6px; }
.st-cabeza { display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; flex-wrap: wrap; }
.st-cabeza > div { flex: 1 1 320px; }
.st-lista { list-style: none; margin: 0; padding: 0; }
.st-lista > li { display: flex; align-items: center; gap: 10px 16px; flex-wrap: wrap; padding: 13px 20px; border-top: 1px solid var(--color-border); }
.st-lista > li > div:nth-child(2) { flex: 1 1 220px; min-width: 0; }
.st-lista > li[data-apagada] > :not(.st-botones) { opacity: 0.6; }
.st-lista b { display: flex; align-items: baseline; gap: 4px 12px; flex-wrap: wrap; font-size: 14px; font-weight: 600; line-height: 1.4; color: var(--color-text); }
.st-lista small { display: block; margin-top: 2px; font-size: 13px; line-height: 1.45; color: var(--color-muted); }
.st-dia { display: grid; justify-items: center; width: 44px; flex: none; text-align: center; }
.st-dia span { font-size: 12.5px; font-weight: 500; line-height: 1.2; color: var(--color-muted); }
.st-dia strong { font-size: 21px; font-weight: 600; line-height: 1.15; letter-spacing: -0.02em; color: var(--color-text); }
.st-dia em { font-style: normal; font-size: 12px; line-height: 1.25; color: var(--color-muted); }
.st-terminadas { border-top: 1px solid var(--color-border); }
.st-terminadas summary { padding: 13px 20px; font-size: 13.5px; font-weight: 500; color: var(--color-muted); cursor: pointer; }
.st-aviso { position: fixed; left: 50%; bottom: calc(24px + var(--sa-barra-abajo, 0px)); transform: translateX(-50%); z-index: 96; max-width: min(560px, calc(100vw - 32px)); padding: 12px 18px; border-radius: 12px; background: var(--color-text); color: var(--color-bg); font-size: 14px; font-weight: 500; line-height: 1.4; box-shadow: var(--shadow-card-hover); animation: sitioAviso 220ms ease-out; }
/* Cuánto va de cuánto: una barra fina con sus dos números. */
.sa-medidor { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px 12px; align-items: baseline; font-size: 13.5px; color: var(--color-body); }
.sa-medidor > b { font-weight: 500; color: var(--color-text); min-width: 0; overflow-wrap: anywhere; }
.sa-medidor > span { color: var(--color-muted); font-size: 13px; text-align: right; }
.sa-medidor > div { grid-column: 1 / -1; height: 6px; border-radius: 3px; background: var(--color-surface-alt); overflow: hidden; }
.sa-medidor > div > i { display: block; height: 100%; border-radius: 3px; background: var(--color-primary); }
.sa-medidor[data-tono="green"] > div > i { background: var(--color-success); }
.sa-medidor[data-tono="amber"] > div > i { background: var(--color-warning); }
.sa-medidor[data-tono="red"] > div > i { background: var(--color-error); }
.sa-medidor[data-tono="amber"] > span { color: var(--chip-warning-fg); font-weight: 600; }
.sa-medidor[data-tono="red"] > span { color: var(--chip-error-fg); font-weight: 600; }
/* El aviso que aparece abajo después de hacer algo: arriba de la barra del celular. */
.sa-flotante { position: fixed; left: 50%; bottom: calc(24px + var(--sa-barra-abajo, 0px)); transform: translateX(-50%); z-index: 9000; max-width: calc(100vw - 32px); }
.sa-solapas button em { font-style: normal; line-height: inherit; align-self: center; font-size: 12.5px; font-weight: 500; color: var(--color-muted); }
.sa-solapas button[aria-selected="true"], .sa-solapas button[aria-pressed="true"] { color: var(--color-text); font-weight: 600; }
.sa-solapas button[aria-selected="true"]::after, .sa-solapas button[aria-pressed="true"]::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; border-radius: 2px 2px 0 0; background: var(--color-primary); }
@media (hover: hover) { .sa-solapas button:hover { color: var(--color-text); } }
.sa-buscador { position: relative; flex: 1 1 260px; max-width: 420px; min-width: 0; }
.sa-buscador svg { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--color-subtle); pointer-events: none; }
.sa-buscador input { width: 100%; padding-left: 36px !important; }
.sa-herramientas { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sa-herramientas > .sa-empuja { margin-left: auto; }
/* En los teléfonos más angostos, tres listas no entran de a dos sin cortar el texto. */
/* En una tablet, el menú va en dos columnas en vez de estirarse de punta a punta. */
@media (min-width: 700px) and (max-width: ${ANCHO_APP}px) {
  .sa-panel .sa-menu { display: block; columns: 2; column-gap: 16px; }
  .sa-panel .sa-grupo { break-inside: avoid; margin: 0 0 22px; }
}
/* En los teléfonos más angostos la flecha le deja su lugar al texto: la fila entera se toca igual. */
@media (max-width: 372px) { .sa-panel .sa-tres > select { flex-basis: 100% !important; } .sa-panel .sa-fila > .sa-flecha { display: none; } }
@media (max-width: 388px) { .sa-panel .sa-herramientas select { padding-left: 10px !important; padding-right: 24px !important; background-position: right 7px center !important; } }
@media (min-width: 769px) { .sa-tres { flex-wrap: nowrap; } .sa-tres > select { flex: 1 1 0; min-width: 0; max-width: 260px; } }

/* ─── Avisos, vacíos, carga ────────────────────────────────────────────────── */
.sa-aviso { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 12px 16px; border-radius: 10px; font-size: 14px; line-height: 1.45; background: var(--color-surface); color: var(--color-body); }
.sa-aviso[data-tono="red"] { background: var(--color-error-bg); color: var(--chip-error-fg); }
.sa-aviso[data-tono="green"] { background: var(--color-success-bg); color: var(--chip-success-fg); }
.sa-aviso[data-tono="amber"] { background: var(--color-warning-bg); color: var(--chip-warning-fg); }
.sa-carga { display: grid; gap: 14px; padding: 20px; }
.sa-carga i { display: block; height: 14px; border-radius: 6px; background: var(--color-surface-alt); animation: sa-late 1.4s ease-in-out infinite; }
@keyframes sa-late { 50% { opacity: 0.45; } }

/* ─── Cuadros ──────────────────────────────────────────────────────────────── */
.sa-velo { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 16px; background: rgba(12,15,20,0.44); animation: sa-aparece 140ms ease-out; }
.sa-cuadro { max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px); overflow-y: auto; background: var(--color-bg); border-radius: 16px; box-shadow: var(--shadow-card-hover); font-size: 14px; color: var(--color-body); font-variant-numeric: tabular-nums; animation: sa-entra 180ms cubic-bezier(0.2, 0.8, 0.2, 1); }
.sa-cuadro-cab { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 16px 10px 24px; background: var(--color-bg); }
.sa-cuadro-cab h3 { margin: 0; font-size: 21px; font-weight: 800; letter-spacing: -0.035em; line-height: 1.2; color: var(--color-text); }
.sa-cuadro-x { display: grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 50%; background: var(--color-surface-alt); color: var(--color-muted); flex: none; }
.sa-cuadro-cuerpo { padding: 8px 24px 24px; }
.sa-acciones { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
@keyframes sa-aparece { from { opacity: 0; } }
@keyframes sa-entra { from { opacity: 0; transform: translateY(8px) scale(0.985); } }
@keyframes sa-sube { from { transform: translateY(100%); } }

/* «Notificaciones», adentro de la app: las que llegaron, por día, y cuáles quiere cada uno. */
.sa-notificaciones { display: grid; gap: 24px; align-content: start; min-height: min(420px, 60vh); }
.sa-este-telefono { display: grid; gap: 12px; padding: 16px; border-radius: 14px; background: var(--color-surface); }
.sa-este-telefono > b { font-size: 16px; font-weight: 600; line-height: 1.35; color: var(--color-text); }
.sa-este-telefono > .sa-parrafo { margin-top: -8px; }
.sa-avisos h4 { margin: 0 0 4px; font-size: 13.5px; font-weight: 600; color: var(--color-muted); }
.sa-avisos .st-interruptor { padding: 10px 0; }
.sa-recibido { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 14px; width: 100%; padding: 12px 0; border: 0; background: transparent; font-family: inherit; text-align: left; overflow-wrap: anywhere; }
.sa-recibido + .sa-recibido { border-top: 1px solid var(--color-border); }
.sa-recibido b { font-size: 14.5px; font-weight: 600; line-height: 1.4; color: var(--color-text); }
.sa-recibido time { grid-column: 2; grid-row: 1; font-size: 13px; line-height: 1.55; color: var(--color-muted); }
.sa-recibido span { grid-column: 1 / -1; grid-row: 2; font-size: 14px; line-height: 1.45; color: var(--color-muted); }

/* La invitación a activarlas (avisos/Invitacion.tsx): el horizonte de Órbita, con las notificaciones como se ven en el teléfono. */
.sa-con-portada { display: block; padding: 0; background: ${CIELO.fondo}; }
.sa-cuadro:has(> .sa-con-portada) { background: linear-gradient(${CIELO.fondo} 60px, var(--color-bg) 60px); }
.sa-con-portada .sa-cuadro-x { position: absolute; top: 12px; right: 12px; background: rgba(255,255,255,0.14); color: #fff; }
.sa-invitacion-cielo { position: relative; isolation: isolate; display: grid; align-content: center; gap: 8px; height: 262px; padding: 46px 24px 62px; overflow: hidden; }
.sa-invitacion-cielo .sa-horizonte { --flecha: 26px; --anillo: 15px; --suelo: var(--color-bg); }
.sa-ejemplo { display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; column-gap: 11px; align-items: center; padding: 10px 13px 10px 10px; border-radius: 16px; background: #F7F9FD; color: #0F131A; box-shadow: 0 8px 22px rgba(3,8,22,0.42); }
.sa-ejemplo img { grid-row: 1 / 3; width: 36px; height: 36px; border-radius: 9px; }
.sa-ejemplo b { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 14px; font-weight: 650; line-height: 1.35; }
.sa-ejemplo time { font-size: 12.5px; line-height: 1.5; color: #66707F; }
.sa-ejemplo span { grid-column: 2 / -1; font-size: 14px; line-height: 1.35; color: #343C49; }
.sa-invitacion { margin: 2px 0 22px; text-wrap: pretty; }
.sa-invitacion h3 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.04em; line-height: 1.15; color: var(--color-text); }
.sa-invitacion p { margin: 8px 0 0; font-size: 15.5px; line-height: 1.5; color: var(--color-body); }
.sa-invita-la-web { position: fixed; top: 0; left: 0; width: 1px; height: 1px; pointer-events: none; }
/* El cartel de novedades: el mismo cielo, más bajo, con el ícono de la app. */
.sa-novedades-cielo { justify-items: center; height: 176px; padding-block: 0 34px; }
/* El satélite, más atrás en la misma órbita: en su lugar de siempre lo tapa el ícono. */
.sa-novedades-cielo .sa-horizonte i { left: 24%; top: calc(100% - var(--flecha) * 0.741 - var(--anillo) * 4.85); }
.sa-novedades-cielo img { width: 68px; height: 68px; border-radius: 16px; box-shadow: 0 10px 28px rgba(3,8,22,0.5); }
.sa-novedades { display: grid; gap: 18px; margin: 0 0 14px; padding: 0; list-style: none; }
.sa-novedades li { display: grid; grid-template-columns: 26px minmax(0, 1fr); column-gap: 14px; row-gap: 1px; }
.sa-novedades svg { grid-row: 1 / 3; margin-top: 1px; color: var(--color-primary); }
.sa-novedades b { font-size: 16px; font-weight: 650; line-height: 1.35; color: var(--color-text); }
.sa-novedades span { font-size: 14.5px; line-height: 1.45; color: var(--color-body); text-wrap: pretty; }
/* En un teléfono chico la lista se desplaza y el botón queda siempre a la vista. */
.sa-novedades + .sa-acciones { position: sticky; bottom: 0; margin: 0 -4px -24px; padding: 12px 4px 24px; background: var(--color-bg); }

/* ─── Resumen ──────────────────────────────────────────────────────────────── */
/* Resumen arranca en el cielo, con el número del mes, y sigue en el planeta, que es la hoja (los anillos están en ./cielo.ts). */
.sa-achica { font-size: calc(1em * var(--achica)); }
.sa-cielo { position: relative; isolation: isolate; min-width: 0; background: ${CIELO.fondo}; color: ${CIELO.tinta}; overflow: hidden; }
.sa-cielo-cifra span, .sa-cielo-datos dt { display: block; font-size: 15px; font-weight: 500; color: ${CIELO.tintaSuave}; }
.sa-cielo-cifra strong { display: block; margin-top: 6px; font-size: clamp(52px, 5.6vw, 84px); font-weight: 800; line-height: 1; letter-spacing: -0.05em; font-variant-numeric: normal; white-space: nowrap; }
.sa-signo { font-style: normal; font-weight: 600; font-size: 0.56em; letter-spacing: 0; margin-right: 0.12em; vertical-align: 0.42em; opacity: 0.72; }
.sa-cielo .sa-signo { opacity: 1; color: #90A9E2; }
.sa-cielo-cifra p { margin: 10px 0 0; font-size: 14px; color: ${CIELO.tintaSuave}; }
.sa-cielo-datos { display: flex; flex-wrap: wrap; gap: 14px 36px; margin: 34px 0 0; }
.sa-cielo-datos dd { margin: 2px 0 0; font-size: 26px; font-weight: 800; line-height: 1.15; letter-spacing: -0.04em; font-variant-numeric: normal; }
.sa-cielo-datos .sa-signo { font-size: 0.66em; vertical-align: 0.28em; }
.sa-cielo-grafico { min-width: 0; align-self: end; }
.sa-cielo-grafico > p { margin: 0 0 10px; font-size: 13px; color: ${CIELO.tintaSuave}; }
.sa-cielo .sa-segmentos { display: flex; margin-bottom: 16px; background: #131F3E; }
.sa-cielo .sa-segmentos button { color: ${CIELO.tintaSuave}; }
.sa-cielo .sa-segmentos button[aria-pressed="true"], html.dark .sa-cielo .sa-segmentos button[aria-pressed="true"] { background: #fff; color: ${CIELO.fondo}; box-shadow: none; }
.sa-atender { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); margin: 0; padding: 0; list-style: none; }
.sa-atender button { display: flex; align-items: center; gap: 18px; width: 100%; height: 100%; padding: 6px 24px 6px 0; border: 0; background: transparent; color: inherit; font-family: inherit; text-align: left; }
.sa-atender li + li button { padding-left: 28px; box-shadow: inset 1px 0 0 var(--color-border); }
.sa-atender b { min-width: 1ch; font-size: 52px; font-weight: 800; letter-spacing: -0.06em; line-height: 0.92; font-variant-numeric: normal; color: var(--color-text); }
.sa-atender span { min-width: 0; font-size: 15px; font-weight: 600; line-height: 1.35; letter-spacing: -0.01em; color: var(--color-text); }
.sa-atender small { display: block; margin-top: 1px; font-size: 14px; font-weight: 500; letter-spacing: 0; color: var(--color-primary); }
.sa-atender svg { display: none; }
@media (hover: hover) { .sa-atender button:hover small { text-decoration: underline; text-underline-offset: 3px; } }
.sa-titulo { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.04em; line-height: 1.25; color: var(--color-text); }
.sa-dos-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 40px 56px; }
.sa-ancho-y-lado { display: grid; grid-template-columns: minmax(0, 8fr) minmax(280px, 5fr); gap: 40px 56px; align-items: start; }
.sa-apilada { display: flex; gap: 3px; height: 12px; }
.sa-apilada i { display: block; min-width: 4px; border-radius: 3px; }
.sa-leyenda { display: flex; flex-wrap: wrap; gap: 6px 20px; margin: 12px 0 0; padding: 0; list-style: none; font-size: 13.5px; color: var(--color-body); }
.sa-leyenda li { display: inline-flex; align-items: center; gap: 7px; }
.sa-leyenda i { width: 9px; height: 9px; border-radius: 3px; flex: none; }
.sa-leyenda b { font-weight: 600; color: var(--color-text); }
.sa-reparto { display: grid; grid-template-columns: fit-content(46%) minmax(40px, 1fr) auto; gap: 0 14px; align-items: center; font-size: 14px; }
.sa-reparto > div { display: contents; }
.sa-reparto span { padding: 7px 0; color: var(--color-body); line-height: 1.35; }
.sa-reparto u { display: block; height: 8px; border-radius: 3px; background: var(--color-surface-alt); text-decoration: none; overflow: hidden; }
.sa-cielo .sa-sin-barras { min-height: 160px; border-color: rgba(183,201,240,0.4); color: ${CIELO.tintaSuave}; }
.sa-sin-barras { margin: 0; padding: 22px 0 26px; border-top: 1px solid var(--color-border); font-size: 14px; color: var(--color-muted); }
.sa-conteo { position: relative; }
.sa-conteo p { position: absolute; left: 0; z-index: 1; margin: 0; font-size: 14px; color: var(--color-body); pointer-events: none; }
.sa-conteo i { position: absolute; left: 0; right: 0; height: 1px; background: repeating-linear-gradient(90deg, var(--color-border-strong) 0 4px, transparent 4px 11px); }
.sa-conteo p b { margin-right: 4px; font-size: 24px; font-weight: 800; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; color: var(--color-text); }
/* Los mismos puntos sobre el cielo de Resumen (lo que ve quien no tiene facturación). */
.sa-cielo .sa-conteo p { color: ${CIELO.tintaSuave}; }
.sa-cielo .sa-conteo p b { color: ${CIELO.tinta}; }
.sa-cielo .sa-conteo i { background: repeating-linear-gradient(90deg, rgba(183,201,240,0.4) 0 4px, transparent 4px 11px); }
.sa-reparto u i { display: block; height: 100%; border-radius: 3px; }
.sa-reparto:not([data-partes]) u { background: transparent; }
.sa-reparto b { font-weight: 600; color: var(--color-text); text-align: right; }
.sa-reparto b small { display: inline-block; width: 4.2ch; margin-left: 6px; font-size: 13px; font-weight: 400; color: var(--color-muted); }

/* ─── Piezas sueltas ───────────────────────────────────────────────────────── */
@media (min-width: 769px) { .sa-solo-celu { display: none !important; } }
@media (min-width: ${ANCHO_APP + 1}px) { .sa-solo-app { display: none !important; } }
.sa-pantalla { display: flex; flex-direction: column; gap: 28px; }
.sa-resumen { gap: 48px; }
@media (min-width: ${ANCHO_APP + 1}px) {
  .sa-panel[data-seccion="resumen"] .sa-contenido { max-width: none; padding: 0 0 72px; }
  .sa-resumen { display: grid; column-gap: 0; grid-template-columns: [todo-start] minmax(40px, 1fr) [hoja-start] minmax(0, 1160px) [hoja-end] minmax(40px, 1fr) [todo-end]; }
  .sa-resumen > * { grid-column: hoja; min-width: 0; }
  .sa-resumen > .sa-cielo { --lado: max(40px, (100% - 1160px) / 2); grid-column: todo; grid-row: 1; display: grid; grid-template-columns: minmax(300px, 5fr) 8fr; gap: 20px 48px; padding: 104px var(--lado) 196px; margin-bottom: -26px; }
  .sa-resumen > .sa-encabezado { grid-row: 1; align-self: start; position: relative; z-index: 1; padding-top: 32px; pointer-events: none; }
  .sa-resumen > .sa-encabezado > * { pointer-events: auto; }
  .sa-resumen > .sa-encabezado h1 { color: #fff; }
  .sa-resumen > .sa-encabezado p { display: none; }
  .sa-resumen > .sa-encabezado .sa-segmentos { background: #131F3E; }
  .sa-resumen > .sa-encabezado .sa-segmentos button { color: ${CIELO.tintaSuave}; }
  .sa-resumen > .sa-encabezado .sa-segmentos button[aria-pressed="true"] { background: #fff; color: ${CIELO.fondo}; box-shadow: none; }
}
.sa-columna { display: flex; flex-direction: column; gap: 40px; min-width: 0; }
/* Los dos lados terminan a la misma altura: el último bloque de la columna toma lo que sobra. */
.sa-parejo { align-items: stretch; }
.sa-parejo > .sa-columna > :last-child { flex: 1; }
.sa-junto { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.sa-filtros { display: flex; flex-direction: column; gap: 10px; margin-bottom: -12px; }
.sa-lado-y-ancho { display: grid; grid-template-columns: minmax(280px, 5fr) minmax(0, 8fr); gap: 40px 56px; }
/* Al lado de un gráfico más alto, los datos sueltos bajan al pie de la tarjeta. */
.sa-lado-y-ancho > .sa-bloque:first-child, .sa-lado-y-ancho > .sa-bloque:first-child > .sa-bloque-cuerpo { display: flex; flex-direction: column; }
.sa-lado-y-ancho > .sa-bloque:first-child > .sa-bloque-cuerpo { flex: 1; }
.sa-lado-y-ancho > .sa-bloque:first-child .sa-datos { margin-top: auto; padding-top: 18px; }
.sa-apagado { color: var(--color-subtle); }
.sa-numero, .sa-fuerte { font-weight: 500; color: var(--color-text); }
.sa-fuerte { overflow-wrap: anywhere; }
.sa-monto { font-weight: 600; color: var(--color-text); white-space: nowrap; }
.sa-ojo { font-style: normal; color: var(--chip-warning-fg); }
.sa-link { color: var(--color-primary); text-decoration: none; white-space: nowrap; }
.sa-link:hover { text-decoration: underline; text-underline-offset: 3px; }
.sa-cuantos { font-size: 14px; font-weight: 500; color: var(--color-muted); }
.sa-varios { display: inline-flex; align-items: center; gap: 6px 8px; flex-wrap: wrap; }
.sa-varios.sa-al-final { display: flex; justify-content: flex-end; flex-wrap: nowrap; }
.sa-tabla .sa-dos[data-monto] small { max-width: none; }
/* Columnas de texto que no se afinan de más: si no entran, la tabla pasa a lista. */
.sa-columna-texto { display: block; min-width: 170px; }
.sa-columna-titulo { display: block; min-width: 128px; }
/* Tres acciones en cada fila, como texto: el borde aparece recién al pasar por encima. */
@media (min-width: 769px) {
  .sa-tabla .sa-al-final[data-quietas] { gap: 2px; margin-right: -9px; }
  .sa-panel[data-seccion="admins"] .sa-fila-pie[data-botones] { gap: 2px; margin-right: -9px; }
  .sa-panel[data-seccion="admins"] :is(.sa-al-final[data-quietas], .sa-fila-pie[data-botones]) button { border-color: transparent !important; background: transparent !important; font-weight: 500 !important; }
  .sa-panel[data-seccion="admins"] :is(.sa-al-final[data-quietas], .sa-fila-pie[data-botones]) button:first-child { color: var(--color-primary) !important; }
}
@media (min-width: 769px) and (hover: hover) { .sa-panel[data-seccion="admins"] :is(.sa-al-final[data-quietas], .sa-fila-pie[data-botones]) button:hover { border-color: var(--color-border-strong) !important; background: var(--color-bg) !important; } }
.sa-varios[data-apilado] { display: grid; justify-items: start; gap: 4px; overflow-wrap: anywhere; }
.sa-fila-pie { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 16px 14px; }
.sa-fila[data-imagen] + .sa-fila-pie { padding-left: 70px; }
.sa-fila-pie > .sa-precios { flex: 1; }
.sa-fila:has(+ .sa-fila-pie > .sa-precios) .sa-fila-detalle { white-space: normal; }
.sa-fila:has(+ .sa-fila-pie[data-botones]) .sa-fila-detalle { white-space: normal; overflow-wrap: anywhere; }
@media (max-width: 768px) {
  /* En el teléfono son textos en un solo renglón: tres botones con borde ocupaban dos. */
  .sa-fila:has(+ .sa-fila-pie[data-botones]) { padding-bottom: 2px; }
  .sa-fila:has(+ .sa-fila-pie[data-botones]) .sa-fila-detalle { font-size: 13.5px; }
  .sa-fila-pie[data-botones] { padding: 0 16px 4px; gap: 0 12px; }
  .sa-fila[data-imagen] + .sa-fila-pie[data-botones] { padding-left: 70px; }
  .sa-fila[data-imagen] + .sa-fila-pie[data-botones]:has(> button:nth-child(3)) { padding-left: 16px; justify-content: space-between; }
  .sa-fila-pie[data-botones] > button { min-height: 44px; padding: 0 !important; border: 0 !important; background: transparent !important; font-size: clamp(13px, 3.7vw, 14.5px) !important; font-weight: 500 !important; }
  .sa-fila-pie[data-botones] > button:first-child { color: var(--color-primary) !important; }
}
.sa-fila:has(+ .sa-fila-pie) { min-height: 0; padding-bottom: 10px; }
/* El pie con el estado a la izquierda y la acción a la derecha. */
.sa-fila-pie[data-botones] > .sa-estado:first-child { align-self: center; margin-right: 6px; }
.sa-fila-pie[data-botones] > .sa-estado + button { margin-left: auto; }
@media (max-width: 768px) { .sa-fila-pie[data-botones] > .sa-estado + button { color: var(--color-primary) !important; } }
.sa-quien .sa-etiqueta { margin-left: 8px; height: 20px; padding: 0 7px; font-size: 12px; vertical-align: 1px; }
.sa-apilado { display: inline-flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.sa-nota { margin: 0; font-size: 13px; font-weight: 400; line-height: 1.5; color: var(--color-muted); text-wrap: pretty; }
.sa-nota.sa-separada { margin-top: 16px; }
.sa-datos { margin: 18px 0 0; }
.sa-datos > div { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; padding: 9px 0; border-top: 1px solid var(--color-border); font-size: 14px; }
.sa-datos > div:last-child { padding-bottom: 0; }
.sa-datos dt { color: var(--color-body); }
.sa-datos dd { margin: 0; font-weight: 600; color: var(--color-text); text-align: right; }
.sa-parrafo { margin: 0; font-size: 14px; line-height: 1.55; color: var(--color-body); text-wrap: pretty; }
.sa-formulario { display: flex; flex-direction: column; gap: 16px; }
.sa-cifra { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; margin: 0 0 16px; }
.sa-cifra strong { font-size: 52px; font-weight: 800; line-height: 0.95; letter-spacing: -0.06em; font-variant-numeric: normal; color: var(--color-text); }
.sa-cifra span { font-size: 14px; color: var(--color-muted); }
.sa-redondo { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; background: var(--color-primary-bg); color: var(--color-primary); }
.sa-detalle-log { display: block; font-size: 13px; line-height: 1.45; }
.sa-detalle-log > span { display: block; overflow-wrap: anywhere; }
.sa-tabla .sa-detalle-log { min-width: 230px; }
.sa-detalle-log i { display: inline-block; font-style: normal; color: var(--color-muted); }
.sa-detalle-log i::first-letter { text-transform: uppercase; }
.sa-fila-detalle .sa-detalle-log { white-space: normal; }
.sa-con-indice { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 32px; align-items: start; }
/* La lista se recorre sola y lo elegido queda siempre a la vista, al lado. */
.sa-indice { position: sticky; top: 24px; display: flex; flex-direction: column; gap: 18px; max-height: calc(100vh - 48px); max-height: calc(100dvh - 48px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--color-border-strong) transparent; padding-right: 6px; }
.sa-indice h2 { margin: 0 0 4px; padding: 0 10px; font-size: 12.5px; font-weight: 500; color: var(--color-subtle); }
.sa-indice button { display: block; width: 100%; padding: 7px 10px; border: 0; border-radius: 8px; background: transparent; color: var(--color-body); font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1.35; text-align: left; }
.sa-indice button[aria-pressed="true"] { background: var(--color-primary-bg); color: var(--chip-primary-fg); font-weight: 600; }
@media (hover: hover) { .sa-indice button:not([aria-pressed="true"]):hover { background: var(--color-surface); } }
.sa-indice-chico { display: none; }

/* La ficha de un negocio. */
.sa-volver { display: inline-flex; align-items: center; gap: 4px; margin: -10px 0 14px -5px; padding: 4px 8px 4px 0; border: 0; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1.4; }
@media (hover: hover) { .sa-volver:hover { color: var(--color-text); } }
.sa-ficha-cab { display: flex; align-items: center; gap: 20px; padding: 4px 0 4px 4px; }
.sa-ficha-cab > div { min-width: 0; }
.sa-ficha-cab h1 { margin: 0; font-size: 40px; font-weight: 800; line-height: 1.05; letter-spacing: -0.052em; color: var(--color-text); }
.sa-ficha-cab p { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 16px; margin: 6px 0 0; font-size: 14px; }
.sa-ficha-cab .sa-link { display: inline-flex; align-items: center; gap: 5px; }
.sa-ficha-cab small { display: block; margin-top: 3px; font-size: 13.5px; color: var(--color-muted); }
.sa-ficha { display: grid; grid-template-columns: minmax(0, 1fr) 328px; gap: 40px 56px; align-items: start; }
.sa-ficha-ancho, .sa-ficha-lado { order: 2; display: flex; flex-direction: column; gap: 40px; min-width: 0; }
.sa-ficha-entera { grid-column: 1 / -1; min-width: 0; }
.sa-ficha-google .sa-dos-col { gap: 32px; align-items: start; }
@media (min-width: 901px) {
  .sa-ficha-google .sa-renglones { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 0 32px; }
  .sa-ficha-google .sa-renglon { align-items: flex-start; }
  .sa-ficha-google .sa-renglon + .sa-renglon { border-top: 0; }
}
.sa-ficha-numeros .sa-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
@media (min-width: 769px) and (max-width: 1100px) { .sa-ficha-numeros .sa-kpi { padding: 16px 14px; } .sa-ficha-numeros .sa-kpi-valor { font-size: 22px; } }
@media (min-width: 901px) and (max-width: 980px) { .sa-ficha-numeros .sa-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.sa-plan strong { display: block; font-size: 36px; font-weight: 800; letter-spacing: -0.05em; line-height: 1.05; font-variant-numeric: normal; color: var(--color-text); }
.sa-plan span { display: block; margin-top: 4px; font-size: 14px; line-height: 1.45; color: var(--color-muted); }
.sa-separada { margin-top: 18px; }
.sa-subtitulo { margin: 0 0 2px; font-size: 14px; font-weight: 600; color: var(--color-text); }
.sa-renglon { display: flex; align-items: center; gap: 12px; padding: 10px 0; font-size: 14px; }
.sa-renglon + .sa-renglon { border-top: 1px solid var(--color-border); }
.sa-renglones { margin: -10px 0; }
.sa-renglon > div { flex: 1; min-width: 0; }
.sa-renglon b { display: block; font-weight: 500; line-height: 1.4; color: var(--color-text); overflow-wrap: anywhere; }
.sa-renglon small { display: block; font-size: 13px; line-height: 1.4; color: var(--color-muted); overflow-wrap: anywhere; }
.sa-falta { font-weight: 500; color: var(--chip-error-fg); }
.sa-administrar button { display: block; width: 100%; padding: 11px 0; border: 0; border-top: 1px solid var(--color-border); background: transparent; color: var(--color-primary); font-family: inherit; font-size: 14px; font-weight: 550; line-height: 1.35; text-align: left; }
.sa-administrar button:first-child { border-top: 0; }
.sa-administrar button small { display: block; margin-top: 1px; font-size: 13px; font-weight: 400; color: var(--color-muted); }
.sa-administrar button.sa-peligro { color: var(--chip-error-fg); }
@media (hover: hover) { .sa-administrar button:hover { text-decoration: underline; text-underline-offset: 3px; } .sa-administrar button:hover small { text-decoration: none; display: inline-block; width: 100%; } }
.sa-resenas article + article { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--color-border); }
.sa-resenas p { margin: 0; font-size: 14.5px; line-height: 1.5; color: var(--color-text); }
.sa-resenas small { display: block; margin-top: 3px; font-size: 13px; color: var(--color-muted); }
.sa-resenas small b { font-weight: 500; color: var(--color-body); }

/* Soporte: la bandeja. */
.sa-consulta { min-width: 260px; max-width: 460px; }
@media (min-width: 1401px) { .sa-consulta { max-width: 528px; } }
.sa-consulta b { display: block; color: var(--color-text); line-height: 1.35; }
.sa-consulta small { display: block; margin-top: 1px; font-size: 13px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sa-consulta small span { margin-right: 8px; color: var(--color-subtle); }
.sa-hora { font-size: 13px; color: var(--color-muted); white-space: nowrap; }
.sa-salud { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--color-muted); white-space: nowrap; }
.sa-paginas { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; min-height: 32px; padding: 14px 0 0; font-size: 13px; color: var(--color-muted); }
.sa-con-aire { padding-top: 8px; }
.sa-filtros:has(> .sa-con-aire) { margin-bottom: -4px; }
.sa-vacia strong { display: block; font-size: 15px; font-weight: 600; color: var(--color-text); }
.sa-vacia p { max-width: 52ch; margin: 4px auto 0; line-height: 1.5; }
.sa-codigo { padding: 1px 5px; border-radius: 5px; background: var(--color-surface-alt); font-family: "Geist Mono", ui-monospace, monospace; font-size: 0.92em; overflow-wrap: anywhere; }
.sa-comentarios { padding: 20px 20px 6px; border-top: 1px solid var(--color-border); }
.sa-comentarios h3 { margin: 0 0 4px; font-size: 14px; font-weight: 600; color: var(--color-text); }
.sa-comentarios article { padding: 12px 0; }
.sa-comentarios article + article { border-top: 1px solid var(--color-border); }
.sa-comentarios p { margin: 0; font-size: 14.5px; line-height: 1.5; color: var(--color-text); white-space: pre-wrap; overflow-wrap: anywhere; }
.sa-comentarios small { display: flex; align-items: center; gap: 5px; margin-top: 4px; font-size: 13px; color: var(--color-muted); }
.sa-comentarios small svg { flex: none; }

/* ─── La cuenta de demostración (la que revisan Apple y Google) ────────────── */
.sa-demo { position: sticky; top: 0; z-index: 29; padding: 7px 16px; text-align: center; font-size: 13px; line-height: 1.4; font-weight: 500; color: var(--chip-warning-fg); background-color: var(--color-bg); background-image: linear-gradient(var(--color-warning-bg), var(--color-warning-bg)); border-bottom: 1px solid var(--color-border); }
.sa-demo strong { font-weight: 700; }
html:has(.sa-demo) { scroll-padding-top: 48px; }

/* Lo que queda a la vista después de un «Ahora no» (avisos/Invitacion.tsx). */
.sa-franja { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 6px 24px; border: 0; background: var(--color-primary-bg); color: var(--chip-primary-fg); font-family: inherit; font-size: 14px; font-weight: 500; line-height: 1.35; text-align: left; }
.sa-franja svg { flex: none; }
.sa-franja span { flex: 1; min-width: 0; }
.sa-franja b { font-weight: 700; }

/* ═══ Como aplicación: teléfonos y tabletas paradas ═════════════════════════ */
@media (max-width: ${ANCHO_APP}px) {
  :root:has(.sa-panel) { --sa-barra-abajo: calc(58px + env(safe-area-inset-bottom, 0px)); }
  .sa-panel { display: block; }
  .sa-barra {
    position: sticky; top: 0; z-index: 30; display: flex; align-items: center; gap: 4px;
    min-height: 56px; padding: 6px 24px; background: var(--sa-suelo); color: var(--color-text);
    border-bottom: 1px solid transparent; transition: border-color 160ms ease;
  }
  .sa-barra[data-corrida="1"] { border-bottom-color: var(--color-border); }
  .sa-barra p { flex: 1; min-width: 0; margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.048em; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sa-atras { display: inline-flex; align-items: center; gap: 2px; height: 44px; margin-left: -10px; padding: 0 12px 0 4px; border: 0; background: transparent; color: var(--color-primary); font-family: inherit; font-size: 16px; font-weight: 500; line-height: 1; }
  .sa-yo { display: grid; place-items: center; width: 44px; height: 44px; margin-right: -6px; border: 0; background: transparent; padding: 0; }
  .sa-contenido { padding: 8px 24px calc(96px + env(safe-area-inset-bottom, 0px)); }
  .sa-encabezado h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .sa-encabezado p { margin: 0; }
  .sa-solo-escritorio, .sa-resumen > .sa-encabezado p { display: none !important; }
  .sa-resumen > .sa-encabezado { position: absolute; }

  .sa-pestanas {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 60; display: flex; justify-content: center;
    padding: 0 6px env(safe-area-inset-bottom, 0px); background: var(--color-bg); border-top: 1px solid var(--color-border);
  }
  .sa-pestanas button { position: relative; flex: 1; max-width: 132px; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; height: 54px; padding: 0; border: 0; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 12px; font-weight: 500; line-height: 1.2; letter-spacing: -0.005em; -webkit-tap-highlight-color: transparent; }
  .sa-pestanas button > span:last-child { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sa-pestanas .sa-pestana-ico { position: relative; display: grid; place-items: center; width: 28px; height: 26px; }
  .sa-pestanas button[aria-current="page"], .sa-pestanas button[aria-expanded="true"] { color: var(--color-primary); font-weight: 600; }
  .sa-pestanas .sa-cuenta-n { position: absolute; top: -5px; left: 20px; min-width: 19px; height: 19px; padding: 0 5px; font-size: 12px; background: #D0343A; color: #fff; box-shadow: 0 0 0 2px var(--color-bg); }

  /* El menú completo: una pantalla de la aplicación, no un cajón. */
  .sa-lateral {
    position: fixed; inset: 0; z-index: 50; width: auto; height: auto; border: 0; background: var(--color-surface);
    visibility: hidden; opacity: 0; transform: translateY(12px);
    transition: opacity 140ms ease, transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1), visibility 0s linear 200ms;
  }
  .sa-lateral.sa-abierto { visibility: visible; opacity: 1; transform: none; transition: opacity 140ms ease, transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1), visibility 0s; }
  .sa-lateral { overflow-y: auto; padding-bottom: calc(72px + env(safe-area-inset-bottom, 0px)); }
  .sa-marca { height: auto; min-height: 56px; padding: 6px 16px; position: sticky; top: 0; z-index: 2; background: var(--color-surface); }
  .sa-marca > :not(.sa-cerrar-menu):not(.sa-marca-mas) { display: none !important; }
  .sa-marca .sa-marca-mas { display: block; flex: 1; font-size: 28px; font-weight: 800; letter-spacing: -0.048em; }
  .sa-cerrar-menu { display: grid; place-items: center; width: 44px; height: 44px; margin-right: -8px; border: 0; background: transparent; color: var(--color-muted); }
  /* Quién sos va arriba, con las notificaciones de este teléfono; cerrar sesión, al final de todo, lejos del dedo. */
  .sa-pie, .sa-pie-caja { display: contents; }
  .sa-pie-caja > :is(.sa-persona, .sa-item, .sa-salir) { flex: none; width: auto; margin: 0 16px; border-radius: 14px; background: var(--color-bg); box-shadow: none; }
  .sa-pie-caja > .sa-persona { order: 1; margin-top: 4px; margin-bottom: 18px; }
  .sa-pie-caja > .sa-item { order: 1; margin-bottom: 18px; border-radius: 0 0 14px 14px; box-shadow: inset 0 1px 0 var(--color-border); }
  .sa-pie-caja > .sa-persona:has(+ .sa-item) { margin-bottom: 0; border-radius: 14px 14px 0 0; }
  .sa-pie-caja > .sa-salir { order: 3; margin-top: 22px; margin-bottom: 20px; }
  .sa-menu { order: 2; flex: none; overflow: visible; padding: 0 16px; }
  .sa-grupo + .sa-grupo { margin-top: 22px; }
  .sa-grupo h2 { padding: 0 4px 8px; font-size: 14px; color: var(--color-muted); }
  .sa-grupo > div { border-radius: 14px; background: var(--color-bg); overflow: hidden; }
  .sa-item { height: 50px; padding: 0 14px; gap: 14px; border-radius: 0; font-size: 16px; color: var(--color-text); }
  .sa-item + .sa-item { box-shadow: inset 0 1px 0 var(--color-border); }
  .sa-item[aria-current="page"] { background: var(--color-bg); box-shadow: none; color: var(--color-primary); }
  .sa-item + .sa-item[aria-current="page"] { box-shadow: inset 0 1px 0 var(--color-border); }
  .sa-item svg { width: 20px; height: 20px; }
  .sa-item > .sa-chevron { display: block; width: 16px; height: 16px; color: var(--color-border-strong); }
  .sa-persona { padding: 12px 14px; }
  .sa-persona b { font-size: 16px; }
  .sa-persona > div > div { font-size: 14px; }
  .sa-salir { display: flex; align-items: center; gap: 14px; width: 100%; height: 50px; padding: 0 14px; border-radius: 0; font-size: 16px; font-weight: 500; font-family: inherit; color: var(--chip-error-fg); }
  .sa-salir span { position: static; width: auto; height: auto; clip-path: none; }
  .sa-salir svg { width: 20px; height: 20px; }
  .sa-demo { top: 56px; font-size: 12.5px; }
  html:has(.sa-demo) { scroll-padding-top: 112px; }
  .sa-ancho-y-lado, .sa-lado-y-ancho, .sa-correo { grid-template-columns: minmax(0, 1fr); }
  .sa-volver { display: none; }
  /* En una sola columna los bloques de los dos lados se mezclan en el orden en que se leen. */
  .sa-ficha { display: flex; flex-direction: column; align-items: stretch; gap: 26px; }
  .sa-ficha-ancho, .sa-ficha-lado { display: contents; }
  .sa-con-indice { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .sa-indice { display: none; }
  .sa-indice-chico { display: block; width: 100%; }

  /* El número del mes ocupa el arranque de la pantalla, de borde a borde. */
  .sa-panel[data-seccion="resumen"] .sa-barra { background: ${CIELO.fondo}; color: #fff; border-color: transparent; }
  .sa-panel[data-seccion="resumen"] .sa-barra .sa-avatar { background: #1B2B55; color: #fff; }
  .sa-panel[data-seccion="resumen"] .sa-contenido { padding-top: 0; }
  .sa-cielo { margin: 0 -24px -6px; padding: 6px 24px 150px; }
  .sa-franja + .sa-contenido .sa-cielo { padding-top: 18px; }
  .sa-panel[data-seccion="resumen"] .sa-franja { background: ${CIELO.anillos[4]}; color: ${CIELO.tintaSuave}; }
  .sa-panel[data-seccion="resumen"] .sa-franja b { color: #fff; }
  .sa-cielo-grafico { margin-top: 24px; }
  .sa-cielo .sa-segmentos { width: max-content; max-width: 100%; }

}

/* ═══ Teléfonos ═════════════════════════════════════════════════════════════ */
@media (max-width: 768px) {
  .sa-barra { padding: 6px 16px; }
  .sa-abierto-bloque .sa-lista { border-bottom: 0; }
  :root:has(.sa-panel) { --sa-boton: 44px; --sa-boton-chico: 38px; --sa-campo: 46px; --sa-suelo: #F2F4F7; --sa-radio: 14px; }
  html.dark:has(.sa-panel) { --sa-suelo: #060A14; --color-bg: #0F1626; --color-border: #1D2740; }
  .sa-contenido { padding: 4px 16px calc(92px + env(safe-area-inset-bottom, 0px)); }
  :is(.sa-demo, .sa-franja) + .sa-contenido { padding-top: 16px; }
  :is(.sa-demo, .sa-franja) + .sa-contenido .sa-cielo { padding-top: 18px; }
  .sa-franja { padding: 6px 16px; }
  .sa-panel input, .sa-panel select, .sa-panel textarea { font-size: 16px !important; }
  .sa-panel { font-size: 15px; }

  .sa-encabezado { display: block; }
  .sa-encabezado > div:first-child { position: absolute; }
  .sa-encabezado p { display: none; }
  /* Sin acción a la vista, el encabezado no ocupa lugar: el nombre ya está en la barra. */
  .sa-encabezado:not(:has(> :nth-child(2))) { position: absolute; }
  /* La acción principal flota sobre la barra de abajo, al alcance del pulgar; la que casi no se usa va al final de la pantalla. */
  .sa-resumen .sa-encabezado { position: absolute; }
  .sa-encabezado[data-accion="flota"] { position: absolute; }
  .sa-encabezado[data-accion="flota"] > :nth-child(2) { position: fixed; right: 16px; bottom: calc(70px + env(safe-area-inset-bottom, 0px)); z-index: 40; height: 52px !important; padding: 0 20px 0 18px !important; border-radius: 26px !important; font-size: 16px !important; box-shadow: 0 8px 24px rgba(15,19,26,0.24), 0 2px 6px rgba(15,19,26,0.16); }
  .sa-encabezado[data-accion="final"] { order: 10; }
  /* Una acción secundaria va en la barra de arriba, al lado del título: no gasta un renglón. */
  .sa-encabezado[data-accion="barra"] { position: absolute; }
  .sa-encabezado[data-accion="barra"] > :nth-child(2) { position: fixed; top: 6px; right: 62px; z-index: 31; height: 44px !important; padding: 0 8px !important; border: 0 !important; background: transparent !important; color: var(--color-primary) !important; font-size: 15.5px !important; font-weight: 500 !important; }
  .sa-pantalla:has(> .sa-encabezado[data-accion="flota"]) { padding-bottom: 68px; }
  .sa-solo-compu { display: none !important; }

  /* Cada bloque: el título afuera y lo suyo en una hoja blanca. */
  .sa-bloque { border: 0; background: transparent; border-radius: 0; overflow: visible; }
  .sa-bloque-cab { padding: 0 4px 10px; }
  .sa-bloque-cab h2 { font-size: 20px; font-weight: 800; letter-spacing: -0.04em; }
  .sa-bloque-cab p { font-size: 14px; }
  .sa-bloque-cuerpo, .sa-bloque-cab + .sa-al-ras { padding: 16px; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .sa-bloque-cuerpo.sa-al-ras, .sa-bloque-cab + .sa-al-ras { padding: 0; }

  .sa-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 !important; border: 0; border-radius: var(--sa-radio); background: var(--color-bg); }
  .sa-kpi { padding: 14px 16px; }
  .sa-kpi:last-child:nth-child(odd), .sa-kpi-acento { grid-column: 1 / -1; }
  .sa-kpi-valor { font-size: 22px; margin-top: 3px; }
  .sa-kpi-acento .sa-kpi-valor { font-size: 30px; }

  /* Lista de verdad si la pantalla la definió; si no, cada fila en compacto. */
  .sa-tabla-marco[data-con-lista] { display: none; }
  .sa-lista { display: block; }
  .sa-tabla-marco:not([data-con-lista]) { overflow: visible; }
  .sa-tabla-marco:not([data-con-lista]) :is(table, tbody) { display: block; }
  .sa-tabla-marco:not([data-con-lista]) thead { display: none; }
  .sa-tabla-marco:not([data-con-lista]) tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 16px; padding: 14px 16px; }
  .sa-tabla-marco:not([data-con-lista]) tr + tr { box-shadow: inset 0 1px 0 var(--color-border); }
  .sa-tabla-marco:not([data-con-lista]) td { display: block; padding: 0 !important; border: 0 !important; text-align: left !important; overflow-wrap: anywhere; }
  .sa-tabla-marco:not([data-con-lista]) td::before { content: attr(data-col); display: block; margin-bottom: 1px; font-size: 13px; color: var(--color-muted); }
  .sa-tabla-marco:not([data-con-lista]) td:is([data-col=""], [data-principal])::before { content: none; }
  .sa-tabla-marco:not([data-con-lista]) td:is([data-principal], [data-ancha], [colspan]) { grid-column: 1 / -1; }
  .sa-tabla-marco:not([data-con-lista]) td:empty { display: none; }
  .sa-herramientas > .sa-empuja { flex: 1 1 100%; margin-left: 0; }
  .sa-titulo + .sa-nota { padding: 0 4px; }
  .sa-segmentos[data-muchas] { align-self: stretch; margin: 0 -16px; padding: 3px 16px; background: transparent; max-width: none; gap: 6px; }
  .sa-segmentos[data-muchas] button { flex: none; padding: 0 14px; background: var(--color-surface-alt); border-radius: 19px; }
  .sa-segmentos[data-muchas] button[aria-selected="true"] { background: var(--color-primary-bg); color: var(--chip-primary-fg); box-shadow: none; }
  .sa-tilde { padding: 11px 0; font-size: 15px; }
  .sa-tilde input { width: 20px; height: 20px; margin-top: 1px !important; }
  .sa-opciones[data-adentro] { padding-left: 30px; }
  .sa-conexion { border: 0; background: var(--color-bg); padding: 16px; }
  .sa-conexion[data-falta] { background: var(--color-primary-bg); padding: 18px 16px; }
  .sa-conexion:not([data-falta]) .sa-conexion-fila p { display: none; }
  .sa-redactar-fila { grid-template-columns: 58px minmax(0, 1fr); font-size: 15px; }
  .sa-redactar-fila :is(input, select) { height: 50px; font-size: 16px; }
  .sa-redactar textarea { min-height: 200px; font-size: 16px; }
  .sa-redactar-pie button { width: 100%; justify-content: center; }
  .sa-hoja { height: 400px; }
  .sa-primero { order: -1; }
  .sa-panel { --st-color: 34px; }
  .st-alternar ~ button.ds-hover { width: 44px !important; height: 42px !important; }
  .st-alternar button { height: 38px !important; min-width: 40px !important; font-size: 13.5px !important; }
  .sa-ficha-cab .sa-link { position: relative; }
  .sa-ficha-cab .sa-link::before { content: ''; position: absolute; inset: -12px 0; }
  .st-barra { padding: 14px; }
  .st-barra:not([data-pendiente]) { border: 0; }
  .st-barra > span { width: 100%; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; }
  .st-barra > span button { padding: 0 clamp(8px, 3vw, 12px) !important; font-size: clamp(13.5px, 3.7vw, 14.5px) !important; justify-content: center; }
  .st-barra > span button svg { display: none; }
  .st-caja, .st-plegables { border: 0; }
  .st-grilla { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .st-tarjeta { padding: 14px; border-radius: var(--sa-radio); background: var(--color-bg); }
  .st-lista > li { padding: 14px 16px; }
  .st-lista > li > .st-botones { width: 100%; }
  .st-cabeza > button { width: 100%; justify-content: center; }
  .sa-pie-bloque { padding: 14px 16px; font-size: 14px; }
  .sa-campos[data-tres] { gap: 10px; }
  .sa-campos[data-tres] > label { font-size: 13px !important; line-height: 1.3; }
  .sa-total, .sa-paginas { padding: 13px 16px; border-top: 1px solid var(--color-border); font-size: 14px; }

  .sa-herramientas { gap: 10px; }
  .sa-buscador { flex: 1 1 100%; max-width: none; }
  .sa-buscador input { border-color: transparent !important; background-color: var(--color-bg) !important; border-radius: 12px !important; }
  .sa-panel .sa-indice-chico { border-color: transparent !important; border-radius: 12px !important; }
  .sa-herramientas select { border-color: transparent !important; border-radius: 12px !important; flex: 1 1 40%; min-width: 0; padding-left: 12px !important; padding-right: 28px !important; background-position: right 9px center !important; }
  /* Se ven de 38 px pero se tocan de 44: la zona crece para arriba y para abajo sin mover nada. */
  .sa-segmentos button, .sa-solapas button { position: relative; }
  .sa-segmentos button::before, .sa-solapas button::before, :is(.sa-panel, .sa-cuadro) :is(button, a).ds-hover::before { content: ''; position: absolute; inset: -3px 0; }
  :is(.sa-panel, .sa-cuadro) :is(button, a).ds-hover::before { inset: -4px 0; }
  .sa-segmentos { display: flex; border-radius: 12px; }
  .sa-herramientas > .sa-segmentos { flex: 1 1 100%; }
  .sa-segmentos button { flex: 1; height: 38px; padding: 0 8px; font-size: 14.5px; border-radius: 9px; }
  .sa-solapas { gap: 8px; border: 0; margin: -3px -16px; padding: 3px 16px; }
  .sa-solapas button { height: 38px; padding: 0 14px; border-radius: 19px; background: var(--color-bg); font-size: 14.5px; }
  .sa-solapas button[aria-selected="true"], .sa-solapas button[aria-pressed="true"] { background: var(--color-text); color: var(--color-bg); }
  .sa-solapas button[aria-selected="true"] em, .sa-solapas button[aria-pressed="true"] em { color: inherit; opacity: 0.75; }
  .sa-solapas button[aria-selected="true"]::after, .sa-solapas button[aria-pressed="true"]::after { content: none; }

  /* Los cuadros suben desde abajo y se cierran con el pulgar. */
  .sa-velo { place-items: end center; padding: 0; }
  .sa-cuadro { width: 100% !important; max-height: 92vh; max-height: 92dvh; border-radius: 22px 22px 0 0; animation: sa-sube 240ms cubic-bezier(0.2, 0.8, 0.2, 1); padding-bottom: env(safe-area-inset-bottom, 0px); }
  .sa-cuadro-cab { padding: 22px 12px 8px 20px; }
  .sa-con-portada { padding: 0; }
  .sa-con-portada::before { z-index: 1; background: rgba(255,255,255,0.45) !important; }
  .sa-con-portada .sa-cuadro-x { top: 6px; right: 6px; margin: 0; background: transparent; }
  .sa-invitacion-cielo { padding-inline: 16px; }
  .sa-cuadro-cab::before { content: ''; position: absolute; top: 8px; left: 50%; width: 36px; height: 4px; margin-left: -18px; border-radius: 2px; background: var(--color-border-strong); }
  .sa-cuadro-x { width: 44px; height: 44px; background: transparent; }
  .sa-cuadro-cuerpo { padding: 8px 20px 24px; }
  .sa-avisos h4 { font-size: 14px; }
  .sa-recibido b { font-size: 16px; }
  .sa-recibido time { font-size: 14px; line-height: 1.6; }
  .sa-recibido span { font-size: 15px; }

  .sa-cuadro .sa-acciones { flex-direction: column-reverse; }
  .sa-cuadro .sa-acciones > button { width: 100%; height: 48px !important; border-radius: 12px !important; font-size: 16px !important; }

  .sa-cielo-grafico { margin-top: 0; }
  .sa-cielo .sa-segmentos { width: auto; }
  .sa-cielo { display: grid; gap: 18px; margin: 0 -16px -8px; padding: 2px 20px 122px; }
  .sa-cielo-cifra strong { margin-top: 2px; font-size: clamp(48px, 15vw, 66px); }
  .sa-cielo-cifra p { margin-top: 4px; font-size: 13.5px; }
  .sa-cielo-datos { margin-top: 14px; gap: 10px 28px; }
  .sa-cielo-datos dt { font-size: 13.5px; }
  .sa-cielo-datos dd { font-size: 21px; }
  .sa-atender { gap: 0; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .sa-atender button { min-height: 62px; padding: 12px 16px; border: 0; border-radius: 0; background: transparent; }
  .sa-atender li + li button { padding-left: 16px; box-shadow: inset 0 1px 0 var(--color-border); }
  .sa-atender b { min-width: 28px; font-size: 30px; }
  .sa-atender span { flex: 1; font-size: 16px; font-weight: 550; }
  .sa-atender svg { display: block; flex: none; color: var(--color-border-strong); }
  .sa-atender small { font-size: 14px; font-weight: 400; color: var(--color-muted); }
  .sa-titulo { font-size: 20px; padding: 0 4px; }
  .sa-dos-col { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .sa-ficha-cab { gap: 16px; padding: 2px 4px 0 8px; align-items: flex-start; }
  .sa-ficha-cab h1 { font-size: 24px; }
  .sa-ficha-cab p { gap: 2px 14px; margin-top: 4px; }
  .sa-ficha-numeros .sa-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sa-ficha-numeros .sa-kpi-acento .sa-kpi-valor { font-size: 32px; }
  .sa-administrar button { padding: 13px 0; font-size: 16px; }
  .sa-administrar button small { font-size: 14px; }
  .sa-renglon { padding: 11px 0; }
  .sa-renglones { margin: -11px 0; }
  .sa-renglon b { font-size: 15px; }
  .sa-junto .sa-empuja { flex: 1 1 100%; margin: 0; }
  .sa-resumen { gap: 26px; }
  .sa-columna, .sa-ancho-y-lado, .sa-lado-y-ancho { gap: 24px; }
  .sa-varios.sa-al-final { justify-content: flex-start; flex-wrap: wrap; }
}
@media (max-width: 339px) { .sa-grid { grid-template-columns: minmax(0, 1fr); } }

/* ═══ Cada teléfono, a su manera (solo adentro de la app) ═══════════════════ */
/* iPhone: el título de una pantalla de adentro va centrado y la barra es más baja. */
.sa-panel[data-app="ios"] .sa-pestanas button { height: 50px; font-size: 11.9px; }
.sa-panel[data-app="ios"] .sa-barra[data-adentro="1"] p { position: absolute; left: 110px; right: 110px; text-align: center; font-size: 17px; font-weight: 600; letter-spacing: -0.015em; }
.sa-panel[data-app="ios"] .sa-barra[data-adentro="1"] .sa-yo { margin-left: auto; }
/* Android: barra más alta con el ícono activo en una pastilla, y flecha en vez de «volver». */
.sa-panel[data-app="android"] .sa-pestanas button { height: 68px; gap: 4px; font-size: 12px; }
.sa-panel[data-app="android"] .sa-pestanas .sa-pestana-ico { width: 56px; height: 30px; border-radius: 15px; transition: background 160ms ease; }
.sa-panel[data-app="android"] .sa-pestanas button[aria-current="page"] .sa-pestana-ico, .sa-panel[data-app="android"] .sa-pestanas button[aria-expanded="true"] .sa-pestana-ico { background: var(--color-primary-bg); }
.sa-panel[data-app="android"] .sa-pestanas .sa-cuenta-n { left: 35px; top: -2px; }
.sa-panel[data-app="android"] .sa-atras { width: 44px; padding: 0; justify-content: center; color: inherit; }
.sa-panel[data-app="android"] .sa-atras span { display: none; }
.sa-panel[data-app="android"] .sa-barra p { font-size: 25px; }
.sa-panel[data-app="android"] :is(.sa-chevron, .sa-flecha) { display: none; }
.sa-panel[data-app="android"] { --sa-radio: 18px; }

@media (prefers-reduced-motion: reduce) {
  .sa-panel *, .sa-velo, .sa-cuadro, .sa-lateral { animation: none !important; transition: none !important; }
}
` + ESTILO_HORIZONTE + CIELO_DE_RESUMEN + ESTILO_CLIENTES + ESTILO_MENSAJES + ESTILO_MARKETING + ESTILO_COSTOS + ESTILO_PRODUCTO
