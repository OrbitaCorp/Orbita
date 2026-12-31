// QR del mostrador: un cartel con un QR que no cambia nunca. Quien lo escanea elige: sus puntos, avisar que vino sin
// turno, su membresía, dejar una reseña en Google o sacar otro turno (<sitio>/mostrador, storefront/Mostrador.tsx).
//
// Escanearlo no suma nada: lo que pide la persona llega al panel (PedidosMostrador.tsx) y lo confirma el negocio, que
// la tiene enfrente. La reseña se le ofrece a todos por igual y no se premia: Google saca las que se compran.
import { useState } from 'react'
import { Download, QrCode } from 'lucide-react'
import { MOSTRADOR_DE_FABRICA, enlaceDeResena, type ConfigMostrador } from '@/modules/turnos/datos/mostrador'
import type { AvanzadoGuardado } from '@/modules/turnos/datos/avanzado'
import { ofrecePuntos } from '@/modules/turnos/datos/puntos'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { matrizQR } from '@/modules/turnos/_shared/components/QR'
import type { RubroTurnos } from '@/modules/turnos/datos'
import { Mas } from '../configuracion/ui'
import { SiNo } from '../configuracion/opciones'
import { useAvanzadoReal, useGuardarParte, useLinkDelMostrador } from './avanzadoReal'
import { Cartel } from './dibujos'
import { Bloque, Boton, CampoLibre, ShellFuncion, VistaCliente } from './ui'
import type { PropsFuncion } from './tipos'

/** Lo que va a poder elegir quien lo escanee, con lo que está encendido. */
export function loQueOfrece(rubro: RubroTurnos, c: AvanzadoGuardado, m: ConfigMostrador): string[] {
  return [
    ofrecePuntos(rubro) && c.fidelidad.activa && c.fidelidad.modo === 'puntos' ? 'Mis puntos' : '',
    c.membresias.activa ? 'Mi membresía' : '',
    m.llegada ? 'Vine sin turno' : '',
    m.resena ? 'Dejar una reseña' : '',
    'Reservar un turno',
  ].filter(Boolean)
}

/** Baja un PNG armado en el navegador: el cartel listo para imprimir (A5) o el QR solo. */
function bajar(link: string, negocio: string, que: string[] | null): boolean {
  const lienzo = document.createElement('canvas')
  const ctx = lienzo.getContext('2d')
  if (!ctx) return false
  const m = matrizQR(link)
  const ancho = que ? 1240 : (m.length + 4) * 24
  lienzo.width = ancho
  lienzo.height = que ? 1748 : ancho
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, lienzo.width, lienzo.height)
  ctx.fillStyle = '#111111'
  const cuadros = (x0: number, y0: number, modulo: number) => m.forEach((fila, y) => fila.forEach((on, x) => { if (on) ctx.fillRect(x0 + x * modulo, y0 + y * modulo, modulo, modulo) }))
  if (que) {
    const centrado = (texto: string, y: number, alto: number, peso: number, max = 1040) => {
      ctx.textAlign = 'center'
      let px = alto
      do { ctx.font = `${peso} ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`; px -= 4 } while (ctx.measureText(texto).width > max && px > 28)
      ctx.fillText(texto, ancho / 2, y)
    }
    centrado(negocio, 220, 96, 700)
    centrado('Escaneá con la cámara de tu celular', 310, 46, 400)
    const modulo = Math.floor(780 / m.length)
    const lado = modulo * m.length
    cuadros((ancho - lado) / 2, 400, modulo)
    que.forEach((t, i) => centrado(t, 400 + lado + 120 + i * 76, 52, 500))
  } else cuadros(48, 48, 24)
  const a = document.createElement('a')
  a.href = lienzo.toDataURL('image/png')
  a.download = que ? 'cartel-mostrador.png' : 'qr-mostrador.png'
  a.click()
  return true
}

export default function Mostrador(p: PropsFuncion) {
  const { rubro } = p
  const real = useAvanzadoReal()
  const guardarParte = useGuardarParte(p.avisar)
  const negocio = temaDe(rubro).nombre
  const link = useLinkDelMostrador(negocio)
  const [m, setM] = useState<ConfigMostrador>(() => real.config?.mostrador ?? MOSTRADOR_DE_FABRICA)
  const [resena, setResena] = useState(m.resena)
  const enlace = enlaceDeResena(resena)
  const noEsDeGoogle = !!resena.trim() && !enlace
  const ahora = { ...m, resena: enlace }
  const que = loQueOfrece(rubro, real.config!, ahora)

  const guardar = async (encender = false) => {
    if (noEsDeGoogle) return p.avisar?.('Revisá el enlace de Google', 'Tiene que ser el que te da Google para pedir reseñas.')
    await guardarParte({ mostrador: { ...ahora, activa: encender || (real.config?.mostrador.activa ?? false) } },
      encender ? 'QR encendido' : 'Cambios guardados', encender ? 'Bajá el cartel, imprimilo y dejalo a la vista.' : 'El cartel que ya imprimiste sigue sirviendo.')
  }
  const descargar = (cartel: boolean) => {
    if (bajar(link, negocio, cartel ? que : null)) p.avisar?.('Listo para imprimir', 'Lo tenés en tus descargas.')
    else p.avisar?.('No se pudo armar', 'Probá desde otro navegador.')
  }

  return (
    <ShellFuncion {...p} onActivo={v => (v ? void guardar(true) : p.onActivo(false))} onGuardar={() => guardar()} guardando={real.guardando}
      preview={<>
        <VistaCliente rubro={rubro} titulo="El cartel de tu mostrador" bajada="Lo escanean con la cámara, sin bajar nada." nota="El QR no cambia: lo imprimís una sola vez.">
          <Cartel negocio={negocio} link={link} que={['Escaneá con la cámara']} lado={168} />
        </VistaCliente>
        <VistaCliente chica rubro={rubro} titulo="Y eligen" nota={null}>
          <span style={{ display: 'grid', gap: 8 }}>{que.map(t => <span key={t} className="tua-caja" style={{ padding: '13px 16px' }}><b>{t}</b></span>)}</span>
        </VistaCliente>
      </>}>
      <Bloque titulo="Imprimilo">
        <div className="tua-acciones">
          <Boton variant="outline" icon={<Download size={15} aria-hidden />} onClick={() => descargar(true)}>Descargar cartel</Boton>
          <Boton variant="ghost" icon={<QrCode size={15} aria-hidden />} onClick={() => descargar(false)}>Solo el QR</Boton>
        </div>
      </Bloque>
      <Bloque>
        <SiNo nombre="¿Pueden avisar que llegaron sin turno?" on={m.llegada} onChange={llegada => setM(x => ({ ...x, llegada }))} ayuda={m.llegada ? 'Te aparece en el panel y vos decidís cuándo lo atendés.' : undefined} />
      </Bloque>
      <Bloque titulo="¿Dónde te dejan una reseña?">
        <CampoLibre label="Tu enlace de Google" htmlFor="tua-mos-resena">
          <input id="tua-mos-resena" className="rv-input" type="url" inputMode="url" value={resena} maxLength={500} placeholder="https://g.page/r/…/review" aria-invalid={noEsDeGoogle} onChange={e => setResena(e.target.value)} />
        </CampoLibre>
        {noEsDeGoogle && <p role="alert">Ese enlace no es de Google.</p>}
        <Mas titulo="Cómo lo consigo">
          <p>En la app de Google Maps, entrá a tu negocio y tocá «Pedir reseñas»: ahí está el enlace para copiar.</p>
          <p style={{ marginTop: 8 }}>Se la pedimos a todos por igual. No des premios por una reseña: Google las borra.</p>
        </Mas>
      </Bloque>
    </ShellFuncion>
  )
}
