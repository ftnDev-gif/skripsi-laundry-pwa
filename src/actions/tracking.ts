'use server';

import { prisma } from '@/lib/prisma';
import { LaundryStatus, OrderWithRelations, mapOrderToTransactionView } from '@/lib/orderMapper';

export interface PublicTrackedOrder {
  id: string;
  invoiceNumber: string;
  serviceType: string;
  unit: string;
  weight: number;
  quantityLabel: string;
  totalPrice: number;
  status: LaundryStatus;
  paymentStatus: string;
  notes: string | null;
  basketPhoto: string | null;
  createdAt: string;
  estimatedCompletionDate: string | null;
}

export interface PublicPhoneTrackingResult {
  success: boolean;
  error?: string;
  notFound?: boolean;
  hasCompletedOnly?: boolean;
  customerName?: string;
  maskedPhone?: string;
  orders: PublicTrackedOrder[];
}

function buildPhoneCandidates(rawInput: string): string[] {
  const digits = (rawInput || '').replace(/\D/g, '');
  if (!digits) return [];

  const candidates = new Set<string>([digits]);

  if (digits.startsWith('0')) {
    const withoutZero = digits.slice(1);
    candidates.add(`62${withoutZero}`);
    candidates.add(withoutZero);
  } else if (digits.startsWith('62')) {
    const without62 = digits.slice(2);
    candidates.add(`0${without62}`);
    candidates.add(without62);
  } else if (digits.startsWith('8')) {
    candidates.add(`62${digits}`);
    candidates.add(`0${digits}`);
  }

  return Array.from(candidates);
}

function maskPhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 6) return digits;
  return `${digits.slice(0, 4)}••••${digits.slice(-3)}`;
}

export async function searchPublicOrdersByPhone(
  rawPhone: string
): Promise<PublicPhoneTrackingResult> {
  const trimmed = (rawPhone || '').trim();
  const digits = trimmed.replace(/\D/g, '');

  if (digits.length < 8) {
    return {
      success: false,
      error: 'Masukkan minimal 8 digit Nomor HP / WhatsApp yang terdaftar di kasir.',
      orders: [],
    };
  }

  const candidates = buildPhoneCandidates(digits);

  // Privasi: hanya ambil pesanan AKTIF (orderStatus !== 'selesai')
  const customer = await prisma.customer.findFirst({
    where: {
      phoneNumber: {
        in: candidates,
      },
    },
    include: {
      orders: {
        where: {
          orderStatus: {
            not: 'selesai',
          },
        },
        include: {
          customer: true,
          orderItems: {
            include: { service: true },
          },
        },
        orderBy: {
          entryDate: 'desc',
        },
        take: 20,
      },
    },
  });

  if (!customer) {
    return {
      success: true,
      notFound: true,
      hasCompletedOnly: false,
      orders: [],
    };
  }

  // Jika tidak ada pesanan aktif, cek apakah pelanggan punya riwayat selesai (tanpa mengembalikan datanya)
  if (customer.orders.length === 0) {
    const completedCount = await prisma.order.count({
      where: {
        customerId: customer.id,
        orderStatus: 'selesai',
      },
    });

    if (completedCount > 0) {
      return {
        success: true,
        notFound: false,
        hasCompletedOnly: true,
        customerName: customer.name,
        maskedPhone: maskPhoneNumber(customer.phoneNumber),
        orders: [],
      };
    }

    return {
      success: true,
      notFound: true,
      hasCompletedOnly: false,
      orders: [],
    };
  }

  const mappedOrders: PublicTrackedOrder[] = customer.orders.map((order: OrderWithRelations) => {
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
      estimatedCompletionDate:
        view.estimatedCompletionDate instanceof Date
          ? view.estimatedCompletionDate.toISOString()
          : view.estimatedCompletionDate
            ? String(view.estimatedCompletionDate)
            : null,
    };
  });

  return {
    success: true,
    notFound: false,
    hasCompletedOnly: false,
    customerName: customer.name,
    maskedPhone: maskPhoneNumber(customer.phoneNumber),
    orders: mappedOrders,
  };
}
