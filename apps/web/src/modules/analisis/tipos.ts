// Copia de AnalisisDeLaPagina (apps/api/src/weekly-reports/analisis-de-la-pagina.ts). Si cambia allá, cambia acá.

export interface AnalisisData {
  negocio: { nombre: string; logoUrl: string | null; foto: string | null; url: string }
  bien: string[]
  mejoras: {
    titulo: string
    detalle: string
    link: string
    muestras: { nombre: string; foto: string | null }[]
  }[]
  conOrbi: boolean
}
