// Los rubros de Turnos, del lado de la API: lo mínimo para crear un negocio de Turnos sin pasar por el alta web (hoy, el
// alta por WhatsApp). La fuente es el catálogo del frontend, RUBROS_TURNOS en apps/web/src/modules/turnos/datos/index.ts,
// que además trae íconos y textos de la demo que acá no hacen falta.
//
// Es una copia a mano porque la API se despliega sola (no puede importar del frontend). Para que no se desincronice, el
// test test/unit/rubros-turnos.unit-spec.ts lee ese archivo y compara clave por clave: rubro, familia, modo, seña sugerida,
// cómo se llama a quien atiende y los servicios con su duración y precio. Si cambia allá, falla hasta que se copie acá.
// También compara la familia de cada rubro con su grupo de precios (grupoDeRubro, planes-turnos.ts).

export type FamiliaTurnos = 'belleza' | 'salud' | 'deporte' | 'clases';
/** Por profesional (barbero, médico) o por sala, cabina o equipo. */
export type ModoAgendaTurnos = 'profesional' | 'recurso';

export interface ServicioTipoTurnos {
  nombre: string;
  /** Minutos. */
  duracion: number;
  /** Precio de ejemplo en pesos. */
  precio: number;
}

export interface RubroTurnosApi {
  key: string;
  familia: FamiliaTurnos;
  label: string;
  descripcion: string;
  modo: ModoAgendaTurnos;
  /** Seña sugerida, en % del precio. 0 = no pide seña. */
  sena: number;
  /** Cómo se llama a quien atiende ("Barbero"). */
  profesional: string;
  servicios: ServicioTipoTurnos[];
}

const s = (nombre: string, duracion: number, precio: number): ServicioTipoTurnos => ({ nombre, duracion, precio });

export const RUBROS_TURNOS: readonly RubroTurnosApi[] = [
  // Belleza y cuidado personal
  { key: 'barberia', familia: 'belleza', label: 'Barbería', descripcion: 'Cortes, barba y agenda por barbero', modo: 'profesional', sena: 0, profesional: 'Barbero', servicios: [
    s('Corte clásico', 30, 12000), s('Corte + barba', 45, 16500), s('Perfilado de barba', 20, 7000), s('Afeitado con toalla caliente', 30, 9500), s('Corte infantil', 25, 9000),
  ] },
  { key: 'peluqueria', familia: 'belleza', label: 'Peluquería', descripcion: 'Corte, color y peinados', modo: 'profesional', sena: 20, profesional: 'Estilista', servicios: [
    s('Corte y brushing', 60, 22000), s('Coloración completa', 120, 48000), s('Mechas / balayage', 180, 85000), s('Alisado con keratina', 150, 70000), s('Peinado para evento', 60, 30000),
  ] },
  { key: 'estilista', familia: 'belleza', label: 'Estilista independiente', descripcion: 'Tu agenda propia, a domicilio o en tu espacio', modo: 'profesional', sena: 30, profesional: 'Estilista', servicios: [
    s('Corte', 45, 18000), s('Color', 90, 40000), s('Asesoría de imagen', 60, 35000), s('Servicio a domicilio', 90, 45000),
  ] },
  { key: 'maquillaje', familia: 'belleza', label: 'Maquillaje', descripcion: 'Eventos, novias y producciones', modo: 'profesional', sena: 50, profesional: 'Maquilladora', servicios: [
    s('Maquillaje social', 60, 35000), s('Maquillaje de novia + prueba', 120, 120000), s('Maquillaje para fotos', 60, 40000), s('Clase de automaquillaje', 90, 45000),
  ] },
  { key: 'estetica', familia: 'belleza', label: 'Centro de estética', descripcion: 'Tratamientos faciales y corporales por cabina', modo: 'recurso', sena: 20, profesional: 'Cosmetóloga', servicios: [
    s('Limpieza facial profunda', 60, 28000), s('Peeling químico', 45, 35000), s('Drenaje linfático', 60, 30000), s('Radiofrecuencia corporal', 45, 32000), s('Dermaplaning', 40, 26000),
  ] },
  { key: 'unas', familia: 'belleza', label: 'Uñas / manicuría', descripcion: 'Esmaltado, kapping y esculpidas', modo: 'profesional', sena: 0, profesional: 'Manicura', servicios: [
    s('Esmaltado semipermanente', 45, 12000), s('Kapping gel', 60, 16000), s('Uñas esculpidas', 120, 28000), s('Belleza de pies', 60, 15000), s('Retiro + mantenimiento', 30, 8000),
  ] },
  { key: 'pestanas', familia: 'belleza', label: 'Pestañas y cejas', descripcion: 'Extensiones, lifting y diseño', modo: 'profesional', sena: 30, profesional: 'Lashista', servicios: [
    s('Extensiones pelo a pelo', 120, 32000), s('Lifting de pestañas', 60, 20000), s('Perfilado y laminado de cejas', 45, 16000), s('Service de extensiones', 60, 18000),
  ] },
  { key: 'depilacion', familia: 'belleza', label: 'Depilación', descripcion: 'Cera y láser por zonas', modo: 'recurso', sena: 0, profesional: 'Operadora', servicios: [
    s('Láser — zona chica', 15, 14000), s('Láser — piernas completas', 45, 42000), s('Cera — cavado', 20, 9000), s('Cera — piernas', 40, 13000),
  ] },
  { key: 'spa', familia: 'belleza', label: 'Spa y masajes', descripcion: 'Masajes, circuitos y días de spa', modo: 'recurso', sena: 30, profesional: 'Masajista', servicios: [
    s('Masaje descontracturante', 60, 30000), s('Piedras calientes', 75, 38000), s('Circuito de aguas', 120, 45000), s('Día de spa para dos', 240, 150000),
  ] },
  { key: 'tatuajes', familia: 'belleza', label: 'Tatuajes y piercing', descripcion: 'Sesiones por artista con seña', modo: 'profesional', sena: 30, profesional: 'Artista', servicios: [
    s('Consulta de diseño', 30, 0), s('Tatuaje chico', 60, 45000), s('Sesión de 3 horas', 180, 140000), s('Piercing (incluye joya)', 20, 25000),
  ] },

  // Salud
  { key: 'consulta', familia: 'salud', label: 'Consulta médica particular', descripcion: 'Un consultorio, tu agenda y tus pacientes', modo: 'profesional', sena: 0, profesional: 'Médico/a', servicios: [
    s('Consulta', 30, 35000), s('Control', 20, 25000), s('Consulta a domicilio', 40, 48000), s('Apto físico', 20, 20000),
  ] },
  { key: 'centro-medico', familia: 'salud', label: 'Centro médico', descripcion: 'Varias especialidades y profesionales', modo: 'profesional', sena: 0, profesional: 'Profesional', servicios: [
    s('Clínica médica', 20, 30000), s('Pediatría', 20, 30000), s('Cardiología', 30, 42000), s('Ginecología', 30, 40000), s('Dermatología', 20, 38000),
  ] },
  { key: 'clinica', familia: 'salud', label: 'Clínica', descripcion: 'Consultorios, estudios y guardias', modo: 'recurso', sena: 0, profesional: 'Profesional', servicios: [
    s('Consulta de especialista', 30, 40000), s('Ecografía', 30, 45000), s('Electrocardiograma', 20, 25000), s('Laboratorio (extracción)', 10, 18000),
  ] },
  { key: 'odonto', familia: 'salud', label: 'Clínica odontológica', descripcion: 'Tratamientos por etapas y sillones', modo: 'profesional', sena: 0, profesional: 'Odontólogo/a', servicios: [
    s('Consulta y diagnóstico', 30, 30000), s('Limpieza', 45, 38000), s('Arreglo de caries', 45, 55000), s('Blanqueamiento', 90, 150000), s('Control de ortodoncia', 20, 35000),
  ] },
  { key: 'medicina-estetica', familia: 'salud', label: 'Clínica de medicina estética', descripcion: 'Tratamientos médicos con seña', modo: 'profesional', sena: 30, profesional: 'Médico/a', servicios: [
    s('Consulta de evaluación', 30, 30000), s('Toxina botulínica', 30, 280000), s('Ácido hialurónico', 45, 320000), s('Mesoterapia', 40, 90000), s('Plasma rico en plaquetas', 60, 120000),
  ] },
  { key: 'kinesio', familia: 'salud', label: 'Kinesiólogo o fisioterapeuta', descripcion: 'Sesiones y tratamientos en serie', modo: 'profesional', sena: 0, profesional: 'Kinesiólogo/a', servicios: [
    s('Evaluación inicial', 45, 30000), s('Sesión de kinesiología', 45, 22000), s('Rehabilitación deportiva', 60, 28000), s('Drenaje linfático', 60, 26000), s('Pack de 10 sesiones', 45, 190000),
  ] },
  { key: 'psico', familia: 'salud', label: 'Psicología', descripcion: 'Sesiones recurrentes fijas', modo: 'profesional', sena: 0, profesional: 'Psicólogo/a', servicios: [
    s('Primera entrevista', 50, 35000), s('Sesión individual', 50, 30000), s('Sesión de pareja', 60, 42000), s('Orientación a padres', 50, 32000),
  ] },
  { key: 'nutricion', familia: 'salud', label: 'Nutricionista', descripcion: 'Planes y controles periódicos', modo: 'profesional', sena: 0, profesional: 'Nutricionista', servicios: [
    s('Primera consulta + plan', 60, 38000), s('Control', 30, 22000), s('Antropometría', 30, 20000), s('Plan para deportistas', 45, 30000),
  ] },
  { key: 'podologia', familia: 'salud', label: 'Podología', descripcion: 'Atención y tratamientos de pie', modo: 'profesional', sena: 0, profesional: 'Podólogo/a', servicios: [
    s('Atención podológica', 45, 22000), s('Uña encarnada', 45, 30000), s('Estudio de la pisada', 40, 35000), s('Plantillas a medida', 30, 60000),
  ] },
  { key: 'fono', familia: 'salud', label: 'Fonoaudiología', descripcion: 'Evaluaciones y sesiones de tratamiento', modo: 'profesional', sena: 0, profesional: 'Fonoaudiólogo/a', servicios: [
    s('Evaluación', 60, 32000), s('Sesión de tratamiento', 45, 24000), s('Audiometría', 30, 26000),
  ] },
  { key: 'medicina-alternativa', familia: 'salud', label: 'Medicina alternativa', descripcion: 'Acupuntura, reiki, homeopatía y más', modo: 'profesional', sena: 20, profesional: 'Terapeuta', servicios: [
    s('Acupuntura', 50, 26000), s('Reiki', 60, 22000), s('Reflexología', 45, 20000), s('Consulta homeopática', 60, 30000),
  ] },

  // Bienestar
  { key: 'electro', familia: 'deporte', label: 'Electroestimulación', descripcion: 'Sesiones cortas por equipo', modo: 'recurso', sena: 0, profesional: 'Entrenador/a', servicios: [
    s('Sesión EMS', 20, 18000), s('Sesión EMS + masaje', 40, 28000), s('Evaluación corporal', 30, 12000), s('Pack de 8 sesiones', 20, 128000),
  ] },

  // Clases particulares
  { key: 'clases', familia: 'clases', label: 'Clases particulares', descripcion: 'Apoyo escolar, idiomas y música', modo: 'profesional', sena: 0, profesional: 'Profe', servicios: [
    s('Clase individual', 60, 15000), s('Clase a domicilio', 60, 19000), s('Clase de prueba', 30, 0), s('Pack de 4 clases', 60, 54000),
  ] },
];

// Qué cuenta cada rubro cuando se le pregunta el tamaño (cuántos atienden, o cuántos espacios tiene): uno y varios. Copia de
// UNIDAD en apps/web/src/modules/turnos/datos/planes.ts; el mismo test compara las dos. Los que no están: profesional.
export const UNIDAD_DE_TURNOS: Record<string, [string, string]> = {
  barberia: ['barbero', 'barberos'],
  peluqueria: ['estilista', 'estilistas'],
  estilista: ['estilista', 'estilistas'],
  maquillaje: ['maquilladora', 'maquilladoras'],
  estetica: ['cabina', 'cabinas'],
  unas: ['manicura', 'manicuras'],
  pestanas: ['lashista', 'lashistas'],
  depilacion: ['cabina', 'cabinas'],
  spa: ['sala', 'salas'],
  tatuajes: ['artista', 'artistas'],
  clinica: ['consultorio', 'consultorios'],
  electro: ['equipo', 'equipos'],
  clases: ['profe', 'profes'],
};
/** ["barbero", "barberos"], ["cabina", "cabinas"]. */
export const unidadesDe = (r: Pick<RubroTurnosApi, 'key'>): [string, string] => UNIDAD_DE_TURNOS[r.key] ?? ['profesional', 'profesionales'];
/** Se cuenta por cabina, consultorio o equipo, y no por persona. */
export const esPorEspacio = (r: Pick<RubroTurnosApi, 'modo'>): boolean => r.modo === 'recurso';
/** "¿Cuántos atienden?", o "¿Cuántas cabinas tenés?" en los rubros que cuentan espacios (preguntaTamano en la web). */
export function preguntaDeTamano(r: Pick<RubroTurnosApi, 'key' | 'modo'>): string {
  if (!esPorEspacio(r)) return '¿Cuántos atienden?';
  const [uno, varios] = unidadesDe(r);
  return `¿${uno === 'consultorio' || uno === 'equipo' ? 'Cuántos' : 'Cuántas'} ${varios} tenés?`;
}
/** Cómo se les dice a quienes atiende. */
export const genteDe = (r: Pick<RubroTurnosApi, 'familia'>): 'pacientes' | 'clientes' => (r.familia === 'salud' ? 'pacientes' : 'clientes');

/**
 * Los rubros sin catálogo de productos: copia de SIN_CATALOGO en la web (datos/catalogo.ts), que un test compara. Un
 * negocio que cambió de rubro puede tener productos guardados: si el suyo está acá, no se muestran.
 */
export const SIN_CATALOGO: readonly string[] = ['consulta', 'centro-medico', 'clinica', 'psico', 'fono'];

export const rubroTurnos = (key: string | null | undefined): RubroTurnosApi | undefined => RUBROS_TURNOS.find((r) => r.key === key);

/**
 * El nombre de la primera agenda de un rubro "por sala", como la arma el panel (recursosDe en el catálogo del frontend):
 * consultorio en salud, equipo en bienestar, cabina en el resto.
 */
export function primerEspacioDe(r: Pick<RubroTurnosApi, 'familia'>): string {
  return r.familia === 'salud' ? 'Consultorio 1' : r.familia === 'deporte' ? 'Equipo 1' : 'Cabina 1';
}
