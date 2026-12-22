import { defineConfig } from 'vitest/config'

// Pruebas de la lógica de la app que no necesita un teléfono: las reglas de
// navegación, la lectura de mensajes, los nombres de archivo y el guion que se
// inyecta en la página (ese contra un DOM simulado, con jsdom, que pide cada
// archivo de prueba por su cuenta). Correr con `pnpm test`.
//
// Lo que toca módulos nativos (Armazon.tsx, puente/acciones.ts) no se prueba
// acá: se ve en un teléfono.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
