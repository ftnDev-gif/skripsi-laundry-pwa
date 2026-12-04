import { prisma } from '@/lib/prisma';
import { OrderWithRelations, mapOrderToTransactionView } from '@/lib/orderMapper';
import CustomerListClient, { CustomerSummaryItem } from './CustomerListClient';

export const dynamic = 'force-dynamic';

interface CustomerRecordWithOrders {
  id: number;
  name: string;
  phoneNumber: string;
  address: string | null;
  createdAt: Date;
  orders: OrderWithRelations[];
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; q?: string }>;
}) {
  const { filter, q } = await searchParams;

  const rawCustomers: CustomerRecordWithOrders[] = await prisma.customer.findMany({
    include: {
      orders: {
        include: {
          customer: true,
          orderItems: {
            include: { service: true },
          },
        },
        orderBy: {
          entryDate: 'desc',
        },
      },
    },
    orderBy: {
      name: 'asc',
    },
  });

  const customers: CustomerSummaryItem[] = rawCustomers.map((customer) => {
    const orders = customer.orders.map((order) => {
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
      };
    });

    return {
      id: String(customer.id),
      name: customer.name,
      phone: customer.phoneNumber,
      address: customer.address,
      orders,
    };
  });

  // Urutkan: pelanggan yang punya kasbon & pesanan terbaru tampil lebih dulu
  customers.sort((a, b) => {
    const kasbonA = a.orders
      .filter((o) => o.paymentStatus === 'KASBON')
      .reduce((sum, o) => sum + o.totalPrice, 0);
    const kasbonB = b.orders
      .filter((o) => o.paymentStatus === 'KASBON')
      .reduce((sum, o) => sum + o.totalPrice, 0);

    if (kasbonA !== kasbonB) return kasbonB - kasbonA;
    return a.name.localeCompare(b.name, 'id');
  });

  return (
    <CustomerListClient
      initialCustomers={customers}
      initialFilter={filter === 'kasbon' ? 'Kasbon' : 'Semua'}
      initialQuery={q || ''}
    />
  );
}
