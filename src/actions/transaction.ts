'use server';

import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { sendWhatsAppMessage } from '@/lib/fonnte';
import { generateReceiptMessage, generatePickupMessage } from '@/lib/whatsappTemplate';
import {
  LaundryStatus,
  calculateSafeSubtotal,
  getServiceGroupSortRank,
  mapOrderToTransactionView,
  roundWeight,
  toDbOrderStatus,
  toDbPaymentStatus,
} from '@/lib/orderMapper';
import { ensureBaseServicesReady } from '@/actions/service';

const DEFAULT_SERVICES: Record<
  string,
  { name: string; unit: string; price: number; estimatedDurationHours: number }
> = {
  cuci_setrika: {
    name: 'Cuci & Setrika (Komplit)',
    unit: 'kg',
    price: 6000,
    estimatedDurationHours: 48,
  },
  cuci_lipat: {
    name: 'Cuci Lipat (Cuci Saja)',
    unit: 'kg',
    price: 4000,
    estimatedDurationHours: 48,
  },
  setrika_saja: {
    name: 'Setrika Saja',
    unit: 'kg',
    price: 3000,
    estimatedDurationHours: 24,
  },
  kilat_one_day: {
    name: 'Cuci & Setrika Kilat (One Day)',
    unit: 'kg',
    price: 10000,
    estimatedDurationHours: 24,
  },
  cuci_selimut: {
    name: 'Cuci Selimut',
    unit: 'pcs',
    price: 15000,
    estimatedDurationHours: 48,
  },
  cuci_bed_cover: {
    name: 'Cuci Bed Cover',
    unit: 'pcs',
    price: 25000,
    estimatedDurationHours: 72,
  },
  cuci_boneka: {
    name: 'Cuci Boneka',
    unit: 'pcs',
    price: 15000,
    estimatedDurationHours: 48,
  },
};

async function resolveService(serviceIdentifier: string) {
  const numericId = Number(serviceIdentifier);
  if (!Number.isNaN(numericId) && numericId > 0) {
    const byId = await prisma.service.findUnique({ where: { id: numericId } });
    if (byId) return byId;
  }

  const preset =
    DEFAULT_SERVICES[serviceIdentifier] || DEFAULT_SERVICES.cuci_setrika;

  const existing = await prisma.service.findFirst({
    where: { name: preset.name },
  });

  if (existing) {
    return existing;
  }

  return await prisma.service.create({
    data: {
      name: preset.name,
      unit: preset.unit,
      price: preset.price,
      estimatedDurationHours: preset.estimatedDurationHours,
    },
  });
}

const ALLOWED_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_BASKET_DATA_URL_BYTES = 500 * 1024; // 500 KB (batas aman untuk kolom TEXT DB & Vercel)

async function normalizeBasketPhotoDataUrl(
  entry: FormDataEntryValue | null
): Promise<string | null> {
  if (!entry) return null;

  // Jalur utama: string Data URL Base64 hasil kompresi client (data:image/jpeg;base64,...)
  if (typeof entry === 'string') {
    const trimmed = entry.trim();
    if (!trimmed) return null;

    if (!trimmed.startsWith('data:image/') || !ALLOWED_DATA_URL_REGEX.test(trimmed)) {
      console.warn('Format Data URL foto keranjang tidak valid, mengabaikan foto.');
      return null;
    }

    if (Buffer.byteLength(trimmed, 'utf8') >= MAX_BASKET_DATA_URL_BYTES) {
      console.warn(
        'Ukuran Data URL foto keranjang melebihi 500 KB, mengabaikan foto:',
        Buffer.byteLength(trimmed, 'utf8')
      );
      return null;
    }

    return trimmed;
  }

  // Fallback kompatibilitas bila client mengirim File langsung
  if (entry instanceof File && entry.size > 0) {
    const mime = entry.type.toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      console.warn('MIME foto keranjang tidak didukung, mengabaikan foto:', mime);
      return null;
    }

    try {
      const arrayBuffer = await entry.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString('base64');
      const dataUrl = `data:${mime === 'image/jpg' ? 'image/jpeg' : mime};base64,${base64}`;

      if (Buffer.byteLength(dataUrl, 'utf8') >= MAX_BASKET_DATA_URL_BYTES) {
        console.warn('Ukuran foto keranjang hasil konversi Base64 melebihi 500 KB, mengabaikan foto.');
        return null;
      }

      return dataUrl;
    } catch (err) {
      console.warn(
        'Gagal mengonversi foto keranjang ke Base64:',
        err instanceof Error ? err.message : String(err)
      );
      return null;
    }
  }

  return null;
}

export async function createTransaction(formData: FormData) {
  const customerId = formData.get('customerId') as string | null;
  const customerName = (formData.get('customerName') as string | null)?.trim() || '';
  const customerPhone = (formData.get('customerPhone') as string | null)?.trim() || '';
  const customerAddress = (formData.get('customerAddress') as string | null)?.trim() || null;
  const weight = parseFloat(formData.get('weight') as string);
  const serviceId = (formData.get('serviceId') as string) || 'cuci_setrika';
  const rawPaymentStatus = (formData.get('paymentStatus') as string) || 'LUNAS';
  const physicalNotes =
    ((formData.get('physicalNotes') || formData.get('notes')) as string | null)?.trim() || null;
  const basketPhotoEntry = formData.get('basketPhoto');
  const printReceipt = formData.get('printReceipt') === 'true';

  if (!weight || weight <= 0) {
    throw new Error('Berat tidak valid');
  }

  if (!customerId && (!customerName || !customerPhone)) {
    throw new Error('Nama dan nomor WhatsApp wajib diisi untuk pelanggan baru');
  }

  const formattedPhone = customerPhone
    ? customerPhone.startsWith('62')
      ? customerPhone.replace(/\D/g, '')
      : '62' + customerPhone.replace(/^0+/, '').replace(/\D/g, '')
    : '';

  // Pastikan layanan tersedia di tabel services
  const serviceRecord = await resolveService(serviceId);
  const serviceUnit = (serviceRecord.unit || 'kg').toLowerCase();

  let normalizedQuantity = 0;
  if (serviceUnit === 'pcs') {
    if (!Number.isInteger(weight) || weight < 1) {
      throw new Error('Jumlah item satuan (Pcs) harus berupa bilangan bulat minimal 1');
    }
    normalizedQuantity = Math.round(weight);
  } else {
    normalizedQuantity = roundWeight(weight);
    if (normalizedQuantity <= 0) {
      throw new Error('Berat cucian harus lebih dari 0 kg');
    }
  }

  const unitPrice = Number(serviceRecord.price);
  const subtotal = calculateSafeSubtotal(normalizedQuantity, unitPrice);
  const totalPrice = subtotal;

  // Generate Nomor Invoice (contoh: INV-YYYYMM-XXX)
  const now = new Date();
  const yearMonth = `${now.getFullYear()}${(now.getMonth() + 1).toString().padStart(2, '0')}`;

  const countThisMonth = await prisma.order.count({
    where: {
      invoiceCode: {
        startsWith: `INV-${yearMonth}`,
      },
    },
  });

  const nextNumber = (countThisMonth + 1).toString().padStart(3, '0');
  const invoiceCode = `INV-${yearMonth}-${nextNumber}`;

  // Validasi & simpan Data URL Base64 foto keranjang (opsional, < 500 KB, tanpa tulis filesystem)
  let basketPhotoDataUrl: string | null = null;
  if (basketPhotoEntry) {
    try {
      basketPhotoDataUrl = await normalizeBasketPhotoDataUrl(basketPhotoEntry);
    } catch (photoErr) {
      console.warn(
        'Proses validasi foto keranjang dilewati:',
        photoErr instanceof Error ? photoErr.message : String(photoErr)
      );
      basketPhotoDataUrl = null;
    }
  }

  const estimatedCompletionDate = new Date(
    now.getTime() + serviceRecord.estimatedDurationHours * 60 * 60 * 1000
  );

  const dbPaymentStatus = toDbPaymentStatus(rawPaymentStatus);

  // Simpan Order beserta relasi Customer (connect / connectOrCreate) & OrderItem (nested write)
  const order = await prisma.order.create({
    data: {
      invoiceCode,
      totalPrice,
      paymentStatus: dbPaymentStatus,
      orderStatus: 'antre',
      qrCodePath: `/tracking/${invoiceCode}`,
      basket_photo: basketPhotoDataUrl,
      entryDate: now,
      estimatedCompletionDate,
      notes: physicalNotes,
      customer:
        customerId && customerId !== 'new'
          ? {
              connect: { id: Number(customerId) },
            }
          : {
              connectOrCreate: {
                where: { phoneNumber: formattedPhone },
                create: {
                  name: customerName,
                  phoneNumber: formattedPhone,
                  address: customerAddress,
                },
              },
            },
      orderItems: {
        create: [
          {
            serviceId: serviceRecord.id,
            quantity: normalizedQuantity,
            unitPrice,
            subtotal,
          },
        ],
      },
    },
    include: {
      customer: true,
      orderItems: {
        include: {
          service: true,
        },
      },
    },
  });

  const mappedOrder = mapOrderToTransactionView(order);

  // Kirim pesan WhatsApp & catat ke tabel notification_logs (tidak bergantung pada printer)
  let waStatus: 'sent' | 'queued' | 'failed' = 'failed';
  try {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const trackingUrl = `${appUrl}/tracking/${order.invoiceCode}`;
    const waMessage = generateReceiptMessage({
      customerName: order.customer.name,
      invoiceNumber: order.invoiceCode,
      serviceType: mappedOrder.serviceType,
      weight: mappedOrder.weight,
      unit: mappedOrder.unit,
      totalPrice: mappedOrder.totalPrice,
      trackingUrl,
      paymentStatus: mappedOrder.paymentStatus,
    });

    const waResult = await sendWhatsAppMessage(order.customer.phoneNumber, waMessage);

    waStatus =
      process.env.ENABLE_WHATSAPP_NOTIFICATION === 'false'
        ? 'queued'
        : waResult.success
          ? 'sent'
          : 'failed';

    await prisma.notificationLog.create({
      data: {
        orderId: order.id,
        recipientPhone: order.customer.phoneNumber,
        messageContent: waMessage,
        status: waStatus,
        gatewayResponse: JSON.stringify(waResult),
        sentAt: new Date(),
      },
    });
  } catch (error) {
    console.error('Terjadi kesalahan saat memproses notifikasi WhatsApp:', error);
  }

  revalidatePath('/dashboard');
  revalidatePath('/transactions');
  revalidatePath('/tracking');

  const queryParams = new URLSearchParams({
    invoice: order.invoiceCode,
    wa: waStatus,
  });
  if (printReceipt) {
    queryParams.set('autoprint', '1');
  }

  redirect(`/transactions/receipt?${queryParams.toString()}`);
}

export async function getCustomers() {
  const customers = await prisma.customer.findMany({
    orderBy: { name: 'asc' },
  });

  return customers.map((c: any) => ({
    id: String(c.id),
    name: c.name,
    phone: c.phoneNumber,
    phoneNumber: c.phoneNumber,
    address: c.address,
  }));
}

export async function getServices() {
  await ensureBaseServicesReady();

  const services = await prisma.service.findMany({
    where: {
      is_active: true,
    },
    orderBy: { id: 'asc' },
  });

  const mapped = services.map((s: any) => ({
    id: s.id,
    name: s.name,
    unit: (s.unit || 'kg').toLowerCase(),
    price: Number(s.price),
    estimatedDurationHours: s.estimatedDurationHours,
    is_active: s.is_active ?? true,
    is_core: s.is_core ?? false,
  }));

  // Urutan: 1. Kiloan Reguler -> 2. One Day Service -> 3. Express -> 4. Satuan (Pcs)
  mapped.sort(
    (
      a: { name: string; unit: string; estimatedDurationHours: number; is_core: boolean; id: number },
      b: { name: string; unit: string; estimatedDurationHours: number; is_core: boolean; id: number }
    ) => {
      const diff = getServiceGroupSortRank(a) - getServiceGroupSortRank(b);
      return diff !== 0 ? diff : a.id - b.id;
    }
  );

  return mapped;
}

export async function updateCustomerInfo(
  customerId: string | number,
  data: { name: string; phone: string; address?: string | null }
) {
  const trimmedName = (data.name || '').trim();
  const trimmedPhone = (data.phone || '').trim();
  const trimmedAddress = (data.address || '').trim() || null;

  if (!trimmedName) {
    throw new Error('Nama pelanggan tidak boleh kosong');
  }
  if (!trimmedPhone) {
    throw new Error('Nomor WhatsApp tidak boleh kosong');
  }

  const parsedCustomerId = Number(customerId);
  const cleanedDigits = trimmedPhone.replace(/\D/g, '');
  const formattedPhone = cleanedDigits.startsWith('62')
    ? cleanedDigits
    : '62' + cleanedDigits.replace(/^0+/, '');

  const existingCustomer = await prisma.customer.findUnique({
    where: { phoneNumber: formattedPhone },
  });

  if (existingCustomer && existingCustomer.id !== parsedCustomerId) {
    throw new Error('Nomor WhatsApp ini sudah digunakan oleh pelanggan lain');
  }

  const updatedCustomer = await prisma.customer.update({
    where: { id: parsedCustomerId },
    data: {
      name: trimmedName,
      phoneNumber: formattedPhone,
      address: trimmedAddress,
    },
  });

  revalidatePath('/customers');
  revalidatePath('/dashboard');
  revalidatePath('/transactions');

  return {
    id: String(updatedCustomer.id),
    name: updatedCustomer.name,
    phone: updatedCustomer.phoneNumber,
    phoneNumber: updatedCustomer.phoneNumber,
    address: updatedCustomer.address,
  };
}

export async function updateCustomerPhone(customerId: string | number, newPhone: string) {
  if (!newPhone) {
    throw new Error('Nomor telepon tidak boleh kosong');
  }

  const parsedCustomerId = Number(customerId);
  const formattedPhone = '62' + newPhone.replace(/^0+/, '').replace(/\D/g, '');

  const existingCustomer = await prisma.customer.findUnique({
    where: { phoneNumber: formattedPhone },
  });

  if (existingCustomer && existingCustomer.id !== parsedCustomerId) {
    throw new Error('Nomor WhatsApp ini sudah digunakan oleh pelanggan lain');
  }

  const updatedCustomer = await prisma.customer.update({
    where: { id: parsedCustomerId },
    data: { phoneNumber: formattedPhone },
  });

  return {
    id: String(updatedCustomer.id),
    name: updatedCustomer.name,
    phone: updatedCustomer.phoneNumber,
    phoneNumber: updatedCustomer.phoneNumber,
  };
}

export async function updateTransactionStatus(
  transactionId: string | number,
  nextStatus: LaundryStatus | string
) {
  if (!transactionId || !nextStatus) {
    throw new Error('Transaction ID dan Status baru wajib diisi');
  }

  const dbStatus = toDbOrderStatus(nextStatus);
  const numericId = Number(transactionId);
  const whereClause =
    !Number.isNaN(numericId) && numericId > 0
      ? { id: numericId }
      : { invoiceCode: String(transactionId) };

  const order = await prisma.order.update({
    where: whereClause,
    data: {
      orderStatus: dbStatus,
      ...(dbStatus === 'selesai' ? { pickedUpAt: new Date() } : {}),
    },
    include: {
      customer: true,
      orderItems: {
        include: {
          service: true,
        },
      },
    },
  });

  // Kirim WhatsApp otomatis & catat ke notification_logs saat status berubah menjadi SIAP_DIAMBIL
  const isSiapDiambil =
    dbStatus === 'siap_diambil' ||
    String(nextStatus).toUpperCase() === 'SIAP_DIAMBIL';

  if (isSiapDiambil && order.customer?.phoneNumber) {
    try {
      const message = generatePickupMessage({
        customerName: order.customer.name,
        invoiceNumber: order.invoiceCode,
      });

      const waResult = await sendWhatsAppMessage(order.customer.phoneNumber, message);

      await prisma.notificationLog.create({
        data: {
          orderId: order.id,
          recipientPhone: order.customer.phoneNumber,
          messageContent: message,
          status:
            process.env.ENABLE_WHATSAPP_NOTIFICATION === 'false'
              ? 'queued'
              : waResult.success
                ? 'sent'
                : 'failed',
          gatewayResponse: JSON.stringify(waResult),
          sentAt: new Date(),
        },
      });
    } catch (error: any) {
      console.error('Gagal mengirim atau mencatat pesan WhatsApp otomatis (Siap Diambil):', error);
    }
  }

  // Revalidasi halaman dashboard, daftar transaksi, laporan, dan tracking agar UI terbarui
  revalidatePath('/dashboard');
  revalidatePath('/transactions');
  revalidatePath('/reports');
  revalidatePath('/customers');
  revalidatePath('/tracking');
  revalidatePath('/scan/[id]', 'page');
  revalidatePath('/tracking/[id]', 'page');

  return mapOrderToTransactionView(order);
}

export async function markOrderAsPaid(transactionId: string | number) {
  if (!transactionId) {
    throw new Error('ID transaksi tidak valid');
  }

  const numericId = Number(transactionId);
  const whereClause =
    !Number.isNaN(numericId) && numericId > 0
      ? { id: numericId }
      : { invoiceCode: String(transactionId) };

  const order = await prisma.order.update({
    where: whereClause,
    data: {
      paymentStatus: 'paid',
    },
    include: {
      customer: true,
      orderItems: {
        include: {
          service: true,
        },
      },
    },
  });

  revalidatePath('/reports');
  revalidatePath('/dashboard');
  revalidatePath('/transactions');
  revalidatePath('/customers');
  revalidatePath('/tracking');
  revalidatePath('/transactions/receipt');
  revalidatePath('/scan/[id]', 'page');
  revalidatePath('/tracking/[id]', 'page');

  return mapOrderToTransactionView(order);
}

export async function markAllCustomerKasbonPaid(customerId: string | number) {
  const numericCustomerId = Number(customerId);
  if (Number.isNaN(numericCustomerId) || numericCustomerId <= 0) {
    throw new Error('ID pelanggan tidak valid');
  }

  const result = await prisma.order.updateMany({
    where: {
      customerId: numericCustomerId,
      paymentStatus: {
        not: 'paid',
      },
    },
    data: {
      paymentStatus: 'paid',
    },
  });

  revalidatePath('/reports');
  revalidatePath('/dashboard');
  revalidatePath('/transactions');
  revalidatePath('/customers');
  revalidatePath('/tracking');
  revalidatePath('/transactions/receipt');
  revalidatePath('/scan/[id]', 'page');
  revalidatePath('/tracking/[id]', 'page');

  return { updatedCount: result.count };
}

function buildPhoneSearchVariants(rawQuery: string): string[] {
  const digits = rawQuery.replace(/\D/g, '');
  if (!digits) return [];

  const variants = new Set<string>([digits]);
  if (digits.startsWith('0')) {
    const rest = digits.slice(1);
    if (rest) {
      variants.add(`62${rest}`);
      variants.add(rest);
    }
  } else if (digits.startsWith('62')) {
    const rest = digits.slice(2);
    if (rest) {
      variants.add(`0${rest}`);
      variants.add(rest);
    }
  } else if (digits.startsWith('8')) {
    variants.add(`62${digits}`);
    variants.add(`0${digits}`);
  }

  return Array.from(variants);
}

export async function searchOrdersForCashier(rawQuery: string) {
  const query = (rawQuery || '').trim();
  if (query.length < 2) {
    return [];
  }

  const phoneVariants = buildPhoneSearchVariants(query);

  const rawOrders = await prisma.order.findMany({
    where: {
      OR: [
        { invoiceCode: { contains: query, mode: 'insensitive' } },
        { customer: { name: { contains: query, mode: 'insensitive' } } },
        ...phoneVariants.map((variant) => ({
          customer: {
            phoneNumber: {
              contains: variant,
              mode: 'insensitive' as const,
            },
          },
        })),
      ],
    },
    include: {
      customer: true,
      orderItems: {
        include: { service: true },
      },
    },
    orderBy: { entryDate: 'desc' },
    take: 15,
  });

  return rawOrders.map((order: Parameters<typeof mapOrderToTransactionView>[0]) => {
    const view = mapOrderToTransactionView(order);
    return {
      id: view.id,
      invoiceNumber: view.invoiceNumber,
      serviceType: view.serviceType,
      unit: view.unit,
      weight: view.weight,
      quantityLabel: view.quantityLabel,
      totalPrice: view.totalPrice,
      status: view.status,
      paymentStatus: view.paymentStatus,
      notes: view.notes,
      basketPhoto: view.basketPhoto,
      createdAt:
        view.createdAt instanceof Date
          ? view.createdAt.toISOString()
          : String(view.createdAt),
      customer: view.customer,
    };
  });
}
