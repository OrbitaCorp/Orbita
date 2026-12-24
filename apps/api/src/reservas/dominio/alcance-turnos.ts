import { createHash } from 'node:crypto';

// Qué puede ver y hacer en Turnos cada cuenta del equipo, según la ficha y el
// rol que el negocio le puso (Equipo → Roles y permisos). Vive en `datos` de
// la config (`turnos.equipo`), que arma el panel; la lista de permisos es la de
// apps/web/src/modules/turnos/datos/equipo.ts: si cambia allá, cambia acá.
//
// El panel ya muestra a cada uno solo lo suyo. Esto es lo mismo del lado de la
// API, para que tampoco se pueda pedir a mano. Todo lo de acá es puro: no lee
// la base (eso es de reservas-alcance.service.ts).

export type Alcance = 'todo' | 'propio' | 'no';

export const PERMISOS_TURNOS = [
  'agenda.ver', 'agenda.editar', 'clientes.ver', 'clientes.contacto', 'caja.cobrar', 'ganancias.ver', 'ganancias.liquidar',
  'reportes.ver', 'servicios.editar', 'equipo.editar', 'config.editar',
] as const;
export type PermisoTurnos = (typeof PERMISOS_TURNOS)[number];
export type PermisosTurnos = Record<PermisoTurnos, Alcance>;

/** Lo que alcanza una cuenta. `recursoId`: su agenda (o la cabina donde atiende); null si no tiene. */
export interface AlcanceTurnos {
  personaId: string | null;
  recursoId: string | null;
  permisos: PermisosTurnos;
}

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : null);
const texto = (x: unknown): string => (typeof x === 'string' ? x : '');
const objetos = (x: unknown): Obj[] => (Array.isArray(x) ? x.map(obj).filter((o): o is Obj => !!o) : []);

const todos = (a: Alcance): PermisosTurnos => Object.fromEntries(PERMISOS_TURNOS.map((p) => [p, a])) as PermisosTurnos;
const NADA: PermisosTurnos = todos('no');
const PESO: Record<Alcance, number> = { no: 0, propio: 1, todo: 2 };

/** Los permisos de un rol guardado. Lo que falta o no se entiende es 'no'; lo que depende de otro no lo pasa. */
export function permisosDeRol(rol: unknown): PermisosTurnos {
  const r = obj(rol);
  if (!r) return NADA;
  if (r.fijo === true) return todos('todo');
  const guardados = obj(r.permisos) ?? {};
  const p = Object.fromEntries(PERMISOS_TURNOS.map((id) => {
    const v = guardados[id];
    return [id, v === 'todo' || v === 'propio' ? v : 'no'];
  })) as PermisosTurnos;
  if (PESO[p['agenda.editar']] > PESO[p['agenda.ver']]) p['agenda.editar'] = p['agenda.ver'];
  if (p['clientes.ver'] === 'no') p['clientes.contacto'] = 'no';
  if (p['ganancias.ver'] !== 'todo') p['ganancias.liquidar'] = 'no';
  return p;
}

/** El equipo guardado en `datos` de la config. */
function equipoDe(datos: unknown): { personas: Obj[]; roles: Obj[] } {
  const e = obj(obj(obj(datos)?.turnos)?.equipo);
  return { personas: objetos(e?.personas), roles: objetos(e?.roles) };
}

export interface PersonaDelEquipo { id: string; nombre: string; email: string; memberId: string | null; recursoId: string | null; rolId: string }

/** Las fichas del equipo, con lo que hace falta para nombrarlas y avisarles. */
export const personasDelEquipo = (datos: unknown): PersonaDelEquipo[] =>
  equipoDe(datos).personas.map((p) => ({
    id: texto(p.id), nombre: texto(p.nombre), email: texto(p.email).trim(), memberId: texto(p.memberId) || null, recursoId: texto(p.recursoId) || null, rolId: texto(p.rolId),
  }));

/**
 * Lo que alcanza una cuenta: se la reconoce por su id y, si su ficha es de antes
 * de las cuentas, por su email (solo una ficha que no es ya de otra cuenta). Sin
 * ficha en el equipo no alcanza nada, igual que en el panel.
 */
export function alcanceDe(datos: unknown, cuenta: { memberId: string; email?: string | null }): AlcanceTurnos {
  const { personas, roles } = equipoDe(datos);
  const email = cuenta.email?.trim().toLowerCase();
  const p = personas.find((x) => x.memberId === cuenta.memberId)
    ?? (email ? personas.find((x) => !x.memberId && texto(x.email).trim().toLowerCase() === email) : undefined);
  if (!p) return { personaId: null, recursoId: null, permisos: NADA };
  return { personaId: texto(p.id) || null, recursoId: texto(p.recursoId) || null, permisos: permisosDeRol(roles.find((r) => r.id === p.rolId)) };
}

const maximo = (...a: Alcance[]): Alcance => a.reduce((x, y) => (PESO[y] > PESO[x] ? y : x));

/** De qué turnos sabe de quién son: los de la agenda que ve y los de los clientes que ve. */
export const veQuien = (a: AlcanceTurnos): Alcance => maximo(a.permisos['agenda.ver'], a.permisos['clientes.ver']);

/**
 * Qué turnos puede leer. El panel saca de ellos los clientes, las ganancias y los números del
 * negocio: quien ve todo eso los recibe, aunque no vea esa agenda (y entonces van sin decir de quién son).
 */
export const veTurnos = (a: AlcanceTurnos): Alcance => maximo(veQuien(a), a.permisos['ganancias.ver'], a.permisos['reportes.ver']);

/** Si un alcance llega a esa agenda. */
export function llega(alcance: Alcance, a: AlcanceTurnos, recursoId: string | null): boolean {
  return alcance === 'todo' || (alcance === 'propio' && !!a.recursoId && a.recursoId === recursoId);
}

// ─── Lo que se tapa ──────────────────────────────────────────────────────────

/** El teléfono con los números tapados menos los dos últimos, igual que en el panel. */
export const taparTelefono = (t: string | null): string | null => (t ? t.replace(/\d(?=(?:\D*\d){2})/g, '•') : t);
/** El email se tapa entero, pero se sabe que hay uno (el panel avisa si le llega el email). */
export const taparEmail = (e: string | null): string | null => (e ? '•••' : e);

export const PREFIJO_OCULTA = 'oculta:';
/** La clave de alguien sin ficha es su teléfono o su email: para quien no puede verlos, va una que no los dice. */
export function taparClave(businessId: string, clave: string): string {
  return /^(tel|mail):/.test(clave) ? `${PREFIJO_OCULTA}${createHash('sha256').update(`${businessId}|${clave}`).digest('hex').slice(0, 24)}` : clave;
}

/** Quien no ve los datos de contacto de todos recibe las claves tapadas siempre, así la misma persona no llega con dos. */
export const clavesTapadas = (a: AlcanceTurnos): boolean => a.permisos['clientes.ver'] !== 'todo' || a.permisos['clientes.contacto'] === 'no';

/** Si ve el teléfono y el email de quien reservó en esa agenda. */
export const veContacto = (a: AlcanceTurnos, recursoId: string): boolean => a.permisos['clientes.contacto'] !== 'no' && llega(a.permisos['clientes.ver'], a, recursoId);

interface DeAlguien { id: string; recursoId: string; clienteId: string | null; clienteNombre: string; clienteTelefono: string | null; clienteEmail: string | null }

/** La clave de la persona de una reserva: la misma que CLAVE_CLIENTE (reservas.service.ts) y clienteKey (el panel). */
export function claveDeCliente(r: Omit<DeAlguien, 'recursoId' | 'clienteNombre'>): string {
  if (r.clienteId) return r.clienteId;
  const tel = (r.clienteTelefono ?? '').replace(/\D/g, '');
  if (tel.length >= 6) return `tel:${tel}`;
  return r.clienteEmail ? `mail:${r.clienteEmail.toLowerCase()}` : `reserva:${r.id}`;
}

/**
 * Una reserva (o alguien de la lista de espera) como la puede ver esa cuenta. Con el contacto tapado va
 * `clienteClave`, para que el panel junte los turnos de la misma persona sin su teléfono.
 */
export function recortarReserva<T extends DeAlguien>(businessId: string, r: T, a: AlcanceTurnos): T & { clienteClave?: string } {
  if (!llega(veQuien(a), a, r.recursoId)) {
    const sinNotas = Object.fromEntries(['notas', 'notaInterna', 'datos', 'motivoCancelacion'].filter((k) => k in r).map((k) => [k, null]));
    return { ...r, ...sinNotas, clienteId: null, clienteNombre: 'Cliente', clienteTelefono: null, clienteEmail: null, clienteClave: `reserva:${r.id}` };
  }
  return {
    ...r,
    ...(veContacto(a, r.recursoId) ? {} : { clienteTelefono: taparTelefono(r.clienteTelefono), clienteEmail: taparEmail(r.clienteEmail) }),
    ...(clavesTapadas(a) ? { clienteClave: taparClave(businessId, claveDeCliente(r)) } : {}),
  };
}

// ─── La config ───────────────────────────────────────────────────────────────

/** `datos` de la config como la puede leer esa cuenta: sin lo que cobra el resto, sus contactos ni las fichas de clientes que no ve. */
export function recortarDatos(businessId: string, datos: unknown, a: AlcanceTurnos): unknown {
  const d = obj(datos);
  const t = obj(d?.turnos);
  if (!d || !t) return datos ?? null;
  const p = a.permisos;
  const { equipo, pagosEquipo, unidos, ...resto } = t;
  const turnos: Obj = { ...resto };
  if (equipo !== undefined) {
    const { personas, roles } = equipoDe(datos);
    turnos.equipo = {
      roles,
      personas: personas.map((x) => {
        const suya = !!a.personaId && x.id === a.personaId;
        const { memberId, ...sinCuenta } = x;
        return {
          ...(suya || p['equipo.editar'] !== 'no' ? { ...sinCuenta, ...(memberId ? { memberId } : {}) } : { ...sinCuenta, email: '', telefono: '' }),
          pago: p['ganancias.ver'] === 'todo' || (suya && p['ganancias.ver'] === 'propio') ? x.pago ?? null : null,
        };
      }),
    };
  }
  if (pagosEquipo !== undefined && p['ganancias.ver'] !== 'no') {
    turnos.pagosEquipo = p['ganancias.ver'] === 'todo' ? pagosEquipo : objetos(pagosEquipo).filter((x) => !!a.personaId && x.personaId === a.personaId);
  }
  if (unidos !== undefined && p['clientes.ver'] !== 'no') turnos.unidos = recortarUnidos(businessId, unidos, a);
  return { ...d, turnos };
}

/** Las fichas unidas: la unión hace falta para juntar los turnos de la misma persona; el nombre y el teléfono, solo a quien los puede ver. */
function recortarUnidos(businessId: string, unidos: unknown, a: AlcanceTurnos): Obj {
  const p = a.permisos;
  const contacto = p['clientes.contacto'] !== 'no';
  const clave = (k: string) => (clavesTapadas(a) ? taparClave(businessId, k) : k);
  return Object.fromEntries(Object.entries(obj(unidos) ?? {}).flatMap(([k, v]) => {
    const u = obj(v);
    if (!u) return [];
    const visto = p['clientes.ver'] === 'todo';
    const tel = typeof u.telefono === 'string' ? u.telefono : null;
    return [[clave(k), { ...u, a: clave(texto(u.a)), nombre: visto ? u.nombre : 'Otra ficha', telefono: !visto ? null : contacto ? tel : taparTelefono(tel) }]];
  }));
}

/** Por qué no se guarda un cambio de la config. */
export class CambioSinPermiso extends Error {}

/** Si un rol no puede más que quien lo da: nadie reparte (ni se da) permisos que no tiene. */
const cabe = (rol: unknown, mios: PermisosTurnos): boolean => {
  const p = permisosDeRol(rol);
  return PERMISOS_TURNOS.every((id) => PESO[p[id]] <= PESO[mios[id]]);
};

/**
 * Los `datos` a guardar cuando los manda una cuenta que no es del dueño: lo guardado, con solo
 * las partes que su rol puede cambiar. Lo que no puede ver (y por eso no viene, o viene tapado)
 * queda como estaba: el panel manda `datos` entero.
 */
export function unirDatos(guardado: unknown, nuevo: unknown, a: AlcanceTurnos): Obj {
  const antes = obj(guardado) ?? {};
  const n = obj(nuevo) ?? {};
  const p = a.permisos;
  const configura = p['config.editar'] !== 'no';
  const tAntes = obj(antes.turnos) ?? {};
  const tNuevo = obj(n.turnos) ?? {};
  const { equipo, pagosEquipo, unidos, ...resto } = tNuevo;
  return {
    ...antes,
    ...(configura ? Object.fromEntries(Object.entries(n).filter(([k]) => k !== 'turnos')) : {}),
    turnos: {
      ...tAntes,
      ...(configura ? resto : {}),
      ...(equipo !== undefined ? { equipo: unirEquipo(guardado, nuevo, a) } : {}),
      ...(pagosEquipo !== undefined && p['ganancias.liquidar'] !== 'no' ? { pagosEquipo } : {}),
      ...(unidos !== undefined && uneFichas(p) ? { unidos } : {}),
    },
  };
}

/** Si su rol le deja cambiar algo de `datos`. */
export const cambiaDatos = ({ permisos: p }: AlcanceTurnos): boolean =>
  p['config.editar'] !== 'no' || p['equipo.editar'] !== 'no' || p['ganancias.liquidar'] !== 'no' || uneFichas(p);

/** Unir fichas repetidas: hay que ver a todos los clientes con su teléfono y manejar la agenda. */
const uneFichas = (p: PermisosTurnos): boolean => p['clientes.ver'] === 'todo' && p['clientes.contacto'] !== 'no' && p['agenda.editar'] !== 'no';

function unirEquipo(guardado: unknown, nuevo: unknown, a: AlcanceTurnos): Obj {
  const mios = a.permisos;
  const antes = equipoDe(guardado);
  const despues = equipoDe(nuevo);
  // Cómo cobra cada uno lo cambia quien liquida, y quien maneja el equipo si además ve las ganancias de todos.
  const liquida = mios['ganancias.liquidar'] !== 'no' || (mios['equipo.editar'] !== 'no' && mios['ganancias.ver'] === 'todo');
  if (mios['equipo.editar'] === 'no') {
    if (!liquida) return antes as unknown as Obj;
    // Quien liquida cambia cómo cobra cada uno, y nada más.
    return { roles: antes.roles, personas: antes.personas.map((x) => {
      const n = despues.personas.find((y) => y.id === x.id);
      return n ? { ...x, pago: n.pago ?? null } : x;
    }) };
  }

  const rolAntes = new Map(antes.roles.map((r) => [r.id, r]));
  const roles = despues.roles.map((r): Obj => {
    const viejo = rolAntes.get(r.id);
    // Un rol que puede más que quien guarda no se toca: queda el de antes.
    if (viejo && !cabe(viejo, mios)) {
      if (JSON.stringify(permisosDeRol(viejo)) !== JSON.stringify(permisosDeRol(r))) throw new CambioSinPermiso(`No podés cambiar el rol ${texto(viejo.nombre)}: puede más que el tuyo.`);
      return viejo;
    }
    if (!cabe(r, mios)) throw new CambioSinPermiso(`No podés darle al rol ${texto(r.nombre)} permisos que vos no tenés.`);
    // El vínculo con el rol del negocio lo pone quien maneja las cuentas (el dueño).
    const { cuentaRolId: _vinculo, ...sinVinculo } = r;
    return { ...sinVinculo, ...(viejo?.cuentaRolId ? { cuentaRolId: viejo.cuentaRolId } : {}) };
  });
  // Tampoco se borra uno que puede más.
  for (const r of antes.roles) if (!cabe(r, mios) && !roles.some((x) => x.id === r.id)) roles.push(r);

  const rolFinal = new Map(roles.map((r) => [r.id, r]));
  const personaAntes = new Map(antes.personas.map((x) => [x.id, x]));
  const personas = despues.personas.map((x): Obj => {
    const vieja = personaAntes.get(x.id);
    const pago = liquida ? x.pago ?? null : vieja?.pago ?? null;
    if (vieja && !cabe(rolAntes.get(vieja.rolId), mios)) {
      if (x.rolId !== vieja.rolId) throw new CambioSinPermiso(`No podés cambiarle el rol a ${texto(vieja.nombre)}: puede más que vos.`);
      // Sus datos y su agenda sí; el mail no, que es por donde se reconoce a quien todavía no tiene cuenta.
      if (texto(x.email).toLowerCase() !== texto(vieja.email).toLowerCase()) throw new CambioSinPermiso(`No podés cambiarle el mail a ${texto(vieja.nombre)}: puede más que vos.`);
      const { memberId: _suya, ...sinCuenta } = x;
      return { ...sinCuenta, email: vieja.email, ...(vieja.memberId ? { memberId: vieja.memberId } : {}), pago };
    }
    // Un rol que no existe no da nada: no hace falta frenarlo.
    if (!cabe(rolFinal.get(x.rolId), mios)) throw new CambioSinPermiso(`No podés darle a ${texto(x.nombre)} un rol que puede más que el tuyo.`);
    // La cuenta la vincula la invitación, que manda el dueño.
    const { memberId: _cuenta, ...sinCuenta } = x;
    return { ...sinCuenta, ...(vieja?.memberId ? { memberId: vieja.memberId } : {}), pago };
  });
  for (const x of antes.personas) if (!cabe(rolAntes.get(x.rolId), mios) && !personas.some((y) => y.id === x.id)) personas.push(x);
  return { personas, roles };
}
