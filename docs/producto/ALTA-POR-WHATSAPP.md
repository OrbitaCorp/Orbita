# Alta de tiendas por WhatsApp

> Plan por etapas. Estado: **Etapas 1 y 2 hechas** (08/12/2026), **apagadas** hasta prenderlas en Superadmin →
> Marketing → WhatsApp → «Crear tiendas por WhatsApp». La API todavía no está desplegada: sale junto con lo demás.
> Rama de trabajo: `feat/alta-whatsapp`.
>
> Dónde está la Etapa 1: `apps/api/src/marketing/whatsapp-ventas/alta/` (charla, textos y rubros),
> `SubscriptionsService.crearNegocioDePrueba` (tienda + prueba), `AuthService.crearAccesoPorWhatsapp` (link para elegir
> la contraseña), migración `20261208130000_alta_por_whatsapp`, variables `ALTA_WHATSAPP_DIAS_PRUEBA` y
> `ALTA_WHATSAPP_TOPE_DIARIO` (`deploy/env-vars.yaml`). Tests: `test/unit/alta-whatsapp.unit-spec.ts` y
> `test/subscriptions-prueba-gratis.unit-spec.ts`.
>
> Rubros que el alta NO crea (18/12/2026): Turnos, Gimnasio y Alquileres son módulos aparte. Si la persona pide uno
> (lo nombra, lo cuenta en "¿qué vendés?" o lo marca la IA con `[OTRO_RUBRO:…]`), Orbi no arranca una tienda: le dice
> que por ahora desde el chat se crean tiendas online, pasa la charla al equipo (DERIVADO) y manda un correo a la lista
> de avisos del super panel con quién es, su número, el rubro y lo que escribió. Código: `OTROS_RUBROS` y
> `otroRubroMencionado` en `alta/rubros.ts`, `pedidoDeOtroRubro` en `whatsapp-ventas.service.ts`. "Destinos" cuenta como
> turismo ("una tienda de destinos").
>
> Con Turnos abierto en Superadmin → Wizard, Turnos deja de estar en esa lista: quien da turnos se arma su página de
> reservas en la misma charla. Gimnasio y Alquileres siguen igual.
>
> **Turnos por WhatsApp** (18/12/2026, en local, sin publicar): con Turnos abierto en Superadmin → Wizard, la misma
> charla crea también un negocio de Turnos con su página de reservas. Ver [§ Turnos por WhatsApp](#turnos-por-whatsapp).
>
> Antes de la Etapa 3: la rama `feat/kit-difusion` (sin publicar) trae las migraciones
> `whatsapp_numeros_del_dueno` y `whatsapp_dueno_carga_de_productos`, ya aplicadas en dev. Mirar qué hacen antes de
> diseñar la vinculación del número del dueño, para no duplicarlo.

> **Alta corta desde la muestra** (23/12/2026): quien aceptó la tienda de muestra que se le armó con sus fotos solo elige la
> dirección, deja su email y acepta los términos; el nombre, el rubro y los productos salen de la muestra
> (`empezarDesdeMuestra` en el alta y `muestra/traspaso.ts`). Ver `docs/marketing/CAPTACION-WHATSAPP.md` § La muestra con sus fotos.

## La idea

El alta web pide muchos pasos y mucha gente abandona antes de terminar. La propuesta es que alcance con escribirle al
**WhatsApp de la empresa** y que **Orbi cree la tienda en la charla**: unas pocas preguntas, casi todas con botones, y
al final la tienda queda publicada con su link.

- La tienda se crea **antes de cobrar**: el dueño tiene **25 días gratis** para verla y usarla.
- **Desde el primer mensaje** se le dice que tiene 25 días gratis y cuánto va a pagar después. Si hay una campaña
  activa, se le muestra el precio de la campaña.
- Al terminar la prueba le llega por WhatsApp el **link de pago**, el de Mercado Pago que funciona con cualquier cuenta.
- Más adelante: **cargar productos con una foto** y **editar precios y stock por chat**.

## Lo que ya existe y se reutiliza

| Pieza | Dónde está | Para qué sirve acá |
|---|---|---|
| Orbi atendiendo el número de la empresa | `apps/api/src/marketing/whatsapp-ventas/` | Ahí entra la opción "Crear mi tienda" y desde ahí se deriva al alta |
| Mensajes con botones y listas | `interactivoDe()` en `whatsapp-ventas.service.ts` | Cada paso del alta se responde tocando |
| Creación del negocio | `OnboardingService.registerBusiness` / `updateDraft` / `checkSubdomain` / `suggestSubdomains` / `checkEmail` | Lo mismo que usa el alta web |
| Alta completa (negocio, configuración, suscripción y publicación) | `SubscriptionsService.confirmAndCreate` | Se separa en una función que usen la web y WhatsApp |
| Cortesías (gratis por un tiempo, con vencimiento) | `Subscription.origin = COMP`, `CORTESIA_VENTANA_PAGO_DIAS = 3` | La prueba de 25 días es una cortesía con vencimiento |
| Precio de campaña congelado para una cortesía | `campaignId` / `frozenAmount` / `frozenChargesLeft` + `congelamientoPendiente()` | Al pagar, se cobra el precio de la campaña (como en «Primeros 30») |
| Precios y campaña vigente | `SubscriptionsService.ofertaPublica()` | Los textos de Orbi salen de ahí, nunca escritos a mano |
| Link de pago con cualquier cuenta de MP | `activatePlan()` (crea un plan de MP); se confirma por webhook y por el cron (`confirmPlanActivation`) | Se puede mandar por WhatsApp sin que el dueño entre al panel |
| Links para elegir la contraseña | `password_reset_tokens` + `/restablecer-contrasena` | Primer ingreso al panel sin escribir la contraseña en el chat |
| Plantillas de WhatsApp creadas por la API | `asegurarPlantillaRecordatorio()` / `enviarPlantilla()` | Avisos fuera de la ventana de 24 h (fin de la prueba) |
| Fotos que llegan por WhatsApp | `descargarImagen()` en `whatsapp.service.ts` | Etapa 3 |
| Escaneo de productos con IA | `ProductAiService.scanProductImage()` | Etapa 3 |
| Acciones de Orbi sobre productos | `apps/api/src/orbi/tools/` + `permisos-orbi.ts` | Etapa 4 |

**Diferencias con el alta web que hay que tener en cuenta:**
- El alta web **cobra el primer mes al empezar**: el negocio se crea recién cuando Mercado Pago confirma el pago. Por
  WhatsApp se crea primero y se cobra a los 25 días. Hay que decidir si la web también pasa a 25 días gratis
  (decisión D5).
- La aceptación de los Términos **no se guarda hoy en ningún lado**: en la web es solo un tilde. Por WhatsApp se
  guarda con fecha, versión y número.
- La cuenta del dueño **exige email** (`Member.email` es obligatorio): el email se pide en la charla.
- Los rubros de tienda son **28** (`subrubrosTienda.ts`) y una lista de WhatsApp acepta hasta 10 filas, así que el
  rubro se pide en texto libre y la IA lo traduce.

---

## Etapa 0: medir el alta web (chica, antes o en paralelo)

**Objetivo:** saber en qué paso se cae hoy el alta web, para comparar después con WhatsApp.

- Revisar los eventos que ya se registran (`track('checkout_start', …)` y los de cada paso) y armar el embudo por
  paso: módulo → qué vendés → negocio → ubicación → cuenta → pago → pago confirmado.
- Si falta algún evento, sumarlo. No hace falta cambiar ninguna pantalla.

**Terminado cuando:** hay un número por paso de las últimas semanas. Si la gente se cae en el **pago**, WhatsApp con
prueba gratis ataca justo eso. Si se cae antes, también ayuda, porque la charla es más corta.

---

## Etapa 1: crear la tienda por WhatsApp (el núcleo)

### La charla, paso a paso

Para cada paso: lo que manda Orbi, lo que puede contestar la persona (botones o texto) y qué pasa con la respuesta.

**0. Cómo se arranca.** En el menú del bot de ventas se suma el botón **"Crear mi tienda"**, y la IA lo ofrece
cuando alguien escribe cosas como "quiero abrir mi tienda" o "¿cómo me registro?".

**1. Presentación con las condiciones.** Orbi explica que en 2 minutos arma la tienda y la deja publicada, que son
**25 días gratis**, sin tarjeta, y cuánto sale después. Si hay campaña, la nombra con su precio, por cuántos meses y
que los lugares son limitados.
- Botones: "Empezar" / "Tengo dudas".
- "Tengo dudas" vuelve al bot de ventas de siempre.

**2. Nombre del negocio.** "¿Cómo se llama tu negocio?"
- Responde con texto libre.
- Orbi valida el largo, chequea las palabras prohibidas y propone el link con `suggestSubdomains` + `checkSubdomain`.

**3. Link de la tienda.** "Tu tienda va a estar en `nombre.orbita.site`. ¿Te gusta?"
- Botones: "Sí" / "Quiero otro".
- Si elige otro, lo escribe y Orbi lo valida con `checkSubdomain`.

**4. Qué vende.** "¿Qué vendés? Contámelo como quieras."
- Responde con texto libre ("ropa de mujer y accesorios").
- La IA lo traduce a 1 a 3 rubros de la lista cerrada de `subrubrosTienda.ts` y Orbi pide confirmación con botones:
  "Sí" / "Elegir de la lista".
- "Elegir de la lista" muestra los 9 rubros más comunes más "Otro". "Otro" queda como "De todo un poco".

**5. Cómo vende.** "¿Querés que te compren con carrito y pago online, o solo mostrar los productos y que te
consulten?"
- Botones: "Carrito y pago" / "Solo catálogo". El mensaje explica qué es cada una (24/12).
- Se guarda como `mode` FULL o SHOWCASE. Ver la decisión D3.

**6. Email.** "¿A qué email te mandamos los avisos de tu cuenta?"
- Responde con texto libre.
- Se valida el formato y `checkEmail`. Si ya tiene cuenta, se le pasa el link para entrar y se corta acá.

**7. Términos.** "Para crearla tenés que aceptar los Términos y la Privacidad: orbita.site/terminos ·
orbita.site/privacidad"
- Botones: "Acepto" / "Ahora no".
- Se guarda la fecha, la versión de los Términos y el número.

**8. Creación.** "Creando tu tienda…" (indicador de "escribiendo").
- Se crea el negocio, la suscripción de prueba y se publica la tienda (detalle abajo).

**9. Listo.** "¡Listo! Tu tienda ya está online: {link}. Entrá a tu panel y elegí tu contraseña: {link de un solo uso}.
Tenés 25 días gratis, hasta el {fecha}. Después sale {precio}/mes {si hay campaña: "por {n} meses, precio de
lanzamiento"}."
- Botones: "Cómo cargo productos" / "Tengo dudas".

**Reglas de la charla:**
- **Los pasos fijos van con botones; la IA se usa solo para el nombre y para traducir "qué vendés" a rubros.** Así
  baja el costo y se evitan malentendidos.
- **Se puede retomar:** el estado se guarda en la base. Si vuelve a escribir dentro de la ventana de 24 h, sigue
  donde quedó.
- **Se puede cancelar en cualquier paso** con "cancelar" o "salir".
- **Nada de contraseñas en el chat.** El primer ingreso es con un link de un solo uso de `password_reset_tokens`
  (vencimiento de 72 h, a decidir), que lleva a `/restablecer-contrasena` en el subdominio de la tienda.
- **Lo que no se pregunta** (logo, dirección, medios de pago, horarios) se completa después en el panel. El tutorial
  de primeros pasos ya guía eso.
- **Si en algún paso no entiende dos veces seguidas**, pasa a una persona (`derivar()`, como hoy).

### Backend

1. **Tabla nueva `AltaWhatsapp`** (migración aditiva con RLS, como `marketing_whatsapp_bots`): `id`, `waId`,
   `conversationId`, `paso`, `datos` (Json: nombre, subdominio, rubros, modo, email), `terminosAceptadosAt`,
   `terminosVersion`, `estado` (EN_CURSO / CREADA / CANCELADA / ABANDONADA), `businessId?`, `memberId?`, `createdAt`,
   `updatedAt`, `creadaAt?`. Índice por `waId`.
2. **`AltaWhatsappService`** (`apps/api/src/marketing/whatsapp-ventas/alta/`): una máquina de estados, un método por
   paso, con validaciones y textos en un archivo aparte (`textos.ts`) para poder ajustar el tono sin tocar la lógica.
3. **Ruteo.** En `WhatsappVentasService.atenderCliente`, si ese `waId` tiene un alta `EN_CURSO`, el mensaje lo atiende
   `AltaWhatsappService`. Si no, lo atiende el bot de siempre, que ahora suma el botón "Crear mi tienda".
4. **Una sola forma de crear negocios.** Se extrae de `confirmAndCreate` una función `crearNegocioDesdeAlta(cuenta,
   wizard, suscripcion)` (registerBusiness → updateDraft → updateConfig → suscripción → syncAddonAvanzado → publish).
   La usan el alta web paga, el alta web gratis (código del 100%) y WhatsApp. Es el cambio más delicado de la etapa:
   la cubren los tests actuales de `confirmAndCreate` más tests nuevos.
5. **Prueba gratis.** `crearPruebaGratis(businessId, { dias: 25 })`: suscripción `origin: COMP`, `planActive: true`,
   `plan: 'mensual'` (o el que se decida en D2), `currentPeriodEnd = hoy + 25 días`. Si hay campaña pública vigente:
   `campaignId`, `frozenAmount` y `frozenChargesLeft = months`, igual que se cargó a mano para «Primeros 30». El lugar
   de la campaña se ocupa según la decisión D1. Los días de prueba van en `deploy/env-vars.yaml`
   (`ALTA_WHATSAPP_DIAS_PRUEBA=25`), no en el código.
6. **Cuenta sin contraseña elegida.** `registerBusiness` exige una contraseña de al menos 8 caracteres. Se le pasa el
   hash de una contraseña aleatoria que nadie conoce (`passwordHashPrevio`, que ya existe para esto) y el dueño
   elige la suya con el link del paso 9.
7. **Frenos contra el abuso:**
   - una prueba por número de WhatsApp y una por email;
   - un tope global de altas por día (`ALTA_WHATSAPP_TOPE_DIARIO`, por ejemplo 30) que, al llegar, deriva a una
     persona;
   - nombres con palabras prohibidas rechazados;
   - las tiendas nuevas pasan por la misma moderación del directorio que hoy.
8. **Aviso al equipo:** un mail a `correosAviso` (los mismos del bot) con "Se creó {tienda} por WhatsApp".
9. **Textos de los mails de cortesía.** Hoy dicen "Tu período de cortesía". Para una prueba gratis tienen que decir
   "Tu prueba gratis" (`notifications.service.ts`). Se distingue porque el negocio tiene un `AltaWhatsapp` con estado
   CREADA, o con un campo nuevo `Subscription.esPrueba` si conviene que sirva también para la web.

### Panel y superadmin

- **Superadmin → Negocios:** una marca "Alta por WhatsApp" y el día en que vence la prueba.
- **Superadmin → Marketing → WhatsApp:** un contador de altas iniciadas, creadas, canceladas y pagadas en los
  últimos 7 o 30 días.
- **Panel del dueño → Suscripción:** "Prueba gratis hasta el {fecha}" y lo que va a pagar después. Si se toca esa
  pantalla hay que actualizar el manual (`contenido.ts` + `pnpm manual:generar`); recordar que cambiar el manual de
  Suscripción obliga a regrabar `orbi-turno-grabado`.

### Tests

- Unitarios: la máquina de estados (cada paso, retomar, cancelar, errores), `crearPruebaGratis` con y sin campaña,
  la regla de una prueba por número y por email, y el tope diario.
- Los tests guardianes de siempre: `aislamiento-consultas` (toda consulta filtra por negocio o lleva su justificación)
  y `platform.rol-marketing` (si se suma un controlador).
- Un e2e contra **dev**: alta completa → negocio publicado → suscripción COMP a 25 días.

**Terminado cuando:** desde un número de prueba se crea una tienda de punta a punta en dev y en producción, aparece en
el superadmin y el dueño entra al panel con el link.

---

## Etapa 2: fin de la prueba y cobro (hecha 08/12/2026)

**Objetivo:** que pagar sea tan fácil como fue crear la tienda.

**Decisión del usuario (08/12):** los avisos de vencimiento van **por email**, no por WhatsApp, para no pagar
plantillas. Esos emails ya existían para toda cortesía (`processLifecycleNotices`: 7, 4, 2 y 1 días antes, al vencer,
a mitad de la gracia y al pausar). Desde el 14/12 el aviso previo es uno solo, el último día, cuando ya se puede pagar
(los anteriores mandaban a pagar antes de que el link lo permitiera).

**Cambio (11/12/2026, decisión del usuario):** los emails quedan como avisos preventivos y por WhatsApp sale **un solo
mensaje, el día que se terminan los días gratis** (punto 6).

1. **Link de pago que no pide sesión ni vence:** `orbita.site/activar/{token}`. El token es el id del negocio firmado
   con HMAC (`SubscriptionsService.linkDeActivacion`); no se guarda en la base. La página
   (`apps/web/src/pages/activar/[token].tsx`) muestra hasta cuándo es gratis y deja elegir **Base o Base + Avanzado**
   con su precio (y el de la campaña). En los últimos 3 días de la prueba, o ya vencida, el botón lleva a Mercado
   Pago (`activatePlan`); antes, solo guarda el plan elegido (`changePlan`). La confirmación es la de siempre
   (webhook, cron y `/onboarding/plan-activado`). Solo vale para suscripciones `esPrueba`.
2. **Los emails de vencimiento de una prueba llevan ese link** en vez del panel (`urlParaActivar`): el dueño que creó
   la tienda por WhatsApp quizás nunca eligió su contraseña. Las cortesías comunes siguen yendo al panel.
3. **"Quiero pagar" en el chat:** si escribe eso (o "link de pago", "activar mi plan"…) desde el número con que creó
   la tienda, Orbi le contesta con el mismo link. Es una respuesta a su mensaje: texto común, sin plantilla.
4. **Charla abandonada (19/12):** a quien preguntó algo, Orbi le contestó y no escribió más le llega **un solo** mensaje
   para retomar, uno por charla para siempre. Habla de lo que quedó pendiente: si dejó el alta por la mitad, "¿Seguimos
   con tu tienda?" y la pregunta donde quedó; si vio la demo, los precios o la presentación, sobre eso; si preguntó otra
   cosa, lo escribe la IA. Sale entre las 9 y las 21, tras 4 h de silencio y dentro de las 24 h de WhatsApp (sin
   plantilla ni costo). No va si la persona se despidió o dijo que no, si ya tiene su tienda o si la charla la tiene el
   equipo. Lo manda el cron de 5 minutos (`WhatsappVentasService.retomarCharlas`, piezas en `seguimiento.ts`). Si el
   equipo dijo en la charla que es de traslados, Orbi deja de hablarle de "tienda" y le confirma el rubro.
5. **Cierre del alta (pedido del usuario 08/12):** al crear la tienda Orbi manda:
   - un **resumen**: link de la tienda, rubro, carrito o catálogo, email de la cuenta, hasta cuándo es gratis y cuánto
     sale después;
   - el **acceso al panel**: usuario, link para elegir la contraseña (72 h), dónde entrar después y cómo pedir otro
     link;
   - **el primer paso, y nada más** (24/12): "¿Te parece si comenzamos a cargar tus primeros productos?". Antes iba la
     lista completa y encima la oferta de diseños, y abrumaba. Orbi acompaña de a un paso: 1) 3 productos, por el chat
     o por el panel; 2) confirmar el email con un código que se pega en el chat; 3) el diseño; 4) con carrito, cómo
     cobra (el alias se carga por el chat; Mercado Pago se conecta en el panel). El siguiente llega cuando el anterior
     está hecho, y lo que hizo desde el panel cuenta. Escribir "seguir" retoma. Textos en
     `src/whatsapp/whatsapp-dueno-pasos.ts`; el estado, en `WhatsappOwnerNumber.primerosPasos`.
   - **Links directos (24/12):** cuando algo se hace en el panel, Orbi manda el link de esa pantalla
     (`src/orbi/whatsapp/links-del-panel.ts`). Si la persona no había entrado, el login la devuelve ahí
     (`apps/web/src/lib/auth/volverAlPanel.ts`), con contraseña, con Google o eligiendo espacio.
   - **Si deja de contestar, Orbi sigue al día siguiente** desde las 9: le dice qué hizo ya (mirando la tienda, así que
     cuenta lo del panel) y le manda el paso que falta. Si escribió antes de las 10:30, le escribe ese mismo día desde
     las 18, porque a la mañana siguiente ya vencieron las 24 h de WhatsApp. Uno por cada vez que deja de contestar y
     hasta dos por el mismo paso (`WhatsappVentasService.seguirPrimerosPasos`, cron de 5 minutos).

6. **El día que termina la prueba, un WhatsApp** (`WhatsappVentasService.avisarPruebasVencidas`, cron de 5 minutos): al
   número con que creó la tienda, con los botones "Quiero pagar" y "No quiero pagar".
   - **"Quiero pagar"** contesta con el link de activación. **"No quiero pagar"**, que no se le cobra nada, hasta cuándo
     queda online y que no se borra nada. Se reconocen por el texto (`alta/pago.ts`), que también entiende otras formas
     de pedirlo ("¿cómo hago para pagar?", "se me venció la prueba"). Los botones se contestan aunque la charla la tenga
     el equipo o el dueño tenga un producto a medio cargar.
   - Va con la plantilla `orbita_prueba_vencida` (UTILITY). Se pide sola a Meta apenas se despliega, con el bot prendido y
     un número conectado; hasta que la aprueben no sale nada y quedan los emails. Meta no la cobra si el dueño escribió en
     las últimas 24 h.
   - Sale de 9 a 21 h: si la prueba vence de noche, a la mañana siguiente. Uno por vencimiento (queda en
     `altas_whatsapp.datos.avisoVencida`), con hasta 3 intentos si Meta falla y nunca pasados 3 días.
   - No se manda a quien ya pagó, ni a un número que está conectado a Órbita como WhatsApp de una tienda.
   - **Desde el 29/12/2026 lo reemplaza otro aviso** (`AvisoPagoWhatsappService`, plantilla `orbita_pagar_plan`): le llega
     a todo el que paga a mano, haya creado la tienda por WhatsApp o por la web, con el botón "Pagar ahora", que abre el
     link de pago sin iniciar sesión. Prueba o cortesía, en las últimas 24 horas; suscripción sin débito automático, apenas
     vence. Uno por vencimiento (`cron_runs`, job `aviso-pago`). El de este punto sale solo hasta que Meta apruebe ese.
   - Si quien escribe "quiero pagar" maneja una tienda que no es una prueba, el link es el de Suscripción de su panel.

**Falta probar con datos reales:** el recorrido entero en dev con un número de prueba, y un pago real con el link.

---

## Etapa 3: cargar productos con una foto (mediana o grande)

**Objetivo:** que el dueño mande una foto y un texto ("remera negra 15000, talles S M L") y el producto quede cargado.

1. **Vincular el número del dueño con su negocio.**
   - Los que se dieron de alta por WhatsApp ya quedan vinculados.
   - Los de la web lo hacen desde el panel con "Vincular mi WhatsApp": el panel muestra un código de 6 dígitos y el
     dueño se lo manda al número de Órbita, lo que prueba que el número es suyo.
   - Tabla `DuenoWhatsapp`: `waId` único, `memberId`, `businessId`, `verificadoAt`, `desvinculadoAt?`.
2. **Ruteo:** si el número es de un dueño vinculado, el mensaje no lo atiende el bot de ventas sino un servicio nuevo,
   `OrbiDuenoService`.
3. **Las fotos tienen que llegar a Orbi.** Hoy `MensajeEntrante` solo trae texto (`esTexto: false` para imágenes).
   Hay que sumar `imagen` (id de Meta o URL ya guardada por `descargarImagen`).
4. **Del mensaje al producto:**
   - foto → `scanProductImage` (nombre, categoría, descripción);
   - la IA saca del texto el precio, las variantes y el stock;
   - se crea el producto **en borrador** y Orbi muestra el resumen con botones "Publicar" / "Cambiar algo" /
     "Descartar".
5. **Fondo:** se ofrece sacarlo si el plan lo incluye (hoy es parte de Avanzado; ver D2 para la prueba).
6. **Costos:** cada foto consume el cupo de Orbi del negocio (`orbi/cupo/`). Si se agota, Orbi lo dice y manda a
   cargar desde el panel.

**Terminado cuando:** un dueño vinculado manda 3 fotos y las 3 quedan publicadas en su tienda sin entrar al panel.

---

## Etapa 4: editar la tienda desde el chat (mediana)

**Objetivo:** "subí 10% todo lo de remeras", "no tengo más la campera azul", "¿cuánto vendí hoy?".

1. `OrbiDuenoService` usa **las mismas herramientas de Orbi del panel** (`orbi/tools/`): buscar producto, cambiar
   precio, cambiar stock, pausar o publicar, ajustar precios por categoría, y consultas de ventas y pedidos. Se
   aplican los mismos permisos (`permisos-orbi.ts`) según el rol del miembro.
2. **Toda escritura pide confirmación con botones** y muestra el antes y el después. Las acciones masivas muestran
   cuántos productos tocan.
3. **Queda registrado** en el historial de cambios con origen "WhatsApp".
4. **Más adelante:** aviso de pedido nuevo por WhatsApp al dueño (requiere otra plantilla).

**Terminado cuando:** las cuatro frases de ejemplo funcionan de punta a punta con confirmación y quedan en el
historial.

---

## Etapas 3 y 4 como quedaron: «la tienda por WhatsApp» (hecha 09/12/2026)

El dueño le escribe **al número de Órbita** (el mismo del alta) y maneja su tienda desde ahí. Antes, la carga con
fotos solo andaba por el número propio de la tienda con el paquete de WhatsApp; ahora anda por el de Órbita.

**Solo con el plan Avanzado** (19/12/2026; hasta ese día, para cualquier plan). Los días de prueba son con el Avanzado, así
que ahí anda todo, y el alta lo cuenta en el primer mensaje. Con el plan Base o la prueba vencida Orbi explica que es del
Avanzado (`whatsapp-dueno-plan.ts`); pagar, pedir una persona y avisar de un error siguen andando.

**Cómo se prende:** Superadmin → Marketing → WhatsApp, interruptor «Los dueños manejan su tienda por acá»
(`MarketingWhatsappBot.duenosActivo`). Es independiente del alta. Apagado, el número de Órbita no atiende dueños.

**Vínculo del número:**
- El que creó la tienda por el alta queda vinculado solo (`vincularDesdeAlta`).
- El resto, desde el panel: Inicio → tarjeta «Manejá tu tienda por WhatsApp» → «Vincular mi WhatsApp». Muestra un
  código de 6 dígitos y abre el chat con «VINCULAR 123456» escrito. Se canjea en `vincularPorOrbita`, que busca el
  código entre todos los negocios. Tiene un tope de 5 intentos fallidos por número y por día.
- Un número con varias tiendas atiende la última con la que habló. «Cambiar de tienda» manda la lista para elegir.
- Un número vinculado a una tienda tiene prioridad sobre el modo socio del número de la empresa.

**Qué hace con cada mensaje** (`whatsapp-dueno-asistente.ts`):

| Llega | Va a | Escribe |
|---|---|---|
| Fotos, «cargar un producto», o seguir un borrador | el armado de productos (Etapa 3) | con «Publicar» / «Guardar borrador» |
| Un Excel o un .csv (hasta 5 MB y 300 productos), o filas copiadas de una planilla | la misma lectura que «Importar Excel» del panel (`products/importacion/excel-productos.ts`) | solo con «Importar». Lo leído queda 30 min en `importacion` |
| Cualquier otra cosa | Orbi del panel (`orbi/whatsapp/orbi-para-el-dueno.service.ts`), con los permisos del miembro que vinculó | cada cambio llega con «Confirmar» / «Cancelar». Un «sí» escrito confirma el último |
| «Quiero pagar», «no puedo entrar» | los atajos del alta (link de pago; acceso solo al número que creó la tienda) | — |

**Tools nuevas de Orbi** (`orbi/tools/definitions/gestion.tools.ts`), que también sirven en el panel:
- `updateProduct`: precio, stock (el total; desde el 11/12 también de una variante, ver abajo) y
  publicar u ocultar.
- `adjustPrices`: porcentaje para una categoría o para toda la tienda (desde el 11/12, también multiplicar, sumar y fijar; ver abajo).
- `setDiscountStatus`: pausar o activar un descuento (por nombre) o un cupón (por código).

Escriben con los mismos servicios que las pantallas, así que quedan en la auditoría.

**Costos:**
- Todo va dentro de la ventana de 24 h, así que los mensajes no cuestan.
- La IA consume el cupo de Orbi del negocio.
- El armado con fotos por el número de Órbita tiene un tope propio de 150 turnos por día por tienda.

**Falta probar con una cuenta real:** vincular desde el panel, una foto, un Excel, «subí 10% las remeras» y «pausá
el cupón X».

### Alta completa, fotos y precios (hecha 11/12/2026)

**El armado con fotos ya carga el producto completo** (`whatsapp-dueno-borrador.ts` y `whatsapp-dueno-tools.ts`):
- **Variantes:** hasta 2 opciones (Talle y Color, por ejemplo), 20 valores por opción y 60 combinaciones. Más que eso,
  desde el panel. `definir_variantes` arma las combinaciones; `cargar_variantes` carga stock, precio o costo de las que
  nombre («2 de cada una», «las rojas a 50 mil»). Con variantes, el stock es por combinación.
- **Ficha técnica:** `cargar_ficha_tecnica` (hasta 20 características).
- **Fotos:** lo que el dueño escribe con cada foto queda en la foto (`leyenda`). Si nombra un solo color («la roja»,
  «azules») la foto queda de ese color; si dice «principal» o «portada», pasa primera. El resto lo resuelve la IA con
  `asignar_foto` o preguntando. Las fotos por color van en la opción visual del producto (la de las fotos ya
  asignadas, o la que se llama Color). No se usa un modelo de visión.
- **Opcionales:** costo, precio anterior, variantes y ficha técnica no se piden. El resumen los ofrece en una línea
  («Si querés, también le sumo…»).
- El producto se crea con el mismo `CreateProductDto` del formulario: `options`, una variante por combinación y `specs`.

**Fotos de un producto que ya existe:** el dueño las manda con el nombre del producto. La IA llama a
`fotos_para_producto_existente` (agregar o reemplazar; generales o de un color). El sistema muestra qué va a hacer con
«Confirmar» / «Cancelar» (`prod-fotos-ok` / `prod-fotos-no`; un «sí» escrito también confirma). Al confirmar,
`WhatsappDuenoProductosService.aplicarFotos` usa `addImage` y `removeImage`, igual que el editor de fotos del panel.
Si ninguna opción del producto es visual, la del color pasa a serlo.

**Orbi (en WhatsApp y en el panel):**
- Tools nuevas:
  - `deleteProduct`: borrado lógico con `ProductsService.remove`.
  - `deleteProductPhoto`: saca la foto N, en el orden en que se ven.
- `updateProduct`:
  - suma `descripcion` (hasta 800 caracteres; la confirmación la muestra entera);
  - suma `variante` («Rojo / M»; «M» son todas las M). El stock va de a una variante; el precio, de las que nombre.
- `adjustPrices`: `operacion` porcentaje | multiplicar | sumar | fijar, `valor`, `categoria` y/o `productos` (sin
  ninguno, toda la tienda), y `redondear_a` (1, 10, 50, 100, 500 o 1000). «Redondeá todo a la centena» es
  multiplicar 1 con redondeo.
- Lo que no se puede desde WhatsApp (diseño, equipo, cobros, Instagram) se contesta con «eso solo se hace desde el
  panel» y en qué sección.

**Falta probar con una cuenta real:** un producto con talles y colores y fotos por color, cambiar las fotos de uno
existente, «borrá X», «duplicá los precios de las medias» y «cambiale la descripción a X».

---

## Turismo y traslados por WhatsApp (17/12/2026)

**Desde el 30/12/2026 Traslados está abierto**, en la web y por WhatsApp: el rubro se ofrece en público (`orbita.site/traslados`)
y Orbi sabe qué trae, qué no y cuánto sale, también en Instagram (`trasladosParaPrompt`, en `instagram-ventas/contenido.ts`).
El alta sigue el interruptor de Superadmin → Wizard: apagado, no se crea ninguna (tampoco a los números de la lista) y el pedido pasa al equipo. Con el link elegido pregunta la ciudad y los
vehículos, que se pueden dejar para después (`alta/traslados.ts`), y los guarda donde los guarda la web. «Taxi», «chofer» y
«combi» cuentan solos, salvo que hable de vender productos o de buscar uno. El reporte semanal y el aviso de la prueba tienen
su plantilla de Traslados (`whatsapp/plantillas.ts`): se le piden a Meta solas al desplegar y, hasta que las aprueba, sale la
de siempre.

Orbi reconoce el rubro en el WhatsApp de la empresa y arma **la página** en la charla, sin pasar por el alta de tiendas.

**Cómo sabe Orbi que alguien es de turismo.** Alcanza con una de estas tres:

1. **Lo nombra.** Escribe «turismo», «traslados», «transfer», «excursiones», «tour», «agencia de viajes» o parecido
   (`mencionaTurismo` en `alta/rubros.ts`; «agencia» o «viaje» solos no cuentan, para no confundir a una agencia de
   autos o a quien vende valijas). Vale en la charla suelta, en el nombre del negocio y en la respuesta a «¿qué vendés?».
2. **La IA lo reconoce** cuando contesta «¿qué vendés?» sin usar ninguna de esas palabras («llevo gente a conocer la
   selva»): `turismo` es una clave más del clasificador de rubros, y va sola, nunca mezclada con rubros de tienda.
3. **Su número está en la lista** de Superadmin → Marketing → WhatsApp → «Turismo y traslados»
   (`marketing_whatsapp_bots.numeros_turismo`, misma forma que la lista de socios). Sirve para alguien con quien ya
   se habló por otro lado: Orbi le presenta la página de turismo desde el primer mensaje, diga lo que diga. Los
   números se cargan en el panel, nunca en el código (el repositorio es público).

**Qué cambia en la charla.**

- La presentación habla de «la página de tu servicio de turismo o traslados», no de una tienda. Mismos días gratis y
  mismos precios.
- Pasos: condiciones → nombre → link → ciudad → vehículos → email → términos. **No se pregunta el rubro ni «carrito o catálogo»**: el
  negocio nace con `industry: 'turismo'` y en modo catálogo (`SHOWCASE`), que es como funciona ese rubro (el pasajero
  consulta por WhatsApp).
- Si entró por el alta de tiendas y recién ahí cuenta que hace traslados, Orbi le propone «Turismo / Traslados» con
  dos botones: «Sí» (sigue como turismo) o «No, vendo productos» (le pregunta qué vende y no vuelve a proponérselo).
- Al terminar: resumen con el link, «Cómo cargo destinos» en vez de «Cómo cargo productos», y el mismo link para
  elegir la contraseña. El número queda vinculado, así que después maneja su página por WhatsApp con la guía de
  turismo del Orbi del dueño (diseños, Sobre nosotros, choferes, fotos de destinos).
- Fuera del alta, la charla sigue en ese contexto: el menú ofrece «Crear mi página» y hablar con una persona (sin la
  demo de ropa), y la IA contesta sabiendo que arma una página de destinos (`SABE_DE_TURISMO` en `alta/textos.ts`).
- A quien dijo que vende productos no se le vuelve a ofrecer turismo, salvo que lo diga él en el mensaje («turismo»,
  «traslados») y no esté hablando de vender («souvenirs para el turismo»). Cambió el 20/12/2026: antes quedaba afuera
  para siempre y la IA le daba vueltas con que Órbita es para tiendas con stock.
- Si ya tiene un espacio hecho con ese número, se le dice que sí se puede y el pedido pasa al equipo (se crea uno solo por
  número). Una tienda **borrada** no cuenta: puede empezar de nuevo.
- Si lo cuenta con otras palabras («hago viajes a las cataratas en mi camioneta»), la IA contesta `[TURISMO]` y arranca el alta.

**Qué no hace.** Orbi no le escribe primero a nadie: la lista solo cambia cómo contesta cuando esa persona escribe.
Escribirle primero necesita una plantilla aprobada por Meta (como las de captación), que para turismo no existe.
Necesita «Crear tiendas por WhatsApp» prendido; con eso apagado, nada de esto corre.

Dónde está: `alta/rubros.ts` (palabras y clasificador), `alta/textos.ts` (textos de turismo),
`alta/alta-whatsapp.service.ts` (`empezar(…, { turismo })`, `despuesDelLink`, `turismoDe`),
`whatsapp-ventas.service.ts` (`turismoDelChat`), `SubscriptionsService.crearNegocioDePrueba({ rubro: 'turismo' })`,
migración `20261217200000_marketing_whatsapp_numeros_turismo`. Tests: «turismo y traslados» en
`test/unit/alta-whatsapp.unit-spec.ts` y `test/unit/whatsapp-ventas.unit-spec.ts`.

## Turnos por WhatsApp

**Objetivo:** que quien atiende con turno (barbería, uñas, pestañas, estética, consultorio, kinesiología, psicología,
clases…) se arme su página de reservas en la misma charla, con pocos mensajes, igual que el alta web de Turnos.

**Cuándo se ofrece:** solo con Turnos abierto en Superadmin → Wizard (el mismo interruptor del alta web,
`onboarding/modulos-alta.ts`). Se mira en vivo en cada paso que importa (al clasificar el rubro y justo antes de crear).
Cerrado, la charla es la de siempre y a quien escribe algo solo de Turnos («soy barbero») se le dice que por acá todavía
no, sin gastar IA; a la tercera pasa al equipo. Si Turnos se apaga mientras alguien está en el medio, no se crea nada y
lo atiende el equipo.

### La charla, como la ve la persona

1. **Presentación.** Si escribió «crear mi agenda» (o «armar mi página de turnos»…), habla solo de la página de reservas
   y del precio «desde» (el plan de Turnos más barato, de `ofertaPublica().turnos`). Si escribió «crear mi tienda», ofrece
   las dos cosas: la tienda con su precio y la página de turnos desde $X.
2. **Nombre** y **link** como siempre («Tu página de reservas va a estar en…», o «Tu página» mientras no se sabe qué es).
3. **¿A qué te dedicás?** La IA (`promptDeRubros(true)`) decide si es tienda, Turnos o no queda claro, y elige el rubro
   del catálogo de Turnos. Si no queda claro («estética»): botones **Vendo productos / Doy turnos**. Sin IA, el respaldo
   son palabras de los dos catálogos (`clasificacionPorPalabras`).
4. **Rubro y servicios en un solo mensaje:** «Te anoto como *Barbería*. Te dejo estos servicios para empezar (después los
   cambiás desde el panel)» con la lista (duración y precio) y botones **Sí, así / Cambiar servicios / Otro rubro**.
   «Otro rubro» abre una lista con los 8 más comunes, «Ver más rubros» (en tres páginas están los 23) y «Vendo productos».
   Si ya dijo a qué se dedica («soy barbero») o lo dice el nombre del negocio, no se le pregunta: va directo a este paso. Los
   cambios se escriben con sus palabras («el corte sale 15 mil», o la lista entera); los lee la IA y se le vuelven a
   mostrar para confirmar.
5. **Cuántos atienden** (24/12/2026): **Solo yo / De 2 a 5 / Más de 5**, o escrito («somos 3»). En los rubros por espacio
   pregunta cuántas cabinas, salas, consultorios o equipos tiene (las mismas palabras que la web, `datos/planes.ts`). Define
   el plan que se le recomienda al final y queda en `Subscription.turnosPlan`; no se cobra nada.
6. **Horario:** propone lunes a sábado de 9 a 13 y de 16 a 20 (**Así está bien / Otro horario**). «Otro»: lo escribe
   como quiera; la IA lo pasa a tramos, se valida con `errorDeHorario` de reservas y se le muestra («Te anoto este
   horario: … ¿Está bien?»). Sin IA, un lector simple entiende «lunes a viernes de 10 a 19, sábados de 9 a 13».
7. **Dónde atiende:** **En mi local** (en salud, **En mi consultorio**) **/ A domicilio / Las dos.** Con local, la dirección (opcional: «Después la cargo»).
8. **Seña:** solo si el rubro suele pedirla (`sena` del catálogo): **Sin seña / Seña del X%**. Si no, sin seña.
9. **Email** y **Términos**, como la tienda.
10. **Cierre:** el resumen (link de la página de reservas, rubro y cantidad de servicios, horario, dónde atiende, seña,
   email, hasta cuándo es gratis y el plan que le va por su tamaño, con su precio y el de los otros dos), el acceso al
   panel con el link para elegir la contraseña, y los primeros pasos de Turnos (Servicios; Pagos → Cobro online si pidió
   seña, o Reglas de reserva para prenderla; Configuración → Apariencia; compartir el link). Sin «Cómo cargo productos».

### Los primeros pasos, de a uno (24/12/2026)

Con «los dueños manejan su tienda por WhatsApp» prendido, en vez de la lista va un paso por vez, como en la tienda
(`whatsapp/whatsapp-dueno-pasos-turnos.ts`), y a quien deja de contestar Orbi le escribe al día siguiente con lo que falta:

1. **Revisar los servicios:** se los muestra; «Están bien», «Desde el panel», o escribe el cambio y Orbi se lo propone. Si
   los escribió él en el alta, este paso no va.
2. **Confirmar el email** con el código de 6 números, en el chat.
3. **Sumar al equipo** o cargar los demás espacios, solo si dijo que son más de uno (link directo a Equipo o a Espacios).
4. **Conectar Mercado Pago**, solo si pide seña.
5. **Elegir cómo se ve la página.** Al final, el link para compartir y ejemplos de lo que le puede pedir a Orbi.

En todo el camino de Turnos no se habla de «tienda» ni de «productos» (lo fija un test).

### Qué se crea

`SubscriptionsService.crearNegocioDePrueba` con `turnos`: `industry: 'turnos'`, el rubro en `subrubros`,
`operatesPhysical` (local) y `operatesOnline` (domicilio), la dirección en la sucursal si atiende en un local, y
`OnboardingService.sembrarTurnos` con el horario, la seña, la primera agenda (la del dueño con su nombre en los rubros
por profesional; «Cabina 1», «Consultorio 1» o «Equipo 1» en los rubros por sala) y los servicios. La prueba es la misma
cortesía que la de una tienda (mientras dura rige Centro, `limites-turnos.ts`); el plan se elige al activar.

### Lo que sabe la IA

`promptDeVentas` recibe los precios de Turnos solo con Turnos abierto (en el bot de ventas y en las dudas del alta):
explica la página de reservas, la agenda, los recordatorios por email y WhatsApp, la seña con Mercado Pago, que Orbi
atiende el WhatsApp del negocio solo en Centro, y los tres planes (1, hasta 5 y hasta 15 agendas) con el precio de cada
grupo de rubro. Saca la pregunta frecuente vieja («Turnos es lo próximo que llega»). El bot de Instagram no cambió: sigue
sin saber de Turnos.

### Después del alta

- El número queda vinculado como dueño: desde ese chat maneja su agenda (`whatsapp-dueno-asistente.ts`, `atenderTurnos`) y
  sigue los primeros pasos.
- El reporte semanal y el aviso a dueños ya excluían a los negocios con `ReservaConfig`.
- «Quiero pagar» contesta con el link de activación y habla de Independiente, Equipo o Centro (`comoPagar().turnos`).
- **Pendiente:** la plantilla de Meta del día que vence la prueba (`orbita_prueba_vencida`) dice «tu tienda»: está
  aprobada y cambiarla pide otra revisión de Meta. Los emails de vencimiento tampoco distinguen Turnos.

### Dónde está

- `alta/alta-whatsapp.service.ts` (pasos `rubro_tipo` y `turnos_*`), `alta/turnos.ts` (horario, servicios y lo que se
  siembra), `alta/rubros.ts` (clasificación), `alta/textos.ts` (§ Turnos).
- `onboarding/rubros-turnos.ts`: copia del catálogo de la web (`apps/web/src/modules/turnos/datos/index.ts`). Si se
  toca uno, el test `test/unit/rubros-turnos.unit-spec.ts` falla hasta tocar el otro.
- Tests: `test/unit/alta-whatsapp-turnos.unit-spec.ts` (camino completo, seña, horario «otro» con y sin IA, servicios,
  rubro ambiguo, Turnos apagado, Turnos apagado en el medio), `test/subscriptions-prueba-gratis.unit-spec.ts` (§ Turnos)
  y `test/unit/whatsapp-dueno-por-celular.unit-spec.ts`.
- Sin migraciones: los pasos nuevos viven en `AltaWhatsapp.paso` y `datos` (texto y JSON).

---

## Decisiones a tomar antes de empezar

| # | Pregunta | Recomendación |
|---|---|---|
| D1 | ¿El lugar de la campaña se ocupa al **crear** la tienda o al **pagar**? | **Al pagar.** Los lugares son pocos y una prueba que no paga no debería gastar uno. El mensaje del paso 1 aclara "mientras queden lugares" |
| D2 | ¿Con qué plan es la prueba: Base o Avanzado? | **Avanzado**, para que vea todo (plantillas, juegos, fotos sin fondo, escaneo con IA). Al pagar, el link es de Base con un botón para elegir Avanzado |
| D3 | ¿Se pregunta "carrito o catálogo" y cómo cobra? | Preguntar carrito o catálogo (un botón). **Los medios de pago se cargan en el panel**: si eligió carrito, Orbi avisa que falta conectarlos y la tienda arranca con "a coordinar por WhatsApp" hasta que los cargue |
| D4 | ¿Cuánto dura el link para elegir la contraseña? | 72 h, y desde el chat se puede pedir uno nuevo ("mandame el link del panel") |
| D5 | ¿El alta web también pasa a 25 días gratis? | Primero medir WhatsApp 2 a 4 semanas y comparar. Si funciona, pasar la web al mismo modelo (es reutilizar `crearPruebaGratis`) |
| D6 | ¿Una prueba por número y por email, para siempre? | Sí, y que el superadmin pueda dar otra a mano |

## Riesgos

- **Tiendas basura o spam:** se controla con los frenos del punto 7 de la Etapa 1 y la moderación del directorio.
  Una prueba sin pagar se pausa sola al día 25.
- **Reputación del número de la empresa:** Orbi solo escribe en charlas que empezó la persona, y fuera de la ventana
  de 24 h usa únicamente plantillas UTILITY. Nada de mensajes masivos.
- **Costo de IA:** los pasos fijos van con botones; la IA se usa en 2 pasos de la Etapa 1. En las Etapas 3 y 4 vale
  el cupo de Orbi de cada negocio.
- **Plantillas de Meta:** la aprobación puede tardar o rechazarse. Si se demora, la Etapa 2 manda los avisos por mail
  (ya existen) mientras tanto.
- **Repo público:** en el código no van precios ni condiciones comerciales escritas a mano; todo sale de
  `ofertaPublica()` y de la campaña en la base.

## Cómo sabemos si funciona

- De las charlas que tocan "Crear mi tienda", **qué porcentaje termina con la tienda creada** (comparar con el embudo
  web de la Etapa 0).
- De las pruebas que vencen, **qué porcentaje paga**.
- **Tiempo** desde el primer mensaje hasta la tienda online (objetivo: menos de 3 minutos).
- De los dueños de WhatsApp, **cuántos cargan al menos un producto** en la primera semana.

## Orden de trabajo y publicación

1. Etapa 0 (si hay datos) y las decisiones D1 a D6.
2. Etapa 1 completa, en dev. Se prueba con un número de prueba y después se publica siguiendo `CLAUDE.md` (migración
   en dev → `main` → CI verde → migración en producción → `deploy.sh`).
3. Etapa 2, publicada antes de que venza la primera prueba real, o sea dentro de los 22 días siguientes al lanzamiento
   de la Etapa 1.
4. Etapas 3 y 4, cuando la 1 y la 2 estén andando con dueños reales.

Si se tocan pantallas del panel, actualizar el manual de Orbi. Si se tocan el bot o el conector, actualizar
`docs/marketing/FLUJO-PROSPECCION-Y-VIDEOS.md` solo si cambia algo de lo que ahí se describe.
