import HeaderBrand from '@/components/HeaderBrand';
import FooterBrand from '@/components/FooterBrand';
import {
  Droplets,
  Plus,
  CheckCircle2,
  Clock,
  FileText,
  ChevronRight,
  Inbox,
  PackageOpen,
  QrCode,
  LogOut,
  Receipt,
  MessageCircle,
  Eye,
  MonitorSmartphone,
  Users,
  Phone,
  Settings,
} from 'lucide-react';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import {
  LaundryStatus,
  OrderWithRelations,
  formatWeightNumber,
  getServiceWorkflowType,
  mapOrderToTransactionView,
  roundWeight,
} from '@/lib/orderMapper';
import UpdateStatusButton from '@/components/UpdateStatusButton';
import DashboardOrderSearch from '@/components/DashboardOrderSearch';
import { logoutKasir } from '@/actions/auth';
import { generatePickupMessage, createWhatsAppUrl } from '@/lib/whatsappTemplate';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  // Hanya ambil pesanan yang masih aktif / diproses (order_status !== 'selesai')
  const rawActiveOrders = await prisma.order.findMany({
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
    orderBy: [{ estimatedCompletionDate: 'asc' }, { entryDate: 'asc' }],
  });

  type DashboardOrder = ReturnType<typeof mapOrderToTransactionView>;

  const getOrderPriorityMeta = (tx: DashboardOrder) => {
    const nameLower = (tx.serviceType || '').toLowerCase();
    const primaryDuration = tx.orderItems?.[0]?.service?.estimatedDurationHours;

    // Prioritas 1: Express (kata "express"/"ekspres" atau durasi <= 12 jam)
    if (
      nameLower.includes('express') ||
      nameLower.includes('ekspres') ||
      (typeof primaryDuration === 'number' && primaryDuration > 0 && primaryDuration <= 12)
    ) {
      return {
        rank: 1,
        badgeText: 'EXPRESS',
        badgeClass: 'bg-red-600 text-white',
        cardBorderClass: 'border-red-300',
      };
    }

    // Prioritas 2: One Day Service / Kilat
    if (
      nameLower.includes('one day') ||
      nameLower.includes('kilat') ||
      nameLower.includes('1 hari')
    ) {
      return {
        rank: 2,
        badgeText: 'ONE DAY',
        badgeClass: 'bg-orange-500 text-white',
        cardBorderClass: 'border-orange-300',
      };
    }

    // Prioritas 3: Reguler & Satuan
    return {
      rank: 3,
      badgeText: null,
      badgeClass: '',
      cardBorderClass: 'border-slate-200',
    };
  };

  const activeTransactions: DashboardOrder[] = rawActiveOrders
    .map((order: OrderWithRelations) => mapOrderToTransactionView(order))
    .sort((a: DashboardOrder, b: DashboardOrder) => {
      const priorityDiff = getOrderPriorityMeta(a).rank - getOrderPriorityMeta(b).rank;
      if (priorityDiff !== 0) return priorityDiff;

      const timeA = a.estimatedCompletionDate
        ? new Date(a.estimatedCompletionDate).getTime()
        : Number.MAX_SAFE_INTEGER;
      const timeB = b.estimatedCompletionDate
        ? new Date(b.estimatedCompletionDate).getTime()
        : Number.MAX_SAFE_INTEGER;

      if (timeA !== timeB) return timeA - timeB;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

  const totalActiveKg = roundWeight(
    activeTransactions.reduce((acc: number, curr: DashboardOrder) => acc + (curr.kgWeight || 0), 0)
  );
  const totalActivePcs = activeTransactions.reduce(
    (acc: number, curr: DashboardOrder) => acc + (curr.pcsCount || 0),
    0
  );
  const totalActiveIncome = activeTransactions.reduce(
    (acc: number, curr: DashboardOrder) => acc + curr.totalPrice,
    0
  );

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(amount);

  const today = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const getStatusDisplay = (status: LaundryStatus, serviceType: string, unit?: string) => {
    const workflow = getServiceWorkflowType(serviceType, unit);
    let result = {
      icon: <FileText className="h-6 w-6 text-slate-600" />,
      bgIcon: 'bg-slate-100',
      badgeText: status as string,
      badgeClass: 'bg-slate-100 text-slate-800 border border-slate-300',
      actionText: 'Update',
    };

    switch (status) {
      case 'SELESAI':
        result = {
          icon: <CheckCircle2 className="h-6 w-6 text-emerald-700" />,
          bgIcon: 'bg-emerald-50',
          badgeText: 'Selesai',
          badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-300',
          actionText: 'Ambil Cucian',
        };
        break;
      case 'ANTREAN':
        result = {
          icon: <FileText className="h-6 w-6 text-amber-700" />,
          bgIcon: 'bg-amber-50',
          badgeText: 'Menunggu',
          badgeClass: 'bg-amber-50 text-amber-900 border border-amber-300',
          actionText: workflow === 'iron_only' ? 'Mulai Setrika' : 'Mulai Cuci',
        };
        break;
      case 'DICUCI':
      case 'DISETRIKA':
        result = {
          icon: <Clock className="h-6 w-6 text-indigo-700" />,
          bgIcon: 'bg-indigo-50',
          badgeText:
            status === 'DICUCI'
              ? 'Sedang Dicuci'
              : workflow === 'fold'
                ? 'Sedang Dilipat'
                : workflow === 'piece_wash'
                  ? 'Sedang Dikemas'
                  : 'Sedang Disetrika',
          badgeClass: 'bg-indigo-50 text-indigo-900 border border-indigo-300',
          actionText:
            status === 'DICUCI'
              ? workflow === 'fold'
                ? 'Lanjut Lipat'
                : workflow === 'piece_wash'
                  ? 'Lanjut Kemas'
                  : 'Lanjut Setrika'
              : 'Siap Diambil',
        };
        break;
      case 'SIAP_DIAMBIL':
        result = {
          icon: <CheckCircle2 className="h-6 w-6 text-blue-700" />,
          bgIcon: 'bg-blue-50',
          badgeText: 'Siap Diambil',
          badgeClass: 'bg-blue-50 text-blue-900 border border-blue-300',
          actionText: 'Selesaikan',
        };
        break;
    }

    return result;
  };

  const formatTime = (date: Date) =>
    new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center py-6 px-4">
      <div className="w-full max-w-md bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex flex-col gap-6">
        {/* Header Area */}
        <header className="flex items-center justify-between gap-2">
          <HeaderBrand subtitle="KASIR" layout="row" />
          <form action={logoutKasir}>
            <button
              type="submit"
              className="min-h-12 flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-red-600 shadow-xs hover:bg-red-50 hover:border-red-300 transition-colors"
              title="Keluar"
            >
              <LogOut className="h-4 w-4" />
              <span className="text-sm font-bold">Keluar</span>
            </button>
          </form>
        </header>

        {/* Main Content */}
        <main className="space-y-6">
          {/* Greeting & Date */}
          <div>
            <p className="text-base text-slate-600 font-medium mb-1">Selamat datang, Kasir!</p>
            <div className="flex items-end justify-between gap-2">
              <h2 className="text-2xl font-bold text-slate-900">Ringkasan Hari Ini</h2>
              <span className="text-sm font-bold text-blue-700 bg-blue-50 border border-blue-100 px-3 py-1 rounded-lg shrink-0">
                {today}
              </span>
            </div>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-2 gap-3.5">
            {/* Card 1: Total Cucian Aktif */}
            <div className="bg-blue-600 rounded-3xl p-4 text-white shadow-lg shadow-blue-600/20 relative overflow-hidden">
              <div className="flex justify-between items-start mb-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20">
                  <Droplets className="h-5 w-5 text-white" />
                </div>
                <span className="text-xs font-bold text-blue-100">Aktif</span>
              </div>
              <div>
                {totalActiveKg > 0 || totalActivePcs === 0 ? (
                  <h3 className="text-2xl font-bold mb-0.5 leading-tight">
                    {formatWeightNumber(totalActiveKg)} Kg
                  </h3>
                ) : (
                  <h3 className="text-2xl font-bold mb-0.5 leading-tight">
                    {totalActivePcs} Pcs
                  </h3>
                )}
                {totalActiveKg > 0 && totalActivePcs > 0 && (
                  <span className="inline-block mb-1 px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-bold text-white">
                    + {totalActivePcs} Pcs Satuan
                  </span>
                )}
                <p className="text-sm font-medium text-blue-100">Cucian diproses</p>
              </div>
            </div>

            {/* Card 2: Pendapatan Aktif */}
            <div className="bg-slate-50 rounded-3xl p-4 border border-slate-200 shadow-xs">
              <div className="flex justify-between items-start mb-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100">
                  <Inbox className="h-5 w-5 text-emerald-700" />
                </div>
                <span className="text-xs font-bold text-slate-600">Aktif</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 mb-0.5 leading-tight">
                  {formatCurrency(totalActiveIncome)}
                </h3>
                <p className="text-sm font-medium text-slate-600">Estimasi Tagihan</p>
              </div>
            </div>
          </div>

          {/* Action Buttons Area */}
          <div className="space-y-3.5">
            {/* Main Action */}
            <Link
              href="/transactions/new"
              className="w-full min-h-14 flex items-center justify-center py-4 px-5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-lg font-bold shadow-lg shadow-blue-600/20 active:scale-[0.98] transition-all focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
            >
              <Plus className="h-6 w-6 mr-2" />
              Tambah Transaksi Baru
            </Link>

            {/* Secondary Actions */}
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/scan"
                className="min-h-16 flex items-center gap-2 px-2.5 py-3 bg-slate-50 rounded-2xl border border-slate-300 text-slate-900 shadow-xs active:scale-[0.98] transition-all hover:bg-slate-100 overflow-hidden"
              >
                <div className="h-9 w-9 bg-white rounded-xl flex items-center justify-center shrink-0 shadow-xs border border-slate-200">
                  <QrCode className="h-4 w-4 text-slate-800" />
                </div>
                <span className="min-w-0 flex-1 text-xs sm:text-[13px] font-bold leading-tight">
                  Scan QR
                  <br />
                  Keranjang
                </span>
              </Link>

              <Link
                href="/customers"
                className="min-h-16 flex items-center gap-2 px-2.5 py-3 bg-slate-50 rounded-2xl border border-slate-300 text-slate-900 shadow-xs active:scale-[0.98] transition-all hover:bg-slate-100 overflow-hidden"
              >
                <div className="h-9 w-9 bg-white rounded-xl flex items-center justify-center shrink-0 shadow-xs border border-slate-200">
                  <Users className="h-4 w-4 text-blue-700" />
                </div>
                <span className="min-w-0 flex-1 text-xs sm:text-[13px] font-bold leading-tight">
                  Data
                  <br />
                  Pelanggan
                </span>
              </Link>

              <Link
                href="/qr-meja"
                className="min-h-16 flex items-center gap-2 px-2.5 py-3 bg-blue-50 rounded-2xl border border-blue-300 text-blue-900 shadow-xs active:scale-[0.98] transition-all hover:bg-blue-100/70 overflow-hidden"
              >
                <div className="h-9 w-9 bg-white rounded-xl flex items-center justify-center shrink-0 shadow-xs border border-blue-200">
                  <MonitorSmartphone className="h-4 w-4 text-blue-700" />
                </div>
                <span className="min-w-0 flex-1 text-xs sm:text-[13px] font-bold leading-tight">
                  QR Meja
                  <br />
                  Pelanggan
                </span>
              </Link>

              <Link
                href="/reports"
                className="min-h-16 flex items-center gap-2 px-2.5 py-3 bg-slate-50 rounded-2xl border border-slate-300 text-slate-900 shadow-xs active:scale-[0.98] transition-all hover:bg-slate-100 overflow-hidden"
              >
                <div className="h-9 w-9 bg-white rounded-xl flex items-center justify-center shrink-0 shadow-xs border border-slate-200">
                  <FileText className="h-4 w-4 text-slate-800" />
                </div>
                <span className="min-w-0 flex-1 text-xs sm:text-[13px] font-bold leading-tight">
                  Laporan &amp;
                  <br />
                  Kasbon
                </span>
              </Link>
            </div>

            {/* Menu Pengaturan Layanan & Tarif */}
            <Link
              href="/settings/services"
              className="min-h-14 w-full flex items-center justify-between gap-3 px-3.5 py-3.5 bg-slate-50 hover:bg-slate-100 rounded-2xl border border-slate-300 text-slate-900 shadow-xs active:scale-[0.99] transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-9 w-9 bg-white rounded-xl flex items-center justify-center shrink-0 shadow-xs border border-slate-200">
                  <Settings className="h-5 w-5 text-blue-700" />
                </div>
                <div className="min-w-0">
                  <span className="block text-base font-bold leading-tight text-slate-900">
                    Kelola Layanan
                  </span>
                  <span className="block text-xs font-medium text-slate-600 mt-0.5">
                    Atur tarif &amp; durasi
                  </span>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-500 shrink-0" />
            </Link>
          </div>

          {/* Pencarian Pesanan Berbasis Nomor HP / Nama / Invoice */}
          <DashboardOrderSearch />

          {/* Activity Section — Khusus Pesanan Aktif (orderStatus !== 'selesai') */}
          <section className="pt-2">
            <div className="flex items-end justify-between gap-2 mb-4">
              <div>
                <p className="text-xs font-bold tracking-wider text-slate-600 uppercase mb-0.5">
                  Antrean Diproses ({activeTransactions.length})
                </p>
                <h3 className="text-xl font-bold text-slate-900">Pesanan Aktif</h3>
              </div>
              <Link
                href="/transactions"
                className="min-h-10 px-2.5 flex items-center text-sm font-bold text-blue-700 hover:bg-blue-50 rounded-xl transition-colors shrink-0"
              >
                Lihat Semua <ChevronRight className="h-4 w-4 ml-0.5" />
              </Link>
            </div>

            {/* Active Orders List */}
            {activeTransactions.length === 0 ? (
              <div className="bg-slate-50 rounded-3xl p-8 border border-slate-200 text-center flex flex-col items-center justify-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 mb-4">
                  <PackageOpen className="h-8 w-8" />
                </div>
                <h4 className="text-lg font-bold text-slate-900 mb-1">
                  Tidak ada cucian diproses
                </h4>
                <p className="text-base text-slate-600 mb-5 leading-relaxed">
                  Semua cucian sudah selesai. Lihat riwayat selesai di menu Semua Transaksi atau tambah pesanan baru.
                </p>
                <div className="flex flex-col w-full gap-2.5">
                  <Link
                    href="/transactions/new"
                    className="min-h-12 w-full inline-flex items-center justify-center px-5 py-3 bg-blue-600 text-white rounded-xl text-base font-bold shadow-sm hover:bg-blue-700 transition-colors"
                  >
                    <Plus className="h-5 w-5 mr-1.5" />
                    Buat Transaksi Baru
                  </Link>
                  <Link
                    href="/transactions"
                    className="min-h-12 w-full inline-flex items-center justify-center px-5 py-3 bg-white border border-slate-300 text-slate-800 rounded-xl text-base font-bold hover:bg-slate-100 transition-colors"
                  >
                    Lihat Riwayat Selesai
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {activeTransactions.map((tx: DashboardOrder) => {
                  const display = getStatusDisplay(tx.status, tx.serviceType, tx.unit);
                  const priority = getOrderPriorityMeta(tx);
                  const isKasbon = tx.paymentStatus === 'KASBON';
                  return (
                    <div
                      key={tx.id}
                      className={`bg-white rounded-2xl p-4 border-2 shadow-xs space-y-3.5 ${priority.cardBorderClass}`}
                    >
                      {/* Header Kartu + Thumbnail Foto Keranjang */}
                      <div className="flex items-start gap-3.5">
                        <Link
                          href={`/scan/${tx.invoiceNumber}`}
                          className="flex-none"
                          title={tx.basketPhoto ? 'Lihat detail & foto keranjang' : 'Kelola pesanan'}
                        >
                          {tx.basketPhoto ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={tx.basketPhoto}
                              alt={`Foto keranjang ${tx.customer.name}`}
                              loading="lazy"
                              className="w-14 h-14 rounded-lg object-cover border border-slate-300 shadow-xs"
                            />
                          ) : (
                            <div
                              className={`flex w-14 h-14 items-center justify-center rounded-lg ${display.bgIcon} border border-slate-200 hover:opacity-85 transition-opacity`}
                            >
                              {display.icon}
                            </div>
                          )}
                        </Link>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex items-center flex-wrap gap-1.5">
                              <Link href={`/scan/${tx.invoiceNumber}`} className="min-w-0 hover:underline">
                                <h4 className="text-lg font-bold text-slate-900 truncate leading-snug">
                                  {tx.customer.name}
                                </h4>
                              </Link>
                              {priority.badgeText && (
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 text-[11px] font-extrabold tracking-wider uppercase rounded-md shrink-0 ${priority.badgeClass}`}
                                >
                                  {priority.badgeText}
                                </span>
                              )}
                            </div>
                            <span
                              className={`inline-flex items-center px-2.5 py-1 text-xs font-bold rounded-full shrink-0 ${display.badgeClass}`}
                            >
                              {display.badgeText}
                            </span>
                          </div>

                          <p className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                            <span>{tx.customer.phone}</span>
                          </p>
                          <p className="text-xs font-medium text-slate-600">
                            Masuk: {formatTime(tx.createdAt)} WIB
                            {tx.estimatedCompletionDate && (
                              <>
                                {' '}&bull;{' '}
                                <span
                                  className={
                                    priority.rank === 1
                                      ? 'font-bold text-red-700'
                                      : priority.rank === 2
                                        ? 'font-bold text-orange-700'
                                        : 'font-semibold text-slate-700'
                                  }
                                >
                                  Target: {formatTime(new Date(tx.estimatedCompletionDate))} WIB
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      {/* Body Kartu: Layanan, Berat/Jumlah, Total & Status Bayar */}
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            href={`/scan/${tx.invoiceNumber}`}
                            className="text-sm font-bold text-blue-700 hover:underline"
                          >
                            {tx.invoiceNumber}
                          </Link>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              isKasbon
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                            }`}
                          >
                            {isKasbon ? 'Kasbon' : 'Lunas'}
                          </span>
                        </div>
                        <p className="text-base font-semibold text-slate-900">
                          {tx.quantityLabel} &bull; {tx.serviceType}
                        </p>
                        <p className="text-base font-bold text-blue-700">
                          {formatCurrency(tx.totalPrice)}
                        </p>
                      </div>

                      {/* Footer Kartu: Tombol Aksi min-h-12 */}
                      <div className="flex flex-wrap justify-between items-center gap-2.5 pt-1">
                        <div className="flex-1 min-w-[140px]">
                          <UpdateStatusButton
                            transactionId={tx.id}
                            currentStatus={tx.status}
                            serviceType={tx.serviceType}
                            actionText={display.actionText}
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          {tx.status === 'SIAP_DIAMBIL' && tx.customer.phone && (
                            <a
                              href={createWhatsAppUrl(
                                tx.customer.phone,
                                generatePickupMessage(tx.customer.name, tx.invoiceNumber)
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-12 min-w-12 px-3 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl border border-emerald-300 transition-colors flex items-center justify-center"
                              title="Kirim Pengingat Siap Diambil via WhatsApp"
                              aria-label="Kirim Pengingat WhatsApp"
                            >
                              <MessageCircle className="h-5 w-5" />
                            </a>
                          )}
                          <Link
                            href={`/scan/${tx.invoiceNumber}`}
                            className="min-h-12 min-w-12 px-3 text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl border border-blue-200 transition-colors flex items-center justify-center"
                            title="Kelola Detail Pesanan"
                            aria-label="Kelola Detail Pesanan"
                          >
                            <Eye className="h-5 w-5" />
                          </Link>
                          <Link
                            href={`/transactions/receipt?id=${tx.id}`}
                            className="min-h-12 min-w-12 px-3 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl border border-slate-300 transition-colors flex items-center justify-center"
                            title="Lihat Nota Digital"
                            aria-label="Lihat Nota Digital"
                          >
                            <Receipt className="h-5 w-5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </main>

        {/* Footer Text */}
        <FooterBrand />
      </div>
    </div>
  );
}
