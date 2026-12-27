# Hostel o posada y Camping: qué les falta

27 de diciembre de 2026. Subrubros `hostel` y `camping`, los dos en modo `estadia` por noche. Se leyó el código sin ejecutarlo.
Lo que se atribuye a otros sistemas es lo que dicen sus páginas; no se probó ninguno. Los tamaños son una estimación gruesa.

**En una frase:** hoy los dos son «varias casas con otro nombre». Al hostel le falta la **cama** como cosa que se vende;
al camping, el **precio por persona**. Sin eso, un hostel con dormitorios y la mayoría de los campings no pueden cobrar bien.

## 1. Un día en este negocio

**Hostel o posada** (criterio propio)
- 8 h: mira cuántos desayunan y lo sirve. Después cobra saldos y consumos de los que se van, y recibe las llaves.
- 10 a 14 h: limpieza. Alguien pregunta cada rato «¿cuál ya está lista?», porque hay gente con la mochila esperando.
- 14 a 22 h: entradas. Pide el documento, anota a cada persona, asigna la cama y cobra. Contesta WhatsApp: «¿tenés 3 camas juntas el viernes?».
- Noche: vende bebidas, anota toallas y lavado, extiende una noche al que se queda, cierra la caja.

**Camping** (criterio propio)
- 9 h: recorre el predio para ver qué parcelas siguen ocupadas y quién se tiene que ir al mediodía.
- 10 a 19 h: portón. Llegan familias **sin reserva**: cuenta mayores y menores, carpas y autos, anota la patente y cobra. Entran también los que vienen solo por el día.
- Tarde: proveeduría (leña, hielo), gente que pide quedarse otra noche o cambiarse a la sombra, y visitas de los que ya acampan.
- Noche: control de quién quedó adentro y caja. Un fin de semana largo decide el mes.

## 2. Qué ya resuelve Órbita

Rutas `web/` = `apps/web/src/modules/alquileres/`, `api/` = `apps/api/src/`.

**Anda en un negocio real** (los dos rubros se pueden crear: `api/platform/negocios-alquileres.service.ts:11,22`)
- Las palabras: habitación y parcela (`web/datos/index.ts:115-116`).
- Hoy: llegan, se van, están, señas y saldos, con WhatsApp (`web/admin/Hoy.tsx`, `web/admin/diaDeHoy.ts:21-40`). El recambio se marca si alguien sale y otro entra el mismo día.
- Precio por noche con temporadas, fin de semana y limpieza, calculado en el servidor (`api/reservas/dominio/estadia.ts:97-107`).
- Sitio con reserva por fechas, seña con Mercado Pago y vencimiento a 48 h, calendario, bloqueos, estadísticas, Airbnb y plantillas.
- Sin doble reserva: candado por recurso y restricción en la base (`api/reservas/README.md`, «La integridad»).

**Existe pero no alcanza**
- **Una habitación se alquila entera.** El panel manda `cupo: 1` (`web/datos/origen/escribir.ts:21`) y el servidor rechaza otra cosa: «Solo una clase puede tener cupo mayor a 1» (`api/reservas/reservas-catalogo.service.ts:136`). «Camas» es solo un número descriptivo.
- **La cantidad de personas no cambia el precio.** `huespedes` se guarda en el campo libre de la reserva (`escribir.ts:210,349`) y la cuenta no lo recibe (`estadia.ts:97`). La API tampoco comprueba que no pase del máximo: eso lo mira solo el sitio.
- **La cantidad de personas no se puede corregir después.** Mover una reserva acepta fechas, recurso y precio (`api/reservas/dto/reservas.dto.ts:127-150`), no personas.
- **Extras:** el servidor ya los suma en un alojamiento (`api/reservas/reservas.service.ts:239`), pero el panel y el sitio los vacían en estadía (`web/admin/Reservas.tsx:776`, `web/storefront/Reserva.tsx:120`). Van una vez por reserva, sin cantidad ni «por persona» o «por noche».
- **El tipo no ofrece** Parcela, Domo, Dormitorio ni Dormi (`web/datos/index.ts:186`), y una nueva arranca como «Casa» (`web/admin/configuracion/Propiedades.tsx:35`). Las comodidades son de casa: no hay electricidad, fogón, sombra ni casillero (`Propiedades.tsx:19`).
- **Las unidades se cargan una por una** y se eligen en una fila de botones (`Propiedades.tsx:41-43`): con 40 parcelas no se puede usar.

**Solo demo:** Recordatorios y mensajes, y Configuración con Equipo (`web/admin/navegacion.ts:51`). Hostel y camping suelen tener empleados: les duele más que a una casa. Los permisos ya existen en la API; falta la pantalla.

## 3. Qué falta

«¿Con lo de hoy?» = si alcanza con lo que ya guarda la API. **JSON** = no pide migración (entra en `datos`), pero sí tocar la API.

| Función | Subrubro | Por qué importa | Quién la tiene | Dato nuevo | ¿Con lo de hoy? | Tamaño | Prioridad |
|---|---|---|---|---|---|---|---|
| **Camas en dormitorio compartido**: vender por cama y ver el dormitorio junto | Hostel | Sin esto no hay hostel | [Sirvoy](https://help.sirvoy.com/create-dorm-rooms), [Mews](https://help.mews.com/s/article/Create-a-dorm), [Beds24](https://wiki.beds24.com/index.php/Hostel_%26_Retreat_Setup), [Cloudbeds](https://www.cloudbeds.com/es/hostels/) | `dormitorio` (id, nombre, mixto o femenino) en cada cama | Casi: una cama = un recurso, con JSON | Medio | Imprescindible |
| **Reservar varias unidades juntas** (3 camas, 2 parcelas), todo o nada | Los dos | Los grupos reservan juntos; hoy son reservas sueltas, con señas sueltas | [Beds24](https://wiki.beds24.com/index.php/Hostel_%26_Retreat_Setup) hace una reserva madre con la cuenta | `grupoId` en la reserva y crear todas en una transacción | No | Medio | Imprescindible |
| **Precio por persona**: incluidas, adicional, menores por edad | Camping (y posada) | Es como se cobra en Argentina (ver abajo) | [YoFacturo](https://yo-facturo.com/blog/sistema-para-camping/) | Tarifa por persona en el recurso; mayores y menores en la reserva | No: JSON y la cuenta del servidor | Medio | Imprescindible |
| **Vehículo y equipo**: carpa, casilla o motorhome, 2.º auto, patente | Camping | Cambia el precio y define en qué parcela entra | [YoFacturo](https://yo-facturo.com/blog/sistema-para-camping/) (tipo, vehículo, patente); [ACA San Clemente](https://www.aca.org.ar/red-hotelera/tarifas/ACA-Camping-San-Clemente-del-Tuyu.pdf) cobra así | Equipo, autos y patente en la reserva; qué admite cada parcela | No: JSON | Chico, junto con la anterior | Imprescindible |
| **Alta en tanda y por tipo**: «40 parcelas, sector Río, de la 1 a la 40» y en el sitio una tarjeta con «quedan 6» | Los dos | Nadie carga 40 fichas, ni elige entre 40 tarjetas iguales | Tipo con varias unidades: Sirvoy y Beds24 | `grupo` o sector en el recurso | Casi: JSON | Medio | Imprescindible |
| **Ingreso rápido y en curso**: «Entró», «Se fue», alargar una noche | Camping, hostel | Llegan sin reserva; hoy no se sabe quién ya entró | [YoFacturo](https://yo-facturo.com/blog/sistema-para-camping/) (libre, ocupada, por salir, vencida) | `ingresoEn` y `egresoEn` en la reserva | No. Alargar sí | Chico | Imprescindible |
| **Registro de huéspedes**, con hoja para imprimir | Los dos | En varias provincias es obligatorio (ver abajo) | [Pxsol](https://www.pxsol.com/en/products/hotel-pms) (el huésped carga sus datos antes de viajar) | Tabla propia: persona, documento, nacimiento, nacionalidad, domicilio, entrada y salida | No | Medio | Imprescindible |
| **Estado de limpieza**: sucia, lista, en arreglo | Hostel | Es la pregunta de todo el mediodía | [Pxsol](https://www.pxsol.com/en/products/hotel-pms), con asignación por persona | Estado, cuándo y quién | No. «Se va hoy» sí se deduce | Chico | Útil, casi imprescindible |
| **Consumos a la cuenta**: bebida, toalla, leña, hielo | Los dos | Plata que se pierde en un cuaderno | [YoFacturo](https://yo-facturo.com/blog/sistema-para-camping/) (proveeduría a la estadía, con stock opcional) | Tabla de consumos y lista de precios | No: el pago nunca pasa del total de la reserva | Medio | Útil |
| **Visitantes de día** (recreo) | Camping | Otra entrada de plata, sin noche ni parcela | ACA cobra «recreo» de 10 a 19 h; [YoFacturo](https://yo-facturo.com/blog/sistema-para-camping/) tiene el tipo *day use* | Tabla de ingresos del día: personas por categoría, patente, total, medio de pago | No | Medio | Imprescindible si recibe público de día |
| **Desayunos de mañana**: cuántos y de qué habitación | Hostel | Se compra y se cocina según eso | Criterio propio | Incluido, opcional o no, por habitación | El número total sí; quién lo paga aparte, no | Chico | Útil |
| **Servicios de la parcela**: electricidad, agua, sombra, fogón, medidas; filtro en el sitio | Camping | El motorhome pregunta por enchufe y largo | Campspot filtra por largo del vehículo (no confirmado: visto solo en un resumen de búsqueda) | Comodidades propias y largo máximo | Las comodidades sí (son texto libre); el filtro es pantalla | Chico | Útil |
| **Plano del predio**: foto propia con parcelas tocables | Camping | Se elige por lugar: río, sombra, baño | [YoFacturo](https://yo-facturo.com/blog/sistema-para-camping/) y [Campspot](https://software.campspot.com/rv-campground-management-system/), los dos en el panel | Imagen y punto (x, y) por parcela | JSON | Medio | Útil |
| **Tarifas por condición**: jubilado, residente, socio | Camping | Común en municipales y clubes | [San Juan](https://www.tiempodesanjuan.com/economia/el-piletazo-este-verano-mas-caro-cuanto-cuestan-las-entradas-los-campings-municipales-san-juan-n419606), ACA (socios) | Categorías con nombre propio | No: JSON, sobre el precio por persona | Chico | Útil |
| **Caja del turno** | Los dos | Rota el recepcionista | Criterio propio | Ninguno para las reservas | Sí: el historial guarda monto, medio, hora y quién (`reservas.service.ts:675`); falta una ruta que los liste | Chico | Útil |
| **Booking y Hostelworld** | Hostel | Ahí se llenan los hostels | [Pxsol](https://www.pxsol.com/en/products/hotel-pms) lista Hostelworld | Canal; por cama no alcanza el `.ics` | No | Grande | Después |

### Cómo se cobra de verdad en un camping argentino
Las cifras sirven para ver la **forma** de cobrar; hay que volver a mirarlas antes de usarlas.
- **Parcela según personas, con un auto incluido.** [ACA San Clemente](https://www.aca.org.ar/red-hotelera/tarifas/ACA-Camping-San-Clemente-del-Tuyu.pdf): precio de 2 a 7 personas, otra tabla para casilla o motorhome, adicional por persona y por 2.º auto, moto o lancha. Los menores pagan desde los 4 años. Hay precios de socio y de público.
- **Todo por persona**, con tramos de edad: [Amigos de la Naturaleza y Don Bartolo](https://www.noticiasnqn.com.ar/noticias/2023/12/02/286732-verano-2024-conoce-las-mejores-tarifas-de-campings-en-de-villa-la-angostura-y-san-martin-de-los-andes).
- **Persona + carpa + auto por separado**, y visita de día aparte: Osa Mayor y Don Horacio (misma nota).
- **Carpa por noche o entrada por día**, con pileta, residente y jubilado: [municipales de San Juan](https://www.tiempodesanjuan.com/economia/el-piletazo-este-verano-mas-caro-cuanto-cuestan-las-entradas-los-campings-municipales-san-juan-n419606), diciembre de 2025.

Alcanza con **una sola cuenta**: `base de la parcela (con N personas incluidas) + adicional por persona según categoría + adicional por vehículo`,
por noche. Con base 0 e incluidas 0 queda «todo por persona». La tabla de ACA sale con base de 2 personas más adicional, con diferencias de poca plata.

### Qué dicen las normas del registro
- **Río Negro**, [Ley 2828](https://web.legisrn.gov.ar/legislativa/legislacion/documento?id=2829): registro de entradas y salidas **individual, comprobando identidad** (arts. 11 y 16), capacidad máxima declarada (art. 7), salida a las 12 (art. 20). En campings **públicos**, menores de 3 gratis y de 10 a mitad de tarifa (art. 24).
- **La Pampa**, [anexo de alojamientos](https://turismo.lapampa.gob.ar/images/Archivos/Normativa/ANEXO_NORMATIVA_REGULATORIA_DE_ALOJAMIENTOS_TURISTICOS_DE_LA_PROVINCIA_DE_LA_PAMPA.pdf): libro de pasajeros **foliado, rubricado y firmado por el huésped**. Ahí la hoja de Órbita ayuda a completarlo, **no lo reemplaza**.
- **Provincia de Buenos Aires**, [Decreto 325/2011](https://normas.gba.gob.ar/documentos/VWWEeYfG.html): cada parcela delimitada, con capacidad promedio de 4 personas. En esa lectura no apareció el registro de acampantes.
- No confirmado: si esas normas siguen vigentes sin cambios y qué pide cada una de las demás provincias. No prometer «cumple la ley».

## 4. Módulos propios

**Solo Hostel o posada**
1. **Camas**: dormitorios con sus camas y habitaciones privadas en la misma grilla.
2. **Limpieza**: lista del día por habitación o cama, que se usa desde el celular.
3. **Desayunos**: número para mañana, prendible (una caja en Hoy, no una sección).

**Solo Camping**
1. **Portón**: ingreso rápido de quien llega sin reserva, y salida.
2. **Visitantes de día**: precios, carga y total del día. Se prende si recibe público.
3. **Tarifas por persona y vehículo**, dentro de Temporadas y precios.
4. **Plano del predio**, prendible.

**De los dos, y no de casa, depto o quinta:** Registro de huéspedes, Consumos, alta en tanda y reserva de varias unidades.
Cabañas podría usar los mismos; lo decide su informe.

**Qué sobra o hay que esconder**
| Actual | Hostel | Camping |
|---|---|---|
| Ganancias de Airbnb | Esconder hasta que conecte un aviso (una habitación privada puede estar) | Esconder; solo si tiene domos o cabañas publicadas |
| Airbnb (calendario) | Dejar solo en privadas: el `.ics` avisa fechas tomadas, no cuántas camas quedan. [Beds24](https://wiki.beds24.com/index.php/Special:MobileDiff/15276...24413) dice que Airbnb ya admite dormitorios, pero con su conexión propia | Bajar a opcional |
| Ambientes, camas, baños | En una cama no van; en el dormitorio, camas y baño privado o compartido | Sacar en parcelas; dejar en domos y cabañas |
| Tipos Casa, Quinta, Cochera, Oficina, Local | Esconder | Esconder |
| Dirección y mapa por unidad | Una sola para todo el negocio | Igual |
| Limpieza fija por estadía | Apagada de fábrica | Apagada de fábrica |
| «Se alquila por mes» (demo) | Esconder | Esconder: el que deja la casilla toda la temporada es otro caso |

## 5. Diferencias entre los dos

**Necesitan conjuntos distintos sobre una base común.** Comparten el motor (noches, seña, calendario) y cuatro piezas: varias
unidades iguales, reserva múltiple, registro y consumos. Se separan en qué se vende, cómo se cobra y dónde está el apuro:

| | Hostel | Camping |
|---|---|---|
| Se vende | Una cama o una habitación | Un lugar, más las personas y los vehículos |
| Precio | Por cama o habitación | Suma de varias partes |
| Cuello de botella | Limpieza entre salida y entrada | Portón en un fin de semana largo |
| Llega sin reserva | A veces | Muy seguido |
| Vende sin noche | Casi nunca | Sí: el día |

**Ojo dentro de cada rubro.** Una **posada** de 6 habitaciones privadas no usa Camas y se parece a Cabañas: no obligarla, prenderlo
con «¿Tenés dormitorios compartidos?». Un **camping sin parcelas marcadas** (se arma donde hay lugar) no necesita plano:
le alcanza con lugares genéricos, «Lugar 1» a «Lugar 50», cargados en tanda.

## 6. Las 3 que haría primero

**1. Varias unidades iguales: camas y parcelas en tanda, y reservar más de una.** Destraba los dos rubros.
- *En pantalla (panel):* «Agregar dormitorio → 8 camas, mixto, $X por cama» o «Agregar parcelas → 40, sector Río». El calendario muestra «Dormitorio Mixto · 5 de 8» y se despliega cama por cama.
- *En pantalla (sitio):* una tarjeta por dormitorio o sector, «Quedan 3 camas», y un selector de cuántas. El sistema elige cuáles.
- *Cómo:* **una cama o una parcela = un recurso con `cupo: 1`**, como Sirvoy. Conserva la protección de la base. **No abrir `cupo` en alojamiento**: el motor suma todas las reservas que tocan el rango (`reservas.service.ts:1106-1107`) aunque sean de noches distintas y no se pisen, así que diría «lleno» con lugar libre; y `noches` da la noche por tomada con una sola reserva (`disponibilidad.service.ts:266-271`). Vender el dormitorio entero = tomar todas sus camas.
- *Falta en la API:* crear varias reservas en una transacción, con `grupoId`, una sola seña y un solo enlace.

**2. Precio por persona y vehículo (camping).** Sin esto cada reserva del sitio sale con un total equivocado.
- *En pantalla (dueño):* «Parcela $A, incluye 2 personas y 1 auto. Persona de más $B. Menores de 4 a 10 $C; hasta 3, gratis. Otro vehículo $D», con un ejemplo vivo: «2 mayores, 2 menores, 2 noches = $Z».
- *En pantalla (sitio):* contadores de mayores, menores y vehículos, y «¿Con qué venís?» carpa, casilla o motorhome. El detalle se ve antes de dejar los datos.
- *Cómo:* sumar la regla a `estadia.ts` del servidor y a su copia del sitio, y que la API valide el máximo de personas. Sirve también para posadas y cabañas con «persona adicional».

**3. Recepción: entró, registro de huéspedes y estado de la unidad.** Convierte «Hoy» en la pantalla que está abierta todo el día.
- *En pantalla:* en «Llegan», botón **Entró**: abre la reserva con una línea por persona (nombre, documento), patente si es camping, y lo que falta cobrar. En «Se van», botón **Se fue**, que en hostel deja la cama «Para limpiar» hasta que alguien toque **Lista**.
- *En camping,* arriba dice «Llegó alguien»: personas, vehículo, lugar libre sugerido y cobrar. «Registro» se filtra por fechas y se imprime.
- *Cuidado:* son documentos de personas. Tabla propia, con permiso, sin foto del DNI y con plazo de borrado. **No** en `Reserva.datos`: tiene tope de 2.000 caracteres (`dto/comunes.dto.ts`), y se comparte con lo que llega del sitio. Un permiso para limpieza que no vea documentos ni plata.

Después: consumos y caja del turno (los dos), visitantes de día (camping), desayunos y servicios de la parcela (chicos), plano del predio.

**Datos nuevos de las tres:** en el recurso, `dormitorio` o `sector` y la tarifa por persona y vehículo (JSON). En la reserva, `grupoId`,
`ingresoEn` y `egresoEn` (columnas), y mayores, menores, equipo y patente (JSON). Una tabla de huéspedes registrados y el estado de limpieza por unidad.

## 7. Qué no haría

- **Conectar Hostelworld o Booking por cama ahora:** pide un gestor de canales con API; el `.ics` no dice cuántas camas quedan y se podría vender de más (criterio propio).
- **Que el huésped elija la cama exacta:** complica el sitio y deja camas sueltas. Alcanza con pedir «abajo» en la nota.
- **Luz por medidor, barreras y cerraduras:** piden aparatos. Un adicional «con electricidad» resuelve el caso común.
- **Un punto de venta completo para el bar o la proveeduría:** Órbita ya tiene Tienda. Acá, solo anotar a la cuenta; unirlos más adelante.
- **Enviar huéspedes a la policía o a turismo automáticamente:** no se encontró un sistema único para conectarse. Hoja para imprimir o descargar.
- **Mapa dibujado dentro de Órbita:** una foto o un croquis con puntos rinde casi igual.

## Sin confirmar
- Qué piden primero los dueños: conviene hablar con un hostel y un camping antes de construir la 3.
- Precios de los sistemas citados, y el detalle de Cloudbeds para camas por género y asignación: su página no lo describe.
- Vigencia de las tarifas de ejemplo: la nota de Neuquén es de 2023 y mezcla temporadas.
