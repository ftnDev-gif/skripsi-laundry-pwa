export const LaundryStatus = {
  ANTREAN: 'ANTREAN',
  DICUCI: 'DICUCI',
  DISETRIKA: 'DISETRIKA',
  SIAP_DIAMBIL: 'SIAP_DIAMBIL',
  SELESAI: 'SELESAI',
} as const;

export type LaundryStatus = (typeof LaundryStatus)[keyof typeof LaundryStatus];

export const PaymentStatus = {
  LUNAS: 'LUNAS',
  KASBON: 'KASBON',
} as const;

export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export type ServiceUnit = 'kg' | 'pcs' | string;
export type ServiceGroupKey = 'reguler' | 'one_day' | 'express' | 'satuan';

/**
 * Klasifikasi layanan ke 4 kelompok terpisah:
 * 1. reguler : Kiloan Reguler (is_core = true)
 * 2. one_day : One Day Service (kiloan non-core ~24 jam / One Day / Kilat)
 * 3. express : Express (kiloan non-core < 24 jam / Express)
 * 4. satuan  : Layanan Satuan (unit = pcs)
 */
export function classifyServiceGroup(service: {
  name: string;
  unit: string;
  estimatedDurationHours?: number;
  is_core?: boolean;
}): ServiceGroupKey {
  if (service.is_core) {
    return 'reguler';
  }
  const unit = (service.unit || 'kg').toLowerCase();
  if (unit === 'pcs') {
    return 'satuan';
  }
  const nameLower = (service.name || '').toLowerCase();
  const hours = service.estimatedDurationHours ?? 24;
  if (
    nameLower.includes('express') ||
    nameLower.includes('ekspres') ||
    (hours > 0 && hours < 24)
  ) {
    return 'express';
  }
  return 'one_day';
}

export function getServiceGroupSortRank(service: {
  name: string;
  unit: string;
  estimatedDurationHours?: number;
  is_core?: boolean;
}): number {
  const group = classifyServiceGroup(service);
  switch (group) {
    case 'reguler':
      return 1;
    case 'one_day':
      return 2;
    case 'express':
      return 3;
    case 'satuan':
    default:
      return 4;
  }
}

export interface CustomerRecord {
  id: number | string;
  name: string;
  phoneNumber?: string;
  phone?: string;
  address?: string | null;
  createdAt?: Date;
}

export interface ServiceRecord {
  id: number;
  name: string;
  unit: string;
  price: number | string | { toString(): string };
  estimatedDurationHours: number;
  createdAt?: Date;
}

export interface OrderItemRecord {
  id: number;
  orderId: number;
  serviceId: number;
  quantity: number | string | { toString(): string };
  unitPrice: number | string | { toString(): string };
  subtotal: number | string | { toString(): string };
  service?: ServiceRecord | null;
}

export interface OrderWithRelations {
  id: number | string;
  invoiceCode: string;
  customerId: number | string;
  totalPrice: number | string | { toString(): string };
  paymentStatus: string;
  orderStatus: string;
  qrCodePath?: string | null;
  basket_photo?: string | null;
  entryDate: Date;
  estimatedCompletionDate?: Date | null;
  pickedUpAt?: Date | null;
  notes?: string | null;
  customer: CustomerRecord;
  orderItems?: OrderItemRecord[];
}

/**
 * Pembulatan angka berat aman (maksimal 1 angka di belakang koma)
 * untuk mencegah floating-point error seperti 79.19999999999.
 */
export function roundWeight(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/**
 * Format angka berat ke teks rapi berbahasa Indonesia (contoh: 79,2 atau 3).
 */
export function formatWeightNumber(value: number): string {
  const rounded = roundWeight(value);
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(rounded);
}

/**
 * Format label satuan standar ('Kg' atau 'Pcs').
 */
export function formatUnitLabel(unit?: string | null): string {
  return (unit || 'kg').toLowerCase() === 'pcs' ? 'Pcs' : 'Kg';
}

/**
 * Format kuantitas beserta satuan ('3,5 Kg' atau '2 Pcs').
 */
export function formatQuantityWithUnit(quantity: number, unit?: string | null): string {
  const normalizedUnit = (unit || 'kg').toLowerCase();
  if (normalizedUnit === 'pcs') {
    return `${Math.round(quantity)} Pcs`;
  }
  return `${formatWeightNumber(quantity)} Kg`;
}

/**
 * Kalkulasi subtotal aman dari floating-point error (dibulatkan ke Rupiah bulat).
 */
export function calculateSafeSubtotal(quantity: number, unitPrice: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0;
  return Math.round(quantity * unitPrice + Number.EPSILON);
}

/**
 * Kategori alur pengerjaan berdasarkan nama/unit layanan.
 * - 'iron_only': Setrika Saja (Antrean -> Disetrika -> Siap Diambil -> Selesai)
 * - 'fold': Cuci Lipat (Antrean -> Dicuci -> Dilipat -> Siap Diambil -> Selesai)
 * - 'piece_wash': Satuan seperti Selimut/Bed Cover/Boneka (Antrean -> Dicuci -> Dikemas -> Siap Diambil -> Selesai)
 * - 'full': Cuci & Setrika reguler/kilat (Antrean -> Dicuci -> Disetrika -> Siap Diambil -> Selesai)
 */
export function getServiceWorkflowType(
  serviceType: string,
  unit?: string | null
): 'iron_only' | 'fold' | 'piece_wash' | 'full' {
  const lower = (serviceType || '').toLowerCase();
  if (lower.includes('setrika saja') || lower.includes('hanya setrika')) {
    return 'iron_only';
  }
  if (lower.includes('lipat') || lower.includes('kering')) {
    return 'fold';
  }
  if (
    (unit || '').toLowerCase() === 'pcs' ||
    lower.includes('selimut') ||
    lower.includes('bed cover') ||
    lower.includes('bedcover') ||
    lower.includes('boneka')
  ) {
    return 'piece_wash';
  }
  return 'full';
}

export function toDbOrderStatus(status: LaundryStatus | string): string {
  const normalized = (status || '').toUpperCase();
  switch (normalized) {
    case 'ANTREAN':
    case 'ANTRE':
      return 'antre';
    case 'DICUCI':
      return 'dicuci';
    case 'DISETRIKA':
    case 'DILIPAT':
      return 'disetrika';
    case 'SIAP_DIAMBIL':
      return 'siap_diambil';
    case 'SELESAI':
      return 'selesai';
    default:
      return 'antre';
  }
}

export function fromDbOrderStatus(orderStatus: string): LaundryStatus {
  const normalized = (orderStatus || '').toLowerCase();
  switch (normalized) {
    case 'antre':
    case 'antrean':
      return LaundryStatus.ANTREAN;
    case 'dicuci':
      return LaundryStatus.DICUCI;
    case 'disetrika':
    case 'dilipat':
      return LaundryStatus.DISETRIKA;
    case 'siap_diambil':
      return LaundryStatus.SIAP_DIAMBIL;
    case 'selesai':
      return LaundryStatus.SELESAI;
    default:
      return LaundryStatus.ANTREAN;
  }
}

export function toDbPaymentStatus(status: PaymentStatus | string): string {
  const normalized = (status || '').toUpperCase();
  if (normalized === 'LUNAS' || normalized === 'PAID') {
    return 'paid';
  }
  return 'unpaid';
}

export function fromDbPaymentStatus(paymentStatus: string): PaymentStatus {
  const normalized = (paymentStatus || '').toLowerCase();
  if (normalized === 'paid' || normalized === 'lunas') {
    return PaymentStatus.LUNAS;
  }
  return PaymentStatus.KASBON;
}

export function mapOrderToTransactionView(order: OrderWithRelations | any) {
  const items: any[] = Array.isArray(order.orderItems) ? order.orderItems : [];
  const primaryItem: any = items[0];
  const primaryUnit: string = (primaryItem?.service?.unit || 'kg').toLowerCase();

  let rawKg = 0;
  let rawPcs = 0;
  let rawTotalQty = 0;

  for (const item of items) {
    const qty = Number(item.quantity || 0);
    const itemUnit = (item.service?.unit || 'kg').toLowerCase();
    rawTotalQty += qty;
    if (itemUnit === 'pcs') {
      rawPcs += qty;
    } else {
      rawKg += qty;
    }
  }

  const kgWeight = roundWeight(rawKg);
  const pcsCount = Math.round(rawPcs);
  const normalizedQuantity = primaryUnit === 'pcs' ? Math.round(rawTotalQty) : roundWeight(rawTotalQty);

  const unitPrice = primaryItem ? Number(primaryItem.unitPrice || 0) : 0;

  const serviceName =
    items.length > 0
      ? items
          .map((item: any) => item.service?.name || 'Cuci & Setrika (Komplit)')
          .join(', ')
      : 'Cuci & Setrika (Komplit)';

  const customerPhone = order.customer?.phoneNumber || order.customer?.phone || '';

  return {
    id: String(order.id),
    orderId: Number(order.id),
    invoiceNumber: order.invoiceCode,
    invoiceCode: order.invoiceCode,
    customerId: String(order.customerId),
    serviceType: serviceName,
    unit: primaryUnit,
    weight: normalizedQuantity,
    kgWeight,
    pcsCount,
    quantityLabel: formatQuantityWithUnit(normalizedQuantity, primaryUnit),
    pricePerKg: unitPrice,
    unitPrice,
    totalPrice: Number(order.totalPrice || 0),
    status: fromDbOrderStatus(order.orderStatus),
    orderStatus: order.orderStatus,
    paymentStatus: fromDbPaymentStatus(order.paymentStatus),
    rawPaymentStatus: order.paymentStatus,
    notes: order.notes ?? null,
    basketPhoto: order.basket_photo ?? null,
    basket_photo: order.basket_photo ?? null,
    qrCodePath: order.qrCodePath ?? null,
    entryDate: order.entryDate,
    estimatedCompletionDate: order.estimatedCompletionDate ?? null,
    pickedUpAt: order.pickedUpAt ?? null,
    createdAt: order.entryDate,
    customer: {
      id: String(order.customer?.id ?? order.customerId),
      name: order.customer?.name || 'Pelanggan',
      phone: customerPhone,
      phoneNumber: customerPhone,
      address: order.customer?.address ?? null,
    },
    orderItems: items.map((item: any) => ({
      id: item.id,
      orderId: item.orderId,
      serviceId: item.serviceId,
      quantity:
        (item.service?.unit || 'kg').toLowerCase() === 'pcs'
          ? Math.round(Number(item.quantity || 0))
          : roundWeight(Number(item.quantity || 0)),
      unitPrice: Number(item.unitPrice || 0),
      subtotal: Number(item.subtotal || 0),
      service: item.service
        ? {
            id: item.service.id,
            name: item.service.name,
            unit: item.service.unit,
            price: Number(item.service.price || 0),
            estimatedDurationHours: item.service.estimatedDurationHours,
          }
        : undefined,
    })),
  };
}
