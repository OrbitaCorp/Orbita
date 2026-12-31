// El crédito de Órbita al pie del sitio de Traslados: el mismo de las tiendas, con sus palabras y en el idioma de la página.
import { CreditoOrbita } from '@/components/storefront/CreditoOrbita'
import { useTraductor } from './IdiomaDelSitio'

export function CreditoTraslados({ color, colorSuave, sinEnlaces }: { color: string; colorSuave: string; sinEnlaces?: boolean }) {
  const { t } = useTraductor()
  return (
    <CreditoOrbita
      color={color} colorSuave={colorSuave} sinEnlaces={sinEnlaces} rutaCrear="/onboarding/rubro?modulo=traslados"
      textos={{ creada: t('Página creada con'), pregunta: t('¿Querés tu página?'), crear: t('Creala acá') }}
    />
  )
}
