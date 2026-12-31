// Te toca volver: cada servicio con "volver cada N días" (pestañas, uñas, un
// corte). Pasado ese tiempo desde la última visita, si no volvió ni tiene otro
// turno, le llega un WhatsApp con el link para reservar (de 10 a 20 h, una vez
// por visita). Hace falta la plantilla aprobada por Meta en el WhatsApp del
// negocio; sin ella, la lista igual se ve acá y se le escribe a mano.
import { useEffect, useState } from 'react'
import { Cargando } from '@/design-system/reservas/Cargando'
import { AVANZADO_DE_FABRICA, LIMITES, diasSugeridos, type Mantenimiento } from '@/modules/turnos/datos/avanzado'
import { enlaceWhatsApp } from '@/modules/turnos/datos/mensajes'
import { useOrigenTurnos } from '@/modules/turnos/datos/origen'
import type { ParaVolver } from '@/lib/reservasApi/tipos'
import { Valor, con } from '../configuracion/opciones'
import { Fichas } from '../configuracion/reglas'
import { pluralCliente } from '../Clientes'
import { useAvanzadoReal, useGuardarParte } from './avanzadoReal'
import { tiempoTxt } from './datosAvanzado'
import { Mensaje, ejemploVolver, textoVolver } from './dibujos'
import { Bloque, Boton, ShellFuncion, VistaCliente } from './ui'
import { temaDe } from '@/modules/turnos/storefront/tema'
import type { PropsFuncion } from './tipos'

const TIEMPOS = [{ id: 1, label: 'días' }, { id: 7, label: 'semanas' }, { id: 30, label: 'meses' }]
const fechaCorta = (iso: string) => { const [, m, d] = iso.split('-'); return `${Number(d)}/${Number(m)}` }

type Plantilla = { estado: string; motivo: string | null } | null

export default function Volver(p: PropsFuncion) {
  const real = useAvanzadoReal()
  const guardarParte = useGuardarParte(p.avisar)
  const origen = useOrigenTurnos()
  const escritura = origen.tipo === 'api' ? origen.avanzado : undefined
  const [m, setM] = useState<Mantenimiento>(() => real.config?.mantenimiento ?? AVANZADO_DE_FABRICA.mantenimiento)
  const [plantilla, setPlantilla] = useState<Plantilla | 'sin-whatsapp' | undefined>(undefined)
  const [lista, setLista] = useState<ParaVolver[] | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const servicios = real.servicios.filter(s => !s.pausado)
  const clientes = pluralCliente(p.rubro).toLowerCase()

  useEffect(() => {
    if (!escritura) return
    escritura.plantillaVolver().then(setPlantilla, () => setPlantilla('sin-whatsapp'))
    escritura.paraVolver().then(setLista, () => setLista([]))
  }, [escritura])

  const ponerDias = (id: string, dias: number) => setM(x => {
    const nuevos = { ...x.dias }
    if (dias) nuevos[id] = dias; else delete nuevos[id]
    return { ...x, dias: nuevos }
  })
  const sugerir = () => setM(x => {
    const dias = { ...x.dias }
    for (const s of servicios) { const n = diasSugeridos(s.nombre); if (n && !dias[s.id]) dias[s.id] = n }
    return { ...x, dias }
  })
  // Con todo lo sugerible ya puesto, el botón no tiene nada para hacer.
  const faltanSugeridos = servicios.some(s => !m.dias[s.id] && diasSugeridos(s.nombre))

  const crearPlantilla = async () => {
    if (!escritura) return
    try { setPlantilla(await escritura.crearPlantillaVolver()) } catch { setPlantilla('sin-whatsapp') }
  }

  /** Encender también guarda lo que está en pantalla. */
  const guardar = async (encender = false) => {
    const listo = await guardarParte({ mantenimiento: { ...m, activa: encender || (real.config?.mantenimiento.activa ?? false) } },
      encender ? 'Avisos encendidos' : 'Cambios guardados', 'Los avisos van a salir con estos tiempos.')
    // Al encenderlo se pide a Meta la plantilla del mensaje (si ya está, no pasa nada).
    if (listo && encender && escritura && (plantilla === null || plantilla === undefined)) void crearPlantilla()
  }

  const conTiempo = servicios.filter(s => m.dias[s.id])
  const quienes = escritura ? lista : ejemplo(conTiempo.map(s => ({ id: s.id, nombre: s.nombre, dias: m.dias[s.id] })))
  const e = ejemploVolver({ rubro: p.rubro, config: { ...(real.config ?? AVANZADO_DE_FABRICA), mantenimiento: m }, servicios })
  return (
    <ShellFuncion {...p} onActivo={v => (v ? void guardar(true) : p.onActivo(false))} onGuardar={() => guardar()} guardando={real.guardando}
      preview={
        <VistaCliente rubro={p.rubro} nota={`Sale solo por tu WhatsApp, de 10 a 20 h. A tus ${clientes} con turno no les llega.`}>
          <Mensaje boton="Reservar mi turno">{textoVolver(p.rubro, 'Ana', e.dias, e.servicio, temaDe(p.rubro).nombre)} Elegí el día desde el botón o respondé este mensaje.</Mensaje>
        </VistaCliente>
      }>
      {servicios.length === 0 ? <Bloque titulo="¿Cada cuánto vuelven?"><p>Todavía no cargaste servicios.</p></Bloque> : (
        <section className="tua-suelto" aria-label="¿Cada cuánto vuelven?" data-ayuda="volver-tiempos">
          <div className="tua-bloque-cab">
            <h2>¿Cada cuánto vuelven?</h2>
            {faltanSugeridos && <Boton variant="outline" size="sm" onClick={sugerir}>Usar sugeridos</Boton>}
          </div>
          <Fichas columnas={2} abierta={abierto} onAbrir={setAbierto} fichas={servicios.map(s => ({
            id: s.id, nombre: s.nombre, valor: m.dias[s.id] ? tiempoTxt(m.dias[s.id]) : 'No avisar',
            panel: <Valor nombre={`¿A cuánto de “${s.nombre}”?`} valor={m.dias[s.id] ?? 0} opciones={con([0, 14, 21, 28, 45, 60], d => (d ? tiempoTxt(d) : 'No avisar'))} unidades={TIEMPOS} min={LIMITES.dias[0]} max={LIMITES.dias[1]} onChange={d => ponerDias(s.id, d)} />,
          }))} />
        </section>
      )}

      <Bloque data-ayuda="volver-quienes" titulo={quienes?.length ? `Hoy les toca a ${quienes.length}` : 'A quiénes les toca hoy'}>
        <ListaVolver lista={quienes} rubro={p.rubro} />
      </Bloque>

      {escritura && <Bloque titulo="El mensaje de WhatsApp"><EstadoPlantilla plantilla={plantilla} onCrear={crearPlantilla} /></Bloque>}
    </ShellFuncion>
  )
}

function EstadoPlantilla({ plantilla, onCrear }: { plantilla: Plantilla | 'sin-whatsapp' | undefined; onCrear: () => void }) {
  if (plantilla === undefined) return <Cargando texto="Revisando el mensaje…" />
  if (plantilla === 'sin-whatsapp') return <p>Conectá tu WhatsApp en <b>Mensajes</b> para que los avisos salgan solos. Mientras tanto, escribiles vos desde la lista.</p>
  if (plantilla === null) return <><p>Todavía no está creado en tu WhatsApp.</p><div className="tua-acciones"><Boton variant="outline" onClick={onCrear}>Crear el mensaje</Boton></div></>
  const txt: Record<string, string> = {
    APPROVED: 'Aprobado: los avisos salen solos.',
    PENDING: 'Meta lo está revisando: tarda minutos, a veces un día. Después salen solos.',
    IN_APPEAL: 'Meta lo está revisando de nuevo.',
    REJECTED: `Meta no lo aprobó${plantilla.motivo ? ` (${plantilla.motivo})` : ''}. Escribinos y lo revisamos.`,
    PAUSED: 'Meta lo pausó por un tiempo: puede ser que muchos lo marquen como no deseado.',
    DISABLED: 'Meta lo deshabilitó. Escribinos y lo revisamos.',
  }
  return <p role="status">{txt[plantilla.estado] ?? `Estado en Meta: ${plantilla.estado}.`}</p>
}

function ListaVolver({ lista, rubro }: { lista: ParaVolver[] | null; rubro: PropsFuncion['rubro'] }) {
  if (!lista) return <Cargando texto="Buscando a quiénes les toca…" />
  if (lista.length === 0) return <p>Por ahora, nadie. Aparecen acá cuando se cumple su tiempo.</p>
  return (
    <ul className="tua-lista" aria-label={`A quiénes les toca volver en ${rubro.label}`}>
      {lista.map(x => {
        const link = x.clienteTelefono ? enlaceWhatsApp(x.clienteTelefono, textoVolver(rubro, x.clienteNombre.split(' ')[0], x.dias, x.servicioNombre)) : null
        return (
          <li key={x.reservaId} className="tua-item">
            <span className="tua-crece"><b>{x.clienteNombre}</b>{x.servicioNombre}, el {fechaCorta(x.fecha)}{x.avisadoEn ? '. Ya le avisamos' : ''}</span>
            {link && <a className="rv-btn" href={link} target="_blank" rel="noreferrer">Escribirle</a>}
          </li>
        )
      })}
    </ul>
  )
}

/** La lista de la demo: dos personas de ejemplo con los servicios que tienen tiempo. */
function ejemplo(servicios: { id: string; nombre: string; dias: number }[]): ParaVolver[] {
  const nombres = ['Ana Gómez', 'Lucía Pérez', 'Martín Díaz']
  return servicios.slice(0, 3).map((s, i) => ({
    reservaId: `ej-${s.id}`, clienteId: `c${i}`, clienteNombre: nombres[i], clienteTelefono: null,
    servicioId: s.id, servicioNombre: s.nombre, fecha: '2026-11-20', dias: s.dias, avisadoEn: i === 1 ? '2026-12-12' : null,
  }))
}
