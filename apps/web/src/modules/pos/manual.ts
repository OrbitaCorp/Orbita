// El manual del punto de venta, con los nombres exactos de los botones (entre [[ ]]): __tests__/manual.test.ts falla si uno
// no existe en el panel. Orbi todavía no lo usa (lib/manual/modulos.ts), pero queda escrito y al día.
import type { ManualDeModulo } from '@/lib/manual/modulos'

export const MANUAL_POS: ManualDeModulo = {
  modulo: 'pos',
  nombre: 'Punto de venta',
  capitulos: [
    {
      id: 'empezar', titulo: 'Empezar', resumen: 'Qué hay en cada sección y cómo se arma según lo que vendés.',
      temas: [
        {
          id: 'secciones', titulo: 'Las secciones del panel', pista: 'dónde está cada cosa',
          bloques: [
            { tipo: 'campos', items: [
              { label: 'Inicio', texto: 'Lo que se vendió hoy, cómo está la caja, qué hay que reponer y quién debe. Mientras falte algo para empezar, muestra los primeros pasos.' },
              { label: 'Vender', texto: 'La caja: se lee o se busca el producto y se cobra.' },
              { label: 'Ventas', texto: 'Las ventas de cada día, para verlas, buscarlas, reimprimir el ticket, facturarlas o anularlas.' },
              { label: 'Encargos y Presupuestos', texto: 'Lo que se guardó sin cobrar. Están en los rubros que los usan.' },
              { label: 'Caja', texto: 'Abrirla, anotar la plata que entra y sale, y cerrarla contando el efectivo.' },
              { label: 'Productos', texto: 'Precios, códigos, categorías y stock.' },
              { label: 'Promociones', texto: 'El 2x1, el 3x2 y la segunda unidad con descuento. Está en los rubros que las usan.' },
              { label: 'Mercadería', texto: 'Las compras, los vencimientos, la merma y el desposte. Se ve lo que usa tu rubro; si es una sola cosa, la sección se llama así.' },
              { label: 'Fiado', texto: 'Lo que debe cada cliente y sus pagos.' },
              { label: 'Reportes', texto: 'Cuánto se vendió, qué se vendió más y cuánto se ganó.' },
              { label: 'Facturas', texto: 'La factura electrónica de ARCA, si la querés usar.' },
              { label: 'Equipo', texto: 'Quién entra a la caja con su cuenta.' },
              { label: 'Configuración', texto: 'Los datos del negocio, el rubro, las funciones, la balanza y el ticket.' },
            ] },
            { tipo: 'nota', variante: 'dato', texto: 'Quien es cajero entra directo a Vender y no ve Inicio, Promociones, Mercadería, Reportes, Facturas, Equipo ni Configuración.' },
          ],
        },
        {
          id: 'rubros-y-funciones', titulo: 'El rubro y las funciones', pista: 'cambiar de rubro, vendo dos cosas distintas, prender o apagar una función',
          bloques: [
            { tipo: 'parrafo', texto: 'En Configuración, en **Qué vendés**, se elige uno o varios rubros. Cada uno prende las funciones que usa: un kiosco trae el fiado, por ejemplo. Al sacar un rubro se apagan solo las que nada más usaba ese.' },
            { tipo: 'parrafo', texto: 'Ahí mismo se elige cómo se ven los productos al vender: [[En lista]], cómodo con lector, o [[En botones]], para lo que se toca con el dedo.' },
            { tipo: 'parrafo', texto: 'En **Funciones** cada una se prende o se apaga con su interruptor, sean o no de tu rubro. Los cambios se guardan con [[Guardar cambios]].' },
            { tipo: 'nota', variante: 'dato', texto: 'Apagar el fiado no borra nada: mientras alguien deba, la sección sigue en el menú para poder cobrarle.' },
          ],
        },
      ],
    },
    {
      id: 'vender', titulo: 'Vender', resumen: 'Cobrar una venta, dejarla en espera, descuentos y ticket.',
      temas: [
        {
          id: 'cobrar-una-venta', titulo: 'Cobrar una venta', pista: 'cómo vendo, pagar con dos medios, dar vuelto',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Cargá lo que lleva', texto: 'Leé el código con el lector, o escribí parte del nombre y tocá el producto. Para llevar varios, escribí la cantidad antes: 3*gaseosa.' },
              { titulo: 'Cobrá', texto: 'Tocá [[Cobrar]], o la tecla F2.' },
              { titulo: 'Elegí cómo paga', texto: 'En efectivo, poné con cuánto paga y te dice el vuelto. Si paga con dos medios, poné la parte del primero y seguí con el otro.' },
            ] },
            { tipo: 'parrafo', texto: 'Lo que no está cargado se cobra con [[Importe libre]]. Si se lee un código que no está, se puede [[Cargar el producto]] en el momento.' },
            { tipo: 'parrafo', texto: 'Con [[En espera]] se guarda la venta a medio armar para atender a otra persona y retomarla después.' },
            { tipo: 'nota', variante: 'dato', texto: 'Sin internet se vende igual: las ventas quedan guardadas en ese dispositivo y se mandan solas cuando vuelve.' },
          ],
        },
        {
          id: 'vender-por-peso', titulo: 'Vender por kilo o por metro', pista: 'fiambre, carne, verdura, pan, cable, dame $5.000 de asado',
          bloques: [
            { tipo: 'parrafo', texto: 'Al tocar algo que va por kilo o por metro, la caja pregunta cuánto. Escribí lo que marca la balanza (un cuarto es 0,250) o tocá [[Por importe]] y poné la plata: los kilos los calcula sola. Después, [[Agregar a la venta]].' },
            { tipo: 'parrafo', texto: 'Cada pesada queda en su renglón. Para corregirla, tocá el peso en la venta. El stock baja en kilos o en metros y el ticket dice cuánto llevó y a cuánto.' },
            { tipo: 'nota', variante: 'dato', texto: 'Sirve con cualquier balanza, aunque no imprima. Lo que va por kilo o por metro no entra en las promociones por cantidad.' },
          ],
        },
        {
          id: 'etiquetas-de-balanza', titulo: 'Leer las etiquetas de la balanza', pista: 'la balanza imprime código de barras, carnicería, fiambrería',
          bloques: [
            { tipo: 'parrafo', texto: 'Si tu balanza imprime una etiqueta con código de barras, la caja la lee y agrega el producto con su peso. No hace falta conectar la balanza a la computadora.' },
            { tipo: 'pasos', items: [
              { titulo: 'Cargá los productos', texto: 'Los que se pesan van [[Por kilo]], y en **Número en la balanza** ponés el mismo número que tienen ahí.' },
              { titulo: 'Enseñale una etiqueta', texto: 'En Configuración, en **Balanza**, leé una con el lector y copiá el número del producto y el peso o el importe que dice impreso. Tocá [[Aprender esta etiqueta]]. Es una sola vez.' },
              { titulo: 'Probá con otra', texto: 'Leé otra en la misma casilla: te dice qué entendió. Si es lo que está impreso, tocá [[Guardar cambios]].' },
            ] },
            { tipo: 'nota', variante: 'aviso', texto: 'Hay balanzas que ponen el peso en la etiqueta y otras el importe. Con el peso se cobra el precio cargado acá; con el importe, lo que dice la etiqueta. Cuando cambies un precio, cambialo también en la balanza.' },
          ],
        },
        {
          id: 'talles-y-colores', titulo: 'Vender por talle y color', pista: 'remera, zapatilla, elegir el talle',
          bloques: [
            { tipo: 'parrafo', texto: 'Un producto con talles se ve una sola vez. Al tocarlo se elige cuál lleva, con lo que queda de cada uno. Si se lee la etiqueta de la prenda, entra directo.' },
          ],
        },
        {
          id: 'cambios', titulo: 'Cambiar una prenda por otra', pista: 'me lo trajo de vuelta, no le anduvo el talle, devolución',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Cargá lo que trae', texto: 'En Vender, tocá [[Cambio]] y buscá la prenda que devuelve, o leé su etiqueta.' },
              { titulo: 'Cargá lo que se lleva', texto: 'Como en cualquier venta. Lo que trajo se descuenta solo.' },
              { titulo: 'Cerrá la diferencia', texto: 'Si falta, se cobra; si sobra, la caja dice cuánto darle.' },
            ] },
            { tipo: 'nota', variante: 'dato', texto: 'Lo que trae vuelve al stock y se toma al precio de hoy.' },
          ],
        },
        {
          id: 'numero-de-serie', titulo: 'Anotar el IMEI o el número de serie', pista: 'garantía, celular, buscar una venta por serie',
          bloques: [
            { tipo: 'parrafo', texto: 'En el producto, prendé **Pedir el número de serie**. Al venderlo, la caja lo pide: se lee de la caja con el lector o se escribe. Si no lo tenés, [[Seguir sin número]].' },
            { tipo: 'parrafo', texto: 'El número sale en el ticket. Si vuelve por la garantía, escribilo en el buscador de Ventas y aparece la venta.' },
          ],
        },
        {
          id: 'envases', titulo: 'Cobrar el envase', pista: 'botella retornable, cajón, trajo el envase',
          bloques: [
            { tipo: 'parrafo', texto: 'En el producto, poné cuánto vale su **Envase**. Al venderlo se suma solo. Si el cliente lo trajo, tocá el envase en el renglón y deja de cobrarse.' },
          ],
        },
        {
          id: 'mayorista', titulo: 'Vender a precio mayorista', pista: 'revendedor, dos listas de precios',
          bloques: [
            { tipo: 'parrafo', texto: 'Cada producto puede tener su **Precio mayorista**. En Vender, [[Mayorista]] pasa toda la venta a esa lista; tocándolo otra vez, vuelve. Lo que no tiene precio mayorista queda como está, y no se suman promociones.' },
          ],
        },
        {
          id: 'encargos', titulo: 'Tomar un encargo con seña', pista: 'torta para el sábado, pedido para otro día, seña',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Armá la venta', texto: 'Cargá lo que pide, como siempre.' },
              { titulo: 'Guardala como encargo', texto: 'Tocá [[Encargo]] en lugar de cobrar. Poné a nombre de quién, el día y la hora, y la seña si deja una. Después, [[Guardar encargo]].' },
              { titulo: 'Cobralo cuando lo retira', texto: 'En Encargos, abrilo y tocá [[Cobrar]]: pasa a Vender con los precios que se le dijeron y la seña ya descontada.' },
            ] },
            { tipo: 'parrafo', texto: 'El papel del encargo se imprime o se manda por WhatsApp. Si se cancela, la caja pregunta si devolvés la seña.' },
            { tipo: 'nota', variante: 'dato', texto: 'La seña entra a la caja el día que la deja. El stock baja recién al cobrar el encargo.' },
          ],
        },
        {
          id: 'presupuestos', titulo: 'Hacer un presupuesto', pista: 'cotización, pasar precio, guardar sin cobrar',
          bloques: [
            { tipo: 'parrafo', texto: 'Armá la venta y tocá [[Presupuesto]]. Poné a nombre de quién y hasta cuándo vale, y [[Guardar presupuesto]]. Se imprime o se manda por WhatsApp.' },
            { tipo: 'parrafo', texto: 'Cuando lo acepta, abrilo en Presupuestos y tocá [[Cobrar]]: mantiene los precios que tenía, aunque los hayas cambiado.' },
          ],
        },
        {
          id: 'anular-venta', titulo: 'Anular una venta', pista: 'me equivoqué al cobrar, devolver la plata',
          bloques: [
            { tipo: 'parrafo', texto: 'En Ventas, abrí la venta y tocá [[Anular venta]]. Los productos vuelven al stock, lo fiado se descuenta de la cuenta del cliente y el efectivo sale de la caja abierta. Lo pagado con tarjeta, QR o transferencia hay que devolverlo por ese medio. No se puede deshacer. Si la venta ya tiene factura, primero se anula la factura.' },
            { tipo: 'parrafo', texto: 'Desde el mismo lugar se puede volver a [[Imprimir ticket]]. Una venta de otro día se encuentra con el buscador: por número, cliente, producto o número de serie.' },
          ],
        },
      ],
    },
    {
      id: 'caja', titulo: 'Caja', resumen: 'Abrir, mover plata y cerrar.',
      temas: [
        {
          id: 'abrir-y-cerrar', titulo: 'Abrir y cerrar la caja', pista: 'arqueo, me falta plata, saqué plata para pagar',
          bloques: [
            { tipo: 'parrafo', texto: 'Se abre con [[Abrir caja]], poniendo el cambio con el que se empieza. Durante el día, [[Poner plata]] y [[Sacar plata]] anotan lo que entra y sale sin ser una venta, como un pago al proveedor.' },
            { tipo: 'parrafo', texto: 'Para cerrarla, tocá [[Cerrar caja]], contá el efectivo y escribí cuánto hay. Recién ahí dice si está justo, si sobra o si falta.' },
          ],
        },
        {
          id: 'varias-cajas', titulo: 'Tener varias cajas', pista: 'dos cajeros, supermercado, caja 2',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Creá las cajas', texto: 'En Configuración, prendé **Varias cajas**, escribí el nombre en **Otra caja** y tocá [[Sumar caja]]. Después, [[Guardar cambios]].' },
              { titulo: 'Decí cuál es cada computadora', texto: 'En cada una, entrá a Caja y elegí en **Este dispositivo es**. Se hace una sola vez.' },
            ] },
            { tipo: 'parrafo', texto: 'Cada caja se abre y se cierra por su lado, con su efectivo. Quien administra ve en Caja las otras que están abiertas y lo vendido en todo el local.' },
          ],
        },
      ],
    },
    {
      id: 'productos', titulo: 'Productos', resumen: 'Cargar, cambiar precios y llevar el stock.',
      temas: [
        {
          id: 'cargar-producto', titulo: 'Cargar un producto', pista: 'agregar mercadería, cambiar el precio, stock',
          bloques: [
            { tipo: 'parrafo', texto: 'En Productos, tocá [[Producto nuevo]]. Con el nombre y el precio alcanza; el código se lee con el lector y la categoría se elige o se escribe una nueva. Para cambiar un precio, tocá el producto.' },
            { tipo: 'parrafo', texto: 'En los rubros que pesan o miden, **Se vende** dice si va por unidad, por kilo o por metro: el precio y el stock pasan a ser de eso.' },
            { tipo: 'parrafo', texto: 'El stock es opcional: se prende con **Llevar el stock** y baja solo con cada venta. Cuando llega mercadería se usa [[Sumar]]; para corregirlo, [[Contar de nuevo]].' },
          ],
        },
        {
          id: 'cargar-talles', titulo: 'Cargar un producto con talles y colores', pista: 'remera S M L, curva de talles',
          bloques: [
            { tipo: 'parrafo', texto: 'Al cargarlo, prendé **Tiene talles o colores** y escribilos separados con coma: S, M, L. Si lleva stock, poné cuántos hay de cada uno.' },
            { tipo: 'parrafo', texto: 'Para agregar otro más adelante, abrí el producto y tocá [[Sumar talles o colores]]. Al cambiar el precio, se elige si va a todos los talles o a ese solo.' },
          ],
        },
        {
          id: 'docena-y-bulto', titulo: 'Precio por docena y por bulto', pista: 'medialunas, cajón, pack, caja cerrada',
          bloques: [
            { tipo: 'parrafo', texto: 'En el producto, **Las 12 juntas** es lo que vale la docena, y **Unidades por bulto** con **El bulto entero**, lo que vale la caja cerrada. Al llegar a esa cantidad la caja lo cobra solo; lo que sobra va al precio de siempre.' },
            { tipo: 'nota', variante: 'dato', texto: 'No se suman con un 2x1: se aplica lo que más descuenta.' },
          ],
        },
        {
          id: 'cambiar-precios', titulo: 'Cambiar muchos precios juntos', pista: 'aumentar un 10%, precio del día, remarcar',
          bloques: [
            { tipo: 'parrafo', texto: 'En Productos, tocá [[Cambiar precios]]. Se escribe el nuevo al lado de cada uno, o se pone un porcentaje y se toca [[Calcular los precios nuevos]]. Con menos adelante, baja. Nada cambia hasta guardar.' },
          ],
        },
        {
          id: 'etiquetas-de-precio', titulo: 'Imprimir etiquetas de precio', pista: 'góndola, código de barras propio, etiqueta para la prenda',
          bloques: [
            { tipo: 'parrafo', texto: 'En Productos, tocá [[Imprimir etiquetas]] y elegí los productos o una categoría. Salen en hoja A4 para recortar o en el rollo de tickets.' },
            { tipo: 'parrafo', texto: 'Lo que no tiene código de barras puede tener uno propio: tocá [[Ponerles uno]]. Con esa etiqueta pegada, se vende con el lector.' },
          ],
        },
        {
          id: 'bolsa-y-suelto', titulo: 'Abrir una bolsa para vender suelto', pista: 'alimento de perro por kilo, bolsa de 15 kilos',
          bloques: [
            { tipo: 'parrafo', texto: 'Cargá dos productos: la bolsa, por unidad, y el suelto, por kilo. En la bolsa, en **Al abrirla pasa a**, elegí el suelto y poné cuántos kilos trae.' },
            { tipo: 'parrafo', texto: 'Cuando se termina el suelto, en Productos tocá [[Abrir bolsa]]: baja una bolsa y suben sus kilos.' },
          ],
        },
      ],
    },
    {
      id: 'mercaderia', titulo: 'Mercadería', resumen: 'Lo que entra y lo que se pierde.',
      temas: [
        {
          id: 'anotar-compra', titulo: 'Anotar una compra', pista: 'proveedor, factura de compra, costo, le debo al proveedor',
          bloques: [
            { tipo: 'parrafo', texto: 'En Mercadería, en Compras, tocá [[Anotar una compra]] y cargá qué entró, cuánto y a qué costo. Al guardar sube el stock y queda el costo nuevo.' },
            { tipo: 'parrafo', texto: 'Si el costo cambió, la caja dice a cuánto venderlo para ganar lo mismo: [[Usar ese precio]] lo pone.' },
            { tipo: 'parrafo', texto: 'Si no está paga, apagá **Ya está pagada** y queda lo que le debés a cada proveedor. Cuando pagás, abrí la compra y tocá [[Anotar el pago]].' },
          ],
        },
        {
          id: 'vencimientos', titulo: 'Llevar los vencimientos', pista: 'qué vence pronto, producto vencido',
          bloques: [
            { tipo: 'parrafo', texto: 'La fecha se carga al anotar la compra, o con [[Anotar un vencimiento]] para lo que ya tenés. Lo que se vende se descuenta solo, primero lo más viejo. Inicio avisa cuando algo vence en los próximos 15 días.' },
            { tipo: 'parrafo', texto: 'Al tocar uno se puede [[Tirar lo que queda]], que baja el stock y lo anota en la merma, o sacarlo de la lista si ya no queda.' },
          ],
        },
        {
          id: 'merma', titulo: 'Anotar lo que se tira', pista: 'se rompió, se pudrió, consumo propio, falta stock',
          bloques: [
            { tipo: 'parrafo', texto: 'Tocá [[Anotar merma]], elegí el producto, cuánto y qué pasó. Baja del stock y queda cuánto costó, también en Reportes.' },
          ],
        },
        {
          id: 'desposte', titulo: 'Anotar un desposte', pista: 'media res, cortes, costo del kilo de asado',
          bloques: [
            { tipo: 'parrafo', texto: 'Tocá [[Anotar un desposte]] y poné cuánto pesó y costó la media res, y cuántos kilos salieron de cada corte. Suman al stock.' },
            { tipo: 'parrafo', texto: 'El costo se reparte según lo que vale cada corte: el lomo carga más que el osobuco. La diferencia entre lo que entró y lo que salió es hueso y grasa.' },
          ],
        },
      ],
    },
    {
      id: 'promociones', titulo: 'Promociones', resumen: 'Armar un 2x1 o la segunda unidad con descuento.',
      temas: [
        {
          id: 'armar-promocion', titulo: 'Armar una promoción', pista: '2x1, 3x2, segunda unidad al 50%, oferta por unos días',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Elegí de qué tipo', texto: 'En Promociones, tocá [[Promoción nueva]]. Con [[2x1, 3x2…]] ponés cuántas lleva y cuántas paga; con [[Segunda unidad]], qué porcentaje se descuenta en la segunda.' },
              { titulo: 'Elegí en qué vale', texto: 'Buscá los [[Productos]] o leelos con el lector, o marcá [[Categorías enteras]]: ahí entran también los que cargues después.' },
              { titulo: 'Guardala', texto: 'Tocá [[Guardar]]. El nombre es el que sale en el ticket; si lo dejás vacío se arma solo.' },
            ] },
            { tipo: 'parrafo', texto: 'La caja la aplica sola al llegar a la cantidad, también sin internet. En Vender, cada producto con promoción lo dice al lado, y el descuento se ve en el total y en el ticket.' },
            { tipo: 'parrafo', texto: 'Con **Se pueden mezclar** prendido, una gaseosa de cola y una de lima cuentan como dos, y el descuento va en la más barata. Apagado, tiene que llevar dos de la misma. Con **Solo algunos días** se le pone fecha de inicio, de fin o días de la semana.' },
            { tipo: 'parrafo', texto: 'Para frenarla por un tiempo, abrila y apagá **Activa**. Si un producto entra en dos promociones, se aplica la que más descuenta: no se suman. El descuento hecho a mano se calcula sobre lo que queda.' },
          ],
        },
      ],
    },
    {
      id: 'fiado', titulo: 'Fiado', resumen: 'Fiarle a un cliente y cobrarle.',
      temas: [
        {
          id: 'fiar-y-cobrar', titulo: 'Fiar y cobrar lo que deben', pista: 'cuenta corriente, libreta, pago a cuenta, límite',
          bloques: [
            { tipo: 'parrafo', texto: 'Al cobrar una venta, elegí [[Fiado]] y a quién. Si no está, se anota ahí mismo con [[Cliente nuevo]].' },
            { tipo: 'parrafo', texto: 'Cuando paga, abrí su cuenta en la sección Fiado y tocá [[Anotar un pago]]; puede ser una parte. Con [[Editar]] se le pone un límite: si se pasa, la caja avisa pero deja vender.' },
          ],
        },
      ],
    },
    {
      id: 'numeros', titulo: 'Reportes y facturas', resumen: 'Cuánto se vendió, cuánto se ganó y la factura de ARCA.',
      temas: [
        {
          id: 'reportes', titulo: 'Ver cuánto se vendió y se ganó', pista: 'ganancia, lo más vendido, ventas del mes, quién vendió',
          bloques: [
            { tipo: 'parrafo', texto: 'En Reportes elegí hoy, los últimos 7 días, este mes u otras fechas. Muestra lo vendido, lo que más salió, cómo pagaron y quién vendió.' },
            { tipo: 'nota', variante: 'dato', texto: 'La ganancia se calcula con el costo de cada producto. Lo que no tiene costo cargado no se cuenta, y ahí mismo dice cuánto es.' },
          ],
        },
        {
          id: 'facturas', titulo: 'Facturar una venta', pista: 'ARCA, AFIP, factura B, factura C, monotributo, CUIT',
          bloques: [
            { tipo: 'parrafo', texto: 'Es opcional. En Facturas se activa con tu CUIT, siguiendo los pasos que muestra la pantalla. Una vez habilitado, abrí la venta en Ventas y tocá [[Facturar]].' },
            { tipo: 'parrafo', texto: 'Para dar marcha atrás, en la misma venta tocá [[Anular factura]]: se emite la nota de crédito. Recién después se puede anular la venta.' },
          ],
        },
      ],
    },
    {
      id: 'equipo', titulo: 'Equipo', resumen: 'Sumar cajeros y sacarlos.',
      temas: [
        {
          id: 'sumar-cajero', titulo: 'Sumar a un cajero', pista: 'empleado, contraseña, que otro use la caja',
          bloques: [
            { tipo: 'parrafo', texto: 'En Equipo, tocá [[Sumar a alguien]] y poné su nombre y su email. Aparece su contraseña para pasársela: sirve por 24 horas y al entrar elige la suya.' },
            { tipo: 'parrafo', texto: 'Un cajero vende, fía y maneja la caja. No cambia precios, no ve costos y no anula ventas. Tocando su nombre se le puede dar otra contraseña con [[Darle otra contraseña]] o [[Sacar]] del equipo.' },
          ],
        },
      ],
    },
  ],
}
