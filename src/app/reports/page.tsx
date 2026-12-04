import { prisma } from '@/lib/prisma';
import { OrderWithRelations, mapOrderToTransactionView } from '@/lib/orderMapper';
import ReportClient, { ReportTransaction } from './ReportClient';

export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  const rawOrders = await prisma.order.findMany({
    include: {
      customer: true,
      orderItems: {
        include: { service: true },
      },
    },
    orderBy: {
      entryDate: 'desc',
    },
  });

  const transactions: ReportTransaction[] = rawOrders.map((order: OrderWithRelations) => {
    const view = mapOrderToTransactionView(order);
    return {
      id: view.id,
      invoiceNumber: view.invoiceNumber,
      customerId: view.customerId,
      serviceType: view.serviceType,
      unit: view.unit,
      weight: view.weight,
      kgWeight: view.kgWeight,
      pcsCount: view.pcsCount,
      quantityLabel: view.quantityLabel,
      totalPrice: view.totalPrice,
      paymentStatus: view.paymentStatus,
      createdAt:
        view.createdAt instanceof Date
          ? view.createdAt.toISOString()
          : String(view.createdAt),
      customer: {
        id: view.customer.id,
        name: view.customer.name,
        phone: view.customer.phone,
      },
    };
  });

  return <ReportClient transactions={transactions} />;
}
