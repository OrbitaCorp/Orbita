// Datos del negocio y Apariencia de un negocio real de Turnos, contra la API.
//
// No hay nada propio de Turnos acá: el sitio público (storefront/SitioReal.tsx) ya
// lee la marca de la tienda del negocio, así que el panel escribe en los mismos
// lugares que la pantalla de Configuración de la tienda:
//
//   nombre y descripción   el negocio (PUT /business) y su apariencia (storeName, tagline)
//   WhatsApp, email, IG    el contacto del negocio (PUT /business/config)
//   dirección              la sucursal principal (PUT /branches/:id)
//   logo                   la apariencia de la tienda (logoUrl)
//
// Lo único de Turnos es la plantilla del sitio y sus ajustes (y el diseño de la página
// simple): van en `datos.publico` de la config de reservas, que el sitio ya lee.
import {
  panelGetAppearance, panelGetBusiness, panelGetBusinessConfig, panelListBranches,
  panelUpdateAppearance, panelUpdateBranch, panelUpdateBusinessConfig, panelUploadStorefrontImage, updateBusiness,
} from '@/lib/api'
import { panel } from '@/lib/reservasApi/cliente'
import type { DisenoSimple } from '@/modules/turnos/datos/negocio'
import { DISENOS_SIMPLE } from '@/modules/turnos/datos/negocio'
import { conCambios, type PlantillaGuardada } from './datosConfig'

export interface DatosNegocio {
  nombre: string
  descripcion: string
  /** La dirección completa, como se muestra en el sitio. '' = sin local. */
  direccion: string
  whatsapp: string
  email: string
  instagram: string
  logo: string | null
  /** El subdominio real: <subdominio>.orbita.site. */
  subdominio: string
}

export interface EscrituraNegocio {
  leer(): Promise<DatosNegocio>
  /** Guarda solo lo que cambió. */
  guardar(antes: DatosNegocio, despues: DatosNegocio): Promise<void>
  /** Sube el logo y devuelve la URL pública. */
  subirLogo(archivo: Blob, nombre: string): Promise<string>
}

export type { PlantillaGuardada } from './datosConfig'

export interface AparienciaGuardada {
  plantilla: PlantillaGuardada | null
  simple: DisenoSimple | null
}

export interface EscrituraApariencia {
  leer(): Promise<AparienciaGuardada>
  guardar(a: AparienciaGuardada): Promise<void>
  /** Sube la foto de portada y devuelve la URL pública (nunca una data URL: la ven todos los visitantes). */
  subirFoto(archivo: Blob, nombre: string): Promise<string>
}

const txt = (x: unknown) => (typeof x === 'string' ? x : '')

export const negocioApi: EscrituraNegocio = {
  async leer() {
    const [b, c, ap, sucursales] = await Promise.all([
      panelGetBusiness(), panelGetBusinessConfig(), panelGetAppearance(), panelListBranches().catch(() => []),
    ])
    const sucursal = sucursales.find(s => s.isDefault) ?? sucursales[0]
    return {
      nombre: ap.storeName?.trim() || b.name,
      descripcion: ap.tagline?.trim() || b.description?.trim() || '',
      direccion: sucursal?.address?.trim() ?? '',
      whatsapp: txt(c.whatsapp),
      email: txt(c.email),
      instagram: txt(c.instagram).replace(/^@/, ''),
      logo: ap.logoUrl ?? null,
      subdominio: b.subdomain,
    }
  },
  async guardar(antes, despues) {
    const cambio = <K extends keyof DatosNegocio>(k: K) => antes[k] !== despues[k]
    const tareas: Promise<unknown>[] = []
    if (cambio('nombre') || cambio('descripcion')) {
      tareas.push(updateBusiness({ name: despues.nombre.trim(), description: despues.descripcion.trim() }))
    }
    if (cambio('nombre') || cambio('descripcion') || cambio('logo')) {
      tareas.push(panelUpdateAppearance({ storeName: despues.nombre.trim(), tagline: despues.descripcion.trim(), ...(cambio('logo') ? { logoUrl: despues.logo } : {}) }))
    }
    if (cambio('whatsapp') || cambio('email') || cambio('instagram')) {
      tareas.push(panelUpdateBusinessConfig({ whatsapp: despues.whatsapp.trim(), email: despues.email.trim(), instagram: despues.instagram.trim().replace(/^@/, '') }))
    }
    if (cambio('direccion')) {
      tareas.push((async () => {
        const sucursales = await panelListBranches()
        const sucursal = sucursales.find(s => s.isDefault) ?? sucursales[0]
        if (!sucursal) throw new Error('Tu negocio no tiene una sucursal para guardar la dirección. Escribinos a soporte.')
        await panelUpdateBranch(sucursal.id, { address: despues.direccion.trim() })
      })())
    }
    await Promise.all(tareas)
  },
  subirLogo: async (archivo, nombre) => (await panelUploadStorefrontImage(archivo, nombre)).url,
}

/** La plantilla guardada en `datos.publico`, si tiene la forma que el sitio sabe usar. */
export function plantillaDeDatos(publico: Record<string, unknown> | null | undefined): AparienciaGuardada {
  const a = publico?.apariencia
  const p = a && typeof a === 'object' && !Array.isArray(a) ? (a as Record<string, unknown>) : null
  const plantilla: PlantillaGuardada | null = p && typeof p.plantilla === 'string' && p.plantilla
    ? { plantilla: p.plantilla, color: txt(p.color), tipo: txt(p.tipo), radio: typeof p.radio === 'number' ? p.radio : 0, foto: txt(p.foto) }
    : null
  const s = publico?.simple
  return { plantilla, simple: DISENOS_SIMPLE.includes(s as DisenoSimple) ? (s as DisenoSimple) : null }
}

export const aparienciaApi: EscrituraApariencia = {
  async leer() {
    const config = await panel.config('TURNOS')
    const d = config?.datos
    const publico = d && typeof d.publico === 'object' && d.publico && !Array.isArray(d.publico) ? (d.publico as Record<string, unknown>) : null
    return plantillaDeDatos(publico)
  },
  async guardar(a) {
    const config = await panel.config('TURNOS')
    if (!config) throw new Error('Este negocio todavía no tiene Turnos configurado.')
    await panel.guardarConfig({ modulo: 'TURNOS', datos: conCambios(config.datos, { publico: { apariencia: a.plantilla ?? undefined, simple: a.simple ?? undefined } }) })
  },
  subirFoto: async (archivo, nombre) => (await panelUploadStorefrontImage(archivo, nombre)).url,
}
