// Membresías por mes: los planes que vende el negocio (qué incluye cada uno, cuántas veces, qué días y con quién) y
// cómo se pagan. La persona paga una vez por mes y sus turnos salen incluidos solos al reservar; lo aplica la API
// (reservas-membresias.service.ts). Mercado Pago es opcional: el pago lo puede anotar el negocio a mano, desde la
// ficha de cada uno en Clientes, que es también donde se ve quién la tiene y cuándo le vence.
import { useState } from 'react'
import { useRouter } from 'next/router'
import { Plus, Trash2 } from 'lucide-react'
import { DIAS_CORTOS } from '@/modules/turnos/datos'
import { MEDIAS_HORAS, hhmm } from '@/modules/turnos/horario'
import {
  LIMITES_MEMBRESIAS as L, MEMBRESIAS_DE_FABRICA, faltaEn, idNuevo, letraChica, planNuevo, type ConfigMembresias, type PlanMembresia, type Renglon,
} from '@/modules/turnos/datos/membresias'
import { pluralCliente } from '../Clientes'
import { Mas } from '../configuracion/ui'
import { Elegir, SiNo, Valor, con } from '../configuracion/opciones'
import { ars } from './datosAvanzado'
import { useAvanzadoReal, useGuardarParte } from './avanzadoReal'
import { BotonDibujado, PlanDibujado } from './dibujos'
import { Bloque, Boton, BotonIcono, CampoLibre, Pastillas, ShellFuncion, VistaCliente } from './ui'
import type { PropsFuncion } from './tipos'

/** De lunes a domingo, con los números de la API (0 = domingo). */
const SEMANA = [1, 2, 3, 4, 5, 6, 0]
const MAXIMO = 24 * 60

export default function Membresias(p: PropsFuncion) {
  const { rubro } = p
  const router = useRouter()
  const real = useAvanzadoReal()
  const guardarParte = useGuardarParte(p.avisar)
  const servicios = real.servicios
  const activos = servicios.filter(s => !s.pausado)
  // Sin ningún plan, arranca con uno armado con el servicio del negocio: se cambia lo que haga falta y listo.
  const [c, setC] = useState<ConfigMembresias>(() => {
    const g = real.config?.membresias ?? MEMBRESIAS_DE_FABRICA
    return g.planes.length ? g : { ...g, planes: [planNuevo(rubro, activos, 'Mensual')] }
  })
  const [sel, setSel] = useState(c.planes[0]?.id ?? '')
  const poner = (x: Partial<ConfigMembresias>) => setC(v => ({ ...v, ...x }))
  const plan = c.planes.find(x => x.id === sel) ?? c.planes[0]
  const editar = (x: Partial<PlanMembresia>) => poner({ planes: c.planes.map(y => (y.id === plan.id ? { ...y, ...x } : y)) })
  const renglon = (id: string, x: Partial<Renglon>) => editar({ incluye: plan.incluye.map(r => (r.id === id ? { ...r, ...x } : r)) })
  const agregar = () => {
    const nuevo = planNuevo(rubro, activos, `Plan ${c.planes.length + 1}`)
    poner({ planes: [...c.planes, nuevo] })
    setSel(nuevo.id)
  }
  const tocarServicio = (r: Renglon, id: string) => renglon(r.id, { servicios: id === '' ? [] : r.servicios.includes(id) ? r.servicios.filter(x => x !== id) : [...r.servicios, id] })
  const clientes = pluralCliente(rubro).toLowerCase()

  const guardar = async (encender = false) => {
    if (!c.planes.length) return p.avisar?.('Falta un plan', 'Agregá al menos una membresía.')
    const falta = c.planes.map(faltaEn).find(Boolean)
    if (falta) return p.avisar?.('Falta un dato', falta)
    const planes = c.planes.map(x => ({ ...x, nombre: x.nombre.trim(), beneficios: x.beneficios.trim() }))
    await guardarParte({ membresias: { ...c, planes, comoPagar: c.comoPagar.trim(), activa: encender || (real.config?.membresias.activa ?? false) } },
      encender ? 'Membresías encendidas' : 'Cambios guardados', encender ? `Para darle una a alguien, abrí su ficha en ${pluralCliente(rubro)}.` : 'Quien ya pagó sigue con lo que tenía hasta que le venza.')
  }
  const verQuienes = () => void router.push({ pathname: router.pathname, query: { ...Object.fromEntries(Object.entries(router.query).filter(([k]) => k !== 'funcion')), vista: 'clientes', ver: 'membresias' } }, undefined, { shallow: true })

  const visibles = c.planes.filter(x => x.activo)
  const extras = plan ? letraChica(plan, real.recursos) : []

  return (
    <ShellFuncion {...p} onActivo={v => (v ? void guardar(true) : p.onActivo(false))} onGuardar={() => guardar()} guardando={real.guardando}
      preview={<>
        <VistaCliente rubro={rubro} titulo="Elegí tu membresía" bajada="Pagás una vez por mes y reservás sin volver a pagar." nota={null}>
          <span style={{ display: 'grid', gap: 10 }}>
            {visibles.map(x => <PlanDibujado key={x.id} plan={x} servicios={servicios} recursos={real.recursos} elegido={x.id === plan?.id} />)}
            {visibles.length === 0 && <span className="tua-caja">Acá aparecen tus planes.</span>}
          </span>
          <span style={{ display: 'block', marginTop: 20 }}><BotonDibujado>Quiero esta</BotonDibujado></span>
        </VistaCliente>
        <VistaCliente chica rubro={rubro} titulo="Y al reservar" nota={`Cada turno se descuenta solo. Si lo cancela, vuelve.`}>
          <span className="tua-entre"><b>Incluido en tu membresía</b><span className="rv-num">{plan?.incluye[0]?.cantidad ? `Te quedan ${Math.max(1, plan.incluye[0].cantidad - 1)}` : 'Sin límite'}</span></span>
        </VistaCliente>
      </>}>
      <Bloque titulo="Tus membresías" accion={c.planes.length < L.planes && <Boton variant="ghost" size="sm" icon={<Plus size={15} aria-hidden />} onClick={agregar}>Agregar</Boton>}>
        <div className="tua-lista">
          {c.planes.map(x => (
            <button key={x.id} type="button" className="tua-item" aria-pressed={x.id === plan?.id} onClick={() => setSel(x.id)}>
              <span className="tua-crece"><b>{x.nombre || 'Sin nombre'}</b>{!x.activo && 'No se ofrece'}</span><span className="rv-num">{x.precio ? ars(x.precio) : 'Sin precio'}</span>
            </button>
          ))}
        </div>
        {real.deVerdad && real.config?.membresias.activa && <div className="tua-acciones"><Boton variant="outline" onClick={verQuienes}>Ver quién la tiene</Boton></div>}
      </Bloque>

      {plan && <>
        <Bloque titulo={plan.nombre || 'Sin nombre'} accion={c.planes.length > 1 && <Boton variant="ghost" size="sm" onClick={() => poner({ planes: c.planes.filter(x => x.id !== plan.id) })}>Borrarla</Boton>}>
          <div className="tua-2">
            <CampoLibre label="Nombre" htmlFor="tua-mem-nombre"><input id="tua-mem-nombre" className="rv-input" value={plan.nombre} maxLength={L.nombre} onChange={e => editar({ nombre: e.target.value })} /></CampoLibre>
            <CampoLibre label="Precio por mes" htmlFor="tua-mem-precio">
              <span className="rv-con-prefijo"><i>$</i><input id="tua-mem-precio" className="rv-input rv-num" inputMode="numeric" value={plan.precio || ''} onChange={e => editar({ precio: Math.min(L.precio[1], Number(e.target.value.replace(/\D/g, '').slice(0, 9))) })} /></span>
            </CampoLibre>
          </div>
        </Bloque>

        {plan.incluye.map((r, i) => (
          <Bloque key={r.id} titulo={i === 0 ? '¿Qué incluye?' : 'Y además'} accion={(plan.incluye.length > 1 || plan.descuento > 0) && <BotonIcono Icon={Trash2} peligro label={`Sacar ${i === 0 ? 'esto' : 'lo otro'} de la membresía`} onClick={() => editar({ incluye: plan.incluye.filter(x => x.id !== r.id) })} />}>
            <Pastillas nombre="Servicios que entran" opciones={[{ id: '', label: 'Cualquiera' }, ...servicios.filter(s => !s.pausado || r.servicios.includes(s.id)).map(s => ({ id: s.id, label: s.nombre }))]}
              elegidas={id => (id === '' ? r.servicios.length === 0 : r.servicios.includes(id))} onTocar={id => tocarServicio(r, id)} />
            <Valor nombre="¿Cuántas veces por mes?" valor={r.cantidad} opciones={con([1, 2, 4, 8, 0], n => (n ? String(n) : 'Sin límite'))} unidades={[{ id: 1, label: 'por mes' }]} min={1} max={L.cantidad[1]} onChange={cantidad => renglon(r.id, { cantidad })}
              ayuda={r.servicios.length > 1 && r.cantidad > 0 ? 'Es el total entre los que elegiste. Para contarlos aparte, sumá otro.' : undefined} />
          </Bloque>
        ))}
        {plan.incluye.length < L.renglones && <div className="tua-acciones"><Boton variant="outline" icon={<Plus size={15} aria-hidden />} onClick={() => editar({ incluye: [...plan.incluye, { id: idNuevo(), servicios: [], cantidad: 1 }] })}>Incluir algo más</Boton></div>}

        <Bloque>
          <Mas titulo="Días, horarios y extras" dato={extras.length ? extras[0] : 'Vale siempre'}>
            <div style={{ display: 'grid', gap: 22, paddingTop: 12 }}>
              <SiNo nombre="¿Vale cualquier día?" on={plan.dias === null} onChange={v => editar({ dias: v ? null : [1, 2, 3, 4] })} />
              {plan.dias && <Pastillas nombre="Días en que vale" opciones={SEMANA.map(d => ({ id: String(d), label: DIAS_CORTOS[(d + 6) % 7] }))} elegidas={d => plan.dias!.includes(Number(d))}
                onTocar={d => editar({ dias: plan.dias!.includes(Number(d)) ? plan.dias!.filter(x => x !== Number(d)) : [...plan.dias!, Number(d)].sort() })} />}
              <SiNo nombre="¿A cualquier hora?" on={plan.desde === null} onChange={v => editar(v ? { desde: null, hasta: null } : { desde: 9 * 60, hasta: 17 * 60 })} />
              {plan.desde !== null && plan.hasta !== null && (
                <div className="tua-2">
                  <CampoLibre label="Desde" htmlFor="tua-mem-desde"><select id="tua-mem-desde" className="rv-select rv-num" value={plan.desde} onChange={e => editar({ desde: Number(e.target.value) })}>{MEDIAS_HORAS.map(m => <option key={m} value={m}>{hhmm(m)}</option>)}</select></CampoLibre>
                  <CampoLibre label="Hasta" htmlFor="tua-mem-hasta"><select id="tua-mem-hasta" className="rv-select rv-num" value={plan.hasta} onChange={e => editar({ hasta: Number(e.target.value) })}>{MEDIAS_HORAS.filter(m => m > 0 && m <= MAXIMO).map(m => <option key={m} value={m}>{hhmm(m)}</option>)}</select></CampoLibre>
                </div>
              )}
              {real.recursos.length > 1 && <SiNo nombre={rubro.modo === 'profesional' ? '¿Con cualquiera del equipo?' : '¿En cualquier lugar?'} on={plan.recursos === null} onChange={v => editar({ recursos: v ? null : [real.recursos[0].id] })} />}
              {plan.recursos && <Pastillas nombre="Con quién vale" opciones={real.recursos.map(r => ({ id: r.id, label: r.nombre }))} elegidas={id => plan.recursos!.includes(id)}
                onTocar={id => editar({ recursos: plan.recursos!.includes(id) ? plan.recursos!.filter(x => x !== id) : [...plan.recursos!, id] })} />}
              <SiNo nombre="¿Lo que no usa pasa al mes siguiente?" on={plan.seJuntan} onChange={seJuntan => editar({ seJuntan })} />
              <Valor nombre="¿Le hacés descuento en lo demás?" valor={plan.descuento} opciones={con([0, 10, 15, 20], n => (n ? `${n}%` : 'No'))} unidades={[{ id: 1, label: '%' }]} min={1} max={L.descuento[1]} onChange={descuento => editar({ descuento })}
                ayuda={plan.descuento ? 'En los turnos que la membresía no cubre.' : undefined} />
              <CampoLibre label="¿Le das algo más?" htmlFor="tua-mem-extra"><input id="tua-mem-extra" className="rv-input" value={plan.beneficios} maxLength={L.beneficios} placeholder="Ej.: 10% menos en productos" onChange={e => editar({ beneficios: e.target.value })} /></CampoLibre>
              <SiNo nombre="¿La seguís ofreciendo?" on={plan.activo} onChange={activo => editar({ activo })} ayuda={plan.activo ? undefined : 'Nadie nuevo la puede pedir. Quien ya la tiene la sigue usando.'} />
            </div>
          </Mas>
        </Bloque>
      </>}

      <Bloque titulo="¿Cómo te la pagan?">
        <CampoLibre label="Lo que lee quien la pide" htmlFor="tua-mem-pagar"><textarea id="tua-mem-pagar" className="rv-textarea" rows={2} value={c.comoPagar} maxLength={L.comoPagar} placeholder="Ej.: por transferencia al alias mi.alias, o en efectivo en el local" onChange={e => poner({ comoPagar: e.target.value })} /></CampoLibre>
        <p>Cada pago lo anotás vos en la ficha de la persona: cuándo pagó y cómo.</p>
        <SiNo nombre="¿También por Mercado Pago?" on={c.online} onChange={online => poner({ online })} ayuda={c.online ? 'Solo si lo tenés conectado en Pagos. Ese pago se anota solo.' : undefined} />
      </Bloque>
      <Bloque>
        <SiNo nombre="¿Las mostrás en tu página?" on={c.enElSitio} onChange={enElSitio => poner({ enElSitio })} ayuda={c.enElSitio ? 'Las piden desde ahí y te llega el aviso al panel.' : `Las das vos, desde la ficha de cada uno de tus ${clientes}.`} />
      </Bloque>
      <Bloque>
        <Mas titulo="Vencimiento y comisiones" dato={`Aviso ${c.avisoDias} ${c.avisoDias === 1 ? 'día' : 'días'} antes`}>
          <div style={{ display: 'grid', gap: 22, paddingTop: 12 }}>
            <Valor nombre="¿Cuándo le avisamos que vence?" valor={c.avisoDias} opciones={con([1, 3, 7], n => `${n} ${n === 1 ? 'día' : 'días'} antes`)} unidades={[{ id: 1, label: 'días antes' }]} min={L.avisoDias[0]} max={L.avisoDias[1]} onChange={avisoDias => poner({ avisoDias })} ayuda="Por correo, si dejó uno." />
            <Valor nombre="Si se atrasa, ¿cuántos días le sigue valiendo?" valor={c.gracia} opciones={con([0, 3, 7], n => (n ? `${n} días` : 'Ninguno'))} unidades={[{ id: 1, label: 'días' }]} min={1} max={L.gracia[1]} onChange={gracia => poner({ gracia })} />
            {rubro.modo === 'profesional' && real.recursos.length > 1 && (
              <Elegir nombre="La comisión de un turno incluido, ¿sobre qué se calcula?" valor={c.comision} opciones={[{ id: 'lista', label: 'El precio de siempre' }, { id: 'nada', label: 'No lleva comisión' }]} onChange={comision => poner({ comision })} />
            )}
          </div>
        </Mas>
      </Bloque>
    </ShellFuncion>
  )
}
