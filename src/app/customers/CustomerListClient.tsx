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
          <span className="bg-blue-50 text-blue-600 px-3 py-1.5 rounded-full text-[10px] font-bold tracking-widest uppercase">
            PELANGGAN
          </span>
        </header>

        {/* Navigasi & Judul */}
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 shadow-sm transition-transform active:scale-95 hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <p className="text-xs font-bold text-slate-400 tracking-widest uppercase mb-0.5">
              Kelola Riwayat &amp; Piutang
            </p>
            <h1 className="text-2xl font-bold text-slate-900">Data Pelanggan</h1>
          </div>
        </div>

        {/* Kartu Ringkasan */}
        <div className="grid grid-cols-2 gap-3.5">
          <div className="rounded-3xl bg-blue-600 text-white p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center">
                <Users className="w-4 h-4 text-white" />
              </div>
              <span className="text-[10px] uppercase tracking-wider text-blue-100 font-semibold">
                Total
              </span>
            </div>
            <p className="text-2xl font-bold leading-none">{customers.length}</p>
            <p className="text-xs text-blue-100 mt-1">Pelanggan terdaftar</p>
          </div>

          <div className="rounded-3xl bg-white border border-amber-200 p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="w-9 h-9 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <HandCoins className="w-4 h-4" />
              </div>
              <span className="text-[10px] uppercase tracking-wider text-amber-600 font-semibold">
                Kasbon
              </span>
            </div>
            <p className="text-lg font-bold text-slate-900 leading-tight">
              {formatCurrency(totalKasbonAll)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {totalCustomersWithKasbon} pelanggan kasbon
            </p>
          </div>
        </div>

        {/* Feedback Pelunasan */}
        {feedback && (
          <div
            className={`rounded-2xl px-4 py-3 text-xs font-medium border flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Pencarian & Filter Tab */}
        <div className="space-y-3">
          <div className="relative">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
              <Search className="h-4 w-4 text-slate-400" />
            </div>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari Nomor HP, nama pelanggan, atau nota..."
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 transition-colors"
            />
          </div>

          <div className="flex p-1 bg-slate-50 rounded-2xl border border-slate-100">
            <button
              type="button"
              onClick={() => setFilterTab('Semua')}
              className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-all ${
                filterTab === 'Semua'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Semua ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('Kasbon')}
              className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-all ${
                filterTab === 'Kasbon'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Ada Kasbon ({totalCustomersWithKasbon})
            </button>
          </div>
        </div>

        {/* Daftar Pelanggan */}
        {filteredCustomers.length === 0 ? (
          <div className="rounded-3xl bg-slate-50 border border-slate-100 p-8 text-center flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mb-3">
              <PackageOpen className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">Data Tidak Ditemukan</h3>
            <p className="text-xs text-slate-500 mt-1">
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
              const visibleOrders = isExpanded ? customer.orders : customer.orders.slice(0, 3);

              const waSummaryMsg = `Halo Kak ${customer.name}, kami dari Sayangan Laundry ingin menginfokan total tagihan kasbon Anda saat ini sebesar ${formatCurrency(kasbonTotal)} untuk ${unpaidOrders.length} nota (${unpaidOrders.map((o) => o.invoiceNumber).join(', ')}). Pembayaran dapat dilakukan di kasir atau via transfer. Terima kasih!`;
              const waSummaryLink = createWhatsAppUrl(customer.phone, waSummaryMsg);

              return (
                <div
                  key={customer.id}
                  className={`rounded-3xl border bg-white p-4 shadow-sm space-y-3.5 ${
                    kasbonTotal > 0 ? 'border-amber-200' : 'border-slate-100'
                  }`}
                >
                  {/* Identitas Pelanggan */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-bold text-slate-900 truncate">
                        {customer.name}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                        <Phone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>{customer.phone}</span>
                      </div>
                      {customer.address && (
                        <div className="flex items-start gap-1.5 text-xs text-slate-400 mt-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span className="leading-snug">{customer.address}</span>
                        </div>
                      )}
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold shrink-0">
                      {customer.orders.length} Nota
                    </span>
                  </div>

                  {/* Ringkasan Akumulasi Kasbon Pelanggan */}
                  {kasbonTotal > 0 ? (
                    <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                            Akumulasi Kasbon ({unpaidOrders.length} Nota)
                          </p>
                          <p className="text-lg font-bold text-slate-900">
                            {formatCurrency(kasbonTotal)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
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
                          className="flex-1 min-w-[140px] bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Lunasi Semua Kasbon</span>
                        </button>

                        {customer.phone && (
                          <a
                            href={waSummaryLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <MessageCircle className="w-4 h-4 shrink-0" />
                            <span>Tagih WA</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 px-3 py-2 flex items-center gap-2 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Tidak ada tunggakan kasbon</span>
                    </div>
                  )}

                  {/* Riwayat Pesanan Terakhir */}
                  <div className="space-y-2 pt-1">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      Riwayat Pesanan Terakhir
                    </p>

                    {customer.orders.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">Belum ada riwayat pesanan.</p>
                    ) : (
                      <div className="space-y-2">
                        {visibleOrders.map((order) => {
                          const isKasbon = order.paymentStatus === 'KASBON';
                          return (
                            <div
                              key={order.id}
                              className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <Link
                                      href={`/scan/${order.invoiceNumber}`}
                                      className="text-xs font-bold text-blue-600 hover:underline"
                                    >
                                      {order.invoiceNumber}
                                    </Link>
                                    {order.basketPhoto && (
                                      <Camera
                                        className="w-3.5 h-3.5 text-blue-500"
                                        aria-label="Memiliki foto keranjang"
                                      />
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                    {formatDate(order.createdAt)} · {order.quantityLabel} ·{' '}
                                    {order.serviceType}
                                  </p>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                    isKasbon
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {isKasbon ? 'Kasbon' : 'Lunas'}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-900">
                                    {formatCurrency(order.totalPrice)}
                                  </span>
                                  <span className="text-[10px] font-medium text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                                    {getStatusLabel(order.status, order.serviceType, order.unit)}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5">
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
                                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors disabled:opacity-60"
                                    >
                                      Tandai Lunas
                                    </button>
                                  )}
                                  <Link
                                    href={`/scan/${order.invoiceNumber}`}
                                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-blue-600 hover:bg-blue-50"
                                    title="Kelola Pesanan"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </Link>
                                  <Link
                                    href={`/transactions/receipt?invoice=${order.invoiceNumber}`}
                                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:bg-slate-100"
                                    title="Nota Digital"
                                  >
                                    <Receipt className="w-3.5 h-3.5" />
                                  </Link>
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {customer.orders.length > 3 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCustomers((prev) => ({
                                ...prev,
                                [customer.id]: !prev[customer.id],
                              }))
                            }
                            className="w-full py-2 text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center justify-center gap-1"
                          >
                            {isExpanded ? (
                              <>
                                <span>Tampilkan Lebih Sedikit</span>
                                <ChevronUp className="w-4 h-4" />
                              </>
                            ) : (
                              <>
                                <span>Lihat Semua {customer.orders.length} Pesanan</span>
                                <ChevronDown className="w-4 h-4" />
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
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-xl border border-slate-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {confirmAction.mode === 'all'
                    ? 'Lunasi Semua Kasbon?'
                    : 'Tandai Nota Lunas?'}
                </h3>
                <p className="text-xs text-slate-500">
                  Total pendapatan dan piutang kasbon akan diperbarui otomatis.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Pelanggan</span>
                <span className="font-semibold text-slate-900">{confirmAction.customerName}</span>
              </div>
              {confirmAction.mode === 'single' ? (
                <div className="flex justify-between">
                  <span className="text-slate-500">Nomor Nota</span>
                  <span className="font-semibold text-slate-900">
                    {confirmAction.invoiceNumber}
                  </span>
                </div>
              ) : (
                <div className="flex justify-between">
                  <span className="text-slate-500">Jumlah Nota</span>
                  <span className="font-semibold text-slate-900">
                    {confirmAction.unpaidCount} nota belum lunas
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-slate-200/70">
                <span className="font-semibold text-slate-700">Total Dilunasi</span>
                <span className="font-bold text-blue-600 text-sm">
                  {formatCurrency(confirmAction.amount)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmAction(null)}
                className="py-3 rounded-2xl border border-slate-200 bg-white text-slate-600 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmSettlement}
                className="py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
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
