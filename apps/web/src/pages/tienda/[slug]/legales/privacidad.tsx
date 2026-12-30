import DocumentoLegal from '@/modules/ventas/cliente/legales/DocumentoLegal'

// Política de Privacidad del Comercio (footer de la tienda).
export default function PrivacidadPage({ __industry }: { __industry?: string | null }) {
  return <DocumentoLegal tipo="privacidad" industry={__industry} />
}

export { getServerSideProps } from '@/lib/storefront/forceSSR'
