// Los roles de Turnos y sus permisos, para sembrar negocios de prueba (seed-turnos-prueba.ts).
//
// Es una copia de rolesDe() de apps/web/src/modules/turnos/datos/equipo.ts y de permisosDeCuenta() de
// datos/origen/cuentasApi.ts: el equipo se guarda armado en `datos.turnos.equipo` de la config, y un seed de la API no
// puede importar del frontend. Si allá cambia un rol de fábrica, acá se ve "ajustado" hasta que se copie.
import type { RubroTurnosApi } from '../src/onboarding/rubros-turnos';

export type Alcance = 'todo' | 'propio' | 'no';
const PERMISOS = [
  'agenda.ver', 'agenda.editar', 'clientes.ver', 'clientes.contacto', 'caja.cobrar', 'ganancias.ver', 'ganancias.liquidar',
  'reportes.ver', 'servicios.editar', 'equipo.editar', 'config.editar',
] as const;
export type Permisos = Record<(typeof PERMISOS)[number], Alcance>;

/** Una letra por permiso, en el orden de PERMISOS: t = todo, p = solo lo propio, n = no. */
const armar = (letras: string): Permisos =>
  Object.fromEntries(PERMISOS.map((id, i) => [id, letras[i] === 't' ? 'todo' : letras[i] === 'p' ? 'propio' : 'no'])) as Permisos;

const BASE = {
  dueno: armar('ttttttttttt'),
  encargado: armar('ttttttttttn'),
  recepcion: armar('tttttnnnnnn'),
  administracion: armar('tntttttt' + 'nnn'),
  atiende: armar('pppntpnnnnn'),
  atiendeSalud: armar('ppptnpnnnnn'),
  aprendiz: armar('pnpnnpnnnnn'),
  asistente: armar('tnnnnnnnnnn'),
};

export interface Rol {
  id: string; nombre: string; descripcion: string; deFabrica: boolean; fijo?: boolean; atiende: boolean; permisos: Permisos; cuentaRolId?: string;
}

type Extra = [id: string, nombre: string, descripcion: string, base: keyof typeof BASE, atiende: boolean];
const EXTRAS: Record<string, Extra[]> = {
  barberia: [['aprendiz', 'Aprendiz', 'Corta con supervisión. Ve su agenda y lo que le toca cobrar; no da turnos ni ve teléfonos.', 'aprendiz', true]],
  peluqueria: [
    ['colorista', 'Colorista', 'Hace color y mechas. Ve su agenda, sus clientes y su comisión.', 'atiende', true],
    ['asistente', 'Asistente', 'Lava, prepara y asiste. Ve la agenda del salón para saber quién sigue; sin precios ni ganancias.', 'asistente', false],
  ],
  estilista: [['asistente', 'Asistente', 'Te acompaña en los servicios. Ve la agenda para saber adónde y a qué hora; nada más.', 'asistente', false]],
  maquillaje: [['asistente', 'Asistente', 'Te acompaña en eventos y producciones. Ve la agenda; sin precios ni ganancias.', 'asistente', false]],
  estetica: [['masajista', 'Masajista', 'Atiende en cabina. Ve su agenda, sus clientes y su comisión.', 'atiende', true]],
  unas: [['aprendiz', 'Aprendiz', 'Atiende con supervisión. Ve su agenda y lo que le toca cobrar; no da turnos.', 'aprendiz', true]],
  pestanas: [['aprendiz', 'Aprendiz', 'Atiende con supervisión. Ve su agenda y lo que le toca cobrar; no da turnos.', 'aprendiz', true]],
  spa: [['cosmetologa', 'Cosmetóloga', 'Hace los tratamientos faciales. Ve su agenda, sus clientes y su comisión.', 'atiende', true]],
  tatuajes: [
    ['perforador', 'Perforador/a', 'Hace los piercings. Ve su agenda, sus clientes y su comisión.', 'atiende', true],
    ['aprendiz', 'Aprendiz', 'Tatúa con supervisión. Ve su agenda y lo que le toca cobrar; no da turnos.', 'aprendiz', true],
  ],
  'centro-medico': [['enfermeria', 'Enfermería', 'Asiste en los consultorios. Ve la agenda del centro; no da turnos ni ve la caja.', 'asistente', false]],
  clinica: [['enfermeria', 'Enfermería', 'Asiste en consultorios y estudios. Ve la agenda de la clínica; no da turnos ni ve la caja.', 'asistente', false]],
  odonto: [['asistente', 'Asistente dental', 'Prepara el sillón y asiste en la atención. Ve la agenda; no da turnos ni ve la caja.', 'asistente', false]],
};

/** Los roles de fábrica del rubro, como los arma el panel. */
export function rolesDe(r: Pick<RubroTurnosApi, 'key' | 'familia' | 'modo' | 'profesional'>): Rol[] {
  const salud = r.familia === 'salud';
  const c = salud ? 'pacientes' : 'clientes';
  const roles: Rol[] = [
    { id: 'dueno', nombre: 'Dueño/a', descripcion: 'Ve y puede todo. Es la cuenta con la que se creó el negocio.', deFabrica: true, fijo: true, atiende: r.modo === 'profesional', permisos: BASE.dueno },
    { id: 'encargado', nombre: 'Encargado/a', descripcion: 'Maneja el día a día cuando no estás: agenda, equipo y caja. No toca el sitio ni la suscripción.', deFabrica: true, atiende: false, permisos: BASE.encargado },
    {
      id: 'recepcion', nombre: salud ? 'Secretaría' : 'Recepción', deFabrica: true, atiende: false, permisos: BASE.recepcion,
      descripcion: salud ? 'Da los turnos, recibe a los pacientes y cobra. No ve ganancias ni cambia la configuración.' : `Atiende el mostrador y el teléfono: da turnos, recibe a los ${c} y cobra. No ve ganancias.`,
    },
    {
      id: 'profesional', nombre: r.profesional, deFabrica: true, atiende: true, permisos: salud ? BASE.atiendeSalud : BASE.atiende,
      descripcion: `Entra a su panel y atiende: ve su agenda, sus ${c} y lo que le corresponde cobrar. No ve lo del resto.`,
    },
    ...(EXTRAS[r.key] ?? []).map(([id, nombre, descripcion, base, atiende]): Rol => ({ id, nombre, descripcion, deFabrica: true, atiende, permisos: BASE[base] })),
  ];
  if (salud) roles.push({ id: 'administracion', nombre: 'Administración', descripcion: 'Cierra la caja y lleva los números. Ve las ganancias; no da turnos.', deFabrica: true, atiende: false, permisos: BASE.administracion });
  return roles;
}

/** Los permisos del negocio que necesita la cuenta de un rol de Turnos. */
export function permisosDeCuenta(rol: Rol): string[] {
  const algo = (...ids: (keyof Permisos)[]) => ids.some((id) => rol.permisos[id] !== 'no');
  const out = ['reservas.view'];
  if (algo('agenda.editar', 'caja.cobrar')) out.push('reservas.manage');
  if (algo('servicios.editar', 'config.editar', 'equipo.editar', 'ganancias.liquidar')) out.push('reservas.config');
  if (algo('equipo.editar')) out.push('config.team.view');
  if (algo('config.editar')) out.push('config.edit', 'config.domains.manage');
  return out;
}

export const nombreDeCuenta = (rol: Rol) => `Turnos · ${rol.nombre}`.slice(0, 60);
