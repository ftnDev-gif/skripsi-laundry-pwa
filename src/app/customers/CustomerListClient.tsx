'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Search,
  Users,
  HandCoins,
  Phone,
  MapPin,
  CheckCircle2,
  MessageCircle,
  ChevronDown,
  ChevronUp,
  Camera,
  Eye,
  Receipt,
  Printer,
  Loader2,
  PackageOpen,
} from 'lucide-react';
import HeaderBrand from '@/components/HeaderBrand';
import FooterBrand from '@/components/FooterBrand';
import { LaundryStatus, getServiceWorkflowType } from '@/lib/orderMapper';
import { markOrderAsPaid, markAllCustomerKasbonPaid } from '@/actions/transaction';
import { createWhatsAppUrl } from '@/lib/whatsappTemplate';

export interface CustomerOrderItem {
  id: string;
  invoiceNumber: string;
  serviceType: string;
  unit: string;
  weight: number;
  quantityLabel: string;
  totalPrice: number;
  status: LaundryStatus;
  paymentStatus: 'LUNAS' | 'KASBON';
  notes: string | null;
  basketPhoto: string | null;
  createdAt: string;
}

export interface CustomerSummaryItem {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  orders: CustomerOrderItem[];
}

interface Props {
  initialCustomers: CustomerSummaryItem[];
  initialFilter?: 'Semua' | 'Kasbon';
  initialQuery?: string;
}

type ConfirmAction =
  | {
      mode: 'single';
      customerId: string;
      customerName: string;
      orderId: string;
      invoiceNumber: string;
      amount: number;
    }
  | {
      mode: 'all';
      customerId: string;
      customerName: string;
      unpaidCount: number;
      amount: number;
    };

function normalizePhoneMatch(phone: string, query: string): boolean {
  const cleanPhone = (phone || '').replace(/\D/g, '');
  const cleanQuery = (query || '').replace(/\D/g, '');
  if (!cleanQuery) return false;

  const variants = new Set<string>([cleanQuery]);
  if (cleanQuery.startsWith('0')) {
    variants.add(`62${cleanQuery.slice(1)}`);
    variants.add(cleanQuery.slice(1));
  } else if (cleanQuery.startsWith('62')) {
    variants.add(`0${cleanQuery.slice(2)}`);
    variants.add(cleanQuery.slice(2));
  } else if (cleanQuery.startsWith('8')) {
    variants.add(`62${cleanQuery}`);
    variants.add(`0${cleanQuery}`);
  }

  for (const variant of variants) {
    if (variant && cleanPhone.includes(variant)) {
      return true;
    }
  }
  return false;
}

function getStatusLabel(status: LaundryStatus, serviceType: string, unit?: string): string {
  const workflow = getServiceWorkflowType(serviceType, unit);
  switch (status) {
    case 'ANTREAN':
      return 'Menunggu';
    case 'DICUCI':
      return 'Dicuci';
    case 'DISETRIKA':
      return workflow === 'fold' ? 'Dilipat' : workflow === 'piece_wash' ? 'Dikemas' : 'Disetrika';
    case 'SIAP_DIAMBIL':
      return 'Siap Diambil';
    case 'SELESAI':
    default:
      return 'Selesai';
  }
}

export default function CustomerListClient({
  initialCustomers,
  initialFilter = 'Semua',
  initialQuery = '',
}: Props) {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerSummaryItem[]>(initialCustomers);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [filterTab, setFilterTab] = useState<'Semua' | 'Kasbon'>(initialFilter);
  const [expandedCustomers, setExpandedCustomers] = useState<Record<string, boolean>>({});
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const formatCurrency = (amount: number) =>
    `Rp ${new Intl.NumberFormat('id-ID').format(amount)}`;

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));

  // Ringkasan global pelanggan & kasbon
  let totalKasbonAll = 0;
  let totalCustomersWithKasbon = 0;

  customers.forEach((c) => {
    const unpaidSum = c.orders
      .filter((o) => o.paymentStatus === 'KASBON')
      .reduce((acc, o) => acc + o.totalPrice, 0);
    if (unpaidSum > 0) {
      totalKasbonAll += unpaidSum;
      totalCustomersWithKasbon += 1;
    }
  });

  // Filter berdasarkan pencarian Nomor HP / Nama dan tab Kasbon
  const filteredCustomers = customers.filter((customer) => {
    const unpaidCount = customer.orders.filter((o) => o.paymentStatus === 'KASBON').length;
    if (filterTab === 'Kasbon' && unpaidCount === 0) {
      return false;
    }

    const q = searchQuery.trim();
    if (!q) return true;

    const matchesName = customer.name.toLowerCase().includes(q.toLowerCase());
    const matchesPhone = normalizePhoneMatch(customer.phone, q);
    const matchesInvoice = customer.orders.some((o) =>
      o.invoiceNumber.toLowerCase().includes(q.toLowerCase())
    );

    return matchesName || matchesPhone || matchesInvoice;
  });

  const handleConfirmSettlement = () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setFeedback(null);

    startTransition(async () => {
      try {
        if (action.mode === 'single') {
          await markOrderAsPaid(action.orderId);
          setCustomers((prev) =>
            prev.map((c) =>
              c.id === action.customerId
                ? {
                    ...c,
                    orders: c.orders.map((o) =>
                      o.id === action.orderId ? { ...o, paymentStatus: 'LUNAS' } : o
                    ),
                  }
                : c
            )
          );
          setFeedback({
            type: 'success',
            text: `Nota ${action.invoiceNumber} milik ${action.customerName} telah ditandai Lunas.`,
          });
        } else {
          await markAllCustomerKasbonPaid(action.customerId);
          setCustomers((prev) =>
            prev.map((c) =>
              c.id === action.customerId
                ? {
                    ...c,
                    orders: c.orders.map((o) =>
                      o.paymentStatus === 'KASBON' ? { ...o, paymentStatus: 'LUNAS' } : o
                    ),
                  }
                : c
            )
          );
          setFeedback({
            type: 'success',
            text: `Seluruh ${action.unpaidCount} nota kasbon milik ${action.customerName} telah dilunasi.`,
          });
        }

        setConfirmAction(null);
        router.refresh();
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Gagal memperbarui status pembayaran.';
        setFeedback({ type: 'error', text: message });
        setConfirmAction(null);
      }
    });
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center py-6 px-4">
      <div className="w-full max-w-md bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex flex-col gap-6">
        {/* Header */}
        <header className="flex items-center justify-between">
          <HeaderBrand layout="row" subtitle="KASIR" />
          <span className="bg-blue-50 text-blue-700 px-3 py-1.5 rounded-full text-xs font-bold tracking-widest uppercase">
            PELANGGAN
          </span>
        </header>

        {/* Navigasi & Judul */}
        <div className="flex items-center gap-3.5">
          <Link
            href="/dashboard"
            aria-label="Kembali ke Dashboard"
            className="flex h-12 w-12 flex-none items-center justify-center rounded-full border border-slate-300 bg-slate-50 text-slate-800 shadow-sm transition-transform active:scale-95 hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <p className="text-xs font-bold text-slate-600 tracking-widest uppercase mb-0.5">
              Kelola Riwayat &amp; Piutang
            </p>
            <h1 className="text-2xl font-bold text-slate-900">Data Pelanggan</h1>
          </div>
        </div>

        {/* Kartu Ringkasan */}
        <div className="grid grid-cols-2 gap-3.5">
          <div className="rounded-3xl bg-blue-600 text-white p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center">
                <Users className="w-5 h-5 text-white" />
              </div>
              <span className="text-xs uppercase tracking-wider text-blue-100 font-bold">
                Total
              </span>
            </div>
            <p className="text-2xl font-bold leading-none">{customers.length}</p>
            <p className="text-sm text-blue-100 mt-1.5">Pelanggan terdaftar</p>
          </div>

          <div className="rounded-3xl bg-white border-2 border-amber-200 p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <HandCoins className="w-5 h-5" />
              </div>
              <span className="text-xs uppercase tracking-wider text-amber-800 font-bold">
                Kasbon
              </span>
            </div>
            <p className="text-lg font-bold text-slate-900 leading-tight">
              {formatCurrency(totalKasbonAll)}
            </p>
            <p className="text-sm text-slate-600 mt-1.5 font-medium">
              {totalCustomersWithKasbon} pelanggan kasbon
            </p>
          </div>
        </div>

        {/* Feedback Pelunasan */}
        {feedback && (
          <div
            className={`rounded-2xl px-4 py-3.5 text-sm font-semibold border flex items-center gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Pencarian & Filter Tab */}
        <div className="space-y-3.5">
          <div className="relative flex items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari No. HP, nama, atau nota..."
              style={{ paddingLeft: '3rem' }}
              className="w-full min-h-12 rounded-xl border border-slate-300 bg-white py-3.5 pl-12 pr-4 text-base text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition-colors"
            />
          </div>

          <div className="flex p-1.5 bg-slate-100 rounded-2xl border border-slate-200 gap-1.5">
            <button
              type="button"
              onClick={() => setFilterTab('Semua')}
              className={`min-h-12 flex-1 py-2.5 px-3 text-base font-bold rounded-xl transition-all ${
                filterTab === 'Semua'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-transparent text-slate-700 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              Semua ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('Kasbon')}
              className={`min-h-12 flex-1 py-2.5 px-3 text-base font-bold rounded-xl transition-all ${
                filterTab === 'Kasbon'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'bg-transparent text-slate-700 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              Kasbon ({totalCustomersWithKasbon})
            </button>
          </div>
        </div>

        {/* Daftar Pelanggan */}
        {filteredCustomers.length === 0 ? (
          <div className="rounded-3xl bg-slate-50 border border-slate-200 p-8 text-center flex flex-col items-center">
            <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 text-slate-500 flex items-center justify-center mb-3">
              <PackageOpen className="w-8 h-8" />
            </div>
            <h3 className="font-bold text-slate-900 text-lg">Data Tidak Ditemukan</h3>
            <p className="text-base text-slate-600 mt-1.5 leading-relaxed">
              {filterTab === 'Kasbon'
                ? 'Tidak ada pelanggan dengan tagihan kasbon yang cocok.'
                : 'Coba cari menggunakan Nomor HP atau nama pelanggan lain.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredCustomers.map((customer) => {
              const unpaidOrders = customer.orders.filter((o) => o.paymentStatus === 'KASBON');
              const kasbonTotal = unpaidOrders.reduce((acc, o) => acc + o.totalPrice, 0);
              const isExpanded = Boolean(expandedCustomers[customer.id]);
              // Default tampilkan hanya 1 pesanan terakhir agar ringkas & tidak panjang
              const visibleOrders = isExpanded ? customer.orders : customer.orders.slice(0, 1);

              const waSummaryMsg = `Halo Kak ${customer.name}, kami dari Sayangan Laundry ingin menginfokan total tagihan kasbon Anda saat ini sebesar ${formatCurrency(kasbonTotal)} untuk ${unpaidOrders.length} nota (${unpaidOrders.map((o) => o.invoiceNumber).join(', ')}). Pembayaran dapat dilakukan di kasir atau via transfer. Terima kasih!`;
              const waSummaryLink = createWhatsAppUrl(customer.phone, waSummaryMsg);

              return (
                <div
                  key={customer.id}
                  className={`rounded-3xl border-2 bg-white p-4 shadow-sm space-y-4 ${
                    kasbonTotal > 0 ? 'border-amber-300' : 'border-slate-200'
                  }`}
                >
                  {/* Identitas Pelanggan */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="text-lg font-bold text-slate-900 truncate">
                        {customer.name}
                      </h3>
                      <div className="flex items-center gap-2 text-base font-semibold text-slate-800">
                        <Phone className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>{customer.phone}</span>
                      </div>
                      {customer.address && (
                        <div className="flex items-start gap-2 text-sm text-slate-600 pt-0.5">
                          <MapPin className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                          <span className="leading-snug">{customer.address}</span>
                        </div>
                      )}
                    </div>
                    <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-800 text-sm font-bold shrink-0">
                      {customer.orders.length} Nota
                    </span>
                  </div>

                  {/* Ringkasan Akumulasi Kasbon Pelanggan */}
                  {kasbonTotal > 0 ? (
                    <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                          Akumulasi Kasbon ({unpaidOrders.length} Nota)
                        </p>
                        <p className="text-xl font-bold text-slate-900 mt-0.5">
                          {formatCurrency(kasbonTotal)}
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            setConfirmAction({
                              mode: 'all',
                              customerId: customer.id,
                              customerName: customer.name,
                              unpaidCount: unpaidOrders.length,
                              amount: kasbonTotal,
                            })
                          }
                          className="min-h-12 flex-1 bg-blue-600 hover:bg-blue-700 text-white text-base font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-colors active:scale-[0.98] disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-5 h-5 shrink-0" />
                          <span>Lunasi Semua Kasbon</span>
                        </button>

                        {customer.phone && (
                          <a
                            href={waSummaryLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-12 bg-white hover:bg-emerald-50 text-emerald-800 border-2 border-emerald-300 text-base font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-colors"
                          >
                            <MessageCircle className="w-5 h-5 shrink-0 text-emerald-700" />
                            <span>Tagih WA</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center gap-2 text-sm font-semibold text-emerald-800">
                      <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-700" />
                      <span>Tidak ada tunggakan kasbon</span>
                    </div>
                  )}

                  {/* Riwayat Pesanan Terakhir (Default 1 Pesanan + Toggle Expand) */}
                  <div className="space-y-3 pt-1">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-600">
                      {isExpanded
                        ? `Semua Riwayat Pesanan (${customer.orders.length})`
                        : 'Riwayat Pesanan Terakhir'}
                    </p>

                    {customer.orders.length === 0 ? (
                      <p className="text-sm text-slate-600 italic">Belum ada riwayat pesanan.</p>
                    ) : (
                      <div className="space-y-3">
                        {visibleOrders.map((order) => {
                          const isKasbon = order.paymentStatus === 'KASBON';
                          return (
                            <div
                              key={order.id}
                              className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <Link
                                      href={`/scan/${order.invoiceNumber}`}
                                      className="text-base font-bold text-blue-700 hover:underline"
                                    >
                                      {order.invoiceNumber}
                                    </Link>
                                    {order.basketPhoto && (
                                      <Camera
                                        className="w-4 h-4 text-blue-600 shrink-0"
                                        aria-label="Memiliki foto keranjang"
                                      />
                                    )}
                                  </div>
                                  <p className="text-sm font-medium text-slate-700 mt-1">
                                    {formatDate(order.createdAt)} · {order.quantityLabel}
                                  </p>
                                  <p className="text-sm text-slate-600 truncate">
                                    {order.serviceType}
                                  </p>
                                </div>
                                <span
                                  className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                                    isKasbon
                                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                      : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                  }`}
                                >
                                  {isKasbon ? 'Kasbon' : 'Lunas'}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                                <span className="text-base font-bold text-slate-900">
                                  {formatCurrency(order.totalPrice)}
                                </span>
                                <span className="text-sm font-semibold text-slate-700 bg-white border border-slate-300 px-2.5 py-1 rounded-lg">
                                  {getStatusLabel(order.status, order.serviceType, order.unit)}
                                </span>
                              </div>

                              {/* Aksi Nota: Tandai Lunas, Detail, Nota & Cetak 58mm */}
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                {isKasbon && (
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() =>
                                      setConfirmAction({
                                        mode: 'single',
                                        customerId: customer.id,
                                        customerName: customer.name,
                                        orderId: order.id,
                                        invoiceNumber: order.invoiceNumber,
                                        amount: order.totalPrice,
                                      })
                                    }
                                    className="min-h-12 flex-1 min-w-[130px] px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors disabled:opacity-60"
                                  >
                                    Tandai Lunas
                                  </button>
                                )}
                                <Link
                                  href={`/scan/${order.invoiceNumber}`}
                                  className="min-h-12 px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-blue-700 hover:bg-blue-50 text-sm font-bold flex items-center justify-center gap-1.5"
                                  title="Kelola Pesanan"
                                >
                                  <Eye className="w-4 h-4" />
                                  <span>Detail</span>
                                </Link>
                                <Link
                                  href={`/transactions/receipt?invoice=${order.invoiceNumber}`}
                                  className="min-h-12 px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 text-sm font-bold flex items-center justify-center gap-1.5"
                                  title="Lihat Nota Digital"
                                >
                                  <Receipt className="w-4 h-4" />
                                  <span>Nota</span>
                                </Link>
                                <Link
                                  href={`/transactions/receipt?invoice=${order.invoiceNumber}&autoprint=1`}
                                  target="_blank"
                                  className="min-h-12 w-12 rounded-xl bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 flex items-center justify-center shrink-0"
                                  title="Cetak Struk Thermal 58mm (Opsional)"
                                  aria-label="Cetak Struk Thermal 58mm"
                                >
                                  <Printer className="w-4 h-4" />
                                </Link>
                              </div>
                            </div>
                          );
                        })}

                        {customer.orders.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCustomers((prev) => ({
                                ...prev,
                                [customer.id]: !prev[customer.id],
                              }))
                            }
                            className="w-full min-h-12 py-3 px-4 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 text-base font-bold text-blue-800 flex items-center justify-center gap-2 transition-colors"
                          >
                            {isExpanded ? (
                              <>
                                <span>Sembunyikan Riwayat Lainnya</span>
                                <ChevronUp className="w-5 h-5" />
                              </>
                            ) : (
                              <>
                                <span>Lihat Semua Pesanan ({customer.orders.length})</span>
                                <ChevronDown className="w-5 h-5" />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <FooterBrand />
      </div>

      {/* Modal Konfirmasi Pelunasan */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isPending && setConfirmAction(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {confirmAction.mode === 'all'
                    ? 'Lunasi Semua Kasbon?'
                    : 'Tandai Nota Lunas?'}
                </h3>
                <p className="text-sm text-slate-600">
                  Pendapatan dan piutang kasbon diperbarui otomatis.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Pelanggan</span>
                <span className="font-bold text-slate-900 text-right">
                  {confirmAction.customerName}
                </span>
              </div>
              {confirmAction.mode === 'single' ? (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">Nomor Nota</span>
                  <span className="font-bold text-slate-900">{confirmAction.invoiceNumber}</span>
                </div>
              ) : (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">Jumlah Nota</span>
                  <span className="font-bold text-slate-900">
                    {confirmAction.unpaidCount} nota belum lunas
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200">
                <span className="font-bold text-slate-800">Total Dilunasi</span>
                <span className="font-bold text-blue-700 text-base">
                  {formatCurrency(confirmAction.amount)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmAction(null)}
                className="min-h-12 py-3 rounded-2xl border-2 border-slate-300 bg-white text-slate-800 text-base font-bold hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmSettlement}
                className="min-h-12 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Ya, Lunas</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
