import { IsString, IsOptional, IsNumber, IsBoolean, IsEmail, IsArray, IsIn, IsObject, Min, Max, MaxLength, ArrayMaxSize } from 'class-validator';

// Tope para montos en pesos (envío gratis desde, costo por transportista):
// solo para que no entre cualquier cosa; ninguna tienda real se acerca.
export const MAX_MONTO = 1_000_000_000;

// Lista cerrada (no texto libre) — mismo criterio que `carrier` en
// update-order-shipping.dto.ts: así el storefront puede pintar cada pill
// con su propio label/ícono sin adivinar variantes de texto.
//
// Vacía = sin restricción, mismo criterio que `enabledCarriers`: cada medio
// vale según su toggle global (acceptsCash/acceptsMercadopago). Marcar acá
// adentro de "Medios que aceptás al retirar" es SOLO para restringir
// puntualmente qué de todo eso aplica al retiro — nunca hace falta tocarlo
// para que MP/efectivo sigan funcionando en retiro tal como ya funcionan en
// el resto del checkout. DEBIT/CREDIT son la única excepción: no tienen
// toggle global (posnet físico, solo existe en retiro), así que esos dos
// SIEMPRE necesitan estar marcados acá para aparecer — ver
// StorefrontController.checkout(). TRANSFER ("Transferencia" al retirar) se
// comporta como DEBIT/CREDIT: es una opción informativa que solo aparece si
// está marcada acá, sin toggle global. Coordinar por WhatsApp, en cambio,
// sigue el toggle general (acceptsTransfer) y no se restringe por esta lista.
export const PICKUP_PAYMENT_METHODS = ['CASH', 'DEBIT', 'CREDIT', 'TRANSFER', 'MERCADOPAGO'] as const;

// Mismo enum cerrado que `carrier` en checkout.dto.ts/update-order-shipping.dto.ts.
export const CARRIERS = ['CORREO_ARGENTINO', 'OCA', 'ANDREANI', 'VIA_CARGO', 'DELIVERY_APP', 'OTRO'] as const;

// Cómo se pide el teléfono del comprador en el checkout del storefront.
export const CHECKOUT_PHONE_MODES = ['REQUIRED', 'OPTIONAL', 'HIDDEN'] as const;

// Topes de largo en los textos (auditoría interna 10/09, ítem `api.businesses`):
// antes eran strings sin límite hasta el tope de 10 MB del body. Holgados
// contra producción (el más largo hoy: 38 caracteres).
export class UpdateBusinessConfigDto {
  @IsOptional() @IsString() @MaxLength(30) whatsapp?: string;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string;
  @IsOptional() @IsString() @MaxLength(300) scheduleText?: string;
  // CUIT y razón social del Comercio (hallazgo `legales-sin-cuit`). El CUIT
  // se acepta con o sin guiones y se valida con dígito verificador en el
  // service; vacío = borrar. La razón social es texto libre, vacío = borrar.
  @IsOptional() @IsString() @MaxLength(20) cuit?: string | null;
  @IsOptional() @IsString() @MaxLength(120) legalName?: string | null;
  @IsOptional() @IsBoolean() acceptsMercadopago?: boolean;
  @IsOptional() @IsBoolean() acceptsCash?: boolean;
  @IsOptional() @IsBoolean() acceptsTransfer?: boolean;
  @IsOptional() @IsBoolean() acceptsPickup?: boolean;
  @IsOptional() @IsBoolean() acceptsCard?: boolean;
  @IsOptional() @IsBoolean() acceptsCoordinateLater?: boolean;
  @IsOptional() @IsString() @MaxLength(60) transferAlias?: string;
  @IsOptional() @IsString() @MaxLength(30) transferCbu?: string;
  @IsOptional() @IsString() @MaxLength(120) transferHolder?: string;
  @IsOptional() @IsString() @MaxLength(80) transferBank?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(PICKUP_PAYMENT_METHODS.length) @IsIn(PICKUP_PAYMENT_METHODS, { each: true }) pickupPaymentMethods?: string[];
  @IsOptional() @IsNumber() @Min(0, { message: 'El descuento no puede ser negativo' }) @Max(100, { message: 'El descuento no puede superar el 100%' }) cashDiscountPercent?: number;
  // RBT-692 — mismo criterio que cashDiscountPercent, generalizado. transferDiscountPercent
  // cuelga de acceptsTransfer, que hoy es "Coordinar por WhatsApp" (no transferencia
  // bancaria) — ver comentario en el schema de BusinessConfig.
  @IsOptional() @IsNumber() @Min(0, { message: 'El descuento no puede ser negativo' }) @Max(100, { message: 'El descuento no puede superar el 100%' }) mercadopagoDiscountPercent?: number;
  @IsOptional() @IsNumber() @Min(0, { message: 'El descuento no puede ser negativo' }) @Max(100, { message: 'El descuento no puede superar el 100%' }) transferDiscountPercent?: number;
  // RBT-691 — lista cerrada (selector, no número libre): 21% general, 10.5%
  // reducido, 0% exento. Mismos 3 valores que castiga la normativa vigente.
  @IsOptional() @IsNumber() @IsIn([0, 10.5, 21], { message: 'La alícuota de IVA debe ser 0, 10.5 o 21' }) ivaRate?: number;
  // Pedido explícito del dueño (2026-09-06) — oculta la leyenda de IVA por
  // completo en checkout/detalle sin perder `ivaRate` (ver comentario en el
  // schema). Pisa la decisión original de RBT-691 de no permitir esto.
  @IsOptional() @IsBoolean() ivaDisabled?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONTO) freeShippingFrom?: number;
  @IsOptional() @IsString() @MaxLength(3000) shippingPolicy?: string;
  // Texto corto del cartelito "Envíos" de la ficha de producto (ej: "24-72
  // hs") — 60 caracteres alcanza de sobra para un cartelito, no es un lugar
  // para explicar la política completa (eso es shippingPolicy, arriba).
  @IsOptional() @IsString() @MaxLength(60) shippingEstimateText?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(CARRIERS.length) @IsIn(CARRIERS, { each: true }) enabledCarriers?: string[];
  // Costo de envío por transportista — sin costo general de respaldo: un
  // transportista sin costo acá no calcula envío. Parcial, solo los que el
  // negocio cargó. Claves y valores se validan en businesses.service.ts
  // (contra CARRIERS y >= 0): un objeto con forma libre no se puede
  // expresar bien con decoradores de class-validator solos.
  @IsOptional() @IsObject() carrierShippingCosts?: Record<string, number>;
  @IsOptional() @IsBoolean() returnsEnabled?: boolean;
  @IsOptional() @IsBoolean() returnsCreditNoteEnabled?: boolean;
  @IsOptional() @IsBoolean() returnsMpRefundEnabled?: boolean;
  // Texto corto del cartelito "Cambios" de la ficha de producto (ej: "30
  // días gratis") — mismo criterio que shippingEstimateText de arriba.
  @IsOptional() @IsString() @MaxLength(60) returnsWindowText?: string;
  @IsOptional() @IsBoolean() cancellationsEnabled?: boolean;
  @IsOptional() @IsBoolean() cancellationsCreditNoteEnabled?: boolean;
  @IsOptional() @IsBoolean() cancellationsMpRefundEnabled?: boolean;
  @IsOptional() @IsString() @MaxLength(300) instagram?: string;
  @IsOptional() @IsString() @MaxLength(300) tiktok?: string;
  @IsOptional() @IsString() @MaxLength(300) facebook?: string;
  @IsOptional() @IsIn(CHECKOUT_PHONE_MODES) checkoutPhoneMode?: 'REQUIRED' | 'OPTIONAL' | 'HIDDEN';
}
