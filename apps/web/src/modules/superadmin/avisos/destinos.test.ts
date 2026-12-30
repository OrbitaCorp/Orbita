import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { misAvisosDeEjemplo } from '@/lib/platform/demo/avisos'
import { navDelRol, seccionDelRol } from '../SuperAdminDashboard'

// Qué avisos hay, quién los recibe y qué pantalla abre cada uno lo decide la API; el menú y las pantallas son de acá.
// Si una sección cambia de nombre o deja de verla un rol, su aviso llevaría a cualquier lado: esto lo dice antes.
const API = readFileSync(new URL('../../../../../api/src/notificaciones-app/avisos-del-equipo.ts', import.meta.url), 'utf8')

const roles = Object.fromEntries([...API.matchAll(/^const (\w+): readonly RolDePlataforma\[\] = \[([^\]]+)\]/gm)].map((m) => [m[1], m[2].match(/\w+/g)!]))
const avisos = [...API.matchAll(/^ {2}(\w+): \{ tipo: .+?, roles: (\w+), ruta: '([^']+)' \},/gm)].map((m) => ({ evento: m[1], roles: roles[m[2]], ruta: new URL(m[3], 'https://orbita.site') }))

describe('adónde lleva cada aviso del equipo', () => {
  it('a una sección que existe y que ve quien lo recibe', () => {
    expect(avisos.length).toBe((API.match(/ruta: '/g) ?? []).length)
    expect(avisos.length).toBeGreaterThan(25)
    for (const { evento, roles: losQueLoReciben, ruta } of avisos) {
      expect(ruta.pathname, evento).toBe('/superadmin')
      const seccion = ruta.searchParams.get('seccion') ?? 'resumen'
      // Lo que cada persona termina viendo: a marketing «negocios» le abre la cartera.
      for (const rol of losQueLoReciben) expect(navDelRol(rol).map((n) => n.id), `${evento} para ${rol}`).toContain(seccionDelRol(rol, seccion))
    }
  })

  it('lo que lleva al WhatsApp de Órbita no le llega a marketing por su rol: no lo ve', () => {
    const deWhatsapp = avisos.filter((a) => a.ruta.searchParams.get('canal') === 'whatsapp')
    expect(deWhatsapp.length).toBeGreaterThan(8)
    // Las conversaciones salen por WhatsApp y por Instagram: esas sí son de su rol, y la API le manda solo las de
    // Instagram (rolesDelAviso). El resto de lo que lleva a WhatsApp es de quien lo ve.
    const charlas = ['consulta_humana', 'orbi_no_supo', 'volvio_a_escribir', 'espera_respuesta', 'whatsapp_por_vencer']
    for (const { evento, roles: losQueLoReciben } of deWhatsapp) {
      if (!charlas.includes(evento)) expect(losQueLoReciben, evento).not.toContain('MARKETING')
    }
    expect(API).toMatch(/const SIN_WHATSAPP: readonly string\[\] = \['MARKETING'\]/)
    expect(API).toMatch(/esDeWhatsapp\(aviso\.en\) \? roles\.filter\(\(r\) => !SIN_WHATSAPP\.includes\(r\)\)/)
  })

  it('con las claves que las pantallas saben leer', () => {
    const marketing = readFileSync(new URL('../Marketing.tsx', import.meta.url), 'utf8')
    for (const { evento, ruta } of avisos) {
      const { seccion, canal, ...otras } = Object.fromEntries(ruta.searchParams)
      expect(otras, evento).toEqual({})
      if (canal === undefined) continue
      expect(seccion, evento).toBe('marketing')
      expect(marketing, evento).toContain(`aCual !== '${canal}'`)
    }
    expect(marketing).toMatch(/const \{ canal: aCual, charla \} = router\.query/)
    expect(readFileSync(new URL('../Soporte.tsx', import.meta.url), 'utf8')).toContain('router.query.consulta')
  })
})

it('la demostración ofrece los mismos avisos que la API, con las mismas palabras', () => {
  for (const { tipo, nombre, detalle } of misAvisosDeEjemplo().tipos) expect(API).toContain(`${tipo}: { nombre: '${nombre}', detalle: '${detalle}' }`)
})
