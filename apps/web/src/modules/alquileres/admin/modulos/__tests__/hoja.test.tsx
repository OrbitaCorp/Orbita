// La hoja de preparación: sus campos por subrubro, sus tareas, el día y lo que se imprime.
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HOY, RUBROS_ALQUILERES, sumarDiasDePrueba } from './hojaPrueba'
import { negocioDeEjemplo, registrosDeEjemplo, reservasDeEjemplo } from '../../../datos/ejemplos'
import { deTipo, type Registro } from '../../../datos/registros'
import { alternarTarea, camposDeHoja, estadoDeHoja, moldeDeHoja, pendientesDe, pideAlergias, sinAlergias, telefonosDe } from '../hojaCampos'
import { esc, paginaParaImprimir } from '../hojaComun'
import Hoja, { hojaNueva, hojasParaImprimir, reservasPara } from '../Hoja'
import { props } from './hojaPrueba'

describe('los campos', () => {
  it('cada clave de los ejemplos tiene su campo en ese subrubro', () => {
    for (const r of RUBROS_ALQUILERES) {
      const claves = moldeDeHoja(r.key).campos.map(c => c.id)
      for (const h of deTipo(registrosDeEjemplo(r.key), 'hoja')) for (const k of Object.keys(h.datos.campos)) expect(claves, `${r.key} ${k}`).toContain(k)
    }
  })
  it('lo guardado con otra clave se sigue viendo', () => {
    expect(camposDeHoja('estudio', { menu: 'Pizza', vacio: ' ' }).map(c => c.id)).toEqual(['tipo', 'personas', 'contacto', 'tecnico', 'menu'])
    expect(moldeDeHoja('constructor').campos.map(c => c.id)).toEqual(['personas', 'contacto', 'detalle'])
  })
  it('las alergias se piden donde se come, y «ninguna» no es una alergia', () => {
    expect(['salon-cumples', 'pelotero', 'salon-eventos', 'estudio', 'auditorio'].map(pideAlergias)).toEqual([true, true, true, false, false])
    expect(['Ninguna', 'no', 'No hay.'].every(sinAlergias)).toBe(true)
    expect(['', 'No come maní', 'nada de gluten'].some(sinAlergias)).toBe(false)
  })
  it('saca los teléfonos de los proveedores', () => {
    expect(telefonosDe('DJ Leo 3757 55-0190 · Flores Abril\nCatering: 11 5555-1234')).toEqual([{ nombre: 'DJ Leo', telefono: '3757 55-0190' }, { nombre: 'Catering', telefono: '11 5555-1234' }])
  })
})

describe('las tareas', () => {
  const ts = [{ id: 'a', texto: 'A', hecha: true }, { id: 'b', texto: 'B', hecha: false }]
  it('está lista cuando están todas, y deja de estarlo si se desmarca una', () => {
    expect(pendientesDe(ts)).toBe(1)
    expect(estadoDeHoja(ts)).toBe('abierta')
    expect(estadoDeHoja(alternarTarea(ts, 'b'))).toBe('lista')
    expect(estadoDeHoja(alternarTarea(ts, 'a'), 'lista')).toBe('abierta')
    expect(estadoDeHoja([], 'lista')).toBe('lista')
  })
})

describe('el día', () => {
  const reservas = reservasDeEjemplo('salon-cumples')
  it('separa hoy, mañana y lo que sigue, sin canceladas', () => {
    const de = (c: 'hoy' | 'manana' | 'proximos') => reservasPara(c, reservas, HOY)
    expect(de('hoy').length).toBeGreaterThan(0)
    expect(de('hoy').every(r => r.fecha === HOY)).toBe(true)
    expect(de('proximos').every(r => r.fecha! > sumarDiasDePrueba(1) && r.fecha! <= sumarDiasDePrueba(30))).toBe(true)
    expect(reservasPara('hoy', de('hoy').map(r => ({ ...r, estado: 'cancelada' as const })), HOY)).toEqual([])
  })
  it('una hoja nueva trae lo que la reserva ya dice', () => {
    const r = reservas.find(x => x.fecha === HOY)!
    const h = hojaNueva('auditorio', r)
    expect(h.campos).toEqual({ personas: String(r.evento!.invitados) })
    expect(h.tareas.every(t => !t.hecha)).toBe(true)
  })
})

describe('imprimir', () => {
  it('lo escrito nunca se vuelve una etiqueta', () => {
    expect(esc(`<img src=x onerror="a('b')">&`)).toBe('&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;')
    const n = negocioDeEjemplo('salon-cumples')
    const mala = '<script>alert(1)</script>'
    const r = { ...reservasDeEjemplo('salon-cumples').find(x => x.fecha === HOY)!, nota: mala, evento: { agasajado: mala, invitados: 10 } }
    const h = { id: 'h', tipo: 'hoja', estado: 'abierta', reservaId: r.id, version: 1, creado: '', datos: { campos: { alergias: mala, menu: mala, [mala]: mala }, tareas: [{ id: 't', texto: mala, hecha: false }] } } as Registro
    const html = paginaParaImprimir(mala, hojasParaImprimir({ ...n, nombre: mala }, mala, [r], [{ id: r.clienteId, nombre: mala, telefono: mala }], [h]))
    expect(html).not.toContain('<script')
    expect(html).toContain('ALERGIAS: &lt;script&gt;')
  })
})

describe('la pantalla', () => {
  it('muestra la alergia, lo que falta y las que no tienen hoja', () => {
    const html = renderToStaticMarkup(<Hoja {...props('salon-cumples', 'hoja')} />)
    expect(html).toContain('Un invitado celíaco')
    expect(html).toContain('Faltan 2 de 3')
    expect(html).toContain('Sin hoja')
    expect(html).toContain('Hoja del cumple')
  })
  it('se dibuja en todos los subrubros que la tienen, con la reserva de la ficha primero', () => {
    for (const rubro of ['estudio', 'sala-reuniones', 'salon-eventos', 'pelotero', 'auditorio', 'quincho', 'salas-ensayo']) {
      const p = props(rubro, 'hoja')
      const r = p.reservas.find(x => x.fecha! > HOY)!
      expect(renderToStaticMarkup(<Hoja {...p} reservaInicial={r.id} />), rubro).toContain('La reserva que estabas viendo')
    }
  })
})
