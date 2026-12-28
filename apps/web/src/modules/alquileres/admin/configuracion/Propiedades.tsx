// Propiedades: cada una con sus datos, cómo se alquila (por noche o por mes),
// sus comodidades, sus fotos y su ubicación. El precio por noche y las
// temporadas (o el precio por mes y el depósito) van en Temporadas y precios;
// las noches o los meses mínimos y los horarios de entrada y salida, en
// Reglas de reserva; las fechas bloqueadas, en Bloqueos.
import { useState } from 'react'
import { ArrowRight, Plus, Trash2 } from 'lucide-react'
import { Area, BarraGuardar, Campo, Seccion, Vacio } from '@/design-system/reservas/piezas'
import { TIPOS_PROPIEDAD, capital, cuenta, esMensual, palabrasDe, type Modalidad, type Propiedad } from '../../datos'
import { Mapa } from '../../storefront/Sitio'
import type { Vista } from '../navegacion'
import Ubicacion from './Ubicacion'
import { problemaDePrecios } from './tarifas'
import { PaginaForm, idNuevo, igual, unir, type Form } from './comun'
import { BotonConfirmar } from '../piezas'
import { Frase, Hueco, HuecoNumero, Llaves } from './frase'
import SubirFoto from './SubirFoto'
import { sumarFoto } from './fotos'

/** Las comodidades que se ofrecen para marcar; las que el dueño ya tenga cargadas se suman. */
const COMODIDADES = ['Wi-Fi', 'Aire acondicionado', 'Calefacción', 'Pileta', 'Parrilla', 'Cocina equipada', 'Cocina', 'Estacionamiento', 'Ropa blanca', 'Ascensor', 'Lavarropas', 'TV', 'Mascotas permitidas', 'Expensas incluidas', 'Amoblado']

/** Lo que trae una propiedad que pasa a alquilarse por mes y no tenía precio por mes: un valor para arrancar. */
const MENSUAL_INICIAL = { precioMes: 400000, minMeses: 1, maxMeses: 12, deposito: 400000 }

/** `real`: el panel de un negocio de verdad. Por ahora solo por noche (la limpieza y las temporadas van en Temporadas y precios). Las fotos se suben acá. */
export default function Propiedades({ negocio, onGuardar, onIr, real = false }: Form & { onIr: (vista: Vista) => void; real?: boolean }) {
  const palabras = palabrasDe(negocio)
  const [lista, setLista] = useState<Propiedad[]>(negocio.propiedades)
  const [abierta, setAbierta] = useState(lista[0]?.id ?? '')
  const cambiado = !igual(lista, negocio.propiedades)
  const p = lista.find(x => x.id === abierta)
  const editar = (c: Partial<Propiedad>) => setLista(l => l.map(x => (x.id === abierta ? { ...x, ...c } : x)))
  const cambiarModalidad = (m: Modalidad) => p && editar({ modalidad: m, mensual: m === 'mes' ? p.mensual ?? { ...MENSUAL_INICIAL } : p.mensual })
  const agregar = () => {
    const id = idNuevo('c')
    setLista([...lista, { id, nombre: `${capital(palabras.unidad)} nueva`, tipo: 'Casa', modalidad: 'noche', descripcion: '', huespedes: 4, ambientes: 2, camas: 2, banos: 1, comodidades: real ? [] : ['Wi-Fi'], fotos: real ? [] : [negocio.fotoPortada], direccion: negocio.direccion, ciudad: negocio.ciudad, latLng: real ? null : negocio.latLng, tarifa: { precioNoche: real ? 0 : 50000, temporadas: [], finDeSemanaPct: 0, limpieza: real ? 0 : 15000, minNoches: 1 }, checkIn: 15 * 60, checkOut: 10 * 60 }])
    setAbierta(id)
  }
  const faltan = lista.map(x => ({ x, que: [!x.descripcion.trim() && 'la descripción', x.fotos.length === 0 && 'las fotos', !esMensual(x) && x.tarifa.precioNoche <= 0 && 'el precio', !x.direccion.trim() && 'la dirección'].filter((q): q is string => !!q) })).filter(x => x.que.length)
  const primera = faltan.find(f => f.x.id === abierta) ?? faltan[0]
  return (
    <PaginaForm titulo={capital(palabras.unidades)} conclusion={primera ? `A ${primera.x.nombre} le ${primera.que.length > 1 || primera.que[0] === 'las fotos' ? 'faltan' : 'falta'} ${unir(primera.que)}` : lista.length ? `Tenés ${cuenta(lista.length, palabras.unidad, palabras.unidades)} en tu sitio` : undefined} bajada="Lo que se ve en tu sitio.">
      <Llaves unidades={lista} valor={abierta} onChange={setAbierta} label={capital(palabras.unidad)} />
      {lista.length === 0 && <Vacio titulo={`Todavía no cargaste ${palabras.genero === 'm' ? 'ningún' : 'ninguna'} ${palabras.unidad}`} texto="Agregá lo que alquilás para empezar a tomar reservas." accion={<button type="button" className="rv-btn rv-btn--primario" onClick={agregar}><Plus size={15} aria-hidden /> Agregar {palabras.unidad}</button>} />}
      {p && (
        <div className="rv-pila">
          <Seccion titulo={`${capital(palabras.genero === 'm' ? 'el' : 'la')} ${palabras.unidad}`} >
            <div className="rv-pila">
              <Campo label="Nombre" value={p.nombre} onChange={x => editar({ nombre: x })} />
              <Frase>Es <Hueco label="Qué es" valor={p.tipo} onChange={x => editar({ tipo: x })} opciones={TIPOS_PROPIEDAD.map(t => ({ id: t, label: t, dice: `${/a$|ón$/i.test(t) ? 'una' : 'un'} ${t.toLowerCase()}` }))} />{!real && <> y se alquila <Hueco label="Cómo se alquila" valor={p.modalidad} onChange={cambiarModalidad} opciones={[{ id: 'noche' as const, label: 'Por noche', dice: 'por noche', detalle: 'Entrada y salida, con temporadas.' }, { id: 'mes' as const, label: 'Por mes', dice: 'por mes', detalle: 'Una fecha y cuántos meses, con depósito.' }]} /></>}{real && !esMensual(p) && <> y la noche vale <HuecoNumero label="Precio por noche" plata valor={p.tarifa.precioNoche} dice={p.tarifa.precioNoche > 0 ? undefined : 'sin precio'} onChange={n => editar({ tarifa: { ...p.tarifa, precioNoche: n } })} ayuda="El de base. Las temporadas van aparte." /></>}</Frase>
              <Frase>Entran <HuecoNumero label="Cuántas personas entran" min={1} valor={p.huespedes} onChange={n => editar({ huespedes: n })} dice={cuenta(p.huespedes, 'persona', 'personas')} /> como máximo. Tiene <HuecoNumero label="Ambientes" valor={p.ambientes} onChange={n => editar({ ambientes: n })} dice={cuenta(p.ambientes, 'ambiente', 'ambientes')} />, <HuecoNumero label="Camas" valor={p.camas} onChange={n => editar({ camas: n })} dice={cuenta(p.camas, 'cama', 'camas')} /> y <HuecoNumero label="Baños" valor={p.banos} onChange={n => editar({ banos: n })} dice={cuenta(p.banos, 'baño', 'baños')} /></Frase>
              <Area label="Descripción" value={p.descripcion} onChange={x => editar({ descripcion: x })} maxLength={400} ayuda="Dos o tres renglones que inviten." />
            </div>
          </Seccion>
          <Seccion titulo="Comodidades">
            <details><summary style={{ minHeight: 48, display: 'flex', alignItems: 'center', fontSize: 16, lineHeight: 1.4, cursor: 'pointer', color: 'var(--color-text)' }}>{p.comodidades.length ? p.comodidades.join(', ') : 'Todavía no marcaste ninguna'}. Tocá para cambiarlas.</summary>
            <div className="alc-dias" role="group" aria-label="Comodidades">
              {[...new Set([...COMODIDADES, ...p.comodidades])].map(c => {
                const on = p.comodidades.includes(c)
                return <button key={c} type="button" className="rv-chip rv-chip--borde" aria-pressed={on} onClick={() => editar({ comodidades: on ? p.comodidades.filter(x => x !== c) : [...p.comodidades, c] })}>{c}</button>
              })}
            </div>
            </details>
          </Seccion>
          <Seccion titulo="Fotos" bajada="La primera es la de la tarjeta en tu sitio.">
            {p.fotos.length > 0 && (
              <div className="alc-fotos">
                {p.fotos.map((f, i) => real
                  ? (
                    <div key={`${i}-${f}`} className="alc-foto">
                      <img src={f} alt={`Foto ${i + 1} de ${p.nombre}`} loading="lazy" />
                      <div className="alc-foto-acciones">
                        {i > 0 && <button type="button" className="rv-btn rv-btn--sm" onClick={() => editar({ fotos: [f, ...p.fotos.filter((_, k) => k !== i)] })} aria-label={`Poner primera la foto ${i + 1}`}>Primera</button>}
                        <button type="button" className="rv-btn rv-btn--sm" onClick={() => editar({ fotos: p.fotos.filter((_, k) => k !== i) })} aria-label={`Quitar la foto ${i + 1}`}>Quitar</button>
                      </div>
                    </div>
                  )
                  : <img key={`${i}-${f}`} src={f} alt={`Foto ${i + 1} de ${p.nombre}`} loading="lazy" />)}
              </div>
            )}
            {real
              ? <div style={{ marginTop: p.fotos.length ? 12 : 0 }}><SubirFoto texto="Agregar foto" onSubida={url => setLista(l => sumarFoto(l, p.id, url))} /></div>
              : <p className="ala-pie-nota">En la demo son fotos de ejemplo: no se cargan nuevas.</p>}
            {real && p.fotos.length === 0 && <p className="ala-pie-nota">Todavía no tiene fotos: en tu sitio se ve sin imagen.</p>}
          </Seccion>
          <Seccion titulo="Ubicación" bajada={real ? 'La dirección que se muestra en tu sitio y el punto que abre el huésped para llegar.' : 'Así se ve en tu sitio. En la demo el punto del mapa no se mueve al cambiar la dirección.'}>
            {real ? <Ubicacion key={p.id} p={p} onCambio={editar} /> : <><div className="rv-dos">
              <Campo label="Dirección" value={p.direccion} onChange={x => editar({ direccion: x })} />
              <Campo label="Ciudad" value={p.ciudad} onChange={x => editar({ ciudad: x })} />
            </div>
            <div style={{ marginTop: 10 }}><Mapa latLng={p.latLng} titulo={p.nombre} /></div></>}
          </Seccion>
          <button type="button" className="rv-btn res-grande" onClick={() => onIr('temporadas')}>Precios y temporadas de {p.nombre} <ArrowRight size={18} aria-hidden /></button>
          <button type="button" className="rv-btn res-grande" onClick={() => onIr('reglas')}>Horarios y noches mínimas <ArrowRight size={18} aria-hidden /></button>
          <button type="button" className="rv-btn res-grande" onClick={agregar}><Plus size={19} aria-hidden /> Agregar {palabras.unidad}</button>
          {lista.length > 1 && <BotonConfirmar className="rv-btn fra-sacar" pregunta={`¿Sacar ${p.nombre}? Deja de verse en tu sitio.`} si="Sí, sacar" onConfirmar={() => { const resto = lista.filter(x => x.id !== p.id); setLista(resto); setAbierta(resto[0].id) }}><Trash2 size={17} aria-hidden /> Sacar {p.nombre || 'esta'}</BotonConfirmar>}
        </div>
      )}
      <BarraGuardar cambiado={cambiado} motivo={problemaDePrecios(lista)} onDescartar={() => { setLista(negocio.propiedades); setAbierta(negocio.propiedades[0]?.id ?? '') }} onGuardar={() => onGuardar({ propiedades: lista.map(x => ({ ...x, nombre: x.nombre.trim() || capital(palabras.unidad) })) })} />
    </PaginaForm>
  )
}
