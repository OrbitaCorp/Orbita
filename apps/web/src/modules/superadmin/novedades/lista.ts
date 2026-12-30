// ─── Lo que cuenta el cartel de novedades ───────────────────────────────────
//
// Pedido de Ale (28/12/2026): cada vez que la app se actualiza, al abrirla sale
// un cartel con lo que cambió. Cada teléfono ve cada entrada una sola vez (lo
// anota cuales.ts); el dibujo está en Novedades.tsx.
//
// Para sumar una: arriba de todo, con dos o tres cambios que el equipo note al
// usar la app, dichos en una línea y sin nada técnico. Hay de dos clases:
//
//   · Una versión nueva de la app (la que se compila y pasa por las tiendas):
//     lleva `version`, y sale recién cuando el teléfono la tiene instalada. No
//     puede faltar: novedades.test.ts la busca para la versión de
//     apps/mobile/app.json.
//   · Algo que se publicó en la web, que llega a la app sin actualizarla: sin
//     `version`. Solo si vale la pena interrumpir a alguien para contárselo.

import { IconoArranque, IconoNotificaciones, IconoReloj, IconoResumen, IconoRostro, type IconoOrbita } from '../iconos'

export interface Cambio {
  icono: IconoOrbita
  titulo: string
  texto: string
  /** El cambio es de un solo tipo de teléfono. */
  solo?: 'ios' | 'android'
}

export interface Novedad {
  /** Con esto el teléfono sabe cuáles ya mostró: no se cambia ni se repite. */
  id: string
  /** La versión de la app que lo trae. */
  version?: string
  cambios: Cambio[]
}

export const NOVEDADES: Novedad[] = [
  {
    id: 'app-1.0.3',
    version: '1.0.3',
    cambios: [
      { icono: IconoArranque, titulo: 'Un arranque nuevo', texto: 'Al abrir la app, el satélite dibuja la órbita y te acerca al panel. Si tenés apuro, tocá la pantalla y lo salteás.' },
    ],
  },
  {
    id: 'app-1.0.2',
    version: '1.0.2',
    cambios: [
      { icono: IconoRostro, titulo: 'Face ID apenas la abrís', texto: 'Sale solo, sin tocar ningún botón. Si no te reconoce, entrás con tu email y tu contraseña.', solo: 'ios' },
      { icono: IconoReloj, titulo: 'Abre más rápido', texto: 'Con la sesión iniciada, va directo al panel.' },
    ],
  },
  {
    id: 'web-2026-12-28',
    cambios: [
      { icono: IconoNotificaciones, titulo: 'Notificaciones en el teléfono', texto: 'Avisan cuando alguien espera una respuesta o se crea un negocio. En «Más» elegís cuáles recibir.', solo: 'ios' },
      { icono: IconoResumen, titulo: 'Un diseño nuevo', texto: 'Las secciones que más se usan quedan abajo, a mano, y el resto está en «Más».' },
    ],
  },
]
