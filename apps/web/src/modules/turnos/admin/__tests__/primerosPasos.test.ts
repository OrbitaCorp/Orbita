// Los primeros pasos de Turnos en los 23 rubros: qué pasos tiene cada uno, qué palabras usa, cuándo se muestra y que
// todo lo que nombra existe en el panel.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { botonesQueFaltan } from '@/lib/manual/contrato'
import { RUBROS_TURNOS, esSalud, pideSena, rubroPorKey } from '../../datos'
import { SUBS_CONFIG } from '../configuracion/datos'
import { GUIA_VACIA, DONDE, copyDelCierre, copyDelPaso, copyDeOrbi, decidirGuia, parsearGuia, pasosDe, type EntradaGuia, type EstadoGuia, type PasoTurnos } from '../primerosPasos'
import { seccionesVisibles } from '../secciones'

const barberia = rubroPorKey('barberia')!
const PANEL = fileURLToPath(new URL('..', import.meta.url))
const entrada = (cambio: Partial<EntradaGuia> = {}, estado: Partial<EstadoGuia> = {}): EntradaGuia => ({
  estado: { ...GUIA_VACIA, ...estado }, pasos: pasosDe(barberia, 'equipo'), vista: 'resumen', agendas: 1, hayTurnos: false, hayClientes: false, recien: null, ahora: 1000, ...cambio,
})
const en = (p: PasoTurnos) => ({ vista: DONDE[p].vista, tab: DONDE[p].tab })

describe('qué pasos tiene cada rubro', () => {
  it('por profesional suma equipo; por sala o cabina, espacios; quien atiende solo, ninguno de los dos', () => {
    for (const r of RUBROS_TURNOS) {
      expect(pasosDe(r, 'independiente')).toEqual(['servicios', 'pagina', 'turno'])
      expect(pasosDe(r, null)).toEqual(['servicios', 'pagina', 'turno'])
      expect(pasosDe(r, 'centro')).toEqual(['servicios', r.modo === 'recurso' ? 'espacios' : 'equipo', 'pagina', 'turno'])
    }
  })

  it('cada paso lleva a una pantalla que ese rubro tiene', () => {
    for (const r of RUBROS_TURNOS) for (const p of pasosDe(r, 'equipo')) {
      expect(seccionesVisibles(r.modo, () => 'todo')).toContain(DONDE[p].vista)
      if (DONDE[p].tab) expect(SUBS_CONFIG.map(s => s.id as string)).toContain(DONDE[p].tab)
    }
  })
})

describe('qué dice', () => {
  it('usa las palabras del rubro, y de la seña habla solo quien la pide', () => {
    for (const r of RUBROS_TURNOS) {
      const todo = JSON.stringify([...pasosDe(r, 'equipo').map(p => copyDelPaso(p, r)), copyDelCierre(r, 'equipo'), copyDeOrbi(r)])
      expect({ r: r.key, mezcla: esSalud(r) ? /client/i.test(todo) : /pacient/i.test(todo) }).toEqual({ r: r.key, mezcla: false })
      expect({ r: r.key, sena: /seña/i.test(todo) }).toEqual({ r: r.key, sena: pideSena(r) })
      expect(todo).not.toMatch(/undefined|null/)
    }
    expect(copyDelPaso('equipo', barberia).titulo).toBe('Sumá a tu equipo de barberos')
    expect(copyDelPaso('equipo', rubroPorKey('psico')!).titulo).toBe('Sumá a los demás profesionales')
    expect(copyDelPaso('espacios', rubroPorKey('clinica')!).titulo).toBe('Cargá tus consultorios')
    expect(copyDelPaso('espacios', rubroPorKey('electro')!).titulo).toBe('Cargá tus equipos EMS')
  })

  it('los botones que nombra la franja existen, y el foco señala uno que está', () => {
    const nombrados = pasosDe(barberia, 'equipo').flatMap(p => [...copyDelPaso(p, barberia).tira.matchAll(/"([^"]+)"/g)].map(m => m[1]))
    expect(nombrados.length).toBeGreaterThan(3)
    expect(botonesQueFaltan(nombrados, [PANEL, fileURLToPath(new URL('../../../../design-system/reservas', import.meta.url))])).toEqual([])
    const pantallas = ['Equipo', 'Espacios', 'Agenda'].map(f => readFileSync(`${PANEL}/${f}.tsx`, 'utf8')).join('')
    for (const p of ['equipo', 'espacios', 'turno'] as const) expect(pantallas).toContain(`data-ayuda="${copyDelPaso(p, rubroPorKey('estetica')!).foco!.objetivo}"`)
  })

  it('el cierre nombra las secciones como el menú', () => {
    const panel = readFileSync(`${PANEL}/PanelTurnos.tsx`, 'utf8')
    for (const x of copyDelCierre(rubroPorKey('peluqueria')!, 'equipo').puntos) if (x.nombre !== 'Clientes') expect(panel).toContain(`'${x.nombre}'`)
  })
})

describe('cuándo se muestra', () => {
  it('a un negocio que ya venía andando, nunca; a uno nuevo, en el Resumen y no en otra pantalla', () => {
    expect(decidirGuia(entrada({ hayClientes: true }))).toEqual({ tipo: 'nada' })
    expect(decidirGuia(entrada({ hayTurnos: true }))).toEqual({ tipo: 'nada' })
    expect(decidirGuia(entrada())).toEqual({ tipo: 'modal', paso: 'servicios' })
    expect(decidirGuia(entrada({ vista: 'ganancias' }))).toEqual({ tipo: 'nada' })
  })

  it('el recorrido entero, paso a paso', () => {
    const hechos: PasoTurnos[] = []
    for (const p of pasosDe(barberia, 'equipo')) {
      const e = { enCurso: true, hechos: [...hechos] }
      expect(decidirGuia(entrada({}, e))).toEqual({ tipo: 'modal', paso: p })
      expect(decidirGuia(entrada(en(p), e))).toEqual({ tipo: 'tira', paso: p })
      hechos.push(p)
    }
    const e = { enCurso: true, hechos }
    expect(decidirGuia(entrada({}, e))).toEqual({ tipo: 'cierre' })
    expect(decidirGuia(entrada({ ...en('turno'), recien: 'turno' }, e))).toEqual({ tipo: 'cierre' })
    expect(decidirGuia(entrada({}, { ...e, tramo: 'orbi' }))).toEqual({ tipo: 'orbi' })
    expect(decidirGuia(entrada({ vista: 'agenda' }, { ...e, tramo: 'orbi' }))).toEqual({ tipo: 'nada' })
    expect(decidirGuia(entrada({}, { ...e, tramo: 'fin' }))).toEqual({ tipo: 'nada' })
  })

  it('editar un servicio no cierra el paso: queda hecho al irse de la pantalla', () => {
    const e = { enCurso: true, tocados: ['servicios' as const] }
    expect(decidirGuia(entrada(en('servicios'), e))).toEqual({ tipo: 'tira', paso: 'servicios' })
    expect(decidirGuia(entrada({}, e))).toEqual({ tipo: 'modal', paso: 'equipo' })
  })

  it('al terminar un paso, el que sigue se ofrece ahí mismo; con «Más tarde» se calla un día', () => {
    const e = { enCurso: true, hechos: ['servicios' as const] }
    expect(decidirGuia(entrada({ ...en('servicios'), recien: 'servicios' }, e))).toEqual({ tipo: 'modal', paso: 'equipo' })
    expect(decidirGuia(entrada({}, { ...e, pospuestoHasta: 2000 }))).toEqual({ tipo: 'nada' })
    expect(decidirGuia(entrada({ ahora: 2000 }, { ...e, pospuestoHasta: 2000 }))).toEqual({ tipo: 'modal', paso: 'equipo' })
  })

  it('no pide lo que ya está: el equipo cargado, o un turno que entró por la página', () => {
    const e = { enCurso: true, hechos: ['servicios' as const] }
    expect(decidirGuia(entrada({ agendas: 3 }, e))).toEqual({ tipo: 'modal', paso: 'pagina' })
    expect(decidirGuia(entrada({ hayTurnos: true, hayClientes: true }, { enCurso: true, hechos: ['servicios', 'equipo', 'pagina'] }))).toEqual({ tipo: 'cierre' })
  })

  it('en modo prueba la recorre entera aunque el negocio ya tenga todo', () => {
    const lleno = { agendas: 4, hayTurnos: true, hayClientes: true }
    expect(decidirGuia(entrada(lleno, { probando: true, enCurso: true }))).toEqual({ tipo: 'modal', paso: 'servicios' })
    expect(decidirGuia(entrada(lleno, { probando: true, enCurso: true, hechos: ['servicios', 'equipo', 'pagina'] }))).toEqual({ tipo: 'modal', paso: 'turno' })
  })

  it('lo guardado roto vuelve a empezar', () => {
    for (const x of [null, '', '{', '[]', '{"hechos":"x","tramo":"otro"}']) expect(parsearGuia(x)).toEqual(GUIA_VACIA)
    expect(parsearGuia(JSON.stringify({ ...GUIA_VACIA, hechos: ['turno', 'nada'], tramo: 'cierre' }))).toMatchObject({ hechos: ['turno'], tramo: 'cierre' })
  })
})
