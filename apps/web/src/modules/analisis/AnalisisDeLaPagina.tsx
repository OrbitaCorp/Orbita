// Lo que Orbi contesta a «analizá mi página», tal como lo abre el dueño desde el link de WhatsApp
// (orbita.site/analisis/<token>). Mismo criterio que el reporte semanal: para el celular y para alguien que no es de
// mirar tableros. Jerarquía por tipografía y aire; el azul solo en lo que se toca y el verde solo en lo que está bien.

import { useState } from 'react'
import { OrbitaLogo } from '@/design-system/components/OrbitaLogo'
import { IconoWhatsapp, WHATSAPP_ORBITA } from '@/modules/landing/components/v2/whatsappOrbita'
import type { AnalisisData } from './tipos'

const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'
const ENLACE = `inline-flex min-h-11 items-center gap-1.5 text-base font-medium text-blue-600 underline-offset-4 hover:underline ${FOCO}`
const LINK_ORBI = `https://wa.me/${WHATSAPP_ORBITA}?text=${encodeURIComponent('Quiero cambiar esto de mi página: ')}`

export function titular(mejoras: number, bien: number): string {
  if (mejoras === 0) return 'Tu página está muy completa'
  const cosas = mejoras === 1 ? 'una cosa' : `${mejoras} cosas`
  return bien >= 3 ? `Tu página va muy bien. Le mejoraría ${cosas}.` : `Le mejoraría ${cosas} a tu página`
}

export function AnalisisDeLaPagina({ data }: { data: AnalisisData }) {
  const { negocio, bien, mejoras } = data
  const direccion = negocio.url.replace(/^https?:\/\//, '')

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <main className="mx-auto max-w-xl px-5 pb-16 pt-6">
        <Vidriera negocio={negocio} direccion={direccion} />

        <h1 className="mt-8 text-3xl font-bold leading-tight tracking-tight text-balance">{titular(mejoras.length, bien.length)}</h1>

        {bien.length > 0 && (
          <ul className="mt-6 space-y-2.5" aria-label="Lo que está bien">
            {bien.map((b) => (
              <li key={b} className="flex gap-3 text-base leading-relaxed text-slate-700">
                <Tilde />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        )}

        {mejoras.length > 0 && (
          <section className="mt-12" aria-labelledby="titulo-mejoras">
            <h2 id="titulo-mejoras" className="text-xl font-semibold">Por dónde empezar</h2>
            {mejoras.length > 1 && <p className="mt-1 text-base text-slate-600">Van en orden: lo primero es lo que más ayuda.</p>}
            <ol className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
              {mejoras.map((m, i) => (
                <li key={m.titulo} className="flex gap-4 py-6">
                  <span aria-hidden="true" className="w-5 shrink-0 text-lg font-semibold leading-7 text-slate-400 tabular-nums">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-semibold leading-7">{m.titulo}</h3>
                    <p className="mt-1 text-base leading-relaxed text-slate-600">{m.detalle}</p>
                    {m.muestras.length > 0 && <Muestras muestras={m.muestras} />}
                    <a href={m.link} target="_blank" rel="noopener noreferrer" className={`${ENLACE} mt-2`}>
                      Cambiarlo en mi panel
                      <span className="sr-only">: {m.titulo}</span>
                      <Flecha />
                    </a>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">Este link se actualiza solo. Cuando cambies algo, abrilo de nuevo y vas a ver lo que falta.</p>
          </section>
        )}

        <section className="mt-12" aria-labelledby="titulo-gente">
          <h2 id="titulo-gente" className="text-xl font-semibold">Para que te conozca más gente</h2>

          <h3 className="mt-6 text-base font-semibold">Compartí tu link</h3>
          <p className="mt-1 text-base leading-relaxed text-slate-600">Ponelo en la biografía de Instagram y en tus estados de WhatsApp.</p>
          <CopiarLink url={negocio.url} direccion={direccion} />

          <h3 className="mt-8 text-base font-semibold">Hacé publicidad en Instagram</h3>
          <ol className="mt-2 space-y-2 text-base leading-relaxed text-slate-600">
            {[
              'Pasá tu cuenta a profesional. Es gratis.',
              'Elegí la publicación que más gustó y tocá Promocionar.',
              'Que lleve a tu página, para gente de tu zona.',
              'Poné poca plata, 4 o 5 días. Ahí ya ves si entra más gente.',
            ].map((paso, i) => (
              <li key={paso} className="flex gap-3">
                <span aria-hidden="true" className="w-4 shrink-0 text-slate-400 tabular-nums">{i + 1}.</span>
                <span>{paso}</span>
              </li>
            ))}
          </ol>
        </section>

        {data.conOrbi && (
          <section className="mt-12 rounded-2xl bg-slate-50 p-6" aria-labelledby="titulo-orbi">
            <h2 id="titulo-orbi" className="text-xl font-semibold">¿Te ayudo a cambiarlo?</h2>
            <p className="mt-1 text-base leading-relaxed text-slate-600">
              Escribime qué querés cambiar y lo vemos en el chat. Lo que no pueda cambiar yo, te paso el link para que lo cambies vos.
            </p>
            <a
              href={LINK_ORBI}
              target="_blank"
              rel="noopener noreferrer"
              className={`mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-base font-semibold text-white transition-colors duration-200 hover:bg-blue-700 sm:w-auto ${FOCO}`}
            >
              <IconoWhatsapp size={18} />
              Escribirle a Orbi
            </a>
          </section>
        )}

        <footer className="mt-14 flex items-center gap-2 border-t border-slate-200 pt-6 text-sm text-slate-600">
          <OrbitaLogo size={20} animated={false} />
          <span>
            Análisis hecho por Orbi, el asistente de <strong className="font-black tracking-[-0.02em] text-slate-900">Órbita</strong>
          </span>
        </footer>
      </main>
    </div>
  )
}

/** Su página, como se ve al entrar: la dirección, la foto de la portada y el nombre. */
function Vidriera({ negocio, direccion }: { negocio: AnalisisData['negocio']; direccion: string }) {
  const [rota, setRota] = useState(false)
  return (
    <a href={negocio.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${negocio.nombre}`} className={`block overflow-hidden rounded-2xl border border-slate-200 ${FOCO}`}>
      <span className="flex items-center gap-3 px-4 py-3">
        {negocio.logoUrl ? (
          <img src={negocio.logoUrl} alt="" referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-full border border-slate-200 bg-white object-cover" />
        ) : (
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-base font-semibold text-slate-600">
            {negocio.nombre.trim().charAt(0).toUpperCase()}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold">{negocio.nombre}</span>
          <span className="block truncate text-sm text-slate-600">{direccion}</span>
        </span>
        <Flecha className="text-slate-400" />
      </span>
      {negocio.foto && !rota && (
        <img src={negocio.foto} alt="" referrerPolicy="no-referrer" onError={() => setRota(true)} className="aspect-video w-full bg-slate-100 object-cover" />
      )}
    </a>
  )
}

/** De qué habla cada mejora: las fotos de esos productos, o el hueco donde falta una. */
function Muestras({ muestras }: { muestras: AnalisisData['mejoras'][number]['muestras'] }) {
  return (
    <ul className="mt-4 grid grid-cols-4 gap-2.5">
      {muestras.map((m, i) => (
        <li key={`${m.nombre}-${i}`} className="min-w-0">
          {m.foto ? (
            <img src={m.foto} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-square w-full rounded-lg bg-slate-100 object-cover" />
          ) : (
            <span className="flex aspect-square w-full items-center justify-center rounded-lg border border-dashed border-slate-300 text-center text-xs text-slate-500">Sin foto</span>
          )}
          <p className="mt-1.5 line-clamp-2 text-xs leading-snug text-slate-600">{m.nombre}</p>
        </li>
      ))}
    </ul>
  )
}

function CopiarLink({ url, direccion }: { url: string; direccion: string }) {
  const [estado, setEstado] = useState<'listo' | 'copiado' | 'fallo'>('listo')
  async function copiar() {
    try {
      await navigator.clipboard.writeText(url)
      setEstado('copiado')
    } catch {
      setEstado('fallo')
    }
  }
  return (
    <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 py-1 pl-4 pr-1">
      <span className="min-w-0 flex-1 select-all truncate text-base">{direccion}</span>
      <button type="button" onClick={copiar} className={`min-h-11 shrink-0 cursor-pointer rounded-lg px-4 text-base font-medium text-blue-600 transition-colors duration-200 hover:bg-blue-50 ${FOCO}`}>
        <span aria-live="polite">{estado === 'copiado' ? 'Copiado' : estado === 'fallo' ? 'No se pudo' : 'Copiar'}</span>
      </button>
    </div>
  )
}

function Tilde() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="mt-[3px] shrink-0 text-green-700">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

function Flecha({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d="M7 17L17 7M9 7h8v8" />
    </svg>
  )
}
