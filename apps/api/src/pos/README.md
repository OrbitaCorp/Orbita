# Punto de venta (POS)

La caja de un comercio: vender en el mostrador, abrir y cerrar la caja, fiar, imprimir el ticket. La base es la misma para
los **13 subrubros**; lo que cambia de uno a otro son las funciones. La web es `apps/web/src/modules/pos/`.

## Subrubros y funciones

`dominio/subrubros.ts` dice qué funciones trae cada subrubro. La misma lista, con los nombres que se ven en pantalla, está
en `apps/web/src/modules/pos/datos/subrubros.ts`; un test compara las dos. Al crear el negocio, `pos_config.modulos` se
llena con la suma de las de sus subrubros, **también las que todavía no están hechas**: así, cuando una se termina, aparece
sola en los negocios que la necesitan. El dueño las prende y las apaga en Configuración.

`CONSTRUIDAS` (en la web) son las que ya andan. Las demás se muestran como «En camino», sin interruptor.

### Cómo sumar una función

1. **Base:** su migración y sus reglas en `dominio/`, con pruebas y sin Nest ni Prisma.
2. **Si pasa en la caja** (cambia una venta o tiene que andar sin internet): una operación nueva, o un dato nuevo de `venta`,
   en `dominio/operaciones.ts`, y su tipo en `datos/tipos.ts` de la web. **Nunca se rechaza una venta por tener la función
   apagada**: puede venir de una caja que estaba sin internet cuando se apagó. Si es solo del panel, un endpoint en `/pos`.
3. **Lo que la caja necesita saber** viaja en `arranque`. Los navegadores guardan la base anterior: un campo nuevo puede faltar.
4. **Pantalla:** todo lo suyo se dibuja con `tiene('clave')` de `usePos()`. Si tiene sección propia, se suma en
   `seccionesDe` (`admin/Panel.tsx`).
5. Sumarla a `CONSTRUIDAS`, escribir su tema en `modules/pos/manual.ts` y regenerar con `pnpm manual:generar`.

### El alta

La tarjeta «Punto de venta» del alta y el paso para elegir el subrubro están en `apps/web/src/modules/onboarding/alta/`. Viene
**cerrada de fábrica**: se abre desde el Superadmin. Solo ofrece la prueba gratis, porque el POS todavía no tiene precio propio
(`startCheckoutPending` rechaza el pago). Lo definitivo lo crea `OnboardingService.sembrarPos`.

## Qué negocio es de POS

El que tiene fila en `pos_config`. Sin ella, todo `/pos` contesta 404. Con ella deja de contarse como tienda
(`platform/modulos-negocio.ts`). Juntar Tienda y POS en un mismo negocio está sin decidir.

## Vende sin internet

La caja guarda cada cosa que hace en el navegador y la manda a `POST /pos/sincronizar` apenas puede, **haya internet o
no**: es un solo camino. De ahí salen las reglas:

- **Los ids los pone la caja.** Reenviar algo que ya había llegado contesta que está bien, sin repetirlo.
- **Una venta no se rechaza** por falta de stock, por no haber caja abierta, por un precio viejo o por un producto que se
  borró: la mercadería ya salió. Queda con un aviso (`pos_ventas.avisos`).
- **Lo que tendría que haber en la caja se calcula siempre**, no se guarda al cerrar: puede llegar una venta después.
- **Lo que debe un cliente es la suma de sus movimientos**, no un saldo guardado.
- Una operación mal armada vuelve `rechazada` con su motivo y las demás siguen; si falla algo nuestro vuelve
  `reintentar` y el lote se corta ahí, porque lo que sigue puede depender de esa.

## Promociones

2x1, 3x2 y segunda unidad con descuento (`pos_promos`): de cada `lleva` unidades se pagan enteras `paga` y las demás llevan
`descuento`%. **Las calcula la caja**, que vende sin internet; la API repite la cuenta (`dominio/promos.ts`, copia de
`datos/promos.ts` de la web) solo para avisar si una venta descontó más de lo que dan las cargadas (aviso `promo`). Las dos
copias corren los mismos casos: `dominio/promos.casos.json`.

- Una unidad entra en una sola promoción; si le tocan varias, primero la que más descuenta. En cada grupo el descuento va en
  la unidad más barata.
- Cada renglón manda lo que le descontaron (`promo`) y la venta, el resumen por promoción (`promos`): tienen que sumar lo
  mismo. Van aparte del `descuento` hecho a mano, que es el único que deja el aviso `descuento`.
- Se guardan en `OrderItem.discountAmount` y en `pos_ventas.promos` (con el nombre, por si después se borra), y su suma está
  adentro de `Order.discountTotal`.
- No usa `Discount`, el de la tienda online: no tiene la segunda unidad y se calcula en el servidor.

## Dónde queda cada cosa

La venta es un `Order` (canal POS, completado) con sus renglones y pagos; `pos_ventas` agrega la caja, lo recibido y lo
fiado. Lo fiado **no** es un pago: es un cargo en la cuenta del cliente. Los productos son los `Product` de siempre, en
borrador para que no salgan en ninguna vidriera. Un producto sin fila de stock es uno al que no se le lleva la cuenta.

Anular (`pos.manage`) devuelve el stock, saca el efectivo de la caja que esté abierta en ese momento y descuenta lo fiado.
