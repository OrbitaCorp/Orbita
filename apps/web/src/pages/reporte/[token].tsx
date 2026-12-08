// orbita.site/reporte/<token> — el reporte semanal del dueño de una tienda,
// el que le llega por WhatsApp. Se abre sin iniciar sesión: el token es la
// llave (ver WeeklyReportsService en la API). Por eso la página no se indexa,
// no se cachea en el borde y no manda el link como referrer a nadie (las
// fotos de productos se cargan desde otro dominio).

import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import { ReporteSemanal } from '@/modules/reporte-semanal/ReporteSemanal'
import type { RespuestaReporte } from '@/modules/reporte-semanal/tipos'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

type Props = { estado: 'ok'; reporte: RespuestaReporte } | { estado: 'vencido' | 'no-existe' | 'error' }

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, res }) => {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  const token = String(params?.token ?? '')
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) {
    res.statusCode = 404
    return { props: { estado: 'no-existe' } }
  }
  try {
    const r = await fetch(`${API_BASE}/reportes-semanales/${encodeURIComponent(token)}`)
    if (r.status === 410) {
      res.statusCode = 410
      return { props: { estado: 'vencido' } }
    }
    if (r.status === 404) {
      res.statusCode = 404
      return { props: { estado: 'no-existe' } }
    }
    if (!r.ok) throw new Error(String(r.status))
    return { props: { estado: 'ok', reporte: (await r.json()) as RespuestaReporte } }
  } catch {
    res.statusCode = 503
    return { props: { estado: 'error' } }
  }
}

const MENSAJES = {
  vencido: {
    titulo: 'Este reporte ya venció',
    texto: 'Los reportes se pueden ver durante 90 días. Los números de tu tienda siguen en el panel de Órbita.',
  },
  'no-existe': {
    titulo: 'No encontramos este reporte',
    texto: 'Revisá que el link esté completo. Si lo copiaste de WhatsApp, probá abrirlo de nuevo desde el mensaje.',
  },
  error: {
    titulo: 'No pudimos cargar el reporte',
    texto: 'Puede ser un problema momentáneo. Probá de nuevo en unos minutos.',
  },
} as const

export default function ReportePage(props: Props) {
  const titulo = props.estado === 'ok' ? `Tu semana en ${props.reporte.data.negocio.nombre}` : MENSAJES[props.estado].titulo
  return (
    <>
      <Head>
        <title>{`${titulo} · Órbita`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      {props.estado === 'ok' ? (
        <ReporteSemanal data={props.reporte.data} />
      ) : (
        <div className="min-h-screen bg-white text-slate-900">
          <main className="mx-auto max-w-xl px-5 pt-24">
            <h1 className="text-2xl font-semibold">{MENSAJES[props.estado].titulo}</h1>
            <p className="mt-3 text-base leading-relaxed text-slate-600">{MENSAJES[props.estado].texto}</p>
            <a
              href="https://orbita.site/login"
              className="mt-8 inline-block text-base font-medium text-blue-600 underline-offset-4 hover:underline"
            >
              Entrar a mi panel
            </a>
          </main>
        </div>
      )}
    </>
  )
}
