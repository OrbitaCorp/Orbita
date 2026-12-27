# Casa de vacaciones, Departamento temporario, Cabañas y Quinta

27 de diciembre de 2026. Leí el código, sin ejecutarlo. No hablé con dueños: lo que dice «criterio propio» es
opinión mía. «Vía buscador» = lo vi en el resumen del buscador; no pude abrir la página.

Rutas cortas: `web/` = `apps/web/src/modules/alquileres/`, `api/` = `apps/api/src/reservas/`.

## 1. Un día en este negocio (criterio propio)

- **8:00** Mira quién se va, quién llega y qué hay que limpiar en el medio. Le escribe a quien limpia.
- **10:00** Recibe la salida: revisa que no falte ni haya nada roto y devuelve el depósito.
- **11:00** Limpian. Avisan que está lista, o que se rompió algo.
- **Mediodía** Contesta consultas: precio, si acepta mascotas, si se puede una sola noche.
- **15:00** Entrega llaves. Repite el wifi, cómo prender el calefón y a qué hora se sale.
- **Tarde** En **cabañas** lleva leña y anota desayunos. En **quinta**, sale el grupo que vino a pasar el día.
- **Noche** Cobra saldos y anota gastos: luz, leña, limpieza, pileta.
- El dueño de una **casa** o un **depto** suele hacer todo a distancia: depende de que otro le avise que está lista.

## 2. Qué ya resuelve Órbita

Los cuatro subrubros se pueden crear como negocio real (`apps/web/src/modules/superadmin/negocioAlquileres.ts`,
`HABILITADOS`). **Hoy son idénticos**: ni siquiera cambian las palabras, los cuatro dicen «propiedad»
(`web/datos/index.ts:111-114`).

**Anda en un negocio real**
- Hoy: llegan, se van, están, señas, saldos y la marca «Recambio» (`web/admin/Hoy.tsx:85-103`).
- Precio por noche, temporadas, fin de semana y limpieza, que cobra el servidor (`api/dominio/estadia.ts:97-107`).
- Mínimo y máximo de noches **por propiedad** (`web/admin/configuracion/Reglas.tsx:70-71`; `api/reservas.service.ts:182-186`).
- Página «Mi reserva» con enlace personal: fechas, dirección, plata, WhatsApp, cancelar (`web/storefront/MiReserva.tsx`).
- Calendario y ganancias de Airbnb; estadísticas; huéspedes con historial (`web/admin/Clientes.tsx`).

**Solo demo**
- Recordatorios y mensajes, datos del negocio y equipo: ocultos en el panel real (`web/admin/navegacion.ts:51`).
- Alquiler por mes con depósito (`web/admin/configuracion/Propiedades.tsx:52`).

**La API lo sabe hacer, pero la pantalla de alojamiento no lo usa**
- **Extras.** El servidor ya suma los de un alojamiento (`api/reservas.service.ts:228-239`). El panel y el sitio los
  apagan a propósito en estadía (`web/admin/Reservas.tsx:776`, `web/storefront/Reserva.tsx:120`).
- **Gastos del negocio.** Existe `GASTO_NEGOCIO` (`schema.prisma:4873-4891`) con sus rutas, y Alquileres no lo muestra.
  No guarda de qué propiedad es.
- **Recordatorio por email** antes de llegar: el envío es de los tres módulos; no hay pantalla para prenderlo.

**Cuatro trampas del código, antes de construir nada**
1. **Guardar una propiedad borra lo que la pantalla no conoce.** `recursoDePropiedad` arma `datos` de cero
   (`web/datos/origen/escribir.ts:15-46`). Todo dato nuevo tiene que sumarse ahí y en `propiedadDeApi`
   (`web/datos/origen/mapear.ts:148`), o se pierde al primer guardado.
2. **`datos` de una propiedad es público** (`api/reservas-publico.controller.ts:90-99`). La clave del wifi, el código
   de la puerta o el inventario **no pueden ir ahí**: los leería cualquiera.
3. **`datos` de una reserva no se edita** una vez creada: solo hay ruta para la nota interna (`PATCH :id/nota`). Además
   sale en la página del huésped (`api/reservas.types.ts:329`), salvo las claves de `api/dominio/datos-del-modulo.ts`.
4. **«Hoy» no muestra llegadas ni salidas de Airbnb**: arma las listas solo con reservas propias
   (`web/admin/diaDeHoy.ts:21-40`). Una lista de limpieza hecha igual se saltearía esas salidas.

## 3. Qué falta

«API»: si alcanza con lo que ya guarda. Todos = los cuatro.

| Función | Subrubro | Por qué importa | Quién la tiene | Dato nuevo | ¿API? | Tamaño | Prioridad |
|---|---|---|---|---|---|---|---|
| **Limpieza**: sucia / lista, quién limpia y aviso por WhatsApp | Todos; más en cabañas | Entre las 10 y las 15 hay que saber si se puede entrar | [Alojando](https://alojando.app/producto/agenda-del-equipo): crea la tarea sola y se confirma por WhatsApp, sin app | Tarea: propiedad, fecha, quién, estado, hora, nota | No | Medio | Imprescindible |
| **Guía del huésped** en «Mi reserva»: cómo llegar, wifi, clave, normas | Todos; más en casa y depto | Evita repetir lo mismo; con llegada autónoma es la llave | [Airbnb](https://es.airbnb.com/help/article/41) la entrega 48 h antes; [Smoobu](https://www.smoobu.com/en/guides/upselling-and-cross-selling/) | Guía **privada** por propiedad y cuándo se muestra | No (trampa 2) | Medio | Imprescindible |
| **Mínimo de noches por fecha** | Casa, cabañas, quinta | 5 en Año Nuevo, 1 en mayo. Hoy es uno solo | [OwnerRez](https://www.ownerrez.com/support/articles/rate-engine): la temporada manda sobre la propiedad | `minNoches` opcional en cada temporada | Se guarda; el servidor no lo lee (`estadia.ts:51-56`) | Chico | Imprescindible |
| **Pasar el día** (sin dormir) | **Solo quinta** | Es otra forma de vender lo mismo | Aviso de Pilar «exclusivamente para pasar el día», 40 personas; otro de Ezeiza, 10 a 19 h ([Mercado Libre](https://inmuebles.mercadolibre.com.ar/quintas/alquiler/alquiler-quinta-con-pool), vía buscador) | Prendido, horario, precio semana y finde, máximo de personas; en la reserva, que es de día | No: exige una noche (`reservas.service.ts:183`) | Medio-grande | Imprescindible en quinta |
| **Extras** al reservar: leña, desayuno, salida tarde, ropa blanca, mascota | Cabañas primero; todos | Plata extra sin más noches | Smoobu: por reserva, persona, noche o ambas | Extras por propiedad; cómo se cobra | Los de monto fijo, sí | Chico (fijo) / medio (por noche o persona) | Imprescindible en cabañas |
| Pedir extras **después** de reservar | Cabañas | La leña se pide estando ahí | Smoobu: quedan «pedidos», sin pagar | Pedido: extra, cantidad, estado | No | Medio | Útil |
| **Depósito**: pedido, recibido, devuelto, retenido y por qué | Quinta y casa; depto | Roturas; en quinta, grupos grandes | [OwnerRez](https://www.ownerrez.com/support/articles/security-deposit-holds): retención en tarjeta y liberación automática | Monto por propiedad; por reserva, estado, montos y motivo | No | Medio | Imprescindible en quinta; útil en el resto |
| **Inventario** y control de salida | Casa, quinta, depto | Sin lista no hay con qué descontar del depósito | En CABA, si se toma depósito hay que entregar inventario ([Ley 6255, art. 14](https://ligadelconsorcista.org/legislacion/ley-no-6255-cabaregulacion-la-actividad-alquiler-temporario-turistico-la-ciudad-autonoma)) | Lista por propiedad; por reserva, faltantes | No | Medio | Útil |
| **Gastos por propiedad** y ganancia | Depto y cabañas; todos | Saber cuál deja plata | [Alojando](https://alojando.app/producto/reportes-y-gastos): ingreso y resultado por alojamiento | De qué propiedad y qué categoría | A medias: guarda el gasto, no la propiedad | Medio | Útil |
| **Datos de los huéspedes** antes de llegar | Depto; opcional en el resto | En CABA hay que registrar datos de cada huésped y cuánto se queda (misma ley; no detalla qué documento) | [Alojando](https://alojando.app/producto/verificacion-de-huespedes): documento y selfie, opcional | Nombre y documento de cada uno, permiso y fecha de borrado | No | Medio | Útil; imprescindible en CABA |
| **Número de registro** en el sitio y en la reserva | Depto en CABA | La misma ley pide incluirlo en avisos y reservas | La exige la ley a las plataformas | Un texto por propiedad | Sí (es público) | Chico | Útil |
| **Reglas visibles**: mascotas, fiestas, visitas, ruido | Quinta, depto | Hay barrios que prohíben eventos (aviso de Ezeiza, vía buscador) | — | Opciones por propiedad y aceptación con fecha en la reserva | La regla sí; la aceptación, solo al crear | Chico | Imprescindible en quinta; útil en depto |
| **Control de personas** | Todos; más en quinta | El servidor no compara huéspedes con el máximo: solo guarda el número | — | Ninguno | Sí; falta la regla | Chico | Útil |
| Precio por persona extra | Cabañas, quinta | «Hasta 4; cada uno más, $X» | No confirmado | Cuántos incluye y cuánto cada extra | No | Medio | Después |
| Arreglos pendientes | Cabañas, quinta | «Pierde la canilla de la 3» | Alojando (en su agenda) | La tarea de limpieza, con tipo «arreglo» | No | Chico si ya hay tareas | Después |

La limpieza y el depósito usan un dato por reserva: conviene **una sola forma de guardar datos internos** del
alojamiento, no una por función.

## 4. Módulos propios

**Base común a los cuatro**: Limpieza, Guía del huésped y mínimo por temporada.

| Subrubro | Prendido de fábrica | Apagado, se puede prender | No se ofrece |
|---|---|---|---|
| **Casa** | Depósito e inventario | Extras, gastos | Pasar el día, número de registro |
| **Depto** | Datos de huéspedes, gastos por depto, reglas del edificio, número de registro (si es de CABA) | Depósito e inventario, extras | Pasar el día |
| **Cabañas** | Extras y pedidos, tablero de limpieza de todas las unidades, gastos | Depósito, inventario, datos de huéspedes | Pasar el día, número de registro |
| **Quinta** | **Pasar el día**, depósito, inventario, reglas de la quinta | Extras, gastos | Número de registro |

**Qué sobra hoy (criterio propio)**
- **Con una sola propiedad** (lo común en casa y quinta): el selector de propiedad y el precio promedio por noche
  *disponible* en primer plano. Depende de **cuántas hay**, no del subrubro. «Qué hay libre» se muestra como «¿Está libre?».
- **Ganancias de Airbnb**: aparece aunque no haya ningún aviso conectado. Mostrarla recién al conectar uno; en
  **quinta** de día es donde menos sirve.
- **Tipo de propiedad**: a los cuatro les ofrece Cochera, Oficina y Local (`web/datos/index.ts:186`). Sacarlos. Y
  «Agregar» siempre propone «Casa»: en cabañas tiene que decir «Cabaña».
- **Comodidades**: «Expensas incluidas» y «Ascensor» solo en depto. Faltan hogar a leña, ropa de cama, juegos,
  cancha y parque cerrado, según el subrubro.
- **«Tu sitio», «Pagos y señas», «Bloqueos»**: no sobran en ninguno.

**Palabras propias**: «casa», «depto», «cabaña», «quinta» en vez de «propiedad». Es el cambio más barato: el
mecanismo existe y otros rubros ya lo usan (`web/datos/index.ts:99-120`).

## 5. Diferencias entre los cuatro

**No alcanza un mismo conjunto, pero tampoco hacen falta cuatro.** Son una base común más llaves:
- **Casa y depto** casi no se distinguen: cambian las reglas del edificio y lo legal de CABA.
- **Cabañas** se separa por cantidad de unidades y servicio: funciona casi como un hotel chico, con recambios
  simultáneos y extras.
- **Quinta** es la única que **vende distinto** (el día, no la noche). Es la única que necesita tocar el motor de reservas.

Conviene una tabla «subrubro → módulos prendidos» y que el dueño pueda cambiarlos: hay cabañas con pileta que venden
el día y quintas que solo alquilan por noche. Entonces «no se ofrece» quiere decir «no se sugiere en el alta».

## 6. Las 3 que haría primero

**1. Limpieza.** La necesitan los cuatro, todos los días, y no la resuelve nada de lo que hay.
*En pantalla:* en «Hoy», una caja «Para limpiar»: «Cabaña Arrayán · sale 10:00, entra 15:00 · Marta», con los botones
«Avisar por WhatsApp» y «Ya está lista». Incluye las salidas de Airbnb. La fila de quien llega dice «Lista» o «Falta limpiar».
*Primera versión:* marca el dueño; el enlace para que marque quien limpia va después.

**2. Guía del huésped.** La página y su enlace ya existen; reduce los mensajes repetidos.
*En pantalla:* el dueño completa «Cómo llegar», «Wifi», «Cómo entrar», «Normas» y «Teléfonos», y ve cómo queda. El
huésped la ve en «Mi reserva». El wifi y la clave aparecen 48 h antes y con el saldo pago; hasta entonces dice
«Vas a ver la clave el jueves». Si el saldo se cobra al llegar, el dueño puede mostrarla igual.

**3. Mínimo por temporada y extras de monto fijo.** Son las dos más chicas: el dato entra en lo que ya se guarda.
*En pantalla:* en cada temporada, un campo «Mínimo de noches» (vacío = el de siempre); el calendario del sitio explica
«En estas fechas, 5 noches o más». Si la estadía toca dos temporadas, vale el mínimo mayor (OwnerRez deja elegir
entre eso y mirar solo la llegada). Y «Extras» en el menú: «Leña $8.000», «Salida tarde $15.000», para marcar al reservar.
*Ojo:* la salida tarde no puede venderse sola si ese día entra otro. En la primera versión, «a confirmar por el dueño».

**Para quinta, «Pasar el día» va cuarta** y con diseño propio. Lo que ya se ve en el código:
- El motor guarda inicio y fin con hora, y una reserva de 10 a 19 ya taparía esa noche en el calendario
  (`api/disponibilidad.service.ts:261-271`). Eso ayuda.
- Pero el precio, el mínimo, las pantallas («entrada» y «salida») y las estadísticas suponen noches.
- El calendario que lee Airbnb ya exporta como ocupado un día que empieza y termina en la misma fecha
  (`api/calendarios/reservas-calendarios.service.ts:336-340`). Falta probarlo.
- Regla simple para empezar: el día ocupa también esa noche. Vender las dos a grupos distintos, después.
- Mientras tanto, una quinta que vende el día **no está bien atendida**: conviene decirlo al darla de alta.

**Dato nuevo que piden:** tareas de limpieza; guía privada por propiedad, fuera de `datos` público; `minNoches` en la
temporada; `extras` en la propiedad. Las dos primeras necesitan migración; las otras dos, no.

## 7. Qué no haría

- **Retener el depósito en la tarjeta.** No confirmé que Mercado Pago lo permita durante toda una estadía. Alcanza con anotarlo.
- **Sacar foto del documento o selfie.** Son datos delicados y para el dueño chico es demasiado: nombre y número, y
  borrarlos solos después de un plazo. Antes de hacerlo, revisar la norma de cada lugar con alguien que sepa.
- **Cerraduras inteligentes, portal de propietarios y precios automáticos.** Ya descartados en los estudios previos.
- **Stock de leña o de sábanas.** El inventario es una lista para controlar la salida, no un depósito.
- **Un panel distinto por subrubro.** Cuatro copias se desactualizan: una base con llaves.
- **Contrato con firma digital.** Alcanza con aceptar las reglas al reservar y guardar la fecha.

**Sin confirmar:** cuántas quintas trabajan de día; si otros sistemas locales cobran por persona extra; qué piden las
provincias fuera de CABA; y qué exige hoy la reglamentación de CABA sobre los datos del huésped (leí la ley en un
sitio de terceros, no el texto oficial ni la [Resolución 8/2025](https://boletinoficial.buenosaires.gob.ar/normativaba/norma/776012)).
