// MUESTRA INTERNA — la portada y la página de un destino como se ven en el celular, una al lado de la otra.
import type { GetServerSideProps } from 'next'
import { SoloEquipo } from '@/modules/alquileres/demo/SoloEquipo'
import { PLANTILLAS_TURISMO, obtenerPlantillaTurismo } from '@/modules/turismo/tipos'

interface Props { plantilla: string; vehiculos: string }

export const getServerSideProps: GetServerSideProps<Props> = async ({ query }) => ({
  props: {
    plantilla: obtenerPlantillaTurismo(String(query.plantilla ?? 'turismo-iguazu')).id,
    vehiculos: ['0', '1', '2'].includes(String(query.vehiculos)) ? String(query.vehiculos) : '3',
  },
})

const PANTALLAS = [
  { titulo: 'Portada', ruta: '' },
  { titulo: 'Vehículos', ruta: '', ancla: '#flota' },
  { titulo: 'Un destino', ruta: '/cataratas' },
]

export default function CelularDemo({ plantilla, vehiculos }: Props) {
  return (
    <SoloEquipo>
      <div style={{ minHeight: '100vh', background: '#E9EBEE', color: '#111827', padding: '20px 24px 40px', fontFamily: 'system-ui, sans-serif' }}>
        <form style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'end', justifyContent: 'center', marginBottom: 20 }}>
          <label style={{ fontSize: 14 }}>Diseño<br />
            <select name="plantilla" defaultValue={plantilla} onChange={(e) => e.currentTarget.form?.submit()} style={{ height: 40, minWidth: 220, padding: '0 10px', border: '1px solid #9CA3AF', borderRadius: 8, background: '#FFFFFF' }}>
              {PLANTILLAS_TURISMO.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </label>
          <label style={{ fontSize: 14 }}>Vehículos cargados<br />
            <select name="vehiculos" defaultValue={vehiculos} onChange={(e) => e.currentTarget.form?.submit()} style={{ height: 40, minWidth: 140, padding: '0 10px', border: '1px solid #9CA3AF', borderRadius: 8, background: '#FFFFFF' }}>
              {['0', '1', '2', '3'].map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
          <a href={`/traslados-demo?plantilla=${plantilla}&vehiculos=${vehiculos}`} style={{ height: 40, display: 'inline-flex', alignItems: 'center', textDecoration: 'underline', fontSize: 14 }}>Ver en computadora</a>
        </form>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, justifyContent: 'center' }}>
          {PANTALLAS.filter((p) => !p.ancla || vehiculos !== '0').map((p) => (
            <figure key={p.titulo} style={{ margin: 0 }}>
              <figcaption style={{ marginBottom: 8, fontSize: 15, fontWeight: 600 }}>{p.titulo}</figcaption>
              <iframe title={p.titulo} src={`/traslados-demo${p.ruta}?plantilla=${plantilla}&vehiculos=${vehiculos}${p.ancla ?? ''}`} style={{ width: 390, height: 780, border: '1px solid #C4C8CE', borderRadius: 24, background: '#FFFFFF', display: 'block' }} />
            </figure>
          ))}
        </div>
      </div>
    </SoloEquipo>
  )
}
