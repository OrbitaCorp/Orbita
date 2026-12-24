// Los negocios de prueba de Turnos, uno por rubro (los siembra seed-turnos-prueba.ts). Todo es inventado.
//
// Los servicios, duraciones y precios salen de src/onboarding/rubros-turnos.ts; acá va lo que cambia de un negocio a
// otro: el plan, el horario, las agendas y el equipo con cómo cobra cada uno.
import type { PlanTurnos } from '../src/subscriptions/planes-turnos';

/** 0 = domingo; minutos desde las 00:00 de Argentina. */
export type Horario = Record<string, number[][]>;
const semana = (dias: number[], tramos: number[][]): Horario => Object.fromEntries(dias.map((d) => [String(d), tramos]));
const h = (hh: number, mm = 0) => hh * 60 + mm;
const LV = [1, 2, 3, 4, 5];
const LS = [1, 2, 3, 4, 5, 6];
const MS = [2, 3, 4, 5, 6];

const PARTIDO = semana(LS, [[h(9), h(13)], [h(16), h(20)]]);
const SALON = semana(MS, [[h(10), h(20)]]);
const CONSULTORIO = semana(LV, [[h(8), h(12)], [h(14), h(19)]]);
const CORRIDO = semana(LS, [[h(9), h(19)]]);
const SPA = semana(LS, [[h(10), h(21)]]);
const TARDES = semana(LV, [[h(14), h(21)]]);
const NOCHE = semana(MS, [[h(12), h(21)]]);

/** Una agenda que no atiende todo el horario del negocio. */
export type HorarioPropio = 'tarde' | 'manana' | 'tres-dias';

export interface Pago { forma: 'comision' | 'sueldo' | 'mixto' | 'alquiler'; comision: number; sueldo: number; alquiler: number; cada: 'semana' | 'quincena' | 'mes' }
const pago = (forma: Pago['forma'], cada: Pago['cada'], v: Partial<Pago>): Pago => ({ forma, comision: 50, sueldo: 0, alquiler: 0, cada, ...v });
export const comision = (pct: number, cada: Pago['cada'] = 'semana') => pago('comision', cada, { comision: pct });
const sueldo = (monto: number) => pago('sueldo', 'mes', { sueldo: monto });
const mixto = (fijo: number, pct: number) => pago('mixto', 'mes', { sueldo: fijo, comision: pct });
const alquiler = (monto: number) => pago('alquiler', 'mes', { alquiler: monto });

export interface PersonaDePrueba {
  nombre: string;
  rolId: string;
  /** null = el dueño, que no se liquida. */
  pago: Pago | null;
  /** Rubros por profesional: tiene agenda propia (true). Por cabina: el índice del espacio donde atiende. */
  agenda?: true | number;
  horario?: HorarioPropio;
  /** Los servicios que hace (índices del rubro). Sin esto, todos. */
  hace?: number[];
  /** Tiene cuenta para entrar al panel: con cuál de los dos emails de prueba del equipo. */
  cuenta?: 'profesional' | 'recepcion';
}

export interface NegocioDePrueba {
  rubro: string;
  nombre: string;
  /** El plan que rige: pagando (PAID) el que dice; 'prueba' es la prueba gratis de 25 días y 'cortesia', sin vencimiento (las dos valen Centro). */
  plan: PlanTurnos | 'prueba' | 'cortesia';
  avanzado?: boolean;
  horario: Horario;
  personas: PersonaDePrueba[];
  /** Rubros por cabina: sus espacios y qué se hace en cada uno (índices del rubro). */
  espacios?: { nombre: string; hace?: number[] }[];
  /** Los turnos del sitio quedan a confirmar. */
  manual?: boolean;
}

const dueno = (nombre: string, extra: Partial<PersonaDePrueba> = {}): PersonaDePrueba => ({ nombre, rolId: 'dueno', pago: null, agenda: true, ...extra });
const solo = (nombre: string) => [dueno(nombre)];
const recepcion = (nombre: string, monto = 620000): PersonaDePrueba => ({ nombre, rolId: 'recepcion', pago: sueldo(monto), cuenta: 'recepcion' });

export const NEGOCIOS: readonly NegocioDePrueba[] = [
  { rubro: 'barberia', nombre: 'Barbería de Prueba', plan: 'cortesia', horario: PARTIDO, personas: [
    dueno('Martín Ríos'),
    { nombre: 'Lucas Ferreyra', rolId: 'profesional', pago: comision(50), agenda: true, cuenta: 'profesional' },
    { nombre: 'Nico Álvarez', rolId: 'aprendiz', pago: mixto(250000, 20), agenda: true, horario: 'tarde' },
    recepcion('Caro Gómez'),
  ] },
  { rubro: 'peluqueria', nombre: 'Peluquería de Prueba', plan: 'equipo', avanzado: true, horario: SALON, personas: [
    dueno('Silvina Acosta'),
    { nombre: 'Romina Paz', rolId: 'profesional', pago: comision(45), agenda: true, cuenta: 'profesional', hace: [0, 4] },
    { nombre: 'Dante Luna', rolId: 'colorista', pago: comision(40, 'quincena'), agenda: true, hace: [1, 2, 3] },
    { nombre: 'Mica Ojeda', rolId: 'asistente', pago: sueldo(480000) },
    recepcion('Noelia Bravo'),
  ] },
  { rubro: 'estilista', nombre: 'Estilista de Prueba', plan: 'independiente', horario: SALON, personas: solo('Abril Montes') },
  { rubro: 'maquillaje', nombre: 'Maquillaje de Prueba', plan: 'independiente', avanzado: true, horario: NOCHE, personas: solo('Delfina Roldán') },
  { rubro: 'estetica', nombre: 'Estética de Prueba', plan: 'centro', horario: CORRIDO,
    espacios: [{ nombre: 'Cabina 1', hace: [0, 1, 4] }, { nombre: 'Cabina 2', hace: [0, 1, 4] }, { nombre: 'Cabina 3', hace: [2] }, { nombre: 'Cabina 4', hace: [2, 3] }, { nombre: 'Cabina 5', hace: [3] }, { nombre: 'Cabina 6' }],
    personas: [
      dueno('Verónica Salas', { agenda: undefined }),
      { nombre: 'Pilar Quiroga', rolId: 'profesional', pago: comision(45), agenda: 0, cuenta: 'profesional' },
      { nombre: 'Jimena Toledo', rolId: 'profesional', pago: mixto(350000, 20), agenda: 1 },
      { nombre: 'Gastón Rey', rolId: 'masajista', pago: comision(50, 'quincena'), agenda: 2 },
      { nombre: 'Lorena Báez', rolId: 'masajista', pago: alquiler(300000), agenda: 3 },
      { nombre: 'Celeste Ibarra', rolId: 'encargado', pago: sueldo(850000) },
      recepcion('Paula Ortiz'),
    ] },
  // Equipo lleno: 5 agendas de 5. Sumar la sexta tiene que pedir Centro.
  { rubro: 'unas', nombre: 'Uñas de Prueba', plan: 'equipo', horario: SALON, personas: [
    dueno('Brenda Suárez'),
    { nombre: 'Aldana Cruz', rolId: 'profesional', pago: comision(50), agenda: true, cuenta: 'profesional' },
    { nombre: 'Yamila Ponce', rolId: 'profesional', pago: comision(45, 'quincena'), agenda: true },
    { nombre: 'Tamara Vega', rolId: 'profesional', pago: alquiler(180000), agenda: true },
    { nombre: 'Luz Herrera', rolId: 'aprendiz', pago: mixto(200000, 15), agenda: true, horario: 'tarde' },
    recepcion('Sol Farías', 540000),
  ] },
  { rubro: 'pestanas', nombre: 'Pestañas de Prueba', plan: 'equipo', horario: SALON, personas: [
    dueno('Florencia Nieto'),
    { nombre: 'Antonella Roca', rolId: 'profesional', pago: comision(50), agenda: true, cuenta: 'profesional' },
    { nombre: 'Milena Duarte', rolId: 'aprendiz', pago: mixto(180000, 15), agenda: true, horario: 'tarde' },
  ] },
  { rubro: 'depilacion', nombre: 'Depilación de Prueba', plan: 'equipo', horario: CORRIDO,
    espacios: [{ nombre: 'Cabina láser', hace: [0, 1] }, { nombre: 'Cabina 2', hace: [2, 3] }, { nombre: 'Cabina 3', hace: [2, 3] }],
    personas: [
      dueno('Mariela Cáceres', { agenda: undefined }),
      { nombre: 'Rocío Medrano', rolId: 'profesional', pago: comision(35), agenda: 0, cuenta: 'profesional' },
      { nombre: 'Vanesa Ledesma', rolId: 'profesional', pago: sueldo(700000), agenda: 1 },
      recepcion('Karen Vidal'),
    ] },
  { rubro: 'spa', nombre: 'Spa de Prueba', plan: 'centro', horario: SPA,
    espacios: [{ nombre: 'Sala de masajes 1', hace: [0, 1] }, { nombre: 'Sala de masajes 2', hace: [0, 1] }, { nombre: 'Circuito de aguas', hace: [2] }, { nombre: 'Suite para dos', hace: [3] }],
    personas: [
      dueno('Horacio Peralta', { agenda: undefined }),
      { nombre: 'Marcos Villalba', rolId: 'profesional', pago: comision(50), agenda: 0, cuenta: 'profesional' },
      { nombre: 'Analía Correa', rolId: 'profesional', pago: mixto(400000, 20), agenda: 1 },
      { nombre: 'Irina Campos', rolId: 'cosmetologa', pago: sueldo(720000), agenda: 3 },
      recepcion('Lara Ferro'),
    ] },
  { rubro: 'tatuajes', nombre: 'Tatuajes de Prueba', plan: 'equipo', avanzado: true, horario: NOCHE, personas: [
    dueno('Ramiro Cuello'),
    { nombre: 'Kiara Blanco', rolId: 'profesional', pago: alquiler(280000), agenda: true, cuenta: 'profesional', hace: [0, 1, 2] },
    { nombre: 'Iván Soto', rolId: 'perforador', pago: comision(50), agenda: true, hace: [3] },
    { nombre: 'Uma Rivas', rolId: 'aprendiz', pago: comision(30, 'mes'), agenda: true, hace: [1], horario: 'tarde' },
  ] },

  { rubro: 'consulta', nombre: 'Consultorio de Prueba', plan: 'independiente', horario: CONSULTORIO, personas: solo('Dra. Elena Marchetti') },
  // Más de 5 agendas: solo entra en Centro. Cada profesional hace su especialidad.
  { rubro: 'centro-medico', nombre: 'Centro Médico de Prueba', plan: 'centro', horario: CONSULTORIO, personas: [
    dueno('Dr. Osvaldo Grimaldi', { hace: [0] }),
    { nombre: 'Dra. Patricia Lagos', rolId: 'profesional', pago: comision(65, 'quincena'), agenda: true, hace: [1], cuenta: 'profesional' },
    { nombre: 'Dr. Hernán Vidal', rolId: 'profesional', pago: comision(60, 'mes'), agenda: true, hace: [2] },
    { nombre: 'Dra. Mónica Arrieta', rolId: 'profesional', pago: alquiler(420000), agenda: true, hace: [3], horario: 'tres-dias' },
    { nombre: 'Dr. Esteban Roca', rolId: 'profesional', pago: alquiler(380000), agenda: true, hace: [4], horario: 'tarde' },
    { nombre: 'Dra. Julia Benavídez', rolId: 'profesional', pago: comision(60, 'quincena'), agenda: true, hace: [1], horario: 'manana' },
    { nombre: 'Dr. Raúl Pereyra', rolId: 'profesional', pago: sueldo(1600000), agenda: true, hace: [0] },
    { nombre: 'Graciela Funes', rolId: 'enfermeria', pago: sueldo(780000) },
    { nombre: 'Sergio Maidana', rolId: 'administracion', pago: sueldo(900000) },
    recepcion('Natalia Coria', 700000),
  ] },
  { rubro: 'clinica', nombre: 'Clínica de Prueba', plan: 'centro', horario: CONSULTORIO,
    espacios: [{ nombre: 'Consultorio 1', hace: [0] }, { nombre: 'Consultorio 2', hace: [0] }, { nombre: 'Consultorio 3', hace: [0, 2] }, { nombre: 'Ecografía', hace: [1] }, { nombre: 'Electrocardiogramas', hace: [2] }, { nombre: 'Laboratorio', hace: [3] }],
    personas: [
      dueno('Dr. Gustavo Olmedo', { agenda: undefined }),
      { nombre: 'Dra. Carina Sotelo', rolId: 'profesional', pago: comision(60, 'quincena'), agenda: 0, cuenta: 'profesional' },
      { nombre: 'Dr. Pablo Iriarte', rolId: 'profesional', pago: alquiler(450000), agenda: 1 },
      { nombre: 'Lic. Daniela Prado', rolId: 'profesional', pago: mixto(700000, 15), agenda: 3 },
      { nombre: 'Rosa Giménez', rolId: 'enfermeria', pago: sueldo(780000) },
      recepcion('Micaela Torres', 700000),
    ] },
  { rubro: 'odonto', nombre: 'Odontología de Prueba', plan: 'equipo', avanzado: true, horario: CONSULTORIO, personas: [
    dueno('Dra. Cecilia Navarro'),
    { nombre: 'Dr. Federico Lanza', rolId: 'profesional', pago: comision(45, 'quincena'), agenda: true, cuenta: 'profesional' },
    { nombre: 'Dra. Agostina Ruiz', rolId: 'profesional', pago: comision(50, 'mes'), agenda: true, hace: [0, 4], horario: 'tres-dias' },
    { nombre: 'Belén Oviedo', rolId: 'asistente', pago: sueldo(650000) },
    recepcion('Claudia Ramos', 680000),
  ] },
  { rubro: 'medicina-estetica', nombre: 'Medicina Estética de Prueba', plan: 'centro', horario: CONSULTORIO, manual: true, personas: [
    dueno('Dra. Victoria Alsina'),
    { nombre: 'Dr. Ignacio Ferrari', rolId: 'profesional', pago: comision(35, 'quincena'), agenda: true, cuenta: 'profesional' },
    { nombre: 'Dra. Renata Costa', rolId: 'profesional', pago: mixto(900000, 10), agenda: true, hace: [0, 3, 4] },
    recepcion('Magalí Sosa', 700000),
  ] },
  { rubro: 'kinesio', nombre: 'Kinesiología de Prueba', plan: 'equipo', horario: CONSULTORIO, personas: [
    dueno('Lic. Andrés Molina'),
    { nombre: 'Lic. Carla Benítez', rolId: 'profesional', pago: comision(55, 'quincena'), agenda: true, cuenta: 'profesional' },
    { nombre: 'Lic. Tomás Agüero', rolId: 'profesional', pago: alquiler(260000), agenda: true, horario: 'tarde' },
    recepcion('Elisa Robles'),
  ] },
  { rubro: 'psico', nombre: 'Psicología de Prueba', plan: 'independiente', horario: TARDES, manual: true, personas: solo('Lic. Laura Escobar') },
  { rubro: 'nutricion', nombre: 'Nutrición de Prueba', plan: 'independiente', avanzado: true, horario: CONSULTORIO, personas: solo('Lic. Sabrina Ortega') },
  { rubro: 'podologia', nombre: 'Podología de Prueba', plan: 'equipo', horario: CONSULTORIO, personas: [
    dueno('Silvia Maldonado'),
    { nombre: 'Jorge Pintos', rolId: 'profesional', pago: comision(50), agenda: true, cuenta: 'profesional' },
  ] },
  { rubro: 'fono', nombre: 'Fonoaudiología de Prueba', plan: 'independiente', horario: TARDES, personas: solo('Lic. Marina Godoy') },
  { rubro: 'medicina-alternativa', nombre: 'Terapias de Prueba', plan: 'equipo', avanzado: true, horario: CORRIDO, personas: [
    dueno('Alicia Bermúdez', { hace: [0, 3] }),
    { nombre: 'Rubén Cardozo', rolId: 'profesional', pago: alquiler(200000), agenda: true, hace: [1, 2], cuenta: 'profesional' },
  ] },

  { rubro: 'electro', nombre: 'Electroestimulación de Prueba', plan: 'prueba', horario: SPA,
    espacios: [{ nombre: 'Equipo 1' }, { nombre: 'Equipo 2' }, { nombre: 'Equipo 3' }],
    personas: [
      dueno('Leandro Figueroa', { agenda: undefined }),
      { nombre: 'Camila Juárez', rolId: 'profesional', pago: mixto(450000, 15), agenda: 0, cuenta: 'profesional' },
      { nombre: 'Bruno Salvatierra', rolId: 'profesional', pago: comision(40), agenda: 1 },
    ] },
  { rubro: 'clases', nombre: 'Clases de Prueba', plan: 'independiente', avanzado: true, horario: TARDES, personas: solo('Prof. Mariano Lezcano') },
];
