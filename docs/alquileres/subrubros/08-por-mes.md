# Por mes: departamentos (`depto-mes`), cocheras y bauleras (`cochera`), oficinas y consultorios (`oficina-mes`)
Estudio del 27/12/2026, solo lectura. Lo que no lleva enlace ni archivo es **criterio propio**. Lo legal es para diseñar el
producto, no asesoramiento: antes de publicar textos de contrato o de deuda, que los mire un abogado.

**En una línea:** por noche se vende una fecha; por mes se administra un **contrato que genera una deuda todos los meses**.
Hoy el código lo trata como una reserva larga. Falta el contrato y falta la cuota: sin eso, lo demás no se sostiene.

## 1. Un día en este negocio
- **Del 1 al 10 de cada mes** es casi todo cobrar: mira el banco y Mercado Pago, adivina de quién es cada transferencia, tacha en
  un cuaderno y escribe por WhatsApp a los que faltan. Los demás días contesta "¿me mandás el recibo?".
- **Antes de cada aumento** (cada 3 o 4 meses, distinto por inquilino) busca el índice, hace la cuenta y avisa. Si se olvida, pierde plata.
- **Depto:** se rompe el termotanque; busca quién lo arregle y discute quién paga. Reenvía expensas y boletas.
- **Cochera:** 20 a 60 clientes de monto chico. "Hay un auto en mi lugar: ¿de quién es esta patente?". Controles perdidos.
- **Oficina o consultorio:** el inquilino pide factura; se reparten luz, limpieza e internet; alguien pide sumar un mes.
- **Cada tanto:** vence un contrato, renueva o busca reemplazo, revisa el estado, devuelve el depósito. Contesta "¿tenés algo libre?".
- **Quien alquila** quiere saber cuánto debe, hasta cuándo, a qué alias, cuándo le aumenta y tener el comprobante.

## 2. Qué ya resuelve Órbita
**En un negocio real: nada propio del alquiler por mes.**
- Los tres rubros no se pueden crear: `apps/web/src/modules/superadmin/negocioAlquileres.ts:12` y
  `apps/api/src/platform/negocios-alquileres.service.ts:22` y `:63`.
- Aunque se cargue `mensual` en una propiedad, el panel y el sitio reales la pasan a "por noche":
  `datos/origen/mapear.ts:292` (`soloPorNoche`), usado en `origen/api.ts:154` y `mapear.ts:487`.
- El servidor solo sabe cobrar noches: `apps/api/src/reservas/dominio/estadia.ts:97` y `reservas.service.ts:238`.

**Solo en la demo** (rutas desde `apps/web/src/modules/alquileres/`):

| Qué | Dónde | Hasta dónde llega |
|---|---|---|
| Precio por mes, mínimo y máximo de meses, depósito | `admin/configuracion/Temporadas.tsx:47-52`, `Reglas.tsx:63-66` | Un precio fijo. Máximo 24 meses (`Reglas.tsx:19`) |
| Alquilar desde el sitio: fecha + meses | `storefront/Home.tsx:337-350`, `Reserva.tsx:443-451` | Con seña, sin revisar a la persona |
| Contrato a mano y su ficha | `admin/Reservas.tsx:750-816` y `:578-690` | Total = meses × precio (`lib/reservas/estadia.ts:192`), sin cuotas |
| Depósito "registrado" | `admin/Reservas.tsx:637` | Un sí o no: sin fecha, medio ni devolución |
| Libre por N meses | `admin/Disponibilidad.tsx:184-259` | Bien; sirve tal cual |
| Palabra "inquilino" | `datos/index.ts:93` | Bien |

**Lo que está mal incluso en la demo:**
1. **"Terminar contrato" marca todo como cobrado.** Llama a `realizar(true)` sin preguntar aunque haya deuda y pone `pagado = total`
   (`admin/Reservas.tsx:609` y `:638`). En un contrato de 12 meses inventa plata. Hay que corregirlo antes de mostrarlo.
2. "Falta cobrar" suma los meses que todavía no vencieron ("mes a mes", `:687`): no dice **quién debe hoy**.
3. "Hoy" llama deuda a lo impago **después de la salida** (`admin/diaDeHoy.ts:35`): un inquilino que debe 3 meses no aparece.
4. Un contrato no se puede cambiar (`seMueve` excluye los mensuales, `:601`): no hay renovación ni extensión.

**Piezas reales que se reusan:** cuenta del cliente (`Customer`), candado por recurso (`reservas/candado.ts`), bloqueos, avisos por
email, Mercado Pago del negocio (`reservas-sena.service.ts`), cron (`internal-cron/`), gastos (`ReservaMovimiento`,
`schema.prisma:4873`, hoy usado por Turnos), facturación ARCA (`src/arca/`, hoy solo pedidos y Turnos) y, como modelo de vencimientos,
Gimnasio (`GimnasioSuscripcion`, `schema.prisma:5133`). Gimnasio guarda períodos comprados, **no deudas**: no alcanza con copiarlo.

### La regla vigente (verificada hoy)
- **Aumentos libres.** Índice y frecuencia los pactan las partes; vale cualquier índice público o privado, en la misma moneda. Se
  puede alquilar en pesos o dólares. Si el índice deja de publicarse, se usa uno oficial similar (art. 1199 del Código Civil, texto del
  [DNU 70/2023](https://www.boletinoficial.gob.ar/detalleAviso/primera/301122/20231221)). El **ICL ya no es obligatorio**; hoy predominan
  2 años en pesos con IPC cada 3 o 4 meses ([La Nación, 30/11/2026](https://www.lanacion.com.ar/propiedades/casas-y-departamentos/alquileres-cual-es-el-aumento-de-los-contratos-que-se-actualizan-en-diciembre-de-2026-nid30112026/)).
- **Sin plazo mínimo.** Vale el que se pacte. Si no se pactó ninguno: 2 años en vivienda permanente, 3 en otros destinos; en lo
  temporal, los usos del lugar (art. 1198, mismo decreto). Varias notas leen esos 2 años como "mínimo": no lo es.
- **Depósito libre** en monto, moneda y forma de devolución; el pago no puede pactarse por períodos menores a un mes (art. 1196).
- **Irse antes:** el inquilino paga el 10 % de lo que faltaba (art. 1221, mismo decreto).
- **Contrato vencido con el inquilino adentro:** no se renueva solo; sigue en los mismos términos hasta que una parte avise de forma
  fehaciente (art. 1218, [LeyFácil](https://leyfacil.com.ar/codigo-civil-y-comercial/articulo-1218/)).
- **Nuevo, Ley 27.831**, vigente desde el 15/12/2026: desalojo más rápido, sobre todo en la Justicia de CABA. En vivienda sigue la
  intimación previa de **10 días corridos**; en oficinas el plazo se puede pactar ([Ámbito](https://www.ambito.com/real-estate/desalojos-expres-que-cambia-inquilinos-y-propietarios-la-nueva-ley-propiedad-privada-n6347601)).
  Tiene que decir el monto y el lugar de pago ([resumen](https://gentilenataliainmobiliaria.com.ar/blog/ley-27831-desalojo-alquileres-que-cambia)). No cambió plazos ni ajustes.
- **Expensas:** la práctica es ordinarias y consumos al inquilino, extraordinarias e impuestos del inmueble al dueño, salvo pacto
  ([El Cronista](https://www.cronista.com/informacion-gral/palo-directo-a-los-propietarios-los-inquilinos-dejaran-de-pagar-estas-expensas-en-octubre)). Hay un proyecto de 2026 que lo cambiaría; sanción **no confirmada**.

### Los índices se pueden bajar solos (probado hoy, gratis y sin clave)
- **ICL:** BCRA, variable 40, diario: `https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/40?desde=…&hasta=…` (01/08/2026 = 35,01).
- **IPC nacional:** `https://apis.datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26` (último: octubre 2026 = 12.785,93).
- **Trampa:** el IPC sale con atraso. El aumento de diciembre usa julio a octubre, no noviembre. Hay que guardar qué meses se usaron
  y dejar corregir el número a mano. El ICL compara dos fechas: 35,01 a 37,90 = +8,25 % (ejemplo de La Nación).

## 3. Qué falta
"API": si alcanza lo que hoy se guarda. D = depto, C = cochera, O = oficina.

| Función | Para | Por qué importa | Quién la tiene | Dato nuevo | ¿API? | Tamaño | Prioridad |
|---|---|---|---|---|---|---|---|
| **Contrato** (inicio, fin o sin fin, precio, día de pago, estado) | D C O | Base de todo | [Forux](https://www.capterra.com/p/10047889/Forux/), [Rents](https://www.capterra.co.uk/software/1110826/Rents) (1) | tabla contrato | No | Grande | Imprescindible |
| **Cuotas del mes y quién debe** | D C O | Es la pregunta de todos los días | [Cocheras Online](https://infonegocios.info/nota-principal/cocheras-online-la-plataforma-cordobesa-que-busca-ser-el-santo-grial-de-los-estacionamientos-todo-en-un-solo-lugar-y-en-todos-lados) (pagos y moras), Forux (1) | cuota: período, vence, conceptos, total | No | Grande | Imprescindible |
| **Pagos de una cuota**, parciales y a cuenta | D C O | Pagan en dos veces o adelantan | Rents (1) | pago: monto, fecha, medio, a qué cuota | No: hay un solo `pagado` por reserva | Medio | Imprescindible |
| **Aumento** por ICL, IPC, % fijo o a mano, con aviso previo | D O (C simple) | Si se olvida, pierde plata | Forux, Rents, [Domus](https://www.capterra.in/software/1236945/Gestion-Domus) (1) | regla, próxima fecha, cada ajuste con su cuenta; tabla de índices | No | Medio | Imprescindible |
| **Aumento masivo de lista** | C | 40 clientes, un solo precio nuevo | no confirmado | ajuste por lote | No | Medio | Imprescindible en C |
| **Recibo** por pago, PDF y WhatsApp | D C O | Lo piden siempre | [Flexy](https://www.iprofesional.com/actualidad/402403-apps-para-alquilar-departamento-a-dueno-directo-en-buenos-aires), Rents (1) | número correlativo, foto del recibo | No | Chico | Imprescindible |
| **Avisar por WhatsApp** al que debe (enlace armado) | D C O | Saca el trabajo incómodo | [Cocheras Online](https://infonegocios.info/nota-principal/cocheras-online-la-plataforma-cordobesa-que-busca-ser-el-santo-grial-de-los-estacionamientos-todo-en-un-solo-lugar-y-en-todos-lados) (link de pago) | última vez avisado | Con cuotas, sí | Chico | Imprescindible |
| **Vencimientos** y renovar | D O (C poco) | Un depto vacío es un mes perdido | [RentAR](https://ar.linkedin.com/in/nicoesquiveljs) (aviso; fuente débil) | contrato anterior | Con contrato, sí | Chico | Imprescindible |
| **Contrato sin fecha de fin** | C (O) | Así funciona una cochera | no confirmado | fin vacío; ocupa hasta que se va | No: `fin` es obligatorio (`schema.prisma:4703`) | Medio | Imprescindible en C |
| **Patente y vehículo**, buscador por patente | C | Saber de quién es el auto | [ParkQR](https://infonegocios.info/default/parkqr-la-solucion-para-digitalizar-estacionamientos-por-80-000-al-mes-le-muestra-al-dueno-todo-lo-que-no-puede-ver) la pide | patentes, marca, modelo | No | Chico | Imprescindible en C |
| **Carga rápida** de lugares ("1 a 40") | C | Nadie carga 40 fichas | criterio propio | sector, número, medidas | Sí (`datos` del recurso) | Chico | Imprescindible en C |
| **Depósito** con entrega y devolución | D O (C a veces) | Es la pelea al irse | [guía Roomix](https://roomix.ai/blog/administracion-propiedades-guia) | monto, moneda, fechas, descuentos con motivo | No | Medio | Útil |
| **Expensas y servicios** en la cuota | D O | El total cambia cada mes | [guía Roomix](https://roomix.ai/blog/administracion-propiedades-guia) (2) | conceptos de la cuota, quién paga cada uno | No | Medio | Útil |
| **Factura ARCA** por cuota, con o sin IVA | O (D C a pedido) | La empresa la exige | Cocheras Online, Rents (1) | CUIT, condición, período; factura unida a la cuota | A medias | Medio | Útil; en O, alta |
| **Recargo por atraso** | D C O | Ordena los pagos | Forux (1) | % o monto, días de gracia | No | Chico | Útil |
| **Mi alquiler** (inquilino): debe, vence, recibos, aumento | D O C | Menos mensajes | Flexy | enlace secreto por contrato | A medias (existe el enlace de reserva) | Medio | Útil |
| **Pagar online** la cuota | D C O | Se registra solo | Cocheras Online, Domus (1) | pago MP unido a la cuota | A medias (hoy solo seña) | Medio | Útil |
| **Reclamos y arreglos** | D O | Hoy se pierden en WhatsApp | Flexy (tickets) | reclamo: foto, estado, costo, quién paga | No | Medio | Útil |
| **Estado al entrar y al salir** (fotos) | D O | Prueba para el depósito | [guía Roomix](https://roomix.ai/blog/administracion-propiedades-guia) | acta con fotos y fecha | No | Medio | Útil |
| **Controles y llaves** entregados | C O (D) | Se pierden y cuestan | [modelo de contrato](https://www.derechoenzapatillas.com/2026/contrato-de-locacion-de-cochera-alquiler-de-garage-modelo/) | tipo, número, entregado, devuelto | No | Chico | Útil |
| **Garante y documentos** | D O | Sin garantía no firma | criterio propio | garante, archivos privados | No | Medio | Útil (dato sensible) |
| **Consulta o visita** en vez de reserva directa | D O | Nadie firma 12 meses por web | criterio propio | consulta | No | Chico | Imprescindible en D y O |
| **Lista de espera** | C | Un garage lleno se llena de la lista | criterio propio | interesado y tamaño | A medias (`ReservaEspera` pide un turno) | Chico | Útil |
| Precios y depósito en dólares | D O | Se pacta seguido | Forux (1) | moneda del contrato y del pago | No: todo es pesos | Medio | Después (guardar `moneda` desde el día 1) |

(1) Según su ficha en el buscador; la página bloqueó la lectura directa, así que el detalle está **no confirmado**.
(2) La guía habla de expensas y servicios al día; no muestra que alguien los sume a la cuota.
Precios vistos: ParkQR $80.000 por mes; Cocheras Online $50.000 + IVA por estacionamiento. Rents dice ser gratis hasta 5 alquileres (1).

### Qué le falta a la API para que sea real
1. **Contrato aparte de `Reserva`**, no una reserva larga. Con la reserva actual: `fin` obligatorio; un solo `pagado` con tope en el total
   (`reservas.service.ts:671`); la seña sale del **total** (`:246`), o sea 30 % de 12 meses; el listado filtra por **fecha de inicio**
   (`:741`) y el panel trae 186 días atrás (`origen/api.ts:42`): **un contrato de hace 7 meses desaparece del panel**.
2. **Tablas** (`businessId` y RLS como las demás): `alquileres_contratos` (inquilino, recurso, inicio, fin o vacío, precio vigente, moneda, día de
   pago, gracia, recargo, regla de ajuste, próximo ajuste, depósito, `datos` con patente o CUIT, estado, contrato anterior);
   `alquileres_cuotas` (período único por contrato, vencimiento, conceptos, total, estado); `alquileres_pagos` (se agregan y se anulan, nunca
   se borran); `alquileres_ajustes` (antes, después, índice, valores y meses usados, aplicado por); `indices_economicos` (global, sin negocio).
3. **Ocupación:** el contrato activo tapa el recurso hasta la **entrega de llaves**, no hasta la fecha de fin (art. 1218). Un bloqueo nuevo de
   origen `CONTRATO`, creado con el candado del recurso: la regla de la base solo protege `reservas`
   (`migrations/20261103120000_reservas/migration.sql:301`), así que hay que probar dos altas a la vez.
4. **Generar cuotas** por cron, una vez al día y repetible sin duplicar; más "Generar ahora". El 31 vence el último día del mes.
   Prorrateo del primer mes: que el dueño escriba el monto, sin inventar una regla.
5. **Bajar índices** una vez al día. Si la fuente falla, el ajuste queda "esperando el dato"; nunca se aplica un número inventado.
   **El aumento lo confirma el dueño**: Órbita propone. No toca cuotas ya emitidas o pagadas.
6. **Deuda = cuotas vencidas menos pagos**, calculada en el servidor. Estadísticas por mes propias (cobrado, por cobrar, vacíos): las actuales
   van por noches.
7. **Habilitar los rubros** en API y Superadmin, dejar de forzar `soloPorNoche` y sumar "Baulera" a `TIPOS_PROPIEDAD` (`datos/index.ts:186`).
8. **Factura:** `ArcaComprobante` admite pedido **o** reserva (`schema.prisma:5302`): sumar la cuota y ampliar el control de la base. El IVA de cada
   destino lo define el contador del dueño: tratamiento de cocheras y oficinas **no confirmado**.

Primera entrega chica y real: puntos 1 a 4 y 7, pagos, recibo y aumento **a mano**. El índice automático puede ir después.

## 4. Módulos propios
**Los tres:** pantalla de inicio **"Cobros del mes"** en lugar de "Hoy"; **Contratos** en lugar de "Calendario"; **Aumentos**; **Vencimientos**.

| | Aparece SOLO acá | Dato que nadie más pide |
|---|---|---|
| **Depto** | Reclamos y arreglos · Expensas y servicios · Estado al entrar y salir · Garante | garante, boletas, inventario |
| **Cochera** | Mapa o lista de lugares · Patentes · Controles entregados · Aumento de lista · Lista de espera | patente, número de lugar, medidas, control |
| **Oficina** | Facturación a la empresa · Gastos compartidos · Puestos o cartel, según el caso | CUIT, condición ante el IVA, destino |

**Sobra y hay que esconder** (`admin/navegacion.ts:107-115`): Hoy (llegan, se van, limpieza), Temporadas y precios (queda un precio por mes en la
ficha), Airbnb, Ganancias de Airbnb, recargo de fin de semana, limpieza, check-in y check-out, noches mínimas, "Gastado" y "Reservas" en
Inquilinos. En cochera y oficina también huéspedes, camas y baños; en cochera, además, ambientes y ropa blanca. El calendario por días queda solo en `depto-mes`,
que por su descripción ("Alquiler temporario mensual", `datos/index.ts:118`) puede mezclar estadías cortas.
En el sitio: el botón de depto y oficina pasa a "Consultar" o "Pedir visita"; cochera puede reservar directo.

## 5. Diferencias entre los tres
**Un motor común y tres conjuntos distintos.** Contrato, cuota, pago, recibo y deuda son iguales. Cambia lo que se hace encima:

| | Depto | Cochera | Oficina |
|---|---|---|---|
| Cuántos | 1 a 10 | 20 a 100 | 3 a 20 |
| Fin del contrato | Con fecha | Suele no tener | Con fecha, se renueva |
| Aumento | Por contrato, índice | A todos juntos | Por contrato, índice |
| La cuota | Alquiler + expensas + servicios | Un solo monto | Alquiler + gastos, a veces IVA |
| Se busca por | Persona | **Patente o lugar** | Empresa |
| Lo que más duele | Aumento y arreglos | Quién no pagó | Factura y vencimiento |
| Cómo se alquila | Consulta, visita, garantía | En el momento | Consulta y visita |

Una **baulera** es una cochera sin patente (medidas, llave, qué guarda): va en el mismo rubro y la patente es opcional según el tipo de lugar.
Cochera **por hora** es otro negocio (ingreso, ticket, barrera, lectura de patentes): no hacerlo. Consultorio **por hora** ya existe (`boxes`).

## 6. Las 3 que haría primero
1. **Contratos y Cobros del mes** (los tres). Al abrir: "Enero: cobraste $2.140.000 de $3.000.000 · 4 te deben". Abajo, primero los atrasados:
   *Juan Pérez · Depto 2 · $520.000 · venció hace 6 días* con **Cobré** y **Avisar por WhatsApp**. "Cobré" pide monto y medio, y ofrece
   el recibo. Sin esto no hay producto.
2. **Aumentos** (depto y oficina, por contrato; cochera, a todos). "En 12 días le toca a Juan Pérez: $700.000 pasa a $756.955 (IPC
   julio a octubre, +8,14 %)". Botones **Aplicar y avisar**, **Cambiar el número**, **Este mes no**. En cochera: "Pasar todas a $95.000 desde febrero",
   con la lista y casillas. Es lo que más plata le hace ganar y se puede explicar en una frase.
3. **Ficha del lugar en Cochera: patente, control y lugar.** Buscador grande arriba: se escribe "AB 123" y sale *Lugar 14 · María López · al
   día · control 0231*. Grilla de lugares numerados: libre, ocupado, debe. Es chica y vuelve útil al rubro frente a un cuaderno.

La cuarta: **Reclamos y arreglos** en depto. Conviene después de "Mi alquiler", porque el inquilino la carga desde ahí.

## 7. Qué no haría
- **Débito automático mensual**, por ahora: primero, que las cuotas estén bien. **Aumentar solo, sin que el dueño confirme:** muchos negocian por debajo del índice y un error se cobra a alguien.
- **Redactar el contrato o la intimación.** Cambian con el destino y la provincia, y la ley es de hace dos semanas. Sí adjuntar el PDF y armar un
  resumen de deuda. El WhatsApp de Órbita debe decir que es un recordatorio, no una intimación.
- **Liquidación a propietarios ni comisión de inmobiliaria:** Forux y Domus ya están ahí; el nuestro alquila lo suyo.
- **Liquidar expensas de un consorcio:** solo anotar cuánto suman a la cuota.
- **Guardar el depósito, cobrar por el dueño o puntuar inquilinos:** plata ajena y datos sensibles. Tampoco lista de morosos compartida entre negocios.
- **Usar el módulo de suscripciones de Gimnasio tal cual:** no guarda deuda ni pagos parciales.
- **Abrir los rubros con "reserva larga" como atajo:** el contrato se perdería del panel a los seis meses y la deuda no existiría.
