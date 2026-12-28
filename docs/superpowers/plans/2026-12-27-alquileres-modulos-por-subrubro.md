# Módulos por subrubro de Alquileres

Qué y por qué: `docs/alquileres/modulos-por-subrubro.md` (y los informes de `docs/alquileres/subrubros/`).

## Base (hecha)
Todo en `apps/web/src/modules/alquileres/`:
- `datos/modulos.ts`: catálogo, qué trae cada subrubro de fábrica, qué puede prender, cómo lo llama y qué se esconde.
- `datos/registros.ts`: los tipos de lo que guarda cada módulo (`DatosDe`), sus estados y las cuentas puras.
- `datos/ejemplos.ts`: la demo de los 20 subrubros con registros. `/alquileres-demo/panel?rubro=<key>` abre uno.
- `admin/modulos/`: `comunes.tsx` (`PropsModulo`, `ElegirReserva`, `Cobrar`, helpers), `index.ts`, `Modulos.tsx`, `accesos.ts` y una pantalla por módulo.

## Reglas de las pantallas
- Una sola fuente para la plata de la reserva: se cobra con `onCambiarReserva(id, cambioPorPago(r, monto, metodo))` (de
  `../CambiosReserva`). Consumos, entradas, packs, gastos y contratos no son pagos de la reserva: van en su registro.
- Si un paso escribe dos cosas, primero la plata y después la marca, esperando a que termine cada una. Si la segunda falla, se
  dice qué quedó hecho; nunca se deja que reintentar cobre dos veces.
- Todo lo que escribe devuelve el motivo o `null`: las ventanas se cierran recién con `null` y muestran el motivo adentro.
- Sin promesas falsas: «No se manda solo» si es un mensaje de WhatsApp (`linkWhatsApp` de `datos/textos.ts` lo abre escrito).
- Kit `@/design-system/reservas/piezas` y clases `rv-*`/`ala-*`; nada de colores a mano; sirve en 375 px sin desborde; botones
  con texto o `aria-label`; borrar pide confirmación (`BotonConfirmar`). Frases cortas, español rioplatense, sin jerga.
- HOY y AHORA salen de `../../datos` y se leen al dibujar. Plata con `pesos`. Números de texto con `CampoNumero` de `../configuracion/comun`.
- Los nombres cambian con el subrubro: título = `modulo.label`; palabras = `palabrasDe(negocio)`.
- Las cuentas van en funciones puras exportadas, con pruebas en `admin/modulos/__tests__/<modulo>.test.ts(x)`.

## API (contrato)
Tabla `alquileres_registros` y rutas en `apps/api/src/alquileres/`:
- `GET /alquileres/registros` → `{ data: Registro[] }`. Todo lo abierto o sin fecha, y lo fechado de los últimos 190 días. Permiso `reservas.view`.
- `POST /alquileres/registros` `{ tipo, estado?, recursoId?, reservaId?, fecha?, datos }` → `Registro`. `reservas.manage`.
- `PATCH /alquileres/registros/:id` `{ version, estado?, fecha?, datos? }` → `Registro`; 409 si la versión no es la guardada.
- `DELETE /alquileres/registros/:id` → `{ ok: true }`.
- `POST /alquileres/series` `{ recursoId, clienteNombre, telefono, dia, inicio, fin, desde, hasta?, precio? }` → el registro `serie`.
- `POST /alquileres/series/:id/terminar` → el registro.
- `GET /storefront/:slug/alquileres/guia/:token` → la guía de la unidad de esa reserva, o `{ guia: null }`.
`Registro` = `{ id, tipo, estado, recursoId, reservaId, fecha, datos, version, creado }`, con `null` en lo que no tiene.

Ajustes al construir: el GET devuelve también `desde` y no tiene tope de cantidad; una serie solo cambia de nombre y teléfono
(para lo demás se termina y se arma otra); los montos van en pesos enteros; dos contratos vigentes que se pisan dan 400.

## Para publicar
1. Migración `20261227120000_alquileres_registros` (una tabla nueva, no toca ninguna otra). **Todavía no se aplicó en ninguna base.**
   Va antes que la API: sin la tabla, el panel de Alquileres no carga.
2. Web y API juntas. Si la web sale antes, los módulos no se muestran hasta que esté la API.

## Queda para después
Hacer reales los modos por bloque y por mes; precio por persona y vehículo; camas; pasar el día; medianoche; índices; ARCA.
