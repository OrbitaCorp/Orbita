# Facturación electrónica con ARCA

Cada negocio factura con **su** CUIT. Órbita firma con **un solo certificado** (el del CUIT representante) y cada cliente le delega en ARCA el web service "Facturación Electrónica". Conexión directa a WSAA y WSFEv1, sin intermediarios.

## Piezas

| Archivo | Qué hace |
|---|---|
| `arca.config.ts` | Variables de entorno, URLs y tope de consumidor final |
| `soap.ts` | Sobre SOAP, transporte HTTPS y errores (`ArcaError` = ARCA contestó que no; `ArcaNoResponde` = no se sabe) |
| `wsaa.ts` | Login: TRA firmado (CMS) → ticket de 12 h, cacheado en `arca_tickets` |
| `wsfe.ts` | Último autorizado, consultar, pedir CAE, puntos de venta |
| `reglas.ts` | Letra del comprobante, validación del receptor, importes |
| `pdf.ts` | PDF con QR oficial y CAE |
| `arca.controller.ts` | Rutas de Tienda (pedidos), con los permisos `orders.*` |
| `arca-turnos.controller.ts` | Las mismas para Turnos, con el alcance del rol: facturar es de quien cobra (`caja.cobrar`), configurar de quien configura |
| `arca.service.ts` | Emisión, nota de crédito, reintento, verificación y habilitación |
| `punto-venta.ts` | El punto de venta que se le pide a cada negocio: la prueba de que el CUIT es suyo |

## Reglas que no se pueden romper

- **El certificado puede facturar por cualquier CUIT que lo haya delegado.** Por eso ningún negocio usa un CUIT hasta que demuestra que es suyo. Se habilita solo cuando ARCA muestra, para ese CUIT, el punto de venta asignado a ese negocio (`puntoVentaAsignado`): solo quien entra a esa cuenta puede crearlo. Cambiar el CUIT borra la habilitación. El superadmin puede habilitar a mano como respaldo (Superadmin → Negocios → el negocio → Facturación ARCA).
- La delegación del comercio hay que **aceptarla en ARCA** con la clave fiscal del representante (no hay API). Se prueba al guardar, al tocar «Probar conexión con ARCA» y en el cron de cada 5 minutos. El acceso de WSAA dura 12 h y trae las delegaciones que había al pedirlo: una recién aceptada puede tardar unas horas en verse.
- La numeración se serializa por (CUIT, punto de venta, tipo) con un candado en `arca_secuencias`.
- El comprobante se guarda como `PENDIENTE` **antes** de llamar a ARCA. Si no hay respuesta, primero se consulta ese número y recién después se pide otro.
- Un comprobante es de un pedido o de un turno, nunca de los dos (CHECK). Una factura por pedido o turno y una nota de crédito por factura (índices únicos parciales en la migración).
- La clave privada no va al repo ni a los logs. Los logs nunca llevan token, sign ni clave.

## Turnos

Se factura un turno **atendido**, por su precio entero (la seña ya está adentro). Va siempre como servicio (concepto 2), con el día del turno como fecha del servicio. El IVA de un responsable inscripto sale de `arca_config.iva_servicios` (21, 10,5 o exento: en un exento el importe va en `ImpOpEx`); el monotributo emite C y no lo discrimina.

## Avisos

Correo a `ALERTAS_PLATAFORMA_EMAIL` cuando un negocio carga un CUIT nuevo (falta aceptar su delegación), y al dueño cuando queda habilitado.

## Lo que no hace todavía

Notas de débito, logo en el PDF, emisión automática al pagar y reintento por cron (los pendientes se resuelven con «Reintentar» o en la siguiente emisión de la misma numeración).

Puesta en marcha (certificado, secrets y delegaciones): `apps/api/DEPLOYMENT.md` § Facturación ARCA.
