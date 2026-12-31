// Cuándo una tarea automática falló de verdad y qué dice el aviso 24 (src/notificaciones-app/vigilancia/tareas.ts).
import { textoDelAviso } from '../../src/notificaciones-app/avisos-del-equipo';
import {
  anotarFallas, avisoDeCorrida, avisoDePasos, comoFallo, corridasParaMirar, faltaronEnElReporte, marcarAvisadas, PASOS, porAvisar,
  type Anotadas, type Corrida, type CorridaEsperada, type Falla, type Grupo, type Paso,
} from '../../src/notificaciones-app/vigilancia/tareas';
import { CronRunsService } from '../../src/internal-cron/cron-runs.service';

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
// Lunes 28/12/2026 a las 12 de Argentina.
const AHORA = new Date('2026-12-28T15:00:00Z');
const hace = (ms: number) => new Date(AHORA.getTime() - ms);
const en = (ms: number) => new Date(AHORA.getTime() + ms);
const HACE_MUCHO = hace(30 * DIA);

describe('las corridas de Cloud Scheduler', () => {
  const claves = (ahora: string) => corridasParaMirar(new Date(ahora)).map((c) => `${c.job} ${c.runKey}`);

  it('mira la de anoche, el resumen de ayer y el de hoy, y el reporte del lunes', () => {
    expect(claves('2026-12-28T15:00:00Z')).toEqual([
      'nightly-subscriptions-maintenance 2026-12-28', 'resumen-diario 2026-12-27', 'resumen-diario 2026-12-28', 'reporte-semanal 2026-W53',
    ]);
  });

  it('la clave de la semana es la que guardó la corrida, también el domingo a la noche (en UTC ya es lunes)', () => {
    const laQueGuardo = CronRunsService.claveDeLaSemana(new Date('2026-12-28T09:00:00Z'));
    expect(claves('2027-01-04T01:00:00Z')).toContain(`reporte-semanal ${laQueGuardo}`);
    expect(claves('2027-01-04T12:00:00Z')).toContain('reporte-semanal 2027-W01');
  });

  const esperada: CorridaEsperada = { job: 'resumen-diario', runKey: '2026-12-28', inicio: hace(12 * HORA), limite: hace(HORA) };
  const corrida = (over: Partial<Corrida>): Corrida => ({ startedAt: hace(2 * HORA), finishedAt: hace(2 * HORA), ok: true, detalle: null, ...over });

  it('falló de verdad si terminó con error y nadie la reintentó, si quedó a medias o si no corrió', () => {
    expect(comoFallo(esperada, corrida({}), AHORA, HACE_MUCHO)).toBeNull();
    expect(comoFallo(esperada, corrida({ ok: false }), AHORA, HACE_MUCHO)).toBe('con error');
    // Recién falló: puede venir el reintento.
    expect(comoFallo(esperada, corrida({ ok: false, finishedAt: hace(3 * MINUTO) }), AHORA, HACE_MUCHO)).toBeNull();
    // Todavía está corriendo.
    expect(comoFallo(esperada, corrida({ ok: null, finishedAt: null, startedAt: hace(5 * MINUTO) }), AHORA, HACE_MUCHO)).toBeNull();
    expect(comoFallo(esperada, corrida({ ok: null, finishedAt: null, startedAt: hace(31 * MINUTO) }), AHORA, HACE_MUCHO)).toBe('a medias');
    expect(comoFallo(esperada, undefined, AHORA, HACE_MUCHO)).toBe('no corrió');
    expect(comoFallo({ ...esperada, limite: en(HORA) }, undefined, AHORA, HACE_MUCHO)).toBeNull();
  });

  it('lo que pasó antes de empezar a controlar no cuenta', () => {
    expect(comoFallo(esperada, corrida({ ok: false }), AHORA, hace(HORA))).toBeNull();
    expect(comoFallo(esperada, undefined, AHORA, hace(30 * MINUTO))).toBeNull();
  });

  it('dice qué falló, a cuántos afectó y con qué error', () => {
    expect(avisoDeCorrida({ ...esperada, job: 'nightly-subscriptions-maintenance' }, 'con error', 'connect ETIMEDOUT', 6)).toEqual({
      evento: 'tarea_fallida',
      titulo: 'Falló el control de los cobros',
      cuerpo: '6 suscripciones vencidas pueden haber quedado sin revisar. Error: «connect ETIMEDOUT»',
      asunto: 'tarea:nightly-subscriptions-maintenance',
      unaVez: 'tarea:nightly-subscriptions-maintenance:2026-12-28',
    });
    const cobros = { ...esperada, job: 'nightly-subscriptions-maintenance' } as const;
    expect(avisoDeCorrida(cobros, 'a medias', null, 1)).toMatchObject({ titulo: 'Quedó incompleto el control de los cobros', cuerpo: '1 suscripción vencida puede haber quedado sin revisar.' });
    expect(avisoDeCorrida(cobros, 'no corrió', null, 0).cuerpo).toBe('No había suscripciones vencidas.');
    expect(avisoDeCorrida(esperada, 'no corrió', null, 12)).toMatchObject({ titulo: 'No se ejecutó el resumen del día de los negocios', cuerpo: '12 negocios no lo recibieron.' });
    expect(avisoDeCorrida({ ...esperada, job: 'reporte-semanal' }, 'con error', null, 1)).toMatchObject({ titulo: 'Falló el aviso del reporte semanal', cuerpo: '1 negocio no lo recibió.' });
    // Si no se pudo contar, igual sale.
    expect(avisoDeCorrida(esperada, 'no corrió', null, null).cuerpo).toBe('El detalle está en el registro de la API.');
  });
});

describe('los pasos de una corrida', () => {
  const falla = (paso: Paso, error = 'sin base', afecta?: string): Falla => ({ paso, error, ...(afecta ? { afecta } : {}) });
  const RECORDATORIOS: Paso = 'Recordatorios de reservas';

  /** Corre cada 5 minutos con lo que falló en cada una, y devuelve los minutos en los que sale un aviso. */
  function correr(fallas: Falla[][], cada = 5 * MINUTO, grupo: Grupo = 'cada-5') {
    let anotadas: Anotadas = {};
    const salieron: { minuto: number; unaVez: string; titulo: string }[] = [];
    fallas.forEach((estas, i) => {
      const ahora = en(i * cada);
      anotadas = anotarFallas(anotadas, estas, grupo, ahora);
      const pasos = porAvisar(anotadas, grupo, ahora);
      if (pasos.length === 0) return;
      const { unaVez, titulo } = avisoDePasos(pasos, anotadas, grupo, ahora);
      salieron.push({ minuto: (i * cada) / MINUTO, unaVez, titulo });
      anotadas = marcarAvisadas(anotadas, pasos, ahora);
    });
    return { salieron, anotadas };
  }

  it('un tropezón que se arregla solo no avisa; si a los 10 minutos sigue, una vez', () => {
    const mal = [falla(RECORDATORIOS)];
    expect(correr([mal, mal, [], mal, []])).toEqual({ salieron: [], anotadas: {} });
    expect(correr(Array<Falla[]>(12).fill(mal)).salieron.map((s) => s.minuto)).toEqual([10]);
  });

  it('si anda y falla a cada rato avisa como mucho una vez por día, y si nadie lo arregla vuelve a avisar', () => {
    const mal = [falla(RECORDATORIOS)];
    const aCadaRato = Array.from({ length: 200 }, (_, i) => (i % 6 < 4 ? mal : []));
    expect(correr(aCadaRato).salieron.map((s) => s.minuto)).toEqual([10]);
    const dosDias = correr(Array<Falla[]>(2 * 288).fill(mal)).salieron;
    expect(dosDias.map((s) => s.minuto)).toEqual([10, 24 * 60 + 10]);
    // Con otra clave: si no, la segunda no saldría.
    expect(new Set(dosDias.map((s) => s.unaVez)).size).toBe(2);
  });

  it('una que empieza a fallar cuando ya se avisó de otra sale sola', () => {
    const uno = [falla(RECORDATORIOS)];
    const dos = [...uno, falla('Captación por WhatsApp')];
    expect(correr([uno, uno, uno, dos, dos, dos, dos]).salieron.map((s) => [s.minuto, s.titulo])).toEqual([
      [10, 'Fallan los recordatorios de reservas por correo'], [25, 'Falla la captación por WhatsApp'],
    ]);
  });

  it('lo de la medianoche y lo de los lunes avisan a la primera', () => {
    expect(porAvisar(anotarFallas({}, [falla('Search Console')], 'noche', AHORA), 'noche', AHORA)).toEqual(['Search Console']);
    const reporte = [falla('Reporte semanal con link', '', 'No se envió a 6 tiendas.')];
    // Cada lunes es otro reporte: avisa cada vez que falla.
    expect(correr([reporte, reporte, [], reporte], 7 * DIA, 'semana').salieron.map((s) => s.minuto / (7 * 24 * 60))).toEqual([0, 1, 3]);
    // Lo que falla todas las noches, no: ya se sabe. Si una noche anduvo, la próxima falla es otra.
    const mal = [falla('Search Console')];
    expect(correr(Array<Falla[]>(6).fill(mal), DIA, 'noche').salieron).toHaveLength(1);
    expect(correr([mal, mal, [], mal], DIA, 'noche').salieron.map((s) => s.minuto / (24 * 60))).toEqual([0, 3]);
  });

  const avisar = (fallas: Falla[], grupo: Grupo, desde = 12 * MINUTO) => avisoDePasos(fallas.map((f) => f.paso), anotarFallas({}, fallas, grupo, hace(desde)), grupo, AHORA);

  it('dice qué falla, desde cuándo y con qué error', () => {
    expect(avisar([falla(RECORDATORIOS, '\nInvalid `prisma.reserva.findMany()` invocation:\n\nCan\'t reach database server')], 'cada-5')).toMatchObject({
      evento: 'tarea_fallida',
      titulo: 'Fallan los recordatorios de reservas por correo',
      cuerpo: 'Los clientes no los reciben. Desde las 11:48. Error: «Can\'t reach database server»',
      asunto: 'tareas:cada-5',
    });
    expect(avisar([falla('Verificación automática de dominios', 'x'.repeat(200))], 'cada-5', 25 * HORA).cuerpo).toBe(
      `Los dominios nuevos no se activan solos. Desde hace 1 día. Error: «${'x'.repeat(80)}…»`,
    );
    expect(avisar([falla('Vencimiento de dominios')], 'noche')).toMatchObject({
      titulo: 'Fallaron los avisos de dominios por vencer', cuerpo: 'Los dueños no los recibieron. Se vuelve a intentar a la medianoche. Error: «sin base»',
    });
    expect(avisar([falla('Reporte semanal con link', '', 'No se envió a 6 tiendas.')], 'semana')).toMatchObject({ titulo: 'Falló el reporte semanal', cuerpo: 'No se envió a 6 tiendas.' });
  });

  it('varias juntas son un solo aviso', () => {
    const cinco: Paso[] = ['Reservas sin seña', RECORDATORIOS, 'Captación por WhatsApp', 'Muestras por WhatsApp', 'Primeros pasos por WhatsApp'];
    expect(avisar(cinco.slice(0, 2).map((p) => falla(p)), 'cada-5')).toMatchObject({
      titulo: 'Fallan 2 tareas automáticas', cuerpo: 'El control de las reservas sin seña y los recordatorios de reservas por correo. Desde las 11:48.',
    });
    const todas = avisar(cinco.map((p) => falla(p)), 'cada-5');
    expect(todas.titulo).toBe('Fallan 5 tareas automáticas');
    expect(todas.cuerpo).toContain('la captación por WhatsApp y 2 más.');
    expect(avisar([falla('Search Console'), falla('Fechas de la demo')], 'noche').titulo).toBe('Fallaron 2 tareas automáticas');
  });

  it('el error no muestra datos de nadie, y se lo tapa a quien eligió no ver mensajes', () => {
    const aviso = avisar([falla(RECORDATORIOS, 'No se pudo mandar a alguien@ejemplo.com con access_token=EAAB123')], 'cada-5');
    expect(textoDelAviso(aviso).cuerpo).toContain('Error: «No se pudo mandar a ••• con access_token=•••»');
    expect(textoDelAviso(aviso, true).cuerpo).toBe('Los clientes no los reciben. Desde las 11:48. Error: •••');
  });

  it('todos los nombres llevan artículo: de ahí sale si es «Falla» o «Fallan», y entran en el título', () => {
    for (const [paso, { nombre }] of Object.entries(PASOS)) {
      expect([paso, /^(el|la|los|las) \S/.test(nombre)]).toEqual([paso, true]);
      expect(`Fallaron ${nombre}`.length).toBeLessThanOrEqual(100);
    }
  });
});

describe('el reporte de los lunes', () => {
  it.each([
    [40, { reportes: 40, sinCanal: 0 }, null],
    [40, { reportes: 36, sinCanal: 2 }, 'No se envió a 6 de 40 tiendas.'],
    [6, { reportes: 0, sinCanal: 0 }, 'No se envió a 6 tiendas.'],
    [1, { reportes: 1, sinCanal: 1 }, 'No se envió a 1 tienda.'],
    // Alguna se pausó mientras se mandaba.
    [39, { reportes: 40, sinCanal: 0 }, null],
    [40, null, 'Se cortó antes de terminar: puede faltarles a 40 tiendas.'],
    [1, null, 'Se cortó antes de terminar: puede faltarle a 1 tienda.'],
    [0, null, 'Se cortó antes de terminar.'],
  ])('%i tiendas, %j', (tiendas, resultado, texto) => {
    expect(faltaronEnElReporte(tiendas, resultado)).toBe(texto);
  });
});
