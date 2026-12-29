# Punto de venta (POS)

La caja de un comercio: vender en el mostrador, abrir y cerrar la caja, fiar, imprimir el ticket. La base es la misma para
los **13 subrubros**; lo que cambia de uno a otro son las funciones. La web es `apps/web/src/modules/pos/`.

## Subrubros y funciones

`dominio/subrubros.ts` dice qué funciones trae cada subrubro. La misma lista, con los nombres que se ven en pantalla, está
en `apps/web/src/modules/pos/datos/subrubros.ts`; un test compara las dos. Al crear el negocio, `pos_config.modulos` se
llena con la suma de las de sus subrubros, **también las que todavía no están hechas**: así, cuando una se termina, aparece
sola en los negocios que la necesitan. El dueño las prende y las apaga en Configuración.

`CONSTRUIDAS` (en la web) son las que ya andan: hoy, las 22. Una nueva que falte hacer se muestra como «En camino», sin
interruptor.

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

## Por kilo y por metro

`products.unidad_medida` dice cómo se vende: `KG`, `M` o nada (por unidad). Las cantidades de la base son **enteras y las
comparte Tienda**, así que no se tocaron:

- **El stock** de lo que tiene unidad se guarda en **milésimas** (gramos o milímetros), en las columnas de siempre. La API lo
  devuelve y lo recibe en kilos o metros (`aMostrar` / `aGuardar`, `dominio/medida.ts`). Al pasar un producto de unidad a kilo,
  o al revés, su stock se convierte.
- **El renglón** es `quantity: 1` con el importe como `unitPrice`, y al lado cuánto se llevó (`medida_*` de `order_items`).
  Quien hace cantidad × precio sigue sacando bien la cuenta. Quien cuente unidades vendidas ve una por pesada.
- Pidiendo por importe («$5.000 de asado») se cobra justo eso y el peso se redondea al gramo: la API acepta esa diferencia y
  nada más (`coincide`).
- No entra en las promociones ni en los precios por cantidad.

**Ojo al juntar Tienda y POS en un negocio:** las pantallas de stock de Tienda no miran `unidad_medida` y mostrarían gramos.

### Etiquetas de balanza

La balanza está sola en el mostrador: lo que la une con la caja es la etiqueta. Es un EAN-13 que empieza con 2, y cuántas cifras
ocupa cada parte depende de la balanza. `aprender` (`datos/balanza.ts` de la web) lo deduce de una etiqueta y lo que dice
impreso; queda en `pos_config.balanza` y viaja en `arranque`. El número del producto en la balanza es su código (`12` y `0012`
son el mismo). Leerla da un renglón por kilo común: la API no se entera de que vino de una etiqueta. Falta probarlo con una
balanza de verdad, y no cubre las que meten una cifra de control en el medio.

## Lo de cada rubro

Lo propio del mostrador de un producto está en `pos_variantes` (una fila por variante, solo si tiene algo). Todo lo que pasa al
vender lo resuelve la caja, sin internet:

- **Docena y bulto:** son precios por cantidad (`escalasDe`), y entran en la misma cuenta que las promociones. Viajan en `promos`
  con el id de la variante.
- **Mayorista:** cambia el precio de toda la venta. La API acepta el de lista o el mayorista sin aviso `precio`.
- **Envase:** un renglón de importe libre («Envase de …») al lado del producto.
- **Número de serie:** `order_items.notes`, siempre en un renglón de una unidad. Se busca desde Ventas.
- **Talles y colores:** las opciones y variantes de siempre (`Talle`, `Color`). Comparten los precios; el stock y el código, no.
- **Cambios:** lo que vuelve viaja en `devueltos` y entra al stock; paga hasta el total (`cambio`). Si vale más, la caja manda la
  diferencia como un retiro aparte.

**Encargos y presupuestos** (`pos_documentos`) no mueven stock. La seña entra a la caja del día en que se toma y, al cobrar,
cuenta como paga (`pos_ventas.sena`), así que no se suma dos veces. Se cobra a lo que se prometió, aunque el precio haya
cambiado. Anular la venta deja el encargo pendiente otra vez. Cancelarlo no devuelve la seña: si se devuelve, es un retiro.

**Varias cajas:** cada dispositivo guarda cuál es (`puesto`; `''` es la principal) y lo manda en cada operación. Hay una abierta
por puesto. No se cambia de caja con ventas sin mandar.

**Mercadería** (`pos-mercaderia.service.ts`, solo del panel):

- **Compras y desposte** son `pos_entradas`: suman stock y cambian el costo. Lo que se debe es `total - pagado`. El desposte
  reparte el costo según lo que vale cada corte (`dominio/desposte.ts`), así todos dejan el mismo margen.
- **Vencimientos** (`pos_lotes`): al vender nadie dice de qué fecha era, así que lo que queda de cada una se calcula suponiendo
  que sale primero lo que vence primero. Antes de que entre mercadería se guarda lo que quedaba (`gastarLotes`): si no, al subir
  el stock volverían los ya vendidos.
- **Merma** es un movimiento de stock con el motivo `Merma: …`. La cuentan los reportes, al costo.
- **Bolsa y suelto:** abrir una baja la cerrada y suma sus kilos al otro producto.

**Códigos propios** (`POST /pos/codigos`): EAN-13 que empiezan con 04, de uso interno, para etiquetar lo que no trae código. No se
confunden con los de la balanza, que empiezan con 2.

**Reportes:** se calculan de las ventas, no hay totales guardados. La ganancia usa el costo **de hoy**, y solo de lo que lo tiene
cargado; del resto se dice cuánto quedó afuera (`sinCosto`).

**Factura:** la misma de Tienda (`src/arca/arca-pos.controller.ts`), por el id de la venta. Una venta facturada no se anula sin
su nota de crédito.

## Pruebas contra Postgres

`test/pos.e2e-spec.ts` (la base común), `test/pos-funciones.e2e-spec.ts` (lo que pasa al vender) y `test/pos-mercaderia.e2e-spec.ts`.
Los dos últimos crean su negocio y lo borran, así que pueden correr a la vez.

## Dónde queda cada cosa

La venta es un `Order` (canal POS, completado) con sus renglones y pagos; `pos_ventas` agrega la caja, lo recibido y lo
fiado. Lo fiado **no** es un pago: es un cargo en la cuenta del cliente. Los productos son los `Product` de siempre, en
borrador para que no salgan en ninguna vidriera. Un producto sin fila de stock es uno al que no se le lleva la cuenta.

Anular (`pos.manage`) devuelve el stock, saca el efectivo de la caja que esté abierta en ese momento y descuenta lo fiado.
