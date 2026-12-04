import HeaderBrand from '@/components/HeaderBrand';
import FooterBrand from '@/components/FooterBrand';
import { prisma } from '@/lib/prisma';
import { mapOrderToTransactionView } from '@/lib/orderMapper';
import Link from 'next/link';
import { ArrowLeft, ScanLine, Receipt, FileText, Printer } from 'lucide-react';
import ScanClient from './ScanClient';
import TrackingStepper from '@/components/TrackingStepper';
import OrderConditionCard from '@/components/OrderConditionCard';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ScanManagePage({ params }: PageProps) {
  const resolvedParams = await params;
  const idOrInvoice = resolvedParams.id;
  const numericId = Number(idOrInvoice);

  const rawOrder = await prisma.order.findFirst({
    where: {
      OR: [
        { invoiceCode: idOrInvoice },
        ...(!Number.isNaN(numericId) ? [{ id: numericId }] : []),
      ],
    },
    include: {
      customer: true,
      orderItems: {
        include: { service: true },
      },
    },
  });

  const transaction = rawOrder ? mapOrderToTransactionView(rawOrder) : null;

  if (!transaction) {
    return (
      <div className="min-h-screen w-full bg-slate-50 flex justify-center py-6 px-4">
        <div className="w-full max-w-md bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex flex-col gap-6 items-center justify-center text-center">
          <HeaderBrand layout="row" subtitle="KASIR"/>
          <div className="my-8">
            <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4 border border-amber-100">
              <FileText className="w-8 h-8"/>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Transaksi Tidak Ditemukan</h2>
            <p className="text-sm text-slate-500 mb-6">
              Nomor invoice atau ID &quot;{idOrInvoice}&quot; tidak terdaftar di sistem.
            </p>
            <Link className="inline-flex items-center gap-2 bg-blue-600 text-white font-medium px-5 py-2.5 rounded-xl text-sm hover:bg-blue-700 transition-colors" href="/scan">
              <ScanLine className="w-4 h-4"/>
              Pindai Ulang
            </Link>
          </div>
          <FooterBrand/>
        </div>
      </div>
    );
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  };

  const paymentBadgeClass = transaction.paymentStatus === 'LUNAS'
    ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/30'
    : 'bg-amber-400/20 text-amber-200 border border-amber-300/30';

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center py-6 px-4">
      <div className="w-full max-w-md bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex flex-col gap-6">
        {/* Header */}
        <header className="flex items-center justify-between">
          <HeaderBrand layout="row" subtitle="KASIR"/>
          <span className="bg-blue-50 text-blue-600 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest">
            MANAJEMEN
          </span>
        </header>

        {/* Navigasi */}
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500 shadow-sm transition-transform active:scale-95 hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <p className="text-xs font-bold text-slate-400 tracking-widest uppercase mb-0.5">
              KONTROL STATUS
            </p>
            <h1 className="text-2xl font-bold text-slate-900">
              Kelola Pesanan
            </h1>
          </div>
        </div>

        {/* Kartu Ringkasan Nota */}
        <div className="bg-blue-600 rounded-3xl p-5 text-white shadow-lg shadow-blue-600/20 relative overflow-hidden">
          <div className="flex justify-between items-start mb-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                NOMOR RESI
              </span>
              <h3 className="text-xl font-bold text-white tracking-wide">
                {transaction.invoiceNumber}
              </h3>
            </div>
            <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${paymentBadgeClass}`}>
              {transaction.paymentStatus}
            </span>
          </div>

          <div className="space-y-2.5 border-t border-blue-400/50 pt-3.5 text-base">
            <div className="flex justify-between gap-3 text-blue-100">
              <span className="shrink-0">Pelanggan</span>
              <span className="font-bold text-white text-right">{transaction.customer.name}</span>
            </div>
            <div className="flex justify-between gap-3 text-blue-100">
              <span className="shrink-0">No. HP</span>
              <span className="font-bold text-white text-right">{transaction.customer.phone}</span>
            </div>
            {transaction.customer.address && (
              <div className="flex justify-between items-start gap-4 text-blue-100">
                <span className="shrink-0">Alamat</span>
                <span className="font-semibold text-white text-right leading-snug text-sm">
                  {transaction.customer.address}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-3 text-blue-100">
              <span className="shrink-0">Layanan</span>
              <span className="font-bold text-white text-right">{transaction.serviceType}</span>
            </div>
            <div className="flex justify-between gap-3 text-blue-100">
              <span className="shrink-0">
                {transaction.unit === 'pcs' ? 'Jumlah / Total' : 'Berat / Total'}
              </span>
              <span className="font-bold text-white text-right">
                {transaction.quantityLabel} &middot; {formatCurrency(transaction.totalPrice)}
              </span>
            </div>
            {transaction.estimatedCompletionDate && (
              <div className="flex justify-between gap-3 text-blue-100 text-sm">
                <span className="shrink-0">Estimasi Selesai</span>
                <span className="font-semibold text-white text-right">
                  {new Intl.DateTimeFormat('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(transaction.estimatedCompletionDate))}{' '}
                  WIB
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Foto Keranjang & Catatan Fisik Pakaian (tampil jika diisi) */}
        <OrderConditionCard
          basketPhoto={transaction.basketPhoto}
          notes={transaction.notes}
          title="Foto Keranjang & Catatan Pakaian"
        />

        {/* Garis Tracking Stepper Tahapan Cucian */}
        <TrackingStepper
          serviceType={transaction.serviceType}
          unit={transaction.unit}
          status={transaction.status}
        />

        {/* Kontrol Aksi Update Status & WhatsApp */}
        <ScanClient
          transactionId={transaction.id}
          currentStatus={transaction.status}
          serviceType={transaction.serviceType}
          unit={transaction.unit}
          customerName={transaction.customer.name}
          customerPhone={transaction.customer.phone}
          invoiceNumber={transaction.invoiceNumber}
          transaction={transaction}
        />

        {/* Aksi Tambahan */}
        <div className="flex flex-col items-center gap-3.5 pt-1">
          <Link
            className="min-h-12 w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-white border-2 border-slate-300 text-slate-900 rounded-2xl text-base font-bold hover:bg-slate-50 transition-colors shadow-xs"
            href={`/transactions/receipt?invoice=${transaction.invoiceNumber}&autoprint=1`}
            target="_blank"
          >
            <Printer className="w-5 h-5 text-blue-600" />
            Cetak Struk Thermal 58mm (Opsional)
          </Link>

          <Link 
            className="min-h-12 w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-slate-100 border border-slate-200 text-slate-800 rounded-2xl text-base font-bold hover:bg-slate-200 transition-colors" 
            href="/scan"
          >
            <ScanLine className="w-5 h-5"/>
            Pindai Keranjang Lain
          </Link>

          <Link 
            className="min-h-12 w-full inline-flex items-center justify-center gap-2 text-base text-blue-700 hover:bg-blue-50 rounded-2xl font-bold py-2.5 transition-colors" 
            href={`/transactions/receipt?invoice=${transaction.invoiceNumber}`}
            target="_blank"
          >
            <Receipt className="w-5 h-5"/>
            Lihat Nota Digital
          </Link>
        </div>

        {/* Footer */}
        <FooterBrand/>
      </div>
    </div>
  );
}