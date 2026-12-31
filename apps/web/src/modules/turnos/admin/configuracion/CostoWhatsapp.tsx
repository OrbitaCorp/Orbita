// Cuánto cobra Meta por los recordatorios de WhatsApp, con una tabla por mes. Se ve en la tarjeta de WhatsApp Business
// esté conectado o no: antes de conectar, para decidir; después, para saber qué esperar. Los números: preciosMeta.ts.
//
// La tabla es una tabla de verdad también en el celular (sin .rv-tabla, que abajo de cierto ancho pasa a bloques): son
// dos columnas cortas y entran en 320 px.
import { Mas } from './ui'
import { PRECIOS_META, VIGENTE_DESDE, costoDe, dolares, fechaCorta, filasDeCosto, precioPorMensaje } from './preciosMeta'

const CSS = `
  .tuc-costo { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--color-border); font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  .tuc-costo p { margin: 0; }
  .tuc-costo b { font-weight: 600; color: var(--color-text); }
  .tuc-costo-tabla { width: 100%; max-width: 420px; margin: 12px 0 14px; border-collapse: collapse; }
  .tuc-costo-tabla th { padding: 8px 0; text-align: left; font-size: 12.5px; font-weight: 500; color: var(--color-muted); border-bottom: 1px solid var(--color-border); }
  .tuc-costo-tabla tbody th { font-size: 14px; font-weight: 600; color: var(--color-text); }
  .tuc-costo-tabla tbody small { margin-left: 8px; font-size: 12.5px; font-weight: 400; color: var(--color-muted); white-space: nowrap; }
  .tuc-costo-tabla td, .tuc-costo-tabla th:last-child { text-align: right; }
  .tuc-costo-tabla td { padding: 8px 0; font-size: 14px; font-weight: 600; color: var(--color-text); white-space: nowrap; border-bottom: 1px solid var(--color-border); }
  .tuc-costo-tabla tr:last-child > * { border-bottom: none; }
  .tuc-costo .tuc-wab-lista { margin-bottom: 12px; }
`

export default function CostoWhatsapp() {
  return (
    <section className="tuc-costo" aria-label="Cuánto cuesta por mes">
      <style>{CSS}</style>
      <p>Meta cobra <b className="rv-num">{precioPorMensaje(PRECIOS_META.recordatorio)}</b> por cada recordatorio que sale.</p>
      <Mas titulo="Cuánto sería por mes">
      <table className="tuc-costo-tabla">
        <thead><tr><th scope="col">Recordatorios por mes</th><th scope="col">Te cuesta</th></tr></thead>
        <tbody>
          {filasDeCosto().map(f => (
            <tr key={f.mensajes}><th scope="row"><span className="rv-num">{f.mensajes}</span><small>{f.porDia}</small></th><td className="rv-num">{f.costo}</td></tr>
          ))}
        </tbody>
      </table>
      <ul className="tuc-wab-lista">
        <li><b>Contestar es gratis</b> hasta {PRECIOS_META.respuestasGratis.toLocaleString('es-AR', { useGrouping: 'always' } as Intl.NumberFormatOptions)} mensajes por mes, si la persona te escribió primero. Los recordatorios no entran ahí.</li>
        <li><b>Los mensajes de después del turno</b> cuestan lo mismo que un recordatorio. “Te toca volver” cuenta como promoción y sale más: {precioPorMensaje(PRECIOS_META.promocion)} cada uno ({dolares(costoDe(100, PRECIOS_META.promocion))} cada 100).</li>
        <li><b>Lo cobra Meta</b>, directo a la tarjeta que cargás en tu cuenta de Meta. Órbita no te cobra los mensajes.</li>
      </ul>
      <p className="rv-ayuda">Precios de Meta para Argentina, en dólares, desde el {fechaCorta(VIGENTE_DESDE)}. Meta los puede cambiar.</p>
      </Mas>
    </section>
  )
}
