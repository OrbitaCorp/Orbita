// El vigía de Órbita (aviso 22 de src/notificaciones-app/avisos-del-equipo.ts): mira desde afuera si la API, la base y la
// web responden, y le avisa al teléfono del equipo a la segunda falla seguida y otra vez cuando vuelve.
//
// Vive afuera porque la API caída no puede avisar de sí misma: es una Cloud Function aparte, en otra región, que Cloud
// Scheduler despierta cada 2 minutos. Sin dependencias, para que no haya nada que actualizar. Cómo se prende y cuánto
// cuesta: DEPLOYMENT.md § El vigía.
//
// Cómo avisa:
//   - Si la API anda (se cayó la web, o algo volvió), le pide a ella que avise: así respeta lo que cada persona apagó y
//     queda en «Notificaciones».
//   - Si no, manda solo, directo al servicio de Expo, a los teléfonos que la API le dio la última vez que anduvo. Por eso
//     puede avisar también con la base caída.
//
// Lo último que vio queda en un archivo privado de Cloud Storage (y en memoria, por si Storage falla): cuántas fallas
// van, desde cuándo, si ya avisó y los teléfonos.

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
const ARCHIVO = 'estado.json';
/** Con la API dormida, el primer pedido tarda varios segundos: menos que esto daría caídas que no son. */
const TOPE_MS = 20_000;
const FALLAS_PARA_AVISAR = 2;

const config = () => ({
  api: (process.env.API_URL || 'https://api.orbita.site/api/v1').replace(/\/+$/, ''),
  web: process.env.WEB_URL || 'https://orbita.site/',
  balde: process.env.ESTADO_BUCKET || '',
  secreto: process.env.CRON_SECRET || '',
});

// ── Mirar ────────────────────────────────────────────────────────────────────

/** El estado y el cuerpo de un pedido, o null si no contestó. Nunca tira. */
async function pedir(url, opciones = {}) {
  try {
    const res = await fetch(url, { ...opciones, signal: AbortSignal.timeout(TOPE_MS) });
    const texto = await res.text();
    let json = null;
    try {
      json = JSON.parse(texto);
    } catch {
      /* no era JSON */
    }
    return { status: res.status, ok: res.ok, json };
  } catch (e) {
    console.log(`${url} no contestó: ${e.message}`);
    return null;
  }
}

/** El freno por presupuesto (deploy/budget-guard): la API contesta esto a todo. No es una caída. */
const estaFrenada = (r) => r?.status === 503 && r.json?.error === 'maintenance';

/** Qué anda mal en la API: null, 'freno', 'base' o 'api'. Si anda, trae los teléfonos a los que avisar si se cae. */
async function mirarApi() {
  const { api, secreto } = config();
  // Lee la base: si contesta, andan las dos.
  const r = await pedir(`${api}/sistema/telefonos`, { headers: { 'x-cron-secret': secreto } });
  if (r?.ok && Array.isArray(r.json?.telefonos)) return { mal: null, telefonos: r.json.telefonos.sort((a, b) => (a.token < b.token ? -1 : 1)) };
  if (estaFrenada(r)) return { mal: 'freno' };
  // Que falle eso solo no es una caída: puede no coincidir el secreto, o no tener la ruta la versión que está publicada.
  const conLaBase = await pedir(`${api}/health/db`);
  if (conLaBase?.ok) {
    console.log(`La API no dio los teléfonos (${r?.status ?? 'no contestó'}): si se cae todo, se avisa a los últimos que se conocen.`);
    return { mal: null };
  }
  const sinLaBase = await pedir(`${api}/health`);
  if (estaFrenada(conLaBase) || estaFrenada(sinLaBase)) return { mal: 'freno' };
  return { mal: sinLaBase?.json?.status === 'ok' ? 'base' : 'api' };
}

/** Qué anda mal en la web: null o 'web'. Un 401, 403 o 429 es de una web que contesta (un filtro contra robots). */
async function mirarWeb() {
  const r = await pedir(config().web, { method: 'HEAD' });
  return r && r.status < 500 && r.status !== 404 && r.status !== 402 ? null : 'web';
}

// ── Decidir ──────────────────────────────────────────────────────────────────

const SIN_FALLAS = { fallas: 0, mal: null, desde: null, avisado: null };
const estadoInicial = () => ({ api: SIN_FALLAS, web: SIN_FALLAS, telefonos: [], cuando: 0 });
const mismaCosa = (a, b) => (a === 'freno') === (b === 'freno');

/**
 * Lo que cambia con lo que se acaba de ver. `novedad`: lo que hay que avisar, si hay algo. Una falla suelta se olvida sola,
 * y pasar de caída a frenada (o al revés) cuenta como algo nuevo.
 */
function paso(antes, mal, ahora) {
  if (!mal) return { despues: SIN_FALLAS, novedad: antes.avisado && { volvio: true, ...antes.avisado } };
  const sigue = antes.fallas > 0 && mismaCosa(antes.mal, mal);
  // Más de dos no se cuentan: mientras siga igual no hay nada nuevo que guardar.
  const fallas = sigue ? Math.min(antes.fallas + 1, FALLAS_PARA_AVISAR) : 1;
  const despues = { fallas, mal, desde: sigue ? antes.desde : ahora, avisado: antes.avisado };
  const yaSeAviso = antes.avisado && mismaCosa(antes.avisado.mal, mal);
  if (yaSeAviso || despues.fallas < FALLAS_PARA_AVISAR) return { despues, novedad: null };
  const avisado = { mal, desde: despues.desde };
  return { despues: { ...despues, avisado }, novedad: { volvio: false, ...avisado } };
}

// ── Decirlo ──────────────────────────────────────────────────────────────────

const QUIEN = { api: 'La API', base: 'La base de datos', web: 'La web' };
const hora = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function cuanto(ms) {
  const contar = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const minutos = Math.max(1, Math.round(ms / 60_000));
  if (minutos < 60) return contar(minutos, 'minuto', 'minutos');
  const horas = Math.round(minutos / 60);
  return horas < 48 ? contar(horas, 'hora', 'horas') : contar(Math.round(horas / 24), 'día', 'días');
}

/** Los avisos de una corrida. Lo que se cae o vuelve a la vez va en uno solo. */
function avisosDe(novedades, ahora) {
  const avisos = [];
  const sumar = (evento, titulo, cuerpo, desde) => avisos.push({ evento, titulo, cuerpo, unaVez: `vigia:${evento}:${desde}` });
  const de = (volvio, freno) => novedades.filter((n) => n.volvio === volvio && (n.mal === 'freno') === freno);
  const juntas = (lista) => ({
    // «La API y la web», con la segunda en minúscula.
    quienes: lista.map((n, i) => (i ? QUIEN[n.mal].toLowerCase() : QUIEN[n.mal])).join(' y '),
    varias: lista.length > 1,
    desde: Math.min(...lista.map((n) => n.desde)),
  });

  const caidas = de(false, false);
  if (caidas.length) {
    const { quienes, varias, desde } = juntas(caidas);
    sumar('orbita_caida', 'Órbita no responde', `${quienes} ${varias ? 'están caídas' : 'está caída'} desde las ${hora.format(desde)}.`, desde);
  }
  const [freno] = de(false, true);
  if (freno) sumar('gasto_al_tope', 'Órbita está en mantenimiento', `La API está detenida desde las ${hora.format(freno.desde)}, probablemente por el gasto del mes. No es una caída.`, freno.desde);
  const vueltas = de(true, false);
  if (vueltas.length) {
    const { quienes, varias, desde } = juntas(vueltas);
    sumar('orbita_volvio', 'Órbita volvió a funcionar', `${quienes} ${varias ? 'responden de nuevo. Estuvieron caídas' : 'responde de nuevo. Estuvo caída'} ${cuanto(ahora - desde)}.`, desde);
  }
  const [sinFreno] = de(true, true);
  if (sinFreno) sumar('orbita_volvio', 'Órbita volvió a funcionar', `La API está activa de nuevo. Estuvo en mantenimiento ${cuanto(ahora - sinFreno.desde)}.`, sinFreno.desde);
  return avisos;
}

// Lo mismo que dice el catálogo de la API (EVENTOS_DEL_EQUIPO) para estos tres: a quién le llega, si suena de noche y qué
// abre. Está repetido porque esto manda justo cuando a la API no se le puede preguntar.
const EVENTOS = {
  orbita_caida: { roles: ['SUPERADMIN', 'OPERATOR'], urgente: true, ir: '/superadmin', asunto: 'orbita' },
  orbita_volvio: { roles: ['SUPERADMIN', 'OPERATOR'], urgente: false, ir: '/superadmin', asunto: 'orbita' },
  gasto_al_tope: { roles: ['SUPERADMIN'], urgente: true, ir: '/superadmin?seccion=costos', asunto: 'gasto' },
};

/** La misma forma que armarMensajeAlEquipo() en la API. */
function mensajePara(telefono, aviso, ahora) {
  const { urgente, ir, asunto } = EVENTOS[aviso.evento];
  const mensaje = { to: telefono.token, title: aviso.titulo, body: aviso.cuerpo, data: { ir, evento: aviso.evento }, sound: 'default', channelId: 'avisos', priority: 'high', ttl: 259_200 };
  if (telefono.plataforma !== 'ios') return mensaje;
  const son = hora.format(ahora);
  const suena = urgente || (son >= '08:00' && son < '22:00');
  if (!suena) delete mensaje.sound;
  return { ...mensaje, interruptionLevel: suena ? 'active' : 'passive', threadId: 'sistema', collapseId: asunto };
}

/** Devuelve si salió. Con `false` se vuelve a intentar en la próxima corrida. */
async function mandar(aviso, { apiBien, telefonos, ahora }) {
  if (apiBien && aviso.evento !== 'gasto_al_tope') {
    const { api, secreto } = config();
    const r = await pedir(`${api}/sistema/aviso`, { method: 'POST', headers: { 'x-cron-secret': secreto, 'Content-Type': 'application/json' }, body: JSON.stringify(aviso) });
    if (r?.json?.enviado === true) return true;
  }
  const destinos = telefonos.filter((t) => EVENTOS[aviso.evento].roles.includes(t.rol));
  if (!destinos.length) {
    console.log(`Nadie a quien avisarle: ${aviso.titulo}. ${aviso.cuerpo}`);
    return true;
  }
  const clave = process.env.EXPO_ACCESS_TOKEN;
  const r = await pedir(EXPO_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(clave ? { Authorization: `Bearer ${clave}` } : {}) },
    body: JSON.stringify(destinos.slice(0, 100).map((t) => mensajePara(t, aviso, ahora))),
  });
  return Array.isArray(r?.json?.data) && r.json.data.some((t) => t?.status === 'ok');
}

// ── Acordarse ────────────────────────────────────────────────────────────────

let enMemoria = null;

/** El permiso de la cuenta de servicio de la función: lo da la máquina en la que corre. */
async function permisoDeGoogle() {
  const res = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
    headers: { 'Metadata-Flavor': 'Google' },
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw new Error(`no hay permiso de Google (${res.status})`);
  return (await res.json()).access_token;
}

/** null si no se pudo leer: entonces tampoco se guarda, para no pisar los teléfonos con una lista vacía. */
async function leerEstado() {
  const { balde } = config();
  if (!balde) return enMemoria || estadoInicial();
  try {
    const res = await fetch(`https://storage.googleapis.com/storage/v1/b/${balde}/o/${ARCHIVO}?alt=media`, {
      headers: { Authorization: `Bearer ${await permisoDeGoogle()}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) return enMemoria || estadoInicial();
    if (!res.ok) throw new Error(`Storage contestó ${res.status}`);
    const guardado = { ...estadoInicial(), ...(await res.json()) };
    return enMemoria && enMemoria.cuando > guardado.cuando ? enMemoria : guardado;
  } catch (e) {
    console.log(`No se pudo leer el estado: ${e.message}`);
    return enMemoria;
  }
}

async function guardarEstado(estado) {
  enMemoria = estado;
  const { balde } = config();
  if (!balde) return;
  try {
    const res = await fetch(`https://storage.googleapis.com/upload/storage/v1/b/${balde}/o?uploadType=media&name=${ARCHIVO}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await permisoDeGoogle()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(estado),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Storage contestó ${res.status}`);
  } catch (e) {
    console.log(`No se pudo guardar el estado: ${e.message}`);
  }
}

// ── La corrida ───────────────────────────────────────────────────────────────

async function revisar(ahora = Date.now()) {
  const [leido, api, web] = await Promise.all([leerEstado(), mirarApi(), mirarWeb()]);
  const antes = leido || estadoInicial();
  const telefonos = api.telefonos || antes.telefonos;
  const pasos = { api: paso(antes.api, api.mal, ahora), web: paso(antes.web, web, ahora) };
  const novedades = Object.values(pasos).flatMap((p) => (p.novedad ? [p.novedad] : []));
  const avisos = avisosDe(novedades, ahora);
  const salieron = (await Promise.all(avisos.map((a) => mandar(a, { apiBien: !api.mal, telefonos, ahora })))).every(Boolean);

  // Si un aviso no salió, queda como antes de avisar: en la próxima corrida se vuelve a intentar.
  const quedo = (cual) => {
    const { despues, novedad } = pasos[cual];
    if (salieron || !novedad) return despues;
    return novedad.volvio ? antes[cual] : { ...despues, avisado: antes[cual].avisado };
  };
  const estado = { api: quedo('api'), web: quedo('web'), telefonos };
  const { cuando: _cuando, ...anterior } = antes;
  if (leido && JSON.stringify(estado) !== JSON.stringify(anterior)) await guardarEstado({ ...estado, cuando: ahora });
  else if (!leido) enMemoria = { ...estado, cuando: ahora };

  const resumen = { api: api.mal || 'bien', web: web || 'bien', telefonos: telefonos.length, avisos: avisos.map((a) => `${a.titulo}. ${a.cuerpo}`), salieron };
  if (api.mal || web || avisos.length) console.log(JSON.stringify(resumen));
  return resumen;
}

/** Punto de entrada: lo llama Cloud Scheduler. */
exports.vigia = async (_req, res) => {
  try {
    res.status(200).json(await revisar());
  } catch (e) {
    console.error(`El vigía falló: ${e.stack || e}`);
    res.status(500).json({ error: 'El vigía falló: ver los logs' });
  }
};

// Para las pruebas (test/unit/vigia.unit-spec.ts).
exports.piezas = { paso, avisosDe, mensajePara, revisar, olvidar: () => { enMemoria = null; } };
