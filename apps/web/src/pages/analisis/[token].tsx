// orbita.site/analisis/<token>: lo que Orbi contesta a «analizá mi página» por WhatsApp. Se abre sin iniciar sesión: el
// token es el id del negocio firmado por la API. Como el reporte semanal, no se indexa, no se cachea y no pasa el link
// como referrer. Se arma cada vez que se abre: lo que el dueño ya cambió no aparece más.

import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import { AnalisisDeLaPagina, titular } from '@/modules/analisis/AnalisisDeLaPagina'
import type { AnalisisData } from '@/modules/analisis/tipos'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

type Props = { estado: 'ok'; analisis: AnalisisData } | { estado: 'no-existe' | 'error' }

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, res }) => {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  const token = String(params?.token ?? '')
  try {
    const r = /^[\w-]{40,60}$/.test(token) ? await fetch(`${API_BASE}/analisis-de-la-pagina/${token}`) : null
    if (!r || r.status === 404) {
      res.statusCode = 404
      return { props: { estado: 'no-existe' } }
    }
    if (!r.ok) throw new Error(String(r.status))
    return { props: { estado: 'ok', analisis: (await r.json()) as AnalisisData } }
  } catch {
    res.statusCode = 503
    return { props: { estado: 'error' } }
  }
}

const MENSAJES = {
  'no-existe': {
    titulo: 'No encontramos este análisis',
    texto: 'Revisá que el link esté completo. Si lo copiaste de WhatsApp, probá abrirlo de nuevo desde el mensaje.',
  },
  error: { titulo: 'No pudimos cargar el análisis', texto: 'Puede ser un problema momentáneo. Probá de nuevo en unos minutos.' },
} as const

export default function AnalisisPage(props: Props) {
  const ok = props.estado === 'ok' ? props.analisis : null
  const titulo = ok ? `El análisis de ${ok.negocio.nombre}` : MENSAJES[props.estado as keyof typeof MENSAJES].titulo
  return (
    <>
      <Head>
        <title>{`${titulo} · Órbita`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* La tarjeta que muestra WhatsApp debajo del mensaje. */}
        <meta key="og:title" property="og:title" content={titulo} />
        {ok && <meta key="og:description" property="og:description" content={titular(ok.mejoras.length, ok.bien.length)} />}
        {ok?.negocio.foto?.startsWith('http') && <meta key="og:image" property="og:image" content={ok.negocio.foto} />}
      </Head>
      {ok ? (
        <AnalisisDeLaPagina data={ok} />
      ) : (
        <div className="min-h-screen bg-white text-slate-900">
          <main className="mx-auto max-w-xl px-5 pt-24">
            <h1 className="text-2xl font-semibold">{titulo}</h1>
            <p className="mt-3 text-base leading-relaxed text-slate-600">{MENSAJES[props.estado as keyof typeof MENSAJES].texto}</p>
          </main>
        </div>
      )}
    </>
  )
}
