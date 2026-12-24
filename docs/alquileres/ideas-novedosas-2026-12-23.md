# Alquileres: funciones nuevas para sumar

23 de diciembre de 2026. Amplía el [estudio de sistemas parecidos](estudio-sistemas-similares.md) del 20 de noviembre.

**Fuentes.** Lo que se atribuye a cada empresa es lo que dicen sus propias páginas, no algo probado por nosotros. Las ideas marcadas **propia** no las vi en esas páginas, lo que no prueba que nadie las tenga. El tamaño (chico: días; medio: una o dos semanas; grande: más) es una estimación gruesa, hecha mirando el código pero sin diseñar cada una.

## Qué está haciendo el mercado

- **Una IA que contesta a los huéspedes** ya es común: la ofrecen [Hostaway](https://www.hostaway.com/hostaway-ai/), [Hospitable](https://hospitable.com/) y [Guesty](https://www.guesty.com/blog/ai-tools-for-vacation-rental-automation/).
- **Llenar las noches sueltas** entre dos reservas y **vender extras** (entrar antes, salir después) aparece en los tres, con distinto detalle.
- **Hospitable deja conectar un asistente de IA externo** a la cuenta. Fue el único de los tres que lo menciona en las páginas leídas.
- **En canchas**, lo diferencial es la comunidad: [ATC](https://atcsports.io/) y [Playtomic](https://playtomic.com/) tienen partidos abiertos, y [Playtomic](https://apps.apple.com/es/app/playtomic-jugar-a-padel/id1242321076) permite dividir el pago entre los jugadores. ATC pide seña o tarjeta en garantía.

## Las cinco que haría

### 1. Orbi reserva por WhatsApp
Alguien escribe «¿tenés lugar el finde largo para 4?» y Orbi contesta con lo que hay libre y el precio, toma la reserva y manda el link para pagar la seña.

- **Por qué:** es donde la gente ya pregunta, y el dueño chico no llega a contestar todo.
- **Ventaja nuestra:** Orbi ya hace esto en **Turnos** (`apps/api/src/orbi/atencion/turnos.ts`): consulta horarios, reserva solo después de un «sí» y manda el link de Mercado Pago. Faltan las herramientas para noches y canchas.
- **Necesita:** seña con Mercado Pago en Alquileres y WhatsApp conectado. Consume cupo de IA.
- **Tamaño:** medio.

### 2. Rescatar noches sueltas
El panel avisa: «Entre dos reservas te queda libre la noche del jueves 14 y tu mínimo es de 2: así nadie la puede reservar». Con un toque, el dueño permite una noche en esa fecha, con descuento si quiere.

- **De dónde sale:** Hostaway, Hospitable y Guesty.
- **Lo nuestro:** decirlo en palabras simples y que decida el dueño, sin precios automáticos.
- **Necesita:** poder cambiar el mínimo de noches para una fecha puntual. Hoy es un solo valor por propiedad.
- **Tamaño:** medio.

### 3. «Avisame si se libera»
Si las fechas o el turno están ocupados, la persona deja su contacto. Cuando alguien cancela, o vence una seña a las 48 horas, le llega un aviso con el link para reservar.

- **De dónde sale:** propia para Alquileres. No la mencionan las páginas leídas de ATC ni de Playtomic.
- **Por qué:** desde hoy las reservas sin seña se liberan solas, y esto ayuda a volver a ocupar esas fechas.
- **Necesita:** una lista propia. La del motor sirve para clases de horario fijo, no para noches ni para varios turnos seguidos.
- **Tamaño:** medio.

### 4. «Falta 1» y pago entre todos, para canchas
Quien reserva recibe un link para el grupo de WhatsApp: cada jugador se anota y paga su parte. Si falta gente, puede publicarlo en el sitio del complejo.

- **De dónde sale:** Playtomic (dividir el pago) y ATC (partidos abiertos).
- **Lo nuestro:** funciona con un link, sin que los jugadores bajen una app.
- **Conviene en dos partes:** primero la lista de jugadores; después el pago por persona, que necesita Mercado Pago y definir qué pasa si uno no paga.
- **Tamaño:** medio la primera parte, grande completa.

### 5. La página de la estadía
«Mi reserva» se convierte en la guía del huésped: cómo llegar, wifi, normas, a quién llamar y extras para pedir (salir más tarde, leña, desayuno). La clave de acceso aparece recién con el saldo pagado y cerca de la llegada.

- **De dónde sale:** los extras, de Hostaway, Hospitable y Guesty. Esconder la clave responde a un problema de usuarios de OwnerRez que figura en el estudio de noviembre.
- **Ventaja nuestra:** la página y su enlace personal ya existen.
- **Tamaño:** chico la guía; medio con extras.

## Buenas, pero después

| Idea | Para quién | Por qué esperar |
|---|---|---|
| Turnos fijos (todos los martes a las 21) | Canchas | No es novedoso, pero es básico para un complejo. **Va antes que «Falta 1»** si aparece un cliente de canchas |
| Presupuesto de evento con link, seña y saldo | Salones | Primero hay que hacer salones reales |
| Bloqueo por lluvia que ofrece otra fecha a todos los afectados (**propia**) | Canchas | Muy útil y local. Necesita que el cliente pueda cambiar la fecha |
| Pedido de reseña al irse el huésped | Todos | Chico, pero conviene junto con los mensajes automáticos |
| Aviso de limpieza por WhatsApp a quien limpia, al salir un huésped | Estadía | Útil desde dos o tres propiedades |
| Datos de los huéspedes antes de llegar | Estadía | Un artículo de [La Nación](https://www.lanacion.com.ar/buenos-aires/fijan-reglas-para-alquilar-viviendas-con-fines-turisticos-temporarios-nid2310798) dice que CABA obliga a registrarlos. Hay que revisar la norma de cada lugar y cuidar esos datos |

## Las que no haría ahora

- **Precios que cambian solos:** piden datos del mercado que no tenemos y le sacan control al dueño.
- **Cerraduras inteligentes y portal para propietarios:** son para administradores con muchas unidades.
- **Buscador de alojamientos o canchas de varios negocios:** es otro producto y compite con nuestros clientes.

## Orden recomendado

1. **Seña con Mercado Pago.** No es novedosa, pero la necesitan la 1 y la segunda parte de la 4.
2. **Orbi reserva por WhatsApp**, empezando por estadía.
3. **La página de la estadía**, solo la guía.
4. **«Avisame si se libera».**
5. **Rescatar noches sueltas.**
6. **Canchas:** turnos fijos y después «Falta 1», cuando haya un complejo que lo use.

## Qué no se pudo confirmar

- Qué funciones de estas usan de verdad los dueños chicos: conviene preguntarles a dos o tres antes de construir la 2 y la 4.
- Las funciones completas de ATC y de Playtomic para clubes: solo leí sus páginas públicas generales.
- Los precios de los competidores no se volvieron a relevar; los del estudio son de noviembre.
