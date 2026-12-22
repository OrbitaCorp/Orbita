// El producto que el dueño está armando por WhatsApp. Sin dependencias de Nest ni de la base: se guarda como JSON en su número
// vinculado (whatsapp_owner_numbers.borrador) y todo lo que el modelo "dice" pasa por acá antes de tocarlo, así que ningún dato
// llega al producto sin validar: la IA propone, el sistema valida y el dueño confirma.
//
// Los campos son los del formulario de alta de producto (CreateProductDto): datos, variantes (hasta 2 opciones, como Talle y
// Color, con stock, precio y costo por combinación), ficha técnica y fotos (la principal y las de cada color). El mismo borrador
// sirve para mandarle fotos a un producto que YA existe (`destino`): ahí no se crea nada, se suman o reemplazan sus fotos.

export const ID_PUBLICAR = 'prod-publicar';
export const ID_COMO_BORRADOR = 'prod-borrador';
export const ID_CAMBIAR = 'prod-cambiar';
/** Confirmar o cancelar las fotos para un producto que ya existe. */
export const ID_FOTOS_OK = 'prod-fotos-ok';
export const ID_FOTOS_NO = 'prod-fotos-no';

/** El borrador se descarta solo si el dueño lo deja quieto este tiempo. */
export const VIGENCIA_DEL_BORRADOR_MS = 2 * 60 * 60 * 1000;
/** Fotos por producto desde WhatsApp (el panel deja hasta 30). */
export const MAX_FOTOS_POR_WHATSAPP = 10;
/** Opciones de variante por WhatsApp (el formulario del panel también trabaja con dos: Talle y Color, por ejemplo). */
export const MAX_OPCIONES = 2;
const MAX_VALORES_POR_OPCION = 20;
const MAX_COMBINACIONES = 60;
const MAX_CARACTERISTICAS = 20;
const MAX_PRECIO = 1_000_000_000;
const MAX_STOCK = 1_000_000;

export interface FotoDelBorrador {
  url: string;
  /** Lo que el dueño escribió junto con la foto ("la roja", "esta es la principal"). */
  leyenda?: string;
  /** El valor de la opción con fotos (un color, por ejemplo) al que pertenece. Sin valor: foto general del producto. */
  valor?: string;
}

export interface OpcionDelBorrador {
  nombre: string;
  valores: string[];
}

export interface VarianteDelBorrador {
  /** Un valor por opción, en el orden de las opciones ("Rojo", "M"). */
  valores: string[];
  stock?: number;
  /** Solo si esta combinación tiene otro precio que el del producto. */
  precio?: number;
  /** Solo si esta combinación tiene otro costo que el del producto. */
  costo?: number;
}

export interface DestinoDeFotos {
  productoId: string;
  nombre: string;
  /** agregar: se suman a las que tiene. reemplazar: se borran las que tiene (las generales, o las de ese color) y quedan estas. */
  modo: 'agregar' | 'reemplazar';
  /** Si son las fotos de un color (o del valor de la opción con fotos). */
  valor?: string;
  /** La primera pasa a ser la principal aunque ya haya una (la imagen que armó Orbi). */
  principal?: boolean;
}

/** Fotos que llegaron con el nombre de otro producto: esperan a que se termine este (whatsapp-dueno-apartadas.ts). */
export interface ProductoApartado {
  nombre: string;
  fotos: FotoDelBorrador[];
  /** Lo que escribió de ese producto. */
  textos: string[];
  /** Sus mensajes: no se le muestran a la IA mientras arma el otro, para que no le cambie el nombre. */
  mensajes: string[];
  cuando: string;
}

export interface BorradorProducto {
  nombre?: string;
  /** El nombre lo propuso Orbi mirando la foto; el dueño todavía no lo dijo. */
  nombrePropuesto?: boolean;
  precio?: number;
  /** El precio "de antes", tachado en la tienda. */
  precioAnterior?: number;
  /** Lo que le cuesta al negocio (privado: no se muestra en la tienda). */
  costo?: number;
  descripcion?: string;
  categoria?: { id: string; nombre: string };
  /** Unidades que hay (solo sin variantes: con variantes va el stock de cada una). */
  stock?: number;
  /** Se hace por pedido: no lleva stock. */
  porPedido?: boolean;
  opciones?: OpcionDelBorrador[];
  variantes?: VarianteDelBorrador[];
  /** La ficha técnica (material, medidas, peso…). */
  caracteristicas?: { nombre: string; valor: string }[];
  /** Las fotos ya guardadas. La primera general es la principal. */
  fotos: FotoDelBorrador[];
  /** Las fotos son para un producto que ya existe (no se arma uno nuevo). */
  destino?: DestinoDeFotos;
  /** Los productos que siguen, con las fotos que ya mandó. */
  siguientes?: ProductoApartado[];
  /** RECOLECTANDO: faltan datos o los está cambiando. CONFIRMANDO: ya vio el resumen y espera su respuesta. */
  fase: 'RECOLECTANDO' | 'CONFIRMANDO';
  actualizadoEn: string;
}

export const borradorVacio = (ahora = new Date()): BorradorProducto => ({ fotos: [], fase: 'RECOLECTANDO', actualizadoEn: ahora.toISOString() });

const esTexto = (v: unknown): v is string => typeof v === 'string';
const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** Para comparar lo que escribe el dueño con un valor: sin tildes, sin mayúsculas, espacios simples. */
export const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const limpio = (s: string) => s.replace(/\s+/g, ' ').trim();

/** El borrador guardado, o null si no hay, está roto o venció. Nada de lo que lee se da por bueno sin mirarlo. */
export function borradorVigente(crudo: unknown, ahora = Date.now()): BorradorProducto | null {
  if (!crudo || typeof crudo !== 'object') return null;
  const b = crudo as Record<string, unknown>;
  const cuando = esTexto(b.actualizadoEn) ? Date.parse(b.actualizadoEn) : NaN;
  if (!Number.isFinite(cuando) || ahora - cuando > VIGENCIA_DEL_BORRADOR_MS) return null;
  const leerFotos = (x: unknown): FotoDelBorrador[] => (Array.isArray(x)
    ? x
        .filter((f): f is Record<string, unknown> => !!f && typeof f === 'object' && esTexto((f as { url?: unknown }).url))
        .map((f) => ({ url: f.url as string, ...(esTexto(f.leyenda) ? { leyenda: f.leyenda } : {}), ...(esTexto(f.valor) ? { valor: f.valor } : {}) }))
    : []);
  const fotos = leerFotos(b.fotos);
  const siguientes: ProductoApartado[] = Array.isArray(b.siguientes)
    ? b.siguientes
        .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object' && esTexto((p as { nombre?: unknown }).nombre))
        .map((p) => ({
          nombre: p.nombre as string, fotos: leerFotos(p.fotos), textos: Array.isArray(p.textos) ? p.textos.filter(esTexto) : [],
          mensajes: Array.isArray(p.mensajes) ? p.mensajes.filter(esTexto) : [], cuando: esTexto(p.cuando) ? p.cuando : (b.actualizadoEn as string),
        }))
        .filter((p) => p.fotos.length > 0)
    : [];
  const cat = b.categoria as { id?: unknown; nombre?: unknown } | undefined;
  const opciones = Array.isArray(b.opciones)
    ? b.opciones
        .filter((o): o is { nombre: string; valores: unknown[] } => !!o && esTexto((o as { nombre?: unknown }).nombre) && Array.isArray((o as { valores?: unknown }).valores))
        .map((o) => ({ nombre: o.nombre, valores: o.valores.filter(esTexto) }))
    : [];
  const variantes = Array.isArray(b.variantes)
    ? b.variantes
        .filter((v): v is Record<string, unknown> => !!v && typeof v === 'object' && Array.isArray((v as { valores?: unknown }).valores))
        .map((v) => ({
          valores: (v.valores as unknown[]).filter(esTexto),
          ...(esNumero(v.stock) ? { stock: v.stock } : {}),
          ...(esNumero(v.precio) ? { precio: v.precio } : {}),
          ...(esNumero(v.costo) ? { costo: v.costo } : {}),
        }))
    : [];
  const caracteristicas = Array.isArray(b.caracteristicas)
    ? b.caracteristicas.filter((c): c is { nombre: string; valor: string } => !!c && esTexto((c as { nombre?: unknown }).nombre) && esTexto((c as { valor?: unknown }).valor)).map((c) => ({ nombre: c.nombre, valor: c.valor }))
    : [];
  const d = b.destino as Record<string, unknown> | undefined;
  const destino: DestinoDeFotos | null =
    d && esTexto(d.productoId) && esTexto(d.nombre) && (d.modo === 'agregar' || d.modo === 'reemplazar')
      ? { productoId: d.productoId, nombre: d.nombre, modo: d.modo, ...(esTexto(d.valor) ? { valor: d.valor } : {}) }
      : null;
  return {
    ...(esTexto(b.nombre) ? { nombre: b.nombre } : {}),
    ...(b.nombrePropuesto === true ? { nombrePropuesto: true } : {}),
    ...(esNumero(b.precio) ? { precio: b.precio } : {}),
    ...(esNumero(b.precioAnterior) ? { precioAnterior: b.precioAnterior } : {}),
    ...(esNumero(b.costo) ? { costo: b.costo } : {}),
    ...(esTexto(b.descripcion) ? { descripcion: b.descripcion } : {}),
    ...(cat && esTexto(cat.id) && esTexto(cat.nombre) ? { categoria: { id: cat.id, nombre: cat.nombre } } : {}),
    ...(esNumero(b.stock) ? { stock: b.stock } : {}),
    ...(typeof b.porPedido === 'boolean' ? { porPedido: b.porPedido } : {}),
    ...(opciones.length > 0 && variantes.length > 0 ? { opciones, variantes } : {}),
    ...(caracteristicas.length > 0 ? { caracteristicas } : {}),
    fotos,
    ...(destino ? { destino } : {}),
    ...(siguientes.length > 0 ? { siguientes } : {}),
    fase: b.fase === 'CONFIRMANDO' ? 'CONFIRMANDO' : 'RECOLECTANDO',
    actualizadoEn: b.actualizadoEn as string,
  };
}

/** Un número que el modelo mandó como número o como texto de solo dígitos ("45000"). Todo lo demás ("45 mil", "$45.000") no pasa. */
function comoNumero(v: unknown): number | null {
  if (esNumero(v)) return v;
  if (esTexto(v) && /^\d+([.,]\d{1,2})?$/.test(v.trim())) return Number(v.trim().replace(',', '.'));
  return null;
}

export interface ResultadoDeCambios {
  borrador: BorradorProducto;
  errores: string[];
}

const tocado = (b: BorradorProducto, ahora = new Date()): BorradorProducto => ({ ...b, fase: 'RECOLECTANDO', actualizadoEn: ahora.toISOString() });
const tieneVariantes = (b: BorradorProducto) => (b.variantes?.length ?? 0) > 0;

/**
 * Aplica lo que el modelo quiere cambiar: nombre, precio, precio_anterior, costo, descripcion, stock, por_pedido. Cada campo se valida
 * con los mismos topes que el formulario; lo que no pasa se devuelve como error (para que el modelo se lo pregunte al dueño) y no
 * toca el borrador. La categoría se resuelve aparte (necesita las de la tienda). Cualquier cambio vuelve a pedir confirmación.
 */
export function aplicarCambios(
  actual: BorradorProducto,
  args: Record<string, unknown>,
  ahora = new Date(),
  opciones: { esTurismo?: boolean } = {},
): ResultadoDeCambios {
  const b: BorradorProducto = { ...actual, fotos: [...actual.fotos] };
  const errores: string[] = [];
  // null es "sin dato" (los modelos lo mandan por los campos que no corresponden): se ignora. Solo precio_anterior y costo lo usan para sacarse.
  const tiene = (k: string) => k in args && args[k] !== undefined && (args[k] !== null || k === 'precio_anterior' || k === 'costo');
  let cambio = false;

  if (tiene('nombre')) {
    const n = esTexto(args.nombre) ? limpio(args.nombre) : '';
    if (n.length >= 2 && n.length <= 150) { b.nombre = n; delete b.nombrePropuesto; cambio = true; } else errores.push('El nombre tiene que tener entre 2 y 150 caracteres.');
  }
  if (tiene('precio')) {
    const p = comoNumero(args.precio);
    const minOk = opciones.esTurismo ? p !== null && p >= 0 : p !== null && p > 0;
    if (minOk && p! <= MAX_PRECIO) { b.precio = Math.round(p! * 100) / 100; cambio = true; }
    else errores.push(opciones.esTurismo
      ? 'El precio estimado tiene que ser un número desde 0 (0 = a consultar por WhatsApp).'
      : 'El precio tiene que ser un número mayor a 0 (por ejemplo 45000, sin puntos ni signos).');
  }
  if (tiene('precio_anterior')) {
    if (args.precio_anterior === null) { delete b.precioAnterior; cambio = true; } else {
      const p = comoNumero(args.precio_anterior);
      if (p !== null && p > 0 && p <= MAX_PRECIO) { b.precioAnterior = Math.round(p * 100) / 100; cambio = true; } else errores.push('El precio anterior tiene que ser un número mayor a 0.');
    }
  }
  if (tiene('costo')) {
    if (args.costo === null) { delete b.costo; cambio = true; } else {
      const c = comoNumero(args.costo);
      if (c !== null && c >= 0 && c <= MAX_PRECIO) { b.costo = Math.round(c * 100) / 100; cambio = true; } else errores.push('El costo tiene que ser un número de 0 en adelante.');
    }
  }
  if (tiene('descripcion')) {
    const d = esTexto(args.descripcion) ? args.descripcion.trim() : '';
    if (d.length > 0 && d.length <= 2000) { b.descripcion = d; cambio = true; } else errores.push('La descripción tiene que tener entre 1 y 2000 caracteres.');
  }
  if (tiene('stock')) {
    const s = comoNumero(args.stock);
    if (tieneVariantes(b)) errores.push('Este producto tiene variantes: el stock va por variante (cargalo con cargar_variantes).');
    else if (s !== null && Number.isInteger(s) && s >= 0 && s <= MAX_STOCK) { b.stock = s; cambio = true; } else errores.push('El stock tiene que ser un número entero de 0 en adelante.');
  }
  if (tiene('por_pedido')) {
    if (typeof args.por_pedido === 'boolean') { b.porPedido = args.por_pedido; cambio = true; } else errores.push('por_pedido tiene que ser verdadero o falso.');
  }

  // El precio de antes solo tiene sentido si es MAYOR que el de ahora: si no, se descarta y se avisa.
  if (b.precio !== undefined && b.precioAnterior !== undefined && b.precioAnterior <= b.precio) {
    errores.push('El precio anterior tiene que ser mayor al precio actual: no se aplicó.');
    if (actual.precioAnterior !== undefined && actual.precioAnterior > b.precio) b.precioAnterior = actual.precioAnterior; else delete b.precioAnterior;
  }

  return { borrador: cambio ? tocado(b, ahora) : b, errores };
}

// ── Variantes ────────────────────────────────────────────────────────────────

export const nombreDeVariante = (v: VarianteDelBorrador) => v.valores.join(' / ');

/**
 * Define (o redefine) las opciones del producto, como "Talle: S, M, L" y "Color: Rojo, Azul", y arma todas las combinaciones. Lo
 * que ya estaba cargado de una combinación que sigue existiendo (stock, precio, costo) se conserva. Una lista vacía saca las
 * variantes. Las fotos de un valor que ya no existe vuelven a ser generales.
 */
export function definirVariantes(actual: BorradorProducto, crudas: unknown, ahora = new Date()): ResultadoDeCambios {
  if (!Array.isArray(crudas)) return { borrador: actual, errores: ['opciones tiene que ser una lista, por ejemplo [{"nombre":"Talle","valores":["S","M","L"]}].'] };
  if (crudas.length === 0) {
    const sinVariantes: BorradorProducto = { ...actual, fotos: actual.fotos.map(({ valor: _v, ...f }) => f) };
    delete sinVariantes.opciones;
    delete sinVariantes.variantes;
    return { borrador: tocado(sinVariantes, ahora), errores: [] };
  }
  if (crudas.length > MAX_OPCIONES) return { borrador: actual, errores: [`Por WhatsApp entran hasta ${MAX_OPCIONES} opciones (por ejemplo Talle y Color). Para más, cargalo desde el panel.`] };

  const opciones: OpcionDelBorrador[] = [];
  for (const o of crudas as Record<string, unknown>[]) {
    const nombre = esTexto(o?.nombre) ? limpio(o.nombre) : '';
    if (nombre.length < 1 || nombre.length > 40) return { borrador: actual, errores: ['Cada opción necesita un nombre de hasta 40 caracteres (Talle, Color, Medida…).'] };
    const vistos = new Set<string>();
    const valores = (Array.isArray(o.valores) ? o.valores : [])
      .filter(esTexto)
      .map(limpio)
      .filter((v) => v.length > 0 && v.length <= 60 && !vistos.has(normal(v)) && vistos.add(normal(v)));
    if (valores.length === 0) return { borrador: actual, errores: [`La opción "${nombre}" no tiene valores (por ejemplo S, M, L).`] };
    if (valores.length > MAX_VALORES_POR_OPCION) return { borrador: actual, errores: [`La opción "${nombre}" tiene más de ${MAX_VALORES_POR_OPCION} valores: cargala desde el panel.`] };
    if (opciones.some((x) => normal(x.nombre) === normal(nombre))) return { borrador: actual, errores: [`La opción "${nombre}" está repetida.`] };
    opciones.push({ nombre, valores });
  }
  const combinaciones = opciones.reduce<string[][]>((acc, o) => acc.flatMap((c) => o.valores.map((v) => [...c, v])), [[]]);
  if (combinaciones.length > MAX_COMBINACIONES) return { borrador: actual, errores: [`Son ${combinaciones.length} combinaciones: por WhatsApp entran hasta ${MAX_COMBINACIONES}. Cargalo desde el panel.`] };

  const clave = (vs: string[]) => vs.map(normal).join('|');
  const previas = new Map((actual.variantes ?? []).map((v) => [clave(v.valores), v]));
  const variantes = combinaciones.map((valores) => {
    const p = previas.get(clave(valores));
    return { valores, ...(p?.stock !== undefined ? { stock: p.stock } : {}), ...(p?.precio !== undefined ? { precio: p.precio } : {}), ...(p?.costo !== undefined ? { costo: p.costo } : {}) };
  });
  // Si antes no había variantes y había un stock general, deja de valer (es por variante).
  const b: BorradorProducto = { ...actual, opciones, variantes };
  delete b.stock;
  const todosLosValores = new Map(opciones.flatMap((o) => o.valores.map((v) => [normal(v), v] as const)));
  b.fotos = actual.fotos.map((f) => {
    if (!f.valor) return f;
    const sigue = todosLosValores.get(normal(f.valor));
    if (sigue) return { ...f, valor: sigue };
    const { valor: _v, ...general } = f;
    return general;
  });
  return { borrador: tocado(autoAsignarFotos(b), ahora), errores: [] };
}

/**
 * Stock, precio o costo de las combinaciones. `valores` filtra: ["Rojo"] son todas las rojas, ["Rojo","M"] una sola; sin valores,
 * todas. Lo que no pasa la validación no se aplica.
 */
export function cargarVariantes(actual: BorradorProducto, args: Record<string, unknown>, ahora = new Date()): ResultadoDeCambios {
  if (!tieneVariantes(actual)) return { borrador: actual, errores: ['El producto no tiene variantes: primero definilas con definir_variantes.'] };
  const filtro = (Array.isArray(args.valores) ? args.valores : []).filter(esTexto).map(normal).filter(Boolean);
  const elegidas = actual.variantes!.filter((v) => filtro.every((f) => v.valores.some((x) => normal(x) === f)));
  if (elegidas.length === 0) {
    return { borrador: actual, errores: [`Ninguna variante coincide con ${filtro.join(' / ')}. Las que hay: ${actual.variantes!.map(nombreDeVariante).join(', ')}.`] };
  }
  const errores: string[] = [];
  const cambios: Partial<VarianteDelBorrador> = {};
  const presente = (k: string) => k in args && args[k] !== undefined && args[k] !== null;
  if (presente('stock')) {
    const s = comoNumero(args.stock);
    if (s !== null && Number.isInteger(s) && s >= 0 && s <= MAX_STOCK) cambios.stock = s; else errores.push('El stock tiene que ser un número entero de 0 en adelante.');
  }
  if (presente('precio')) {
    const p = comoNumero(args.precio);
    if (p !== null && p > 0 && p <= MAX_PRECIO) cambios.precio = Math.round(p * 100) / 100; else errores.push('El precio tiene que ser un número mayor a 0.');
  }
  if (presente('costo')) {
    const c = comoNumero(args.costo);
    if (c !== null && c >= 0 && c <= MAX_PRECIO) cambios.costo = Math.round(c * 100) / 100; else errores.push('El costo tiene que ser un número de 0 en adelante.');
  }
  if (Object.keys(cambios).length === 0) return { borrador: actual, errores: errores.length ? errores : ['Decime qué cargar: stock, precio o costo.'] };
  const set = new Set(elegidas);
  const variantes = actual.variantes!.map((v) => (set.has(v) ? { ...v, ...cambios } : v));
  return { borrador: tocado({ ...actual, variantes }, ahora), errores };
}

// ── Fotos ────────────────────────────────────────────────────────────────────

/** La opción que lleva fotos por valor: la de las fotos ya asignadas, o la que se llama Color. */
export function opcionConFotos(b: BorradorProducto): number | null {
  const opciones = b.opciones ?? [];
  const asignado = b.fotos.find((f) => f.valor)?.valor;
  if (asignado) {
    const i = opciones.findIndex((o) => o.valores.some((v) => normal(v) === normal(asignado)));
    if (i >= 0) return i;
  }
  const color = opciones.findIndex((o) => /^colou?r(es)?$/.test(normal(o.nombre)));
  return color >= 0 ? color : null;
}

const PRINCIPAL = /\b(principal|portada|tapa|la primera)\b/;

/** "Rojo" también es "la roja" o "rojas"; "Azul", "azules". */
function nombraA(leyenda: string, valor: string): boolean {
  const v = normal(valor).replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!v) return false;
  // Ya normalizado solo quedan letras, números y espacios: no hay nada que escapar para la expresión.
  const escapado = v;
  const patron = /[oa]$/.test(v) ? `${escapado.slice(0, -1)}[oa]s?` : `${escapado}(es|s)?`;
  return new RegExp(` ${patron} `).test(leyenda);
}

/**
 * Las fotos sin asignar cuya leyenda nombra un único valor (de la opción con fotos, o si no la hay, de cualquiera) quedan de ese
 * valor. Una leyenda que dice "principal" o "portada" la pone primera.
 */
export function autoAsignarFotos(b: BorradorProducto): BorradorProducto {
  const opciones = b.opciones ?? [];
  let fotos = [...b.fotos];
  const conFotos = opcionConFotos(b);
  const candidatas = conFotos !== null ? [opciones[conFotos]] : opciones;
  fotos = fotos.map((f) => {
    if (f.valor || !f.leyenda) return f;
    const ley = ` ${normal(f.leyenda).replace(/[^a-z0-9ñ ]/g, ' ')} `;
    for (const o of candidatas) {
      const nombrados = o.valores.filter((v) => nombraA(ley, v));
      if (nombrados.length === 1) return { ...f, valor: nombrados[0] };
    }
    return f;
  });
  const principal = fotos.findIndex((f) => !f.valor && f.leyenda && PRINCIPAL.test(normal(f.leyenda)));
  if (principal > 0) fotos = [fotos[principal], ...fotos.filter((_, i) => i !== principal)];
  return { ...b, fotos };
}

/** La foto `numero` (desde 1) pasa a ser la principal, o la de un valor ("Rojo"). */
export function asignarFoto(actual: BorradorProducto, numero: unknown, a: unknown, ahora = new Date()): ResultadoDeCambios {
  const n = Number(numero);
  if (!Number.isInteger(n) || n < 1 || n > actual.fotos.length) return { borrador: actual, errores: [`No hay una foto ${Number.isFinite(n) ? n : '?'}: el borrador tiene ${actual.fotos.length}.`] };
  const destino = esTexto(a) ? limpio(a) : '';
  const fotos = [...actual.fotos];
  const foto = fotos[n - 1];
  if (!destino || ['principal', 'portada', 'general'].includes(normal(destino))) {
    const { valor: _v, ...general } = foto;
    fotos.splice(n - 1, 1);
    return { borrador: tocado({ ...actual, fotos: normal(destino) === 'general' ? [...fotos.slice(0, n - 1), general, ...fotos.slice(n - 1)] : [general, ...fotos] }, ahora), errores: [] };
  }
  const opciones = actual.opciones ?? [];
  const i = opciones.findIndex((o) => o.valores.some((v) => normal(v) === normal(destino)));
  if (i < 0) {
    return { borrador: actual, errores: [opciones.length === 0 ? 'El producto todavía no tiene variantes: definilas primero (definir_variantes) o dejá la foto como general.' : `"${destino}" no es un valor de las variantes (${opciones.map((o) => `${o.nombre}: ${o.valores.join(', ')}`).join('; ')}).`] };
  }
  const conFotos = opcionConFotos({ ...actual, fotos: actual.fotos.filter((_, j) => j !== n - 1) });
  if (conFotos !== null && conFotos !== i && actual.fotos.some((f, j) => j !== n - 1 && f.valor)) {
    return { borrador: actual, errores: [`Las fotos van por ${opciones[conFotos].nombre}: no se pueden mezclar con fotos por ${opciones[i].nombre}.`] };
  }
  fotos[n - 1] = { ...foto, valor: opciones[i].valores.find((v) => normal(v) === normal(destino))! };
  return { borrador: tocado({ ...actual, fotos }, ahora), errores: [] };
}

/** La ficha técnica entera (se pisa la que había). Lista vacía la saca. */
export function cargarCaracteristicas(actual: BorradorProducto, crudas: unknown, ahora = new Date()): ResultadoDeCambios {
  if (!Array.isArray(crudas)) return { borrador: actual, errores: ['caracteristicas tiene que ser una lista de {nombre, valor}.'] };
  const lista = (crudas as Record<string, unknown>[])
    .map((c) => ({ nombre: esTexto(c?.nombre) ? limpio(c.nombre) : '', valor: esTexto(c?.valor) ? limpio(c.valor) : esNumero(c?.valor) ? String(c.valor) : '' }))
    .filter((c) => c.nombre && c.valor);
  if (lista.length > MAX_CARACTERISTICAS) return { borrador: actual, errores: [`La ficha técnica entra con hasta ${MAX_CARACTERISTICAS} características.`] };
  if (lista.some((c) => c.nombre.length > 60 || c.valor.length > 300)) return { borrador: actual, errores: ['Cada característica: nombre de hasta 60 caracteres y valor de hasta 300.'] };
  const b: BorradorProducto = { ...actual };
  if (lista.length === 0) delete b.caracteristicas; else b.caracteristicas = lista;
  return { borrador: tocado(b, ahora), errores: [] };
}

// ── Lo que falta, el resumen y lo que ve el modelo ───────────────────────────

const llevaStock = (b: BorradorProducto, vidriera: boolean, esTurismo?: boolean) => !b.porPedido && !vidriera && !esTurismo;

/** Lo que falta para poder mostrar el resumen. El stock solo se pide si el producto lleva stock (no es por pedido, ni vidriera, ni turismo). */
export function faltantes(b: BorradorProducto, opciones: { vidriera: boolean; esTurismo?: boolean }): string[] {
  const f: string[] = [];
  if (!b.nombre) f.push('el nombre');
  if (b.precio === undefined) f.push('el precio');
  if (!b.categoria) f.push('la categoría');
  if (llevaStock(b, opciones.vidriera, opciones.esTurismo)) {
    if (tieneVariantes(b)) {
      const sin = b.variantes!.filter((v) => v.stock === undefined).map(nombreDeVariante);
      if (sin.length > 0) f.push(`el stock de ${sin.length === b.variantes!.length ? 'cada variante' : sin.slice(0, 5).join(', ') + (sin.length > 5 ? ` y ${sin.length - 5} más` : '')}`);
    } else if (b.stock === undefined) f.push('el stock (cuántas unidades hay)');
  }
  return f;
}

export const plata = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`;

function lineasDeVariantes(b: BorradorProducto): string[] {
  const vs = b.variantes ?? [];
  const lineas = [`Variantes: ${(b.opciones ?? []).map((o) => `${o.nombre} (${o.valores.join(', ')})`).join(' · ')}`];
  if (b.porPedido) return lineas;
  const stocks = new Set(vs.map((v) => v.stock));
  if (stocks.size === 1 && vs[0].stock !== undefined) lineas.push(`Stock: ${vs[0].stock} de cada una`);
  else {
    const detalle = vs.map((v) => `${nombreDeVariante(v)}: ${v.stock ?? '—'}`);
    lineas.push(`Stock: ${detalle.slice(0, 10).join(' · ')}${detalle.length > 10 ? ` · y ${detalle.length - 10} más` : ''}`);
  }
  const otroPrecio = vs.filter((v) => v.precio !== undefined && v.precio !== b.precio);
  if (otroPrecio.length > 0) lineas.push(`Otro precio: ${otroPrecio.slice(0, 6).map((v) => `${nombreDeVariante(v)} ${plata(v.precio!)}`).join(' · ')}${otroPrecio.length > 6 ? '…' : ''}`);
  const otroCosto = vs.filter((v) => v.costo !== undefined);
  if (otroCosto.length > 0) lineas.push(`Costo propio: ${otroCosto.slice(0, 6).map((v) => `${nombreDeVariante(v)} ${plata(v.costo!)}`).join(' · ')}${otroCosto.length > 6 ? '…' : ''} (privado)`);
  return lineas;
}

function lineaDeFotos(b: BorradorProducto): string {
  if (b.fotos.length === 0) return 'Fotos: ninguna';
  const porValor = new Map<string, number>();
  for (const f of b.fotos) if (f.valor) porValor.set(f.valor, (porValor.get(f.valor) ?? 0) + 1);
  if (porValor.size === 0) return `Fotos: ${b.fotos.length}`;
  const generales = b.fotos.length - [...porValor.values()].reduce((s, n) => s + n, 0);
  const partes = [...(generales > 0 ? [`${generales} general${generales === 1 ? '' : 'es'}`] : []), ...[...porValor].map(([v, n]) => `${n} de ${v}`)];
  return `Fotos: ${b.fotos.length} (${partes.join(', ')})`;
}

/** Lo opcional que todavía no cargó: se lo ofrece el resumen, sin trabar la carga. */
export function opcionalesQueFaltan(b: BorradorProducto): string[] {
  const o: string[] = [];
  if (b.costo === undefined && !(b.variantes ?? []).some((v) => v.costo !== undefined)) o.push('el costo (así ves tu ganancia)');
  if (b.precioAnterior === undefined) o.push('un precio anterior, si está en oferta');
  if (!tieneVariantes(b)) o.push('talles o colores');
  if (!b.caracteristicas?.length) o.push('la ficha técnica (material, medidas…)');
  return o;
}

/** El resumen que ve el dueño antes de publicar. Armado por el sistema con los datos validados, nunca por el modelo. */
export function resumenDelBorrador(b: BorradorProducto, opciones: { esTurismo?: boolean } = {}): string {
  if (b.destino) return resumenDeFotos(b);
  if (opciones.esTurismo) {
    const lineas = [`*${b.nombre ?? 'Sin nombre'}*`];
    const tarifa = b.precio === undefined ? '—' : b.precio === 0 ? 'A consultar por WhatsApp' : `Desde ${plata(b.precio)} est.`;
    lineas.push(`Tarifa: ${tarifa}`);
    lineas.push(`Zona / Categoría: ${b.categoria?.nombre ?? '—'}`);
    lineas.push(lineaDeFotos(b));
    if (b.descripcion) lineas.push('', b.descripcion.length > 240 ? `${b.descripcion.slice(0, 239)}…` : b.descripcion);
    lineas.push('', '¿Publico este destino?');
    return lineas.join('\n');
  }
  const lineas = [`*${b.nombre ?? 'Sin nombre'}*`];
  lineas.push(`Precio: ${b.precio !== undefined ? plata(b.precio) : '—'}${b.precioAnterior !== undefined ? ` (antes ${plata(b.precioAnterior)})` : ''}`);
  lineas.push(`Categoría: ${b.categoria?.nombre ?? '—'}`);
  if (tieneVariantes(b)) {
    if (b.porPedido) lineas.push('Se hace por pedido (sin stock)');
    lineas.push(...lineasDeVariantes(b));
  } else lineas.push(b.porPedido ? 'Se hace por pedido (sin stock)' : b.stock !== undefined ? `Stock: ${b.stock} ${b.stock === 1 ? 'unidad' : 'unidades'}` : 'Stock: sin cargar');
  lineas.push(lineaDeFotos(b));
  if (b.costo !== undefined) lineas.push(`Costo: ${plata(b.costo)} (privado)`);
  if (b.caracteristicas?.length) {
    const ficha = b.caracteristicas.map((c) => `${c.nombre}: ${c.valor}`).join(' · ');
    lineas.push(`Ficha técnica: ${ficha.length > 200 ? `${ficha.slice(0, 199)}…` : ficha}`);
  }
  if (b.descripcion) lineas.push('', b.descripcion.length > 240 ? `${b.descripcion.slice(0, 239)}…` : b.descripcion);
  const opcionales = opcionalesQueFaltan(b);
  if (opcionales.length > 0) lineas.push('', `Si querés, también le sumo ${opcionales.join(', ')}: decímelo.`);
  lineas.push('', '¿Lo publico?');
  return lineas.join('\n');
}

/** El resumen de las fotos para un producto que ya existe. */
export function resumenDeFotos(b: BorradorProducto): string {
  const d = b.destino!;
  const n = b.fotos.length;
  const fotos = `${n === 1 ? 'esta foto' : `estas ${n} fotos`}`;
  const de = d.valor ? ` de ${d.valor}` : '';
  return d.modo === 'reemplazar'
    ? `Cambiar las fotos${de || ' generales'} de *${d.nombre}* por ${fotos}${d.valor ? '' : ' (la primera queda como principal)'}. Las que tiene ahora se borran.\n\n¿Confirmo?`
    : `Sumar ${fotos} a *${d.nombre}*${d.valor ? `, como fotos${de}` : ''}.\n\n¿Confirmo?`;
}

/** El borrador tal como lo ve el modelo en cada vuelta (para que no tenga que acordarse de nada). */
export function estadoParaElModelo(b: BorradorProducto, opciones: { vidriera: boolean; esTurismo?: boolean }) {
  return {
    nombre: b.nombre ?? null,
    precio: b.precio ?? null,
    precio_anterior: b.precioAnterior ?? null,
    costo: b.costo ?? null,
    categoria: b.categoria?.nombre ?? null,
    ...(tieneVariantes(b)
      ? {
          variantes: (b.opciones ?? []).map((o) => `${o.nombre}: ${o.valores.join(', ')}`),
          combinaciones: b.variantes!.map((v) => ({ variante: nombreDeVariante(v), stock: v.stock ?? null, ...(v.precio !== undefined ? { precio: v.precio } : {}), ...(v.costo !== undefined ? { costo: v.costo } : {}) })),
        }
      : { stock: b.stock ?? null }),
    por_pedido: b.porPedido ?? false,
    descripcion: b.descripcion ?? null,
    ficha_tecnica: b.caracteristicas ?? [],
    fotos: b.fotos.map((f, i) => ({ numero: i + 1, es: f.valor ? `de ${f.valor}` : i === b.fotos.findIndex((x) => !x.valor) ? 'principal' : 'general', ...(f.leyenda ? { el_duenio_escribio: f.leyenda } : {}) })),
    ...(b.destino ? { fotos_para_producto_existente: b.destino } : {}),
    ...(b.siguientes?.length ? { despues_de_este_siguen: b.siguientes.map((p) => ({ producto: p.nombre, fotos: p.fotos.length })) } : {}),
    fase: b.fase,
    falta: b.destino ? [] : faltantes(b, opciones),
  };
}

/** Texto de un "sí" para publicar, ya con el resumen a la vista. Estricto: una frase con otra cosa no cuenta. */
export const esConfirmacion = (t: string | undefined): boolean => /^\s*(s[ií]|dale|ok|okey|listo|publicalo|publicar|confirmo|confirmado|de una|perfecto)\s*[.!]*\s*$/i.test(t ?? '');
