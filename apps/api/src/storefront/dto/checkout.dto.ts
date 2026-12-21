import { IsString, IsOptional, IsInt, IsUUID, IsEmail, IsArray, IsIn, IsNotEmpty, MaxLength, ValidateNested, Min, Max, ArrayMaxSize, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';

// Topes (auditoría interna 10/09, ítem `api.orders`): este es el alta PÚBLICA
// de pedidos y no tenía cantidad máxima de renglones ni de unidades (una
// cantidad enorme desbordaba el Int de Postgres: un 500 desde internet), ni
// largo en la dirección. Mismos topes que CreateOrderDto.
class CheckoutItemInput {
  @IsUUID() variantId!: string;
  @IsInt() @Min(1) @Max(10_000) quantity!: number;
}
class CheckoutBuyerInput {
  // `@IsString()` solo no alcanza — un string vacío "" sigue siendo un
  // string válido, así que sin `@IsNotEmpty()` un `name: ''` pasaba la
  // validación (el frontend ya lo bloqueaba antes de mandar la request,
  // pero eso no cubre a alguien pegándole directo a la API).
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  // Según BusinessConfig.checkoutPhoneMode ('REQUIRED' | 'OPTIONAL' | 'HIDDEN'),
  // el controller decide si es obligatorio, opcional o se descarta.
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  // El DNI se pedía acá (21/08) y se sacó el 17/11: los compradores lo
  // sentían de más y nada lo usaba. Un navegador con la página vieja que
  // todavía lo mande no rompe: el ValidationPipe (whitelist) lo descarta.
}
// Dirección de envío tipeada a mano — mismo shape que UpsertAddressDto
// (Me/Addresses, RBT-629), y mismo criterio de obligatoriedad: calle,
// provincia, ciudad y CP son necesarios para poder ubicar y coordinar el
// envío; piso/depto/referencia quedan opcionales (no todo domicilio tiene
// piso o depto). NO crea una fila de Address: es lo que usa un invitado
// (sin Customer al que colgarle una dirección guardada) para cargar dónde
// entregar SIN necesidad de cuenta. Se guarda como snapshot en el pedido
// (ver OnlineOrderDetails.shippingStreet/etc.).
class CheckoutShippingAddressInput {
  @IsString() @IsNotEmpty() @MaxLength(200) street!: string;
  @IsOptional() @IsString() @MaxLength(20) floor?: string;
  @IsOptional() @IsString() @MaxLength(20) depto?: string;
  @IsOptional() @IsString() @MaxLength(300) referencia?: string;
  @IsString() @IsNotEmpty() @MaxLength(60) provincia!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) city!: string;
  @IsString() @IsNotEmpty() @MaxLength(20) zip!: string;
}
// Lo que manda la tienda cuando tiene píxel de Meta (meta-pixel.service.ts): las cookies del píxel, la página y si el
// comprador dejó usar publicidad en el aviso de cookies. La IP y el navegador los toma el servidor, no se piden.
export class CheckoutMetaInput {
  @IsBoolean() publicidad!: boolean;
  @IsOptional() @IsString() @MaxLength(400) fbp?: string;
  @IsOptional() @IsString() @MaxLength(400) fbc?: string;
  @IsOptional() @IsString() @MaxLength(1000) url?: string;
}

export class CheckoutDto {
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => CheckoutItemInput) items!: CheckoutItemInput[];
  @ValidateNested() @Type(() => CheckoutBuyerInput) buyer!: CheckoutBuyerInput;
  // Envío a domicilio vs. retiro en el local — antes esto vivía mezclado
  // adentro de `paymentMethod` ('PICKUP' era uno de los "métodos de pago").
  @IsIn(['DELIVERY', 'PICKUP']) shippingMethod!: string;
  // Solo tiene sentido con shippingMethod === 'DELIVERY'. Dos formas
  // mutuamente exclusivas de indicar la dirección — el controller exige
  // exactamente una de las dos cuando hay envío a domicilio:
  //  - shippingAddressId: una dirección YA guardada del cliente con sesión
  //    (Me/Addresses) — el checkout no arma direcciones sueltas ahí, así
  //    "Mis pedidos" y "Mis direcciones" siempre hablan de las mismas.
  //  - shippingAddress: tipeada a mano, para invitados (o un cliente que
  //    prefiere no guardarla).
  @IsOptional() @IsUUID() shippingAddressId?: string;
  @IsOptional() @ValidateNested() @Type(() => CheckoutShippingAddressInput) shippingAddress?: CheckoutShippingAddressInput;
  // 'MERCADOPAGO' está en el modelo desde antes pero el checkout todavía no
  // la ofrece como opción real (ver comentario en StorefrontService.getConfig) —
  // queda documentada acá para cuando exista la conexión OAuth.
  // 'PICKUP' YA NO es un método de pago (ver shippingMethod arriba) — con
  // envío a domicilio, además, 'CASH' queda descartado por el controller
  // (efectivo solo tiene sentido pagando al retirar).
  // Opcional: si `creditNoteIds` cubre el total del pedido, no hace falta
  // ningún otro método — el controller exige uno de los dos (ver checkout()).
  // 'COORDINATE_LATER': el cliente no paga nada acá — solo confirma el
  // pedido, y el negocio se comunica después para coordinar cómo paga. No
  // muestra ningún dato de pago (a diferencia de TRANSFER, que sí muestra
  // CBU/alias) — ver acceptsCoordinateLater en BusinessConfig.
  // 'DEBIT_CARD'/'CREDIT_CARD': posnet físico al retirar — solo válidos con
  // shippingMethod === 'PICKUP' Y si el negocio los habilitó en
  // `pickupPaymentMethods` (ver validación en el controller).
  @IsOptional() @IsIn(['MERCADOPAGO', 'CASH', 'TRANSFER', 'COORDINATE_LATER', 'DEBIT_CARD', 'CREDIT_CARD']) paymentMethod?: string;
  @IsOptional() @IsString() @MaxLength(50) couponCode?: string;
  // Notas de crédito del cliente logueado a aplicar como parte del pago —
  // se pueden combinar varias (se suman) y con un cupón (son cosas
  // distintas: el cupón baja el precio real de la venta, la nota de crédito
  // paga parte de lo que queda). Se validan server-side igual que todo lo
  // demás acá — nunca se confía en el monto, solo en los ids. Requiere
  // sesión de cliente (ver checkout(): las notas son siempre de un
  // `Customer` real, un invitado no puede tener ninguna).
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsUUID('4', { each: true }) creditNoteIds?: string[];
  // Con qué transportista prefiere el cliente que se coordine el envío —
  // todavía no hay cotización real (ver Jira), es solo la preferencia: el
  // costo se sigue coordinando aparte por WhatsApp. Mismo enum que ya usa
  // UpdateOrderShippingDto (panel) y ApiCarrier (frontend). Opcional acá
  // porque con PICKUP no aplica — la obligatoriedad real con DELIVERY se
  // valida en el controller, no en el DTO.
  // DELIVERY_APP: delivery local por moto/app (tipo Uber/PedidosYa/Rappi) —
  // para negocios que no mandan por un correo nacional. A diferencia de los
  // demás, no tiene sucursal propia: siempre es a domicilio (ver
  // storefront.controller.ts, no exige carrierDeliveryMode con este valor).
  @IsOptional() @IsIn(['CORREO_ARGENTINO', 'OCA', 'ANDREANI', 'VIA_CARGO', 'DELIVERY_APP', 'OTRO']) carrier?: string;
  // Con el transportista elegido: entrega en el domicilio del comprador, o
  // el comprador retira en una sucursal DE ESE TRANSPORTISTA (red propia del
  // correo) — no confundir con `shippingMethod` de arriba, que es a nivel
  // tienda (retiro en el local del negocio vs. que le llegue a algún lado).
  // Mismo criterio de obligatoriedad que `carrier`: opcional acá, obligatorio
  // con DELIVERY, validado en el controller.
  @IsOptional() @IsIn(['DOMICILIO', 'SUCURSAL']) carrierDeliveryMode?: string;
  @IsOptional() @ValidateNested() @Type(() => CheckoutMetaInput) meta?: CheckoutMetaInput;
}
