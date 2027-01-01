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

**Cupones** (`pos_cupones`, `pos-cupones.service.ts`): un código que descuenta un porcentaje o un importe, uno por venta. También los
calcula la caja (`dominio/cupones.ts`, copia de `datos/cupones.ts` de la web), al final: después de las promociones y del descuento a
mano. **Una venta con un cupón que ya no valía se guarda igual**, con el aviso `cupon`: dos cajas sin internet pueden usar el último a
la vez. Tampoco usa `Coupon`, el de la tienda.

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

### Leer códigos con la cámara

En el celular o la tablet, el buscador de Vender, el código del producto y la carga rápida tienen un botón que abre la cámara
(`admin/Camara.tsx` y `datos/camara.ts` en la web). Se decodifica en el dispositivo con `zxing-wasm`: la imagen no se manda a
ningún lado, y se comporta igual en iPhone, que no tiene lector propio en el navegador. El decodificador (un mega) baja la
primera vez que se abre y queda guardado por `pos-sw.js`, así que después anda sin internet. Lo leído sigue el mismo camino que
el lector. La cámara necesita `https` o `localhost`: por la dirección de red de la computadora no prende.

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

**Sucursales y depósitos** (`pos-sucursales.service.ts`): cada una es una `Branch`. Productos, precios y clientes son del negocio; el
stock, las cajas y las compras, de cada lugar.

- **Dónde está cada computadora** lo elige ella y viaja en el encabezado `x-pos-sucursal` (`miembro.decorator.ts`); sin él es la
  principal. En las operaciones va adentro de cada una: una venta hecha sin internet entra en la sucursal donde se hizo.
- **Los posnet se eligen por caja**, y la clave es `claveDeCaja` (web, `datos/motor.ts`): con sucursal lleva el principio de su id, para
  que dos «Caja 2» no compartan el aparato. La de la principal no cambió.
- **Un pase** (`pos_pases`) baja de un lado y sube en el otro en la misma transacción, con sus vencimientos. A diferencia de una venta,
  **sí se rechaza** si no hay tanto: la mercadería todavía no salió.
- Una sucursal **no se borra, se cierra**, y antes tiene que quedar sin stock y sin caja abierta. Un depósito no vende.
- Los gastos son de todo el negocio: el reporte de una sola sucursal no los resta.

**Devolver una parte** (`pos-devoluciones.service.ts`): de una venta (`pos_devoluciones`) o de una compra, al proveedor. Lo que se
propone sale de lo que se cobró de verdad, con descuentos y cupón repartidos. Primero se descuenta lo fiado y el resto sale de la caja
abierta. Lo que no vuelve al stock queda como merma. La plata de un QR o un posnet solo se devuelve sola al anular la venta entera.

**Importar productos** (`pos-importar.service.ts`): la planilla la lee el navegador (`datos/planilla.ts`) y manda de a 200. Se reconoce un
producto por su código y, si no trae, por el nombre; una celda vacía no cambia nada. Repetir la misma planilla no duplica. No crea
talles.

**Quién puede qué:** `pos.sell` vende; `pos.manage` puede todo; en el medio están `pos.discount`, `pos.refund`, `pos.products`,
`pos.purchases`, `pos.customers` y `pos.reports` (`dominio/permisos.ts`, `datos/tareas.ts` de la web). Son permisos de los roles de siempre:
la pantalla Equipo cambia solo los de la caja. Una venta con descuento que llega de quien no puede hacerlo se guarda igual.

**Mercadería** (`pos-mercaderia.service.ts`, solo del panel):

- **Compras y desposte** son `pos_entradas`: suman stock y cambian el costo. Lo que se debe es `total - pagado`. El desposte
  reparte el costo según lo que vale cada corte (`dominio/desposte.ts`), así todos dejan el mismo margen.
- **Vencimientos** (`pos_lotes`): al vender nadie dice de qué fecha era, así que lo que queda de cada una se calcula suponiendo
  que sale primero lo que vence primero. Antes de que entre mercadería se guarda lo que quedaba (`gastarLotes`): si no, al subir
  el stock volverían los ya vendidos.
- **Merma** es un movimiento de stock con el motivo `Merma: …`. La cuentan los reportes, al costo.
- **Bolsa y suelto:** abrir una baja la cerrada y suma sus kilos al otro producto.

**Proveedores y gastos** (`pos-proveedores.service.ts`, `pos-gastos.service.ts`, solo del panel):

- El **proveedor** es el `Supplier` del negocio. Lo que se le debe sale de sus compras, no se guarda. Un pago a cuenta va
  cubriendo las compras más viejas. No se borra a quien ya se le compró.
- Un **gasto** (`pos_gastos`) es lo que cuesta tener abierto: alquiler, luz, sueldos. La mercadería no es un gasto: es una
  compra, y su costo se descuenta cuando se vende. **No mueve la caja:** si
  salió del cajón, la pantalla manda además un retiro.
- En los reportes, lo que queda es la ganancia menos la merma y los gastos. Las compras se informan aparte.

**Códigos propios** (`POST /pos/codigos`): EAN-13 que empiezan con 04, de uso interno, para etiquetar lo que no trae código. No se
confunden con los de la balanza, que empiezan con 2.

**Reportes:** se calculan de las ventas, no hay totales guardados. La ganancia usa el costo **de hoy**, y solo de lo que lo tiene
cargado; del resto se dice cuánto quedó afuera (`sinCosto`).

**Factura:** la misma de Tienda (`src/arca/arca-pos.controller.ts`), por el id de la venta. Una venta facturada no se anula sin
su nota de crédito.

## Cobrar desde la caja: QR con el importe y posnet

Vive en `src/pos-cobros/` (ningún módulo importa al POS). `pos-cobros.service.ts` es el circuito, igual para todos; lo propio de cada
proveedor está en su **procesador** (`mercadopago.procesador.ts`, `payway.procesador.ts`, `nave.procesador.ts`; el contrato, en `cobro.ts`). Sumar otro
posnet es escribir su procesador. Es de lo poco que necesita internet; sin ella, o sin configurarlo, se anota a mano como siempre.
`arranque.qr` y `arranque.posnets` dicen con qué puede cobrar sola la caja que pregunta: puede tener un posnet de cada proveedor.

- **Cobrar:** la caja pone el id, la API lo pide y la caja pregunta cada dos segundos. **Si se pagó lo dice el proveedor**, nunca la
  caja. El QR dura 10 minutos; el posnet, 5. Pedirlo de nuevo con el mismo id sigue el mismo cobro: así se recupera un corte sin
  cobrar dos veces. Mientras un pedido está en vuelo (`pedidoEn`), otro no lo repite.
- **La tarjeta que se anota es la que se usó**, no la que se eligió en la caja.
- **Cancelar en el posnet no es inmediato:** la caja espera a que lo confirme (o a que se haya pagado justo antes).
- **La venta** manda en `cobros` los que se pagaron (ya sumados en `pagos`). No se rechaza nunca: si uno no está pago, ya se usó
  o es más que lo anotado con ese medio, queda el aviso `cobro`.
- **Pagado y sin venta** (se cerró la caja, o entró justo al cancelar): lo muestra el próximo cobro de ese puesto, por un día.
- **Devolver:** solo de una venta anulada o de un pago suelto. Al anular, la caja lo pide sola; si falla, queda en el detalle.

### Mercado Pago

Sobre la misma cuenta que conecta la tienda (OAuth). Con otra cuenta hay que volver a elegir las dos cosas.

- **Dejar listo el QR:** el negocio elige una sucursal de su Mercado Pago o escribe la dirección (la piden por los impuestos).
  Las cajas de allá se crean solas, una por puesto.
- **Dejar listo el posnet (Point):** el comerciante lo vincula con la app de Mercado Pago; acá cada caja elige el suyo
  (`PosConfig.mpPosnets`) y pasa a modo PDV: desde ahí el importe solo llega por la API. Al dejarlo vuelve a andar suelto.
- Algunas tarjetas se devuelven en el aparato: después, tocar Devolver solo lo anota.

**Sin probar contra Mercado Pago de verdad.** Los permisos que da la conexión nombran sucursales, cajas y órdenes
(`urn:mp:instore:*`), pero no los posnet: hay que ver si alcanzan. Una cuenta conectada hace mucho puede no tenerlos; con un 403 se le
pide que la conecte de nuevo. Fiado y señas todavía no lo usan.

### Payway (LaPos)

"Terminal integrada vía API", por internet: docs.payway.com.ar/docs/terminal-integrada-api (portal nuevo, leído el 31/12/2026). El negocio carga su CUIT, sus dos claves
(la secreta, cifrada en `pos_payway` con la llave de Mercado Pago) y el número de terminal de cada caja: Payway no da la lista.
`PAYWAY_AMBIENTE` (`homologacion` o `produccion`) lo prende; **sin eso no aparece en ninguna caja**.

- **Aprobado no es cobrado:** cuando el banco aprueba, Payway espera que la caja confirme. Lo hace la API al preguntar por el cobro,
  y solo es PAGADO con `CONFIRMED`. Si se corta en el medio lo termina el próximo cobro de esa caja, si Payway no lo deshizo antes.
- **No tiene clave de idempotencia:** antes de repetir un pedido se busca por `ecr_transaction_id`, que es el id del cobro.
- **No vence solo:** al pasar los 5 minutos la API lo saca de la terminal. El que ya está en pantalla se corta en el aparato.
- **La devolución se hace en la terminal** y puede pedir la tarjeta: queda `devolviendo` hasta que Payway diga `REVERSED`.

- **El cierre de lote sale solo** (`payway.lotes.ts`, tabla `pos_payway_lotes`): sin él, Payway **no acredita** los pagos. Lo pide la caja al
  cerrarse, con el posnet todavía prendido, y si no se pudo lo sigue la tarea de cada 5 minutos: espera a que cierren todas las cajas que
  usan esa terminal (o a que pasen 20 horas) y, si Payway lo rechaza, prueba cada hora, hasta 5 veces por día. En Caja se ve si está en
  camino y si falló; ahí también se dice que ya se cerró en el aparato.
- **QR en la terminal:** con QR elegido y Payway en la caja, el código lo muestra el aparato (`terminal_operation_method: QR_CODE`).
- **Cuotas:** Payway las pide siempre, así que con crédito o QR las elige la caja (1, 3, 6 o 12).

**Certificada el 31/12/2026:** los 8 casos del portal (docs.payway.com.ar) salieron bien contra homologación, con
`scripts/payway-certificar.ts`. Ahí el posnet lo simula Payway (`paystore_terminals_mock`): **falta probar con una terminal y una tarjeta de
verdad**. Lo que ese simulador no deja ver:

1. **La búsqueda de pagos** (`payment_date`): contesta «Invalid Json» hasta al ejemplo de la documentación. Se usa solo si se corta la respuesta
   al cobrar. Tampoco se sabe en qué hora está: se miran los días por UTC y por hora argentina (`diasDe`).
2. Cómo distinguir débito de crédito: no manda los datos de la tarjeta. Hoy sale del comprobante (`medioPayway`).
3. Qué contesta al cerrar un lote sin pagos (por ejemplo, si ya lo cerraron en el aparato).

Lo que sí mostró: a un pago sin devoluciones le contesta **400**, no 404, y los errores vienen de tres formas (`errors`, `error` o sueltos).
De aprobado pasa solo a `CONFIRMED`: la confirmación de la caja queda por si alguna terminal la espera.

**Para producción:** enviar la versión del programa en el portal, que habilita vincular comercios → las claves de producción, que son
**de cada comercio**, con contrato y terminal suya.

### Nave (Nave Point)

"Intenciones de pago", por internet: navenegocios.ar/home/developers → Cobros presenciales → Nave Point. La credencial es **una sola, la de Órbita**, para todos los negocios
(así lo contestó Nave el 30/12/2026: vale mientras todos usen la misma dirección de avisos). Va en `NAVE_CLIENT_ID`, `NAVE_CLIENT_SECRET` y
`NAVE_AUDIENCE`, con `NAVE_AMBIENTE` (`sandbox` o `produccion`); **si falta alguna, no aparece**. El negocio solo pega el ID del punto de
venta de cada caja, que saca de su cuenta de Nave → Integraciones: por la API no se puede listar. La plata va a su cuenta.

- **Si se corta la respuesta al pedirlo no se manda de nuevo:** no se puede buscar por nuestro id ni dice qué pasa si se repite. Queda
  `dudoso`: la caja pide mirar el aparato, y si lo pagan lo cierra el **aviso** de Nave (`POST /api/v1/pos/cobros/avisos/nave`, una sola
  dirección para todos los negocios). El aviso no se cree: con sus ids se le pregunta a Nave y tiene que ser de ese cobro. En lo demás
  la caja no depende de que llegue.
- **Una tarjeta rechazada no cierra el pedido:** en el aparato se puede probar con otra. La API lo saca y recién ahí lo da por perdido.
- Vence solo a los 5 minutos. El que se está pagando se corta en el aparato.
- **La devolución sale sola**, sin el aparato y siempre entera. Si anula o devuelve lo decide Nave.

**Contra Nave de verdad (sandbox) se probó el 31/12/2026 solo hasta pedir el cobro:** la credencial anda, y un punto de venta que no existe da
404 y uno mal escrito 400, todos con `{ code, detail }`. El punto de prueba que dieron contesta 406 `stores_error` «The pos not available», con
`smart_pos` y con `static_qr`: lo tienen que habilitar ellos. Un pedido tardó 9 segundos y el resto alrededor de uno (`ESPERA_MS` es 10). El
simulador de Nave es solo para pagos con QR, no para la terminal. **Pagar, cancelar y devolver siguen probados solo contra nuestro simulador.**
Falta saber:

1. Cómo autoriza cada comercio a Órbita del lado de Nave. Sin eso, cualquiera que pegue el ID de otro le manda cobros a su aparato.
2. Si repetir el `external_payment_id` crea otro pedido, y si se puede buscar por él.
3. Cada cuánto se puede consultar un pedido: la caja pregunta cada dos segundos.
4. Cómo viene un pago con QR en el aparato: `payment_method.type` solo está documentado para tarjetas (`medioNave`).
5. Los demás códigos de estado HTTP de los errores, que no están publicados.

### Clover

"REST Pay Display", por internet: docs.clover.com/dev → Semi-integrate with REST Pay, y *Regional payment flows: Argentina*. La aplicación es
una sola, la de Órbita, y cada negocio la autoriza en su cuenta con un botón (OAuth v2). `CLOVER_AMBIENTE` (`sandbox` o `produccion`),
`CLOVER_APP_ID`, `CLOVER_RAID` (viaja en cada cobro, en `X-POS-Id`), `CLOVER_APP_SECRET` y `CLOVER_VUELTA` lo prenden; **si falta alguna, no aparece**. En el aparato tiene que estar abierta la
app Cloud Pay Display.

- **Vincular:** Clover no devuelve ningún dato nuestro, así que el navegador pasa antes por `…/clover/vuelta/ir/:vinculo`, que deja en una
  cookie qué negocio es (`__session`: Firebase Hosting borra las demás). Al volver **no se vincula ahí, porque no hay sesión**: se manda al
  panel y termina con la sesión de quien empezó. Si no, con un enlace se podría enganchar la cuenta de otro.
- **Los permisos** duran poco y el de renovación **sirve una sola vez**: `CloverCuenta.acceso` renueva con la fila bloqueada, y si se perdió
  la respuesta lo recupera con el anterior. Si Clover ya no lo acepta queda `caida` y se pide conectarla de nuevo.
- **La respuesta al pedido llega recién cuando se pagó.** Queda abierta de fondo y, al terminar, se anota en `detalle`. Si se corta (o se
  reinicia el servidor), el pago se busca en la cuenta por `externalPaymentId`, que es el id del cobro. Repetirlo no lo cobra dos veces
  (`Idempotency-Key`).
- **Un aparato, una caja:** cancelar corta lo que esté haciendo, sea de quien sea.
- La devolución la hace el aparato: tiene que estar prendido.

**Probado contra el sandbox de Clover (31/12/2026): vincular la cuenta.** Lo que hizo falta saber:

- El comercio de prueba tiene que ser de Argentina: el que crea Clover solo es de Estados Unidos, no encuentra la aplicación (que es de
  Latinoamérica) y su página de permisos queda cargando para siempre.
- Se entra desde el panel de desarrolladores (Test Merchants → Launch Dashboard), que abre la sesión del comercio sin pedir otra contraseña.
- "Alternate Launch Path" va con el camino entero, `/api/v1/pos/clover/vuelta/abrir`: Clover lo pega al dominio. Con `/abrir` solo, la
  primera vez instala la app y termina en un 404; tocando de nuevo «Conectar Clover» se completa.
- La app pide solo leer comercio y pagos. Para cobrar alcanza con leer comercio ("Create a semi-integrated app"); si se suma un permiso, el
  comercio tiene que reinstalarla.

**Contra Clover (sandbox) se probó vincular la cuenta, elegir el aparato y mandar un cobro: llega a Cloud Pay Display en el emulador, que se cae al buscar el lector de tarjetas (`com.clover.secureboardconnector`), y la caja lo toma como cancelado, sin venta. Aprobar, cancelar y devolver solo se probó contra el simulador:** hace falta un aparato. Para revisar:

1. Que la conexión por internet ande en Argentina: la matriz por país (Flex y Mini) y la guía en español para Argentina dicen que sí; la página
   "Argentina merchants", que habla del SDK viejo, marca Cloud Pay Display como no soportada. Preguntárselo a Clover antes de comprar un aparato.
2. Los `regionalExtras` (moneda, cuotas, factura): están en la página de Argentina y no en la referencia de la llamada.
3. Cuánto tarda un pago en aparecer en `/v3/merchants/{id}/payments`, y si ahí viene `externalPaymentId` y con qué tarjeta se pagó.
4. Los textos de los errores: con eso se distingue cancelado, rechazado y apagado (`finDe`). Lo que no se conoce sigue pendiente.

**Para producción**, en este orden (leído el 31/12/2026; no aprueban nada hasta el 3/1/2027):

1. Verificar la cuenta de desarrollador (identidad, domicilio y su acuerdo). La hace una persona, no un agente.
2. Completar su formulario de integración ("Step 1: Application"): Clover evalúa el caso antes de seguir. Exige que lo que se cobre con sus aparatos pase por Clover.
3. Crear la aplicación de nuevo en producción (país Argentina, con su propio Remote App ID) y cargar la ficha.
4. Grabar un video por cada operación (cobrar, cancelar, devolver) con un aparato de prueba: leído en "Step 4: Approval". La obligación
   de usar un aparato de prueba figura en "Test payment flows", que es de Estados Unidos y Canadá: preguntar si en Argentina sirve uno real.
   Tampoco vale la clave que el comercio saca de su propio panel: esa página la acepta solo en sandbox.
5. Enviarla a aprobar, y recién con eso cargar los secrets.

Una aplicación privada (se comparte por enlace, sin estar en su tienda) alcanza, pero también la tienen que aprobar.

### Prenderlos con las credenciales de prueba, y después en producción

En local, en `apps/api/.env`: las variables de `.env.example` con el ambiente en `sandbox`, y sin las `*_API_URL` del simulador (si están,
ganan). Nave avisa a una dirección pública, así que lo que depende del aviso se prueba en staging.

En staging y producción, recién cuando estén las credenciales (el despliegue falla si se monta un secret que no existe):

1. Crear los secrets: `NAVE_CLIENT_SECRET` y `CLOVER_APP_SECRET` (en staging, con `STAGING_` adelante) y sumarlos a `SECRETS=` de `deploy.sh`
   y de `staging.sh`.
2. Lo que no es secreto va en `deploy/env-vars.yaml` y `env-vars.staging.yaml`: `NAVE_AMBIENTE`, `NAVE_CLIENT_ID`, `NAVE_AUDIENCE`,
   `CLOVER_AMBIENTE`, `CLOVER_APP_ID` (`EM012XNZXZGVA` en producción), `CLOVER_RAID` (`4BY68BJKKF9WW.EM012XNZXZGVA`) y `CLOVER_VUELTA`.
3. Las credenciales de prueba y las de producción son distintas. En producción `CLOVER_VUELTA` es
   `https://api.orbita.site/api/v1/pos/clover/vuelta`, y tiene que estar igual en la aplicación de Clover.
4. Antes de ofrecerlo, un cobro real chico y su devolución con cada marca.

### Probarlo sin cuentas

`pnpm exec ts-node test/helpers/mp-simulado.ts` con `MERCADOPAGO_API_URL`, y `pnpm exec ts-node test/helpers/payway-simulado.ts` con
`PAYWAY_API_URL` y `pnpm exec ts-node test/helpers/nave-simulado.ts` con `NAVE_API_URL`, y
`pnpm exec ts-node test/helpers/clover-simulado.ts` con `CLOVER_API_URL` y `CLOVER_VUELTA`. Solo se aceptan en esta máquina.
Para ver el cobro en una pantalla de posnet (simulada, con su cartel), abrir `http://localhost:3143/aparato/C030UQ71040001` en un celular o
en un emulador de Android con `adb reverse tcp:3143 tcp:3143`: desde ahí se aprueba, se rechaza o se cancela.

## Avisos y correos

`dominio/avisos.ts` dice qué avisos hay y qué permiso hace falta para cada uno; `pos-avisos.service.ts` los arma. Sale **un**
correo por persona a la mañana (tarea `pos-manana`, desde las 7), solo si hay algo nuevo, y uno al momento cuando una caja
cierra con $500 o más de diferencia. Cada persona apaga lo suyo (`Member.posAvisosApagados`, `/pos/mis-avisos`) y el dueño
lo de todos (`PosConfig.avisosApagados`). Los textos del panel están en `apps/web/src/modules/pos/datos/avisos.ts`; un test
compara las dos listas. Las notificaciones de Tienda no corren en un negocio con `PosConfig`.

El reporte de la semana va **solo por WhatsApp**, con su plantilla (`orbita_reporte_semanal_pos`): hasta que Meta la aprueba
no sale, y no cae al correo.

Sacar a alguien que ya entró no borra su fila: queda con su nombre (para las ventas), sin email ni claves y con `bajaEn`.
Toda consulta que liste o cuente el equipo tiene que filtrar `bajaEn: null`.

## Negocios de prueba

`pnpm seed:pos-prueba` arma en **dev** un negocio por subrubro (`pos-kiosco`, `pos-carniceria`…) con seis semanas de uso, todos del
mismo dueño que los de prueba de Turnos. `pnpm seed:pos-prueba kiosco ropa` hace solo esos. Cada corrida borra lo que haya en esos
negocios y lo vuelve a armar alrededor de hoy. Qué vende cada uno está en `prisma/seed-pos-rubros.ts`; un subrubro nuevo se suma ahí.
Las ventas se guardan sin pasar por la API: si cambia lo que deja `PosOperacionesService`, cambiar también `prisma/seed-pos-prueba.ts`.

## Pruebas contra Postgres

`test/pos.e2e-spec.ts` (la base común), `test/pos-funciones.e2e-spec.ts` (lo que pasa al vender), `test/pos-mercaderia.e2e-spec.ts`,
`test/pos-ampliado.e2e-spec.ts` (importar, cupones, devoluciones y permisos), `test/pos-sucursales.e2e-spec.ts`, `test/pos-gastos.e2e-spec.ts`,
`test/pos-cobros.e2e-spec.ts` (el QR), `test/pos-posnet.e2e-spec.ts` (Point), `test/pos-payway.e2e-spec.ts`, `test/pos-nave.e2e-spec.ts` y `test/pos-clover.e2e-spec.ts`. Menos el primero, todos crean su negocio y lo borran, así que pueden correr a la vez.

## Dónde queda cada cosa

La venta es un `Order` (canal POS, completado) con sus renglones y pagos; `pos_ventas` agrega la caja, lo recibido y lo
fiado. Lo fiado **no** es un pago: es un cargo en la cuenta del cliente. Los productos son los `Product` de siempre, en
borrador para que no salgan en ninguna vidriera. Un producto sin fila de stock es uno al que no se le lleva la cuenta.

Anular (`pos.refund`) devuelve el stock, saca el efectivo de la caja que esté abierta en ese momento y descuenta lo fiado.
