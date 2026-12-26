import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

// Pruebas unitarias del panel: lógica pura (reducers, adaptadores API↔panel,
// helpers de fechas). Sin DOM: lo que se prueba acá no renderiza nada, así
// que no hace falta jsdom ni testing-library. Correr con `pnpm test`.
export default defineConfig({
  test: {
    // También .tsx: las que dibujan un componente a texto (renderToStaticMarkup). Sin esto no corrían y nadie se enteraba.
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
    // Sin tope, vitest abre un proceso por núcleo: en una notebook de 32 núcleos eran 35 procesos y 2,7 GB para
    // terminar casi en el mismo tiempo que con 4 (1 GB). En CI (4 núcleos) no cambia nada.
    maxWorkers: 4,
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
})
