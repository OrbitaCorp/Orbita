import DocumentoLegal from '@/modules/ventas/cliente/legales/DocumentoLegal'

// Términos y Condiciones de Compra del Comercio (footer de la tienda).
export default function TerminosPage({ __industry }: { __industry?: string | null }) {
  return <DocumentoLegal tipo="terminos" industry={__industry} />
}

export { getServerSideProps } from '@/lib/storefront/forceSSR'
