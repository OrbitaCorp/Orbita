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
              { label: 'Ventas', texto: 'Las ventas de cada día, para verlas, reimprimir el ticket o anularlas.' },
              { label: 'Caja', texto: 'Abrirla, anotar la plata que entra y sale, y cerrarla contando el efectivo.' },
              { label: 'Productos', texto: 'Precios, códigos, categorías y stock.' },
              { label: 'Promociones', texto: 'El 2x1, el 3x2 y la segunda unidad con descuento. Está en los rubros que las usan.' },
              { label: 'Fiado', texto: 'Lo que debe cada cliente y sus pagos.' },
              { label: 'Equipo', texto: 'Quién entra a la caja con su cuenta.' },
              { label: 'Configuración', texto: 'Los datos del negocio, el rubro, las funciones y el ticket.' },
            ] },
            { tipo: 'nota', variante: 'dato', texto: 'Quien es cajero entra directo a Vender y no ve Inicio, Promociones, Equipo ni Configuración.' },
          ],
        },
        {
          id: 'rubros-y-funciones', titulo: 'El rubro y las funciones', pista: 'cambiar de rubro, vendo dos cosas distintas, prender o apagar una función',
          bloques: [
            { tipo: 'parrafo', texto: 'En Configuración, en **Qué vendés**, se elige uno o varios rubros. Cada uno prende las funciones que usa: un kiosco trae el fiado, por ejemplo. Al sacar un rubro se apagan solo las que nada más usaba ese.' },
            { tipo: 'parrafo', texto: 'Ahí mismo se elige cómo se ven los productos al vender: [[En lista]], cómodo con lector, o [[En botones]], para lo que se toca con el dedo.' },
            { tipo: 'parrafo', texto: 'En **Funciones** cada una se prende o se apaga con su interruptor. Las que dicen **En camino para tu rubro** todavía no se pueden usar. Los cambios se guardan con [[Guardar cambios]].' },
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
          id: 'anular-venta', titulo: 'Anular una venta', pista: 'me equivoqué al cobrar, devolver la plata',
          bloques: [
            { tipo: 'parrafo', texto: 'En Ventas, abrí la venta y tocá [[Anular venta]]. Los productos vuelven al stock, lo fiado se descuenta de la cuenta del cliente y el efectivo sale de la caja abierta. Lo pagado con tarjeta, QR o transferencia hay que devolverlo por ese medio. No se puede deshacer.' },
            { tipo: 'parrafo', texto: 'Desde el mismo lugar se puede volver a [[Imprimir ticket]].' },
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
      ],
    },
    {
      id: 'productos', titulo: 'Productos', resumen: 'Cargar, cambiar precios y llevar el stock.',
      temas: [
        {
          id: 'cargar-producto', titulo: 'Cargar un producto', pista: 'agregar mercadería, cambiar el precio, stock',
          bloques: [
            { tipo: 'parrafo', texto: 'En Productos, tocá [[Producto nuevo]]. Con el nombre y el precio alcanza; el código se lee con el lector y la categoría se elige o se escribe una nueva. Para cambiar un precio, tocá el producto.' },
            { tipo: 'parrafo', texto: 'El stock es opcional: se prende con **Llevar el stock** y baja solo con cada venta. Cuando llega mercadería se usa [[Sumar]]; para corregirlo, [[Contar de nuevo]].' },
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
