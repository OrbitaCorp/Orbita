// El manual de Turnos contra sus pantallas: cada [[Botón]] que nombra existe con
// ese nombre en el panel o en el sitio de reservas, y lo que llega a Orbi es
// texto plano con ids únicos. Si una pantalla cambia un botón y el manual no,
// esto falla.
import { describe, expect, it } from 'vitest'
import { fileURLToPath } from 'node:url'
import { botonesQueFaltan } from '@/lib/manual/contrato'
import { botonesDelManual, manualDeModuloParaOrbi } from '@/lib/manual/modulos'
import { MANUAL_TURNOS } from '../manual'

const PANEL = fileURLToPath(new URL('../admin', import.meta.url))
const SITIO = fileURLToPath(new URL('../storefront', import.meta.url))
// La barra de guardar ("Guardar cambios", "Descartar") es del kit compartido: sus botones también se ven en el panel.
const KIT = fileURLToPath(new URL('../../../design-system/reservas', import.meta.url))
// Facturas (ARCA) es la misma pantalla en Tienda, Turnos y el punto de venta.
const FACTURAS = fileURLToPath(new URL('../../../components/facturacion', import.meta.url))

describe('manual de Turnos', () => {
  it('cada botón que nombra existe en el panel o en el sitio de Turnos', () => {
    const botones = botonesDelManual(MANUAL_TURNOS)
    expect(botones.length).toBeGreaterThan(30)
    expect(botonesQueFaltan(botones, [PANEL, SITIO, KIT, FACTURAS])).toEqual([])
    expect(botones).toEqual(expect.arrayContaining(['Nuevo turno', 'Confirmar turno', 'Unir con otra ficha', 'Deshacer', 'Enviar invitación', 'Confirmar reserva', 'Cambiar el horario']))
    // El contrato muerde: un botón que no existe se detecta.
    expect(botonesQueFaltan(['Un botón que no existe'], [PANEL, SITIO])).toEqual(['Un botón que no existe'])
  })

  it('para Orbi: un tema por id, con el módulo adelante y en texto plano', () => {
    const m = manualDeModuloParaOrbi(MANUAL_TURNOS)
    const ids = m.temas.map(t => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.every(id => id.startsWith('turnos.'))).toBe(true)
    for (const t of m.temas) {
      expect(t.texto).not.toMatch(/\*\*|\[\[|\]\]/)
      expect(t.texto.length).toBeGreaterThan(40)
    }
    // Cada sección del panel y cada página del sitio tiene su tema.
    expect(ids).toEqual(expect.arrayContaining([
      'turnos.resumen', 'turnos.dar-un-turno', 'turnos.mover-o-cancelar', 'turnos.lista-de-espera', 'turnos.unir-fichas',
      'turnos.crear-servicio', 'turnos.sumar-persona', 'turnos.roles', 'turnos.liquidar', 'turnos.reglas',
      'turnos.recordatorio-automatico', 'turnos.senas', 'turnos.datos-del-negocio', 'turnos.apariencia', 'turnos.dominio-y-suscripcion', 'turnos.horarios', 'turnos.dias-especiales',
      'turnos.reservar-desde-el-sitio', 'turnos.cambiar-o-cancelar-desde-el-sitio', 'turnos.mis-turnos',
      'turnos.orbi-saca-turnos', 'turnos.tarjeta-de-fidelidad', 'turnos.puntos-y-premios', 'turnos.membresias', 'turnos.qr-del-mostrador', 'turnos.regla-para-quien-falta', 'turnos.te-toca-volver', 'turnos.catalogo-online',
    ]))
    // Lo que todavía no se puede se dice: Orbi no puede prometerlo.
    expect(m.temas.find(t => t.id === 'turnos.secciones')?.texto).toMatch(/precios por horario todavía no se puede/)
    expect(m.temas.find(t => t.id === 'turnos.sumar-persona')?.texto).toMatch(/Entra al panel con su usuario/)
  })
})
