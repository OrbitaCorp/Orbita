// Día y hora. Una semana completa (SemanaDias) y, abajo, los horarios del día
// en una grilla pareja: mañana, tarde y noche. Los ocupados se ven, apagados y
// sin poder tocarse: muestran que la agenda es real y por qué falta un horario.
import { useState } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { duracionTxt, horaTxt } from '@/modules/turnos/datos'
import type { Semana } from '@/modules/turnos/horario'
import { teclasRadio } from './acciones'
import { EsperarHorario, type PedidoEspera } from './Agregados'
import { HOY, esHoy, fechaCortaRelativa, fechaDeIso, fechaLarga, fechaRelativa, gruposDel, isoDe, mismaFecha, primerLibre, proximosDias, type DiaAgenda, type Fecha, type Franja, type GrupoHoras } from './calendario'
import { SemanaDias } from './SemanaDias'

interface Props {
  /** La semana en la que se puede reservar: la del negocio o, si ya se eligió con quién, la de esa persona. */
  horarios: Semana
  duracion: number
  fecha: Fecha
  hora: number | null
  onFecha: (f: Fecha) => void
  onHora: (f: Fecha, m: number) => void
  /** Con la API: los días con su disponibilidad (los horarios de un día llegan cuando se lo mira). Sin ellos, los de ejemplo. */
  dias?: DiaAgenda[]
  /** Con la API: se están trayendo los días o los horarios del día elegido. */
  buscando?: boolean
  /** Con la API y lista de espera: qué agenda se espera en cada horario ocupado del día, y cómo anotarse. */
  espera?: { de: Map<number, string>; nombre: string; email: string; onAnotar: (p: PedidoEspera, d: { nombre: string; email: string }) => Promise<{ yaEstaba: boolean; posicion: number | null }> }
}

/** El primer horario libre entre los días que ya tienen sus horarios. */
function primerDe(dias: DiaAgenda[]): { f: Fecha; m: number } | null {
  for (const d of dias) {
    const x = d.grilla.find(g => g.libre)
    if (x) return { f: d.f, m: x.m }
  }
  return null
}

/** Los horarios del día por momento. Dos turnos de atención del mismo momento ("Tarde" y "Tarde") van juntos. */
function porMomento(horarios: Semana, fecha: Fecha, grilla: Franja[]): { nombre: GrupoHoras['nombre']; lista: Franja[] }[] {
  const out: { nombre: GrupoHoras['nombre']; lista: Franja[] }[] = []
  for (const g of gruposDel(horarios, fecha)) {
    const lista = grilla.filter(x => x.m >= g.desde && x.m < g.hasta)
    if (!lista.length) continue
    const antes = out[out.length - 1]
    if (antes?.nombre === g.nombre) antes.lista.push(...lista)
    else out.push({ nombre: g.nombre, lista })
  }
  return out
}

export function PasoFecha({ horarios, duracion, fecha, hora, onFecha, onHora, dias: diasDados, buscando, espera }: Props) {
  // Vale para el día que se mira: al cambiar de día, se cierra.
  const [esperando, setEsperando] = useState<(PedidoEspera & { dia: string }) | null>(null)
  // Con la API y sin los días todavía: se ve la semana, sin inventar lugar.
  const sinDias = !!buscando && !diasDados
  const dias = diasDados ?? proximosDias(horarios, duracion)
  const dia = dias.find(d => mismaFecha(d.f, fecha)) ?? dias[0]
  const rapido = sinDias ? null : diasDados ? primerDe(diasDados) : primerLibre(horarios, duracion)
  const yaElegido = !!rapido && hora === rapido.m && mismaFecha(rapido.f, fecha)
  const grupos = sinDias ? [] : porMomento(horarios, fecha, dia.grilla)
  const libres = grupos.reduce((n, g) => n + g.lista.filter(x => x.libre).length, 0)
  const masProximo = dia.grilla.find(g => g.libre)?.m

  return (
    <>
      <SemanaDias dias={dias.map(d => ({ iso: isoDe(d.f), libres: d.libres, cerrado: d.cerrado }))} hoy={isoDe(HOY)} cargando={sinDias}
        fecha={isoDe(fecha)} onFecha={iso => onFecha(fechaDeIso(iso))} />

      {/* Siempre ocupa su renglón: al llegar los horarios o al usarlo, lo de abajo no salta. */}
      <div className="tur-rapido">
        {rapido && (yaElegido
          ? <span><Check size={16} aria-hidden /> Es el primer horario libre.</span>
          : (
            <>
              <span>¿Lo antes posible?</span>
              <button type="button" onClick={() => onHora(rapido.f, rapido.m)} aria-label={`Elegir el primer horario libre: ${fechaRelativa(rapido.f)} a las ${horaTxt(rapido.m)}`}>
                {fechaCortaRelativa(rapido.f)} a las {horaTxt(rapido.m)} <ArrowRight size={15} className="tur-flecha" aria-hidden />
              </button>
            </>
          ))}
      </div>

      {sinDias ? <p className="tur-sin-horas" aria-busy="true">Buscando horarios libres…</p> : (
        // key: al cambiar de día los horarios vuelven a entrar, y se nota que cambió la lista
        <div key={`${fecha.mes}-${fecha.dia}`} className="tur-entra" role="radiogroup" aria-label={`Horarios del ${fechaLarga(fecha).toLowerCase()}`} onKeyDown={teclasRadio}>
          <div className="tur-dia-cab">
            <h2 className="tur-h">{fechaLarga(fecha)}</h2>
            {libres > 0 && <span>{libres} libre{libres === 1 ? '' : 's'}</span>}
          </div>
          {grupos.length === 0 && buscando && <p className="tur-sin-horas" aria-busy="true">Buscando horarios libres…</p>}
          {grupos.length === 0 && !buscando && (
            <p className="tur-sin-horas">{dia.cerrado ? 'Ese día no se atiende. Elegí otro.' : esHoy(fecha) ? 'Por hoy ya no quedan horarios para este servicio. Elegí otro día.' : 'Ese día no quedan horarios para este servicio. Elegí otro.'}</p>
          )}
          {grupos.map(g => (
            <div key={g.nombre} className="tur-franja" role="group" aria-label={g.nombre}>
              <div className="tur-franja-tit" aria-hidden>{g.nombre}</div>
              <div className="tur-horas">
                {g.lista.map(x => {
                  const sel = hora === x.m
                  const primero = x.libre && x.m === masProximo
                  const agendaEspera = x.libre ? undefined : espera?.de.get(x.m)
                  if (agendaEspera) {
                    return (
                      <button key={x.m} type="button" className="tur-hora" data-espera aria-pressed={esperando?.m === x.m && esperando.dia === isoDe(fecha)}
                        onClick={() => setEsperando({ m: x.m, recursoId: agendaEspera, dia: isoDe(fecha) })} aria-label={`${horaTxt(x.m)}, ocupado: avisarme si se libera`}>
                        {horaTxt(x.m)}
                      </button>
                    )
                  }
                  return (
                    <button key={x.m} type="button" role="radio" aria-checked={sel} disabled={!x.libre} className="tur-hora"
                      tabIndex={sel || (hora === null && primero) ? 0 : -1} onClick={() => onHora(fecha, x.m)}
                      aria-label={`${horaTxt(x.m)}${x.libre ? '' : ', ocupado'}`}>
                      {horaTxt(x.m)}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          {espera && espera.de.size > 0 && (esperando && esperando.dia === isoDe(fecha)
            ? <EsperarHorario key={esperando.m} pedido={esperando} nombre={espera.nombre} email={espera.email} onAnotar={espera.onAnotar} onCerrar={() => setEsperando(null)} />
            : <p className="tur-sin-horas">Los apagados están ocupados: tocá uno y te avisamos si se libera.</p>)}
        </div>
      )}

      {/* Siempre ocupa su lugar: elegir un horario no empuja nada hacia abajo */}
      <p className="tur-rango" aria-live="polite">
        {hora === null
          ? libres > 0 && 'Elegí un horario y te decimos a qué hora terminás.'
          : <span key={hora} className="tur-llega">De <b>{horaTxt(hora)}</b> a <b>{horaTxt(hora + duracion)}</b> · {duracionTxt(duracion)}</span>}
      </p>
    </>
  )
}
