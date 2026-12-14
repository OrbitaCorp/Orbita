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
| `arca.service.ts` | Emisión, nota de crédito, reintento, verificación y habilitación |

## Reglas que no se pueden romper

- **El certificado puede facturar por cualquier CUIT que lo haya delegado.** Por eso ningún negocio usa un CUIT hasta que un superadmin lo habilita (Superadmin → Negocios → el negocio → Facturación ARCA). Cambiar el CUIT borra la habilitación.
- La numeración se serializa por (CUIT, punto de venta, tipo) con un candado en `arca_secuencias`.
- El comprobante se guarda como `PENDIENTE` **antes** de llamar a ARCA. Si no hay respuesta, primero se consulta ese número y recién después se pide otro.
- Una factura por pedido y una nota de crédito por factura (índices únicos parciales en la migración).
- La clave privada no va al repo ni a los logs. Los logs nunca llevan token, sign ni clave.

## Avisos

Correo a `ALERTAS_PLATAFORMA_EMAIL` cuando un negocio carga un CUIT nuevo, y al dueño cuando se lo habilita.

## Lo que no hace todavía

Notas de débito, logo en el PDF, emisión automática al pagar y reintento por cron (los pendientes se resuelven con «Reintentar» o en la siguiente emisión de la misma numeración).

Puesta en marcha (certificado, secrets y delegaciones): `apps/api/DEPLOYMENT.md` § Facturación ARCA.
