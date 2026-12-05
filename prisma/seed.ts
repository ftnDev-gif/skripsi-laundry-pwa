import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient() as PrismaClient & {
  user: any;
  customer: any;
  service: any;
  order: any;
  orderItem: any;
  notificationLog: any;
};

export const DEFAULT_SERVICE_CATALOG = [
  // 1. Layanan Kiloan Reguler (Wajib Aktif: is_core = true, is_active = true)
  {
    name: 'Cuci & Setrika (Komplit)',
    unit: 'kg',
    price: 6000,
    estimatedDurationHours: 48,
    is_core: true,
    is_active: true,
  },
  {
    name: 'Cuci Lipat (Cuci Saja)',
    unit: 'kg',
    price: 4000,
    estimatedDurationHours: 48,
    is_core: true,
    is_active: true,
  },
  {
    name: 'Setrika Saja',
    unit: 'kg',
    price: 3000,
    estimatedDurationHours: 24,
    is_core: true,
    is_active: true,
  },
  // 2. Layanan Tambahan Kilat / One Day Service (is_core = false)
  {
    name: 'Cuci & Setrika Kilat (One Day)',
    unit: 'kg',
    price: 10000,
    estimatedDurationHours: 24,
    is_core: false,
    is_active: true,
  },
  // 3. Layanan Tambahan Satuan / Pcs (is_core = false)
  {
    name: 'Cuci Selimut',
    unit: 'pcs',
    price: 15000,
    estimatedDurationHours: 48,
    is_core: false,
    is_active: true,
  },
  {
    name: 'Cuci Bed Cover',
    unit: 'pcs',
    price: 25000,
    estimatedDurationHours: 72,
    is_core: false,
    is_active: true,
  },
  {
    name: 'Cuci Boneka',
    unit: 'pcs',
    price: 15000,
    estimatedDurationHours: 48,
    is_core: false,
    is_active: true,
  },
];

async function main() {
  // 1. Akun Kasir Default (users)
  const user = await prisma.user.upsert({
    where: { email: 'kasir@sayangan.com' },
    update: {},
    create: {
      name: 'Kasir Sayangan',
      email: 'kasir@sayangan.com',
      password: 'sayangan123',
      role: 'kasir',
    },
  });

  // 2. Data Layanan Lengkap (Kiloan Reguler is_core=true, Kilat & Satuan is_core=false)
  const seededServices: Array<{ id: number; name: string; unit: string; price: any }> = [];
  for (const svc of DEFAULT_SERVICE_CATALOG) {
    const existing = await prisma.service.findFirst({
      where: { name: svc.name },
    });
    if (existing) {
      const updated = await prisma.service.update({
        where: { id: existing.id },
        data: {
          unit: svc.unit,
          is_core: svc.is_core,
          ...(svc.is_core ? { is_active: true } : {}),
        },
      });
      seededServices.push(updated);
    } else {
      const created = await prisma.service.create({ data: svc });
      seededServices.push(created);
    }
  }

  // 3. Data Pelanggan Tersimpan (customers)
  const customer1 = await prisma.customer.upsert({
    where: { phoneNumber: '6281234567890' },
    update: {},
    create: {
      name: 'Budi Santoso',
      phoneNumber: '6281234567890',
      address: 'Jl. Garuda No. 12',
    },
  });

  await prisma.customer.upsert({
    where: { phoneNumber: '6289876543210' },
    update: {},
    create: {
      name: 'Bu Sisri',
      phoneNumber: '6289876543210',
      address: 'Perumahan Indah Asri B-3',
    },
  });

  // 4. Data Sampel Pesanan (orders + order_items + notification_logs)
  const mainService = seededServices[0];
  const existingOrder = await prisma.order.findUnique({
    where: { invoiceCode: 'INV-202610-001' },
  });

  if (!existingOrder && mainService) {
    const order = await prisma.order.create({
      data: {
        invoiceCode: 'INV-202610-001',
        customerId: customer1.id,
        totalPrice: 18000,
        paymentStatus: 'paid',
        orderStatus: 'disetrika',
        qrCodePath: '/tracking/INV-202610-001',
        notes: 'Tidak ada catatan khusus',
        orderItems: {
          create: [
            {
              serviceId: mainService.id,
              quantity: 3.0,
              unitPrice: 6000,
              subtotal: 18000,
            },
          ],
        },
        notificationLogs: {
          create: [
            {
              recipientPhone: customer1.phoneNumber,
              messageContent:
                'Halo *Budi Santoso*, terima kasih telah mencuci di *Sayangan Laundry*! Nomor Resi: INV-202610-001',
              status: 'sent',
              gatewayResponse: '{"status":true}',
            },
          ],
        },
      },
    });
    console.log(`Sampel order dibuat: ${order.invoiceCode} oleh ${user.name}`);
  }

  console.log(`Database seeding berhasil (${seededServices.length} jenis layanan tersedia)!`);
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
