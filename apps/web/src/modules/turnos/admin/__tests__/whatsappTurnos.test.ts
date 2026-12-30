// WhatsApp Business en Recordatorios y mensajes: lo que se ve en cada estado de la conexión.
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TarjetaWhatsapp } from '../configuracion/WhatsappTurnos'

type Props = ComponentProps<typeof TarjetaWhatsapp>
const nada = () => {}
const html = (p: Partial<Props>) => renderToStaticMarkup(createElement(TarjetaWhatsapp, {
  estado: { caso: 'sin-conectar' }, conexion: 'libre', onConectar: nada, onCancelar: nada, onDesconectar: nada, onReintentar: nada, ...p,
}))
const texto = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('WhatsApp Business en Turnos', () => {
  it('sin conectar: pide el número de la app, avisa lo de la bandeja y lo que cobra Meta, y ofrece conectar', () => {
    const t = texto(html({}))
    for (const s of ['Sin conectar', 'app WhatsApp Business', 'Turnos todavía no tiene bandeja', 'cargar una tarjeta', 'Conectar con Meta', 'no cuesta nada']) expect(t).toContain(s)
  })

  it('sin conectar muestra el video de lo que se puede hacer; en los demás estados, no', () => {
    expect(html({})).toContain('aria-label="Ver el video: WhatsApp en tus turnos (1:05)"')
    for (const estado of [{ caso: 'conectado', telefono: null }, { caso: 'cargando' }, { caso: 'no-disponible' }, { caso: 'error', mensaje: '' }] as Props['estado'][])
      expect(html({ estado })).not.toContain('Ver el video')
  })

  it('mientras Meta espera, el botón no se puede tocar de nuevo y se puede cancelar', () => {
    const h = html({ conexion: 'meta' })
    expect(texto(h)).toContain('Completá el proceso en la ventana de Meta')
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>.*Completá el proceso/)
    expect(texto(h)).toContain('Cancelar y volver a intentar')
  })

  it('conectado: el número, qué sale desde ahí, y desconectar en dos toques', () => {
    const t = texto(html({ estado: { caso: 'conectado', telefono: '+54 9 11 5555-0101' } }))
    expect(t).toContain('Conectado con +54 9 11 5555-0101')
    expect(t).toContain('Desde acá sale solo lo que tengas prendido')
    expect(t).not.toContain('Todavía no se manda nada')
    expect(t).toContain('Desconectar')
    expect(t).not.toContain('Conectar con Meta')
    const confirmando = texto(html({ estado: { caso: 'conectado', telefono: null }, confirmando: true }))
    expect(confirmando).toContain('Sí, desconectar')
    expect(confirmando).toContain('Tocá de nuevo para confirmar')
  })

  it('lo que cobra Meta se ve conectado o no, en una tabla, y no mientras no se sabe', () => {
    for (const caso of [{ caso: 'sin-conectar' }, { caso: 'conectado', telefono: null }] as Props['estado'][]) {
      const h = html({ estado: caso })
      expect(h).toContain('<table')
      expect(h).toContain('scope="row"')
      const t = texto(h)
      for (const s of ['US$ 0,026', 'US$ 2,60', 'US$ 7,80', 'US$ 13', 'US$ 26', 'US$ 0,0618', '1.000', 'Los recordatorios no entran ahí', 'Lo cobra Meta', '1/10/2026', 'los puede cambiar']) expect(t).toContain(s)
    }
    for (const caso of [{ caso: 'cargando' }, { caso: 'no-disponible' }, { caso: 'error', mensaje: '' }] as Props['estado'][]) expect(html({ estado: caso })).not.toContain('<table')
  })

  it('si el número no está en la app, lo advierte', () => {
    expect(texto(html({ estado: { caso: 'conectado', telefono: '+54 9 11 5555-0101' }, sinApp: true }))).toContain('Este número no está en la app WhatsApp Business')
  })

  it('no disponible, cargando o con error: lo dice, y el error se puede reintentar', () => {
    expect(texto(html({ estado: { caso: 'no-disponible' } }))).toContain('todavía no está disponible')
    expect(html({ estado: { caso: 'cargando' } })).toContain('aria-busy="true"')
    const t = texto(html({ estado: { caso: 'error', mensaje: 'Sin conexión.' } }))
    expect(t).toContain('Sin conexión.')
    expect(t).toContain('Reintentar')
  })

  it('el error y el aviso de Meta se muestran', () => {
    const h = html({ error: 'Meta no devolvió los datos.', aviso: 'Cancelaste en Meta.' })
    expect(h).toContain('role="alert"')
    expect(texto(h)).toContain('Meta no devolvió los datos.')
    expect(texto(h)).toContain('Cancelaste en Meta.')
  })
})
