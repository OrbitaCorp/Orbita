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
              { label: 'Inicio', texto: 'Cuánto vendiste hoy y a qué hora, lo que más salió y lo que hay para hacer: reponer, entregar un encargo, cobrar lo fiado. Mientras falte algo para empezar, muestra los primeros pasos.' },
              { label: 'Vender', texto: 'La caja: se lee o se busca el producto y se cobra.' },
              { label: 'Ventas', texto: 'Las ventas de cada día, para verlas, buscarlas, reimprimir el ticket, facturarlas o anularlas.' },
              { label: 'Encargos y Presupuestos', texto: 'Lo que se guardó sin cobrar. Están en los rubros que los usan.' },
              { label: 'Caja', texto: 'Abrirla, anotar la plata que entra y sale, y cerrarla contando el efectivo.' },
              { label: 'Clientes', texto: 'Quiénes te compran, qué se llevaron y, si fiás, lo que debe cada uno y sus pagos.' },
              { label: 'Productos', texto: 'Precios, códigos y categorías.' },
              { label: 'Stock', texto: 'Cuánto queda de cada producto, qué hay que reponer, cuánto vale la mercadería y por qué subió o bajó.' },
              { label: 'Pases', texto: 'La mercadería que va del depósito a un local, o entre locales. Está si tenés más de un lugar.' },
              { label: 'Promociones', texto: 'El 2x1, el 3x2 y la segunda unidad con descuento. Está en los rubros que las usan.' },
              { label: 'Cupones', texto: 'Los códigos que dice el cliente para que le descuenten.' },
              { label: 'Vencimientos, Merma y Desposte', texto: 'Lo que está por vencer, lo que se pierde y los cortes de la media res. Están en los rubros que los usan.' },
              { label: 'Compras y Proveedores', texto: 'La mercadería que entra, a quién se la comprás y cuánto le debés.' },
              { label: 'Gastos', texto: 'El alquiler, la luz, los sueldos: lo que cuesta tener abierto.' },
              { label: 'Reportes', texto: 'Cuánto se vendió, qué se vendió más y cuánto te quedó.' },
              { label: 'Facturas', texto: 'La factura electrónica de ARCA, si la querés usar.' },
              { label: 'Equipo', texto: 'Quién entra a la caja con su cuenta, y qué puede hacer.' },
              { label: 'Configuración', texto: 'Los datos del negocio, el rubro, las funciones, las sucursales, la balanza y el ticket.' },
            ] },
            { tipo: 'parrafo', texto: 'Las que se usan juntas están en un mismo lugar del menú, con pestañas arriba: Vencimientos, Merma y Pases en Stock; Proveedores y Gastos en Compras; Promociones y Cupones en Productos; Facturas en Ventas.' },
            { tipo: 'parrafo', texto: 'En la computadora, los íconos de arriba a la derecha cambian cómo se ve la lista: en renglones o en tarjetas, y en Encargos y Vencimientos también en columnas. Cada persona elige la suya.' },
            { tipo: 'nota', variante: 'dato', texto: 'Cada uno ve lo que su rol le deja. Un cajero entra directo a Vender y no ve Inicio, Stock, las compras, los gastos, Reportes, Facturas, Equipo ni Configuración, salvo que se lo habilites en Equipo.' },
          ],
        },
        {
          id: 'rubros-y-funciones', titulo: 'El rubro y las funciones', pista: 'cambiar de rubro, vendo dos cosas distintas, prender o apagar una función',
          bloques: [
            { tipo: 'parrafo', texto: 'En Configuración, en **Rubro y funciones**, se elige uno o varios rubros. Cada uno prende las funciones que usa: un kiosco trae el fiado, por ejemplo. Al sacar un rubro se apagan solo las que nada más usaba ese.' },
            { tipo: 'parrafo', texto: 'Ahí mismo se elige cómo arrancan los productos al vender: [[En lista]], cómodo con lector, o [[En botones]], para lo que se toca con el dedo. Después, en Vender, cada persona elige la suya, también con fotos.' },
            { tipo: 'parrafo', texto: 'Cada función se prende o se apaga con su interruptor. Las que no son de tu rubro están en [[Ver las que usan otros rubros]]. Los cambios se guardan con [[Guardar cambios]].' },
            { tipo: 'nota', variante: 'dato', texto: 'Apagar el fiado no borra nada: mientras alguien deba, la sección sigue en el menú para poder cobrarle.' },
          ],
        },
      ],
    },
    {
      id: 'vender', titulo: 'Vender', resumen: 'Cobrar una venta, dejarla en espera, descuentos y ticket.',
      temas: [
        {
          id: 'cobrar-una-venta', titulo: 'Cobrar una venta', pista: 'cómo vendo, pagar con dos medios, dar vuelto, no tengo lector, leer el código con la cámara del celular',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Cargá lo que lleva', texto: 'Leé el código con el lector, o escribí parte del nombre y tocá el producto. Para llevar varios, escribí la cantidad antes: 3*gaseosa.' },
              { titulo: 'Cobrá', texto: 'Tocá [[Cobrar]], o la tecla F4. Con F2 se vuelve al buscador.' },
              { titulo: 'Elegí cómo paga', texto: 'En efectivo, poné con cuánto paga y te dice el vuelto. Si paga con dos medios, tocá [[Pagar una parte con otro medio]].' },
            ] },
            { tipo: 'parrafo', texto: 'Lo que no está cargado se cobra con [[Otro importe]]. Si se lee un código que no está, se carga ahí mismo con el nombre y el precio, y entra en la venta. Al terminar, se puede [[Imprimir ticket]] o mandarlo por WhatsApp.' },
            { tipo: 'parrafo', texto: 'En el celular o la tablet no hace falta un lector: tocá [[Leer con la cámara]], el botón que está en el buscador, y apuntá al código. Cada producto que muestra entra en la venta, uno tras otro; para sumar otro igual, se aleja y se vuelve a mostrar. Al terminar, [[Ver la venta]].' },
            { tipo: 'parrafo', texto: 'Con [[En espera]] se guarda la venta a medio armar para atender a otra persona y retomarla después.' },
            { tipo: 'nota', variante: 'dato', texto: 'Sin internet se vende igual: las ventas quedan guardadas en ese dispositivo y se mandan solas cuando vuelve.' },
          ],
        },
        {
          id: 'cobrar-con-qr', titulo: 'Cobrar con QR de Mercado Pago', pista: 'mostrar el código en la pantalla, QR con el importe, me pagaron y no lo anoté',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Conectá tu cuenta', texto: 'Una sola vez: en Configuración, en **Medios de pago**, entrá a QR de Mercado Pago y tocá [[Conectar Mercado Pago]]. Después elegí en qué local cobrás, o escribí la dirección, y tocá [[Cobrar en este local]].' },
              { titulo: 'Mostrá el QR', texto: 'Al cobrar, elegí QR y tocá **Mostrar el QR**. Aparece con el importe puesto: el cliente lo escanea y paga.' },
              { titulo: 'Esperá el pago', texto: 'La caja se entera sola y cierra la venta. Si el cliente cambia de idea, tocá [[Cobrar de otra forma]].' },
            ] },
            { tipo: 'parrafo', texto: 'Si alguien pagó y la venta no llegó a cerrarse, el próximo cobro lo avisa: tocá [[Usarlo en esta venta]] o [[Devolverlo]].' },
            { tipo: 'nota', variante: 'dato', texto: 'El QR dura 10 minutos y necesita internet. Sin internet, o si pagan con un QR tuyo de otra billetera, se anota como siempre: con QR elegido, [[Ya pagó con otro QR]].' },
          ],
        },
        {
          id: 'cobrar-con-posnet', titulo: 'Cobrar con el posnet de Mercado Pago', pista: 'Point, tarjeta, que el importe aparezca solo en el posnet, débito y crédito',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Vinculá el posnet', texto: 'Prendelo, escaneá con la app de Mercado Pago el QR que muestra, y elegí la sucursal y la caja.' },
              { titulo: 'Elegilo en la caja', texto: 'En Configuración, en **Medios de pago**, entrá a Posnet de Mercado Pago, elegilo y tocá [[Usar en esta caja]]. Si te lo pide, apagalo y volvé a prenderlo. Antes tenés que haber conectado tu cuenta, en QR de Mercado Pago.' },
              { titulo: 'Cobrá', texto: 'Elegí Débito o Crédito y tocá **Mandar al posnet**. El importe aparece solo en el aparato, el cliente pasa la tarjeta, y la venta se cierra sola.' },
            ] },
            { tipo: 'parrafo', texto: 'Si el cliente paga con otra tarjeta que la que elegiste, la venta queda anotada con la que usó. Si la rechazan, la caja te dice por qué.' },
            { tipo: 'nota', variante: 'dato', texto: 'Mientras lo usa la caja, en el posnet no se escribe el importe a mano: para volver a hacerlo, en Configuración tocá [[Dejar de usarlo]]. Con un posnet de otra marca, cobrá en el aparato y anotalo en la caja con [[Ya pagó en otro posnet]] o eligiendo la tarjeta.' },
          ],
        },
        {
          id: 'cobrar-con-payway', titulo: 'Cobrar con el posnet de Payway', pista: 'LaPos, terminal, tarjeta, cuotas, QR en el posnet, cierre de lote, no me acreditan, que el importe aparezca solo en el posnet, clave, número de terminal',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Pedile las claves a Payway', texto: 'Pediles la integración **POS Integrado ECR** para tu comercio. Te dan una clave pública y una secreta.' },
              { titulo: 'Cargalas', texto: 'Una sola vez: en Configuración, en **Medios de pago**, entrá a Posnet de Payway, poné el CUIT y las dos claves, y tocá [[Conectar Payway]].' },
              { titulo: 'Decí cuál usa la caja', texto: 'Escribí el número de terminal, que está en cualquier ticket del posnet al lado de TERM, y tocá [[Usar en esta caja]].' },
              { titulo: 'Cobrá', texto: 'Elegí Débito, Crédito o QR y tocá **Mandar al posnet**. Con Crédito o QR, antes se eligen las cuotas. El importe aparece solo en el aparato, el cliente pasa la tarjeta o escanea el QR, y la venta se cierra sola.' },
              { titulo: 'Al cerrar la caja, dejalo prendido', texto: 'Cuando cerrás la caja, el posnet hace su cierre de lote solo. Sin eso, Payway no te acredita los pagos. En Caja te avisa cuándo lo podés apagar.' },
            ] },
            { tipo: 'parrafo', texto: 'Si la caja tiene también el posnet de Mercado Pago, al elegir la tarjeta se elige en cuál cobrar. Un cobro que ya está en el posnet de Payway se cancela en el aparato, con el botón rojo.' },
            { tipo: 'parrafo', texto: 'Si el cierre no salió, en Caja aparece el aviso: tocá [[Cerrarlo de nuevo]] con el posnet prendido, o [[Ya lo cerré en el posnet]] si lo hiciste ahí. Si no, se vuelve a probar solo.' },
            { tipo: 'nota', variante: 'dato', texto: 'Las devoluciones de Payway se terminan en el posnet, que puede pedir la tarjeta con la que se pagó. Para sacarlo de una caja, en Configuración tocá [[Dejar de usarlo]].' },
          ],
        },
        {
          id: 'cobrar-con-nave', titulo: 'Cobrar con Nave Point', pista: 'Nave, Galicia, Naranja X, posnet, tarjeta, que el importe aparezca solo en el posnet, ID del punto de venta',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Buscá el ID en Nave', texto: 'Entrá a tu cuenta de Nave, a Integraciones, y copiá el ID del punto de venta.' },
              { titulo: 'Pegalo en la caja', texto: 'Una sola vez: en Configuración, en **Medios de pago**, entrá a Nave Point, pegalo y tocá [[Usar en esta caja]].' },
              { titulo: 'Cobrá', texto: 'Elegí Débito o Crédito y tocá **Mandar al posnet**. El importe aparece solo en el Nave Point, el cliente paga, y la venta se cierra sola.' },
            ] },
            { tipo: 'parrafo', texto: 'Si la caja tiene más de un posnet, al elegir la tarjeta se elige en cuál cobrar. Si se corta la conexión justo al mandarlo, la caja te pide que mires el aparato: si el importe está ahí, cobrá; si no, tocá [[Cobrar de otra forma]].' },
            { tipo: 'nota', variante: 'dato', texto: 'Al anular una venta, lo que entró por Nave se devuelve solo, siempre entero. Para sacarlo de una caja, en Configuración tocá [[Dejar de usarlo]].' },
          ],
        },
        {
          id: 'cobrar-con-clover', titulo: 'Cobrar con Clover', pista: 'Clover Flex, Clover Mini, Fiserv, posnet, tarjeta, que el importe aparezca solo en el aparato, Cloud Pay Display',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Preparalo', texto: 'En el Clover, desde More Tools, instalá la app **Cloud Pay Display**, abrila y tocá Start. Tiene que quedar abierta para cobrar desde la caja.' },
              { titulo: 'Conectá tu cuenta', texto: 'Una sola vez: en Configuración, en **Medios de pago**, entrá a Clover, tocá [[Conectar Clover]] y entrá con tu usuario de Clover para dar el permiso.' },
              { titulo: 'Elegí el aparato', texto: 'Elegí cuál usa la caja y tocá [[Usar en esta caja]]. Cada Clover va con una sola caja.' },
              { titulo: 'Cobrá', texto: 'Elegí Débito o Crédito y tocá **Mandar al posnet**. El importe aparece solo en el Clover, el cliente paga, y la venta se cierra sola.' },
            ] },
            { tipo: 'parrafo', texto: 'Si la caja tiene más de un posnet, al elegir la tarjeta se elige en cuál cobrar. Si el cliente cambia de idea, tocá [[Cobrar de otra forma]].' },
            { tipo: 'nota', variante: 'dato', texto: 'Al anular una venta, lo que entró por Clover se devuelve desde la caja, con el aparato prendido. Para sacarlo de una caja, en Configuración tocá [[Dejar de usarlo]].' },
          ],
        },
        {
          id: 'vender-por-peso', titulo: 'Vender por kilo o por metro', pista: 'fiambre, carne, verdura, pan, cable, dame $5.000 de asado',
          bloques: [
            { tipo: 'parrafo', texto: 'Al tocar algo que va por kilo o por metro, la caja pregunta cuánto. Escribí los gramos (un cuarto son 250), o lo que marca la balanza con su coma, 1,250. O tocá [[Por importe]] y poné la plata: los kilos los calcula sola. Después, [[Agregar a la venta]].' },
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
              { titulo: 'Enseñale una etiqueta', texto: 'En Configuración, en **Balanza e impresora**, leé una con el lector y copiá el número del producto y el peso o el importe que dice impreso. Tocá [[Aprender esta etiqueta]]. Es una sola vez.' },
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
          id: 'usar-cupon', titulo: 'Descontar con un cupón', pista: 'código de descuento, vino con un volante, cupón',
          bloques: [
            { tipo: 'parrafo', texto: 'Con la venta armada, tocá [[Cupón]], escribí el código que dice el cliente y tocá [[Aplicar]]. Se ve cuánto descuenta y en cuánto queda. Para sacarlo, [[Quitar cupón]].' },
            { tipo: 'nota', variante: 'dato', texto: 'Va uno por venta y se calcula al final, después de las promociones y del descuento a mano. El botón aparece si hay algún cupón activo.' },
          ],
        },
        {
          id: 'devolver-parte', titulo: 'Devolver una parte de la venta', pista: 'me devolvió una sola cosa, vino fallado, devolución parcial, reintegro',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Buscá la venta', texto: 'En Ventas, abrila y tocá [[Devolver una parte]].' },
              { titulo: 'Marcá qué devuelve', texto: 'Elegí cada producto y cuántos. La caja calcula cuánto devolverle, con los descuentos que tuvo, y lo podés cambiar.' },
              { titulo: 'Elegí cómo le das la plata', texto: 'En efectivo sale de la caja abierta. Si la venta fue fiada, primero se descuenta de lo que debe.' },
            ] },
            { tipo: 'parrafo', texto: 'Con **Vuelve al stock** prendido se puede volver a vender. Si está roto o vencido, apagalo: queda anotado como merma.' },
            { tipo: 'nota', variante: 'dato', texto: 'Si devuelve todo, conviene [[Anular venta]]. Lo que pagó con tarjeta o QR y se devuelve en parte hay que reintegrarlo por ese medio: acá queda anotado.' },
          ],
        },
        {
          id: 'anular-venta', titulo: 'Anular una venta', pista: 'me equivoqué al cobrar, devolver la plata',
          bloques: [
            { tipo: 'parrafo', texto: 'En Ventas, abrí la venta y tocá [[Anular venta]]. Los productos vuelven al stock, lo fiado se descuenta de la cuenta del cliente y el efectivo sale de la caja abierta. Lo que entró por Mercado Pago, con el QR de la caja o con su posnet, y lo de Nave Point y Clover se devuelve solo; lo del posnet de Payway se devuelve en el aparato, y la caja lo manda; lo demás que se pagó sin efectivo hay que devolverlo por ese medio. Algunas tarjetas se devuelven en el posnet: la caja te avisa. No se puede deshacer. Si la venta ya tiene factura, primero se anula la factura.' },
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
            { tipo: 'parrafo', texto: 'Para cerrarla, tocá [[Cerrar la caja]] y contá el efectivo, billete por billete o escribiendo el total. Recién ahí dice si está justo, si sobra o si falta. Al terminar se puede [[Imprimir el cierre]]. Los de antes están en [[Ver los cierres anteriores]].' },
          ],
        },
        {
          id: 'varias-cajas', titulo: 'Tener varias cajas', pista: 'dos cajeros, supermercado, caja 2',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Creá las cajas', texto: 'En Configuración, en **Sucursales y cajas**, prendé **Tengo más de una caja**, escribí el nombre en **Otra caja** y tocá [[Sumar caja]]. Después, [[Guardar cambios]].' },
              { titulo: 'Decí cuál es cada computadora', texto: 'En cada una, entrá a Caja y elegí en **Este dispositivo es**. Se hace una sola vez.' },
            ] },
            { tipo: 'parrafo', texto: 'Cada caja se abre y se cierra por su lado, con su efectivo. Quien ve los reportes ve en Caja las otras que están abiertas y lo vendido entre todas.' },
          ],
        },
        {
          id: 'sucursales', titulo: 'Tener sucursales o un depósito', pista: 'dos locales, otro local, depósito, galpón, stock por sucursal',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Agregá el lugar', texto: 'En Configuración, en **Sucursales y cajas**, tocá [[Agregar una sucursal o un depósito]]. Si ahí solo se guarda mercadería, prendé **Es un depósito**.' },
              { titulo: 'Decí dónde está cada computadora', texto: 'En cada una, entrá a Caja y elegí en **Este dispositivo está en**. Desde ahí vende con el stock de ese lugar.' },
              { titulo: 'Mandá la mercadería', texto: 'En Pases, tocá [[Pasar mercadería]].' },
            ] },
            { tipo: 'parrafo', texto: 'Los productos, los precios y los clientes son los mismos en todas. El stock, las cajas y la dirección del ticket son de cada una. En Reportes se ve todo junto o una sola.' },
            { tipo: 'parrafo', texto: 'Para cerrar una, tocala y elegí [[Cerrar la sucursal]] o [[Cerrar el depósito]]. Antes hay que pasar su mercadería a otro lado y cerrar su caja.' },
          ],
        },
      ],
    },
    {
      id: 'productos', titulo: 'Productos', resumen: 'Cargar, cambiar precios y llevar el stock.',
      temas: [
        {
          id: 'cargar-producto', titulo: 'Cargar un producto', pista: 'agregar mercadería, cambiar el precio, sin costo, escanear el código con el celular',
          bloques: [
            { tipo: 'parrafo', texto: 'En Productos, tocá [[Producto nuevo]]. Con el nombre y el precio alcanza; el código se lee con el lector o, en el celular, con [[Leer con la cámara]], y la categoría se elige o se escribe una nueva. Para cambiar un precio, tocá el producto. Ahí mismo se le pone la foto, que se ve al vender.' },
            { tipo: 'parrafo', texto: 'Para cargar muchos seguidos, [[Carga rápida]]: un renglón por producto, y al terminar uno se abre el siguiente.' },
            { tipo: 'parrafo', texto: 'En los rubros que pesan o miden, **Se vende** dice si va por unidad, por kilo o por metro: el precio y el stock pasan a ser de eso.' },
            { tipo: 'parrafo', texto: 'El stock es opcional: se prende con **Llevar el stock** y baja solo con cada venta. Cuando llega mercadería se usa [[Sumar]]; para corregirlo, [[Contar de nuevo]].' },
          ],
        },
        {
          id: 'importar-excel', titulo: 'Cargar los productos desde un Excel', pista: 'lista de precios, planilla, subir muchos productos, pasar de otro sistema',
          bloques: [
            { tipo: 'pasos', items: [
              { titulo: 'Bajá la planilla', texto: 'En Productos, tocá [[Importar Excel]] y bajá la planilla para completar, o usá tu propia lista: sirve también la que te manda un proveedor, si las columnas tienen título.' },
              { titulo: 'Completala', texto: 'Hacen falta el nombre y el precio. El código, la categoría, la marca, el costo y el stock son opcionales.' },
              { titulo: 'Subila', texto: 'Arrastrá el archivo o tocá para elegirlo. Antes de guardar te muestra cuáles son nuevos, qué precio cambia y cuáles tienen un problema. Si la lista trae un solo precio, elegís si es lo que cobrás o lo que te cuesta.' },
            ] },
            { tipo: 'nota', variante: 'dato', texto: 'Un producto que ya está se reconoce por el código o, si no tiene, por el nombre. Una celda vacía deja lo que había. Los talles y colores nuevos se cargan desde el producto. Con [[Bajar Excel]] te llevás todos los que tenés.' },
          ],
        },
        {
          id: 'marcas', titulo: 'Ponerles la marca', pista: 'filtrar por marca, qué marca se vende más',
          bloques: [
            { tipo: 'parrafo', texto: 'En el producto, escribí la **Marca**. En Vender se puede buscar por ella, en Productos se filtra, y en Reportes, en Productos, se ve cuál se vende más.' },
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
            { tipo: 'parrafo', texto: 'En Productos, tocá [[Cambiar precios]]. Se escribe el nuevo al lado de cada uno, o se pone un porcentaje y se toca [[Calcular los precios nuevos]]. Con menos adelante, baja. Nada cambia hasta guardar. También se pueden ver todos como planilla de precios, con los íconos de arriba a la derecha.' },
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
      id: 'mercaderia', titulo: 'Stock y compras', resumen: 'Cuánto hay, lo que entra, a quién se le compra y lo que se pierde.',
      temas: [
        {
          id: 'ver-stock', titulo: 'Ver y corregir el stock', pista: 'cuánto queda, qué falta reponer, inventario, por qué bajó el stock',
          bloques: [
            { tipo: 'parrafo', texto: 'En Stock se ve cuánto queda de cada producto y cuánto vale todo lo que hay. Con **Para reponer** quedan los que llegaron al mínimo.' },
            { tipo: 'parrafo', texto: 'Tocá un producto para corregirlo: [[Sumar]] agrega lo que entró y [[Contar de nuevo]] pone lo que contaste. Abajo está cada venta, compra o merma que lo movió, con el día y quién fue.' },
          ],
        },
        {
          id: 'anotar-compra', titulo: 'Anotar una compra', pista: 'proveedor, factura de compra, costo, le debo al proveedor',
          bloques: [
            { tipo: 'parrafo', texto: 'En Compras, tocá [[Anotar una compra]] y cargá qué entró, cuánto y a qué costo. Al guardar sube el stock y queda el costo nuevo.' },
            { tipo: 'parrafo', texto: 'Si el costo cambió, la caja dice a cuánto venderlo para ganar lo mismo: [[Usar ese precio]] lo pone.' },
            { tipo: 'parrafo', texto: 'Si no está paga, apagá **Ya está pagada** y queda lo que le debés a cada proveedor. Cuando pagás, abrí la compra y tocá [[Anotar el pago]].' },
          ],
        },
        {
          id: 'devolver-al-proveedor', titulo: 'Devolverle mercadería al proveedor', pista: 'vino vencido, nota de crédito, saldo a favor, vino de más',
          bloques: [
            { tipo: 'parrafo', texto: 'En Compras, abrí la compra, tocá [[Devolver al proveedor]] y poné cuánto vuelve de cada producto. Baja del stock y se descuenta de lo que le debés.' },
            { tipo: 'parrafo', texto: 'Si ya se la habías pagado, elegí [[Queda a favor]] y se descuenta de lo que le debas de otras compras, o [[Me devolvió la plata]].' },
          ],
        },
        {
          id: 'pases', titulo: 'Pasar mercadería entre sucursales', pista: 'del depósito al local, mandar mercadería, transferencia de stock, remito',
          bloques: [
            { tipo: 'parrafo', texto: 'En Pases, tocá [[Pasar mercadería]]: elegí de dónde sale, a dónde va y cuánto de cada producto. Con [[Guardar el pase]] baja de un lado y sube en el otro.' },
            { tipo: 'parrafo', texto: 'Si te equivocaste, abrí el pase y tocá [[Deshacer]]. En Stock, al tocar un producto se ve cuánto hay en cada lugar.' },
          ],
        },
        {
          id: 'proveedores', titulo: 'Llevar los proveedores', pista: 'a quién le compro, cuánto le debo, teléfono del distribuidor, pagarle al proveedor',
          bloques: [
            { tipo: 'parrafo', texto: 'En Proveedores, tocá [[Proveedor nuevo]] y cargá su nombre y su teléfono. También se crea solo al anotar una compra con un nombre que no estaba.' },
            { tipo: 'parrafo', texto: 'Al abrir uno se ve todo lo que le compraste y cuánto le debés. Con [[Pagarle]] anotás lo que le diste: puede ser una parte, y va cubriendo las compras más viejas.' },
            { tipo: 'nota', variante: 'dato', texto: 'El pago no saca plata de la caja. Si le pagaste con el efectivo del cajón, anotá también el retiro en Caja.' },
          ],
        },
        {
          id: 'gastos', titulo: 'Anotar los gastos', pista: 'alquiler, luz, sueldos, impuestos, cuánto me queda',
          bloques: [
            { tipo: 'parrafo', texto: 'En Gastos, tocá [[Anotar un gasto]], elegí en qué fue y cuánto. En Reportes se resta de la ganancia y se ve cuánto te quedó.' },
            { tipo: 'parrafo', texto: 'Si lo pagaste con la plata de la caja abierta, prendé **Salió del cajón**: queda también como retiro y el cierre da justo.' },
            { tipo: 'nota', variante: 'dato', texto: 'La mercadería para vender no va acá: es una compra. Si la anotás como gasto, se descuenta dos veces.' },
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
      id: 'promociones', titulo: 'Promociones y cupones', resumen: 'Armar un 2x1, la segunda unidad con descuento o un cupón.',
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
        {
          id: 'armar-cupon', titulo: 'Armar un cupón', pista: 'código de descuento, volante, clientes que vuelven, 10% con el código',
          bloques: [
            { tipo: 'parrafo', texto: 'En Cupones, tocá [[Cupón nuevo]]. Poné el código, que es lo que va a decir el cliente, y si descuenta un [[Porcentaje]] o [[Pesos]].' },
            { tipo: 'parrafo', texto: 'Podés ponerle una compra mínima, fechas y cuántas veces se puede usar entre todos los clientes. Para frenarlo un tiempo, abrilo y apagá **Activo**.' },
            { tipo: 'nota', variante: 'dato', texto: 'Si dos cajas usan el último a la vez sin internet, las dos ventas quedan hechas y la segunda lleva un aviso en Ventas.' },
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
            { tipo: 'parrafo', texto: 'Cuando paga, abrí su cuenta en Clientes y tocá [[Anotar un pago]]; puede ser una parte. Con [[Editar]] se le pone un límite: si se pasa, la caja avisa pero deja vender.' },
            { tipo: 'parrafo', texto: 'En la misma ventana, **Compras** muestra todo lo que se llevó, haya pagado o no.' },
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
            { tipo: 'parrafo', texto: 'En Reportes elegí hoy, los últimos 7 días, este mes u otras fechas. En [[Resumen]] está lo vendido, cómo pagaron y quién vendió. Si tenés sucursales, se puede ver una sola.' },
            { tipo: 'campos', items: [
              { label: 'Productos', texto: 'Lo que más se vendió y cuánto dejó, por categoría y por marca.' },
              { label: 'Clientes', texto: 'Quiénes compraron más y cuánto fue fiado.' },
              { label: 'Proveedores', texto: 'Cuánto le compraste a cada uno y cuánto falta pagar.' },
              { label: 'Cajas', texto: 'Cada caja que se cerró: si dio justa, faltó o sobró.' },
              { label: 'Stock', texto: 'Cuánto vale la mercadería y lo que hay y no se vende.' },
            ] },
            { tipo: 'parrafo', texto: 'Con [[Bajar en Excel]] te llevás los números a una planilla.' },
            { tipo: 'parrafo', texto: '**Te queda** es la ganancia de lo vendido, menos lo que se perdió como merma y los gastos que anotaste en esas fechas.' },
            { tipo: 'nota', variante: 'dato', texto: 'La ganancia se calcula con el costo de cada producto. Lo que no tiene costo cargado no se cuenta, y ahí mismo dice cuánto es.' },
          ],
        },
        {
          id: 'facturas', titulo: 'Facturar una venta', pista: 'ARCA, AFIP, factura B, factura C, monotributo, CUIT',
          bloques: [
            { tipo: 'parrafo', texto: 'Es opcional. En Facturas se activa con tu CUIT, siguiendo los pasos que muestra la pantalla. Una vez habilitado, abrí la venta en Ventas y tocá [[Hacer factura]].' },
            { tipo: 'parrafo', texto: 'Para dar marcha atrás, en la misma venta tocá [[Anular factura]]: se emite la nota de crédito. Recién después se puede anular la venta.' },
          ],
        },
      ],
    },
    {
      id: 'equipo', titulo: 'Equipo', resumen: 'Sumar cajeros y elegir qué puede hacer cada uno.',
      temas: [
        {
          id: 'sumar-cajero', titulo: 'Sumar a un cajero', pista: 'empleado, contraseña, que otro use la caja',
          bloques: [
            { tipo: 'parrafo', texto: 'En Equipo, tocá [[Sumar a alguien]] y poné su nombre y su email. Le llega un correo para entrar, y además te aparece su contraseña por si no lo ve: sirve por 24 horas y al entrar elige la suya.' },
            { tipo: 'parrafo', texto: 'Un cajero vende, fía y maneja la caja. No cambia precios, no ve costos y no anula ventas, salvo que se lo permitas. Tocando su nombre se le cambia el rol, se le puede dar otra contraseña con [[Darle otra contraseña]] o [[Sacar]] del equipo. De cada cambio se entera por correo, y lo que vendió queda a su nombre.' },
          ],
        },
        {
          id: 'permisos', titulo: 'Elegir qué puede hacer cada uno', pista: 'que el cajero pueda hacer descuentos, que no vea la ganancia, encargado, roles',
          bloques: [
            { tipo: 'parrafo', texto: 'En Equipo, en **Qué puede hacer cada rol**, tocá un rol y prendé lo que le permitís: hacer descuentos, anular y devolver, cambiar productos y precios, cargar compras, cambiar clientes o ver los reportes. Con **Puede todo** entra también a la configuración.' },
            { tipo: 'parrafo', texto: 'Para que dos personas puedan cosas distintas, tocá [[Rol nuevo]], por ejemplo Encargado, y después elegilo al tocar el nombre de cada una.' },
          ],
        },
      ],
    },
    {
      id: 'cuenta-y-avisos', titulo: 'Tu cuenta y los avisos', resumen: 'Tu contraseña y los correos que te llegan.',
      temas: [
        {
          id: 'mi-cuenta', titulo: 'Cambiar tu nombre, tu email o tu contraseña', pista: 'mi cuenta, perfil, cambiar clave, cambiar mail',
          bloques: [
            { tipo: 'parrafo', texto: 'Tocá tu inicial, arriba a la derecha, y entrá a [[Mi cuenta]]. Ahí cambiás tu nombre, que queda en cada venta que hacés, y tu email, que es con el que entrás. Para la contraseña, tocá [[Cambiar contraseña]]: se cierra la sesión en los otros dispositivos.' },
          ],
        },
        {
          id: 'avisos', titulo: 'Qué avisos llegan y cómo apagarlos', pista: 'correos, notificaciones, vencimientos, falta stock, caja sin cerrar, reporte semanal',
          bloques: [
            { tipo: 'parrafo', texto: 'A la mañana te llega un solo correo con lo nuevo: cajas sin cerrar, cobros para revisar, ventas anuladas, encargos para hoy, productos por vencer y productos para reponer. Los lunes suma el fiado y lo que les debés a los proveedores. Si no hay nada nuevo, no llega.' },
            { tipo: 'parrafo', texto: 'Si una caja cierra con una diferencia de $500 o más, el correo sale en el momento a quienes ven los reportes. Cada persona recibe solo lo que su rol le deja ver.' },
            { tipo: 'parrafo', texto: 'Para apagar los tuyos, entrá a [[Mi cuenta]], en **Qué te avisamos**. Para apagarlos en todo el equipo, en Configuración, en **Avisos**.' },
            { tipo: 'nota', variante: 'dato', texto: 'El reporte de la semana es aparte: llega los lunes por WhatsApp al teléfono del negocio, el que está cargado en Configuración.' },
          ],
        },
      ],
    },
  ],
}
