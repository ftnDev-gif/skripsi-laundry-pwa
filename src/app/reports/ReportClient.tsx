'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Calendar,
  DollarSign,
  Filter,
  Check,
  Receipt,
  Printer,
  HandCoins,
  MessageCircle,
  CheckCircle2,
  Loader2,
  Users,
} from 'lucide-react';
import HeaderBrand from '@/components/HeaderBrand';
import FooterBrand from '@/components/FooterBrand';
import { markOrderAsPaid } from '@/actions/transaction';
import { createWhatsAppUrl } from '@/lib/whatsappTemplate';
import { formatWeightNumber, roundWeight } from '@/lib/orderMapper';

type TimeFilter = 'Hari Ini' | 'Minggu Ini' | 'Bulan Ini';

export interface ReportTransaction {
  id: string;
  invoiceNumber: string;
  customerId: string;
  serviceType: string;
  unit: string;
  weight: number;
  kgWeight: number;
  pcsCount: number;
  quantityLabel: string;
  totalPrice: number;
  paymentStatus: 'LUNAS' | 'KASBON';
  createdAt: string;
  customer: {
    id: string;
    name: string;
    phone: string;
  };
}

export default function ReportClient({ transactions }: { transactions: ReportTransaction[] }) {
  const router = useRouter();
  const [items, setItems] = useState<ReportTransaction[]>(transactions);
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('Bulan Ini');
  const [isKasbonOnly, setIsKasbonOnly] = useState<boolean>(false);

  // State konfirmasi pelunasan kasbon
  const [confirmTarget, setConfirmTarget] = useState<ReportTransaction | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  // Filter Tanggal Dinamis
  const filteredTransactions = items.filter((t) => {
    const tDate = new Date(t.createdAt);
    const now = new Date();

    if (timeFilter === 'Hari Ini') {
      return (
        tDate.getDate() === now.getDate() &&
        tDate.getMonth() === now.getMonth() &&
        tDate.getFullYear() === now.getFullYear()
      );
    } else if (timeFilter === 'Minggu Ini') {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      const startOfWeek = new Date(now.getFullYear(), now.getMonth(), diff);
      startOfWeek.setHours(0, 0, 0, 0);
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(endOfWeek.getDate() + 6);
      endOfWeek.setHours(23, 59, 59, 999);
      return tDate >= startOfWeek && tDate <= endOfWeek;
    } else if (timeFilter === 'Bulan Ini') {
      return (
        tDate.getMonth() === now.getMonth() && tDate.getFullYear() === now.getFullYear()
      );
    }
    return true;
  });

  // Kalkulasi Metrik (Omzet, Kasbon, Kg, Pcs) Dinamis
  let totalPendapatan = 0;
  let totalKasbon = 0;
  let totalBebanKg = 0;
  let totalBebanPcs = 0;
  const kasbonCustomerIds = new Set<string>();

  filteredTransactions.forEach((t) => {
    if (t.paymentStatus === 'LUNAS') {
      totalPendapatan += t.totalPrice;
      totalBebanKg += t.kgWeight;
      totalBebanPcs += t.pcsCount;
    } else if (t.paymentStatus === 'KASBON') {
      totalKasbon += t.totalPrice;
      kasbonCustomerIds.add(t.customerId);
    }
  });

  totalBebanKg = roundWeight(totalBebanKg);

  const jumlahPelangganKasbon = kasbonCustomerIds.size;

  // List transaksi (apply kasbon filter)
  const displayedTransactions = isKasbonOnly
    ? filteredTransactions.filter((t) => t.paymentStatus === 'KASBON')
    : filteredTransactions;

  // Teks indikator tanggal dinamis (Mengikuti Tab Filter yang diklik)
  const getDateIndicatorText = () => {
    const now = new Date();

    if (timeFilter === 'Hari Ini') {
      return now.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } else if (timeFilter === 'Minggu Ini') {
      const day = now.getDay();
      const diff = now.getDate() - day + (day === 0 ? -6 : 1);
      const startOfWeek = new Date(now.getFullYear(), now.getMonth(), diff);
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(endOfWeek.getDate() + 6);

      const startStr = startOfWeek.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
      });
      const endStr = endOfWeek.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return `${startStr} - ${endStr}`;
    } else {
      return now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    }
  };

  const dateIndicatorText = getDateIndicatorText();

  const handleConfirmMarkPaid = () => {
    if (!confirmTarget) return;
    const target = confirmTarget;
    setFeedbackMsg(null);

    startTransition(async () => {
      try {
        await markOrderAsPaid(target.id);
        setItems((prev) =>
          prev.map((item) =>
            item.id === target.id ? { ...item, paymentStatus: 'LUNAS' } : item
          )
        );
        setConfirmTarget(null);
        setFeedbackMsg({
          type: 'success',
          text: `Nota ${target.invoiceNumber} (${target.customer.name}) telah ditandai Lunas.`,
        });
        router.refresh();
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Gagal memperbarui status pembayaran.';
        setFeedbackMsg({ type: 'error', text: message });
        setConfirmTarget(null);
      }
    });
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center py-6 px-4 print:p-0 print:bg-white">
      <div className="w-full max-w-md bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex flex-col gap-6 print:border-none print:shadow-none print:p-0">
        {/* Top Header */}
        <div className="flex items-center justify-between print:hidden">
          <HeaderBrand layout="row" subtitle="KASIR" />
          <div className="bg-blue-50 text-blue-600 px-3 py-1.5 rounded-full text-[10px] font-bold tracking-widest uppercase shrink-0">
            LAPORAN
          </div>
        </div>

        {/* Title Section */}
        <div className="flex gap-4 items-center">
          <Link
            href="/dashboard"
            className="w-10 h-10 shrink-0 flex items-center justify-center bg-white border border-slate-200 rounded-full text-slate-600 hover:bg-slate-50 transition-colors shadow-sm print:hidden"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <p className="text-xs font-bold text-slate-400 tracking-widest uppercase mb-0.5 print:text-slate-600">
              LAPORAN KEUANGAN
            </p>
            <h2 className="text-2xl font-bold text-slate-900">Rekap &amp; Kasbon</h2>
          </div>
        </div>

        {/* Filter Tab */}
        <div className="flex p-1.5 bg-slate-100 rounded-2xl border border-slate-200 gap-1 print:hidden">
          {(['Hari Ini', 'Minggu Ini', 'Bulan Ini'] as TimeFilter[]).map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setTimeFilter(filter)}
              className={`min-h-12 flex-1 py-2.5 text-sm sm:text-base rounded-xl transition-colors ${
                timeFilter === filter
                  ? 'font-bold bg-blue-600 text-white shadow-sm'
                  : 'font-semibold text-slate-700 hover:text-slate-900'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>

        {/* Date / Month Indicator + Shortcut Pelanggan */}
        <div className="flex items-center justify-between gap-2 text-slate-800 font-semibold print:text-slate-900 print:border-b print:border-slate-200 print:pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <Calendar className="h-5 w-5 text-blue-600 shrink-0 print:text-slate-600" />
            <span className="truncate text-base">{dateIndicatorText}</span>
          </div>
          <Link
            href="/customers?filter=kasbon"
            className="min-h-10 inline-flex items-center gap-1.5 text-sm font-bold text-blue-700 hover:text-blue-800 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl shrink-0 print:hidden"
          >
            <Users className="h-4 w-4" />
            <span>Per Pelanggan</span>
          </Link>
        </div>

        {/* Feedback Pelunasan */}
        {feedbackMsg && (
          <div
            className={`rounded-2xl px-4 py-3 text-xs font-medium border flex items-center gap-2 print:hidden ${
              feedbackMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackMsg.text}</span>
          </div>
        )}

        {/* Financial Cards */}
        <div className="grid grid-cols-2 gap-4">
          {/* Omzet Bersih */}
          <div className="bg-blue-600 rounded-[1.5rem] p-4 flex flex-col justify-between text-white shadow-sm h-36 print:bg-slate-50 print:text-slate-900 print:border print:border-slate-200 print:shadow-none">
            <div className="flex justify-between items-start">
              <div className="h-8 w-8 rounded-full bg-white/20 flex items-center justify-center print:bg-blue-100 print:text-blue-600">
                <DollarSign className="h-4 w-4 text-white print:text-blue-600" />
              </div>
              <span className="text-[10px] font-medium opacity-80 uppercase tracking-wider print:text-slate-500">
                Pendapatan
              </span>
            </div>
            <div>
              <div className="text-xl font-bold mb-1">
                Rp {new Intl.NumberFormat('id-ID').format(totalPendapatan)}
              </div>
              <div className="text-xs text-blue-100 print:text-slate-500">
                {formatWeightNumber(totalBebanKg)} Kg
                {totalBebanPcs > 0 ? ` + ${totalBebanPcs} Pcs` : ''} lunas
              </div>
            </div>
          </div>

          {/* Piutang Kasbon */}
          <div className="bg-white rounded-[1.5rem] p-4 flex flex-col justify-between shadow-sm border border-amber-200 h-36 relative overflow-hidden print:shadow-none">
            <div className="absolute top-0 right-0 w-24 h-24 bg-amber-50 rounded-bl-[4rem] -z-10 print:hidden"></div>
            <div className="flex justify-between items-start relative z-10">
              <div className="h-8 w-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-600">
                <HandCoins className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                Kasbon
              </span>
            </div>
            <div className="relative z-10">
              <div className="text-xl font-bold text-slate-900 mb-1">
                Rp {new Intl.NumberFormat('id-ID').format(totalKasbon)}
              </div>
              <div className="text-xs text-slate-500">{jumlahPelangganKasbon} Pelanggan</div>
            </div>
          </div>
        </div>

        {/* Daftar Transaksi */}
        <div className="flex flex-col gap-4 mt-2">
          <div className="flex items-end justify-between">
            <div>
              <h3 className="text-[10px] font-bold tracking-widest text-slate-400 uppercase mb-1 print:text-slate-500">
                AKTIVITAS KEUANGAN
              </h3>
              <h2 className="text-lg font-bold text-slate-900 leading-none">
                Daftar Transaksi
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setIsKasbonOnly(!isKasbonOnly)}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-full border shadow-sm transition-colors print:hidden ${
                isKasbonOnly
                  ? 'bg-amber-50 border-amber-300 text-amber-700'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              Kasbon
            </button>
          </div>

          <div className="flex flex-col gap-3">
            {displayedTransactions.length === 0 ? (
              <div className="text-center py-6 text-slate-400 text-sm">
                {isKasbonOnly ? 'Tidak ada tagihan kasbon pada periode ini.' : 'Belum ada transaksi.'}
              </div>
            ) : (
              displayedTransactions.map((t) => {
                const isLunas = t.paymentStatus === 'LUNAS';

                const dateStr = new Date(t.createdAt).toLocaleDateString('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                });

                let waHref = '#';
                if (!isLunas && t.customer?.phone) {
                  const totalFormatted = new Intl.NumberFormat('id-ID').format(t.totalPrice);
                  const msg = `Halo Kak ${t.customer.name}, kami dari Sayangan Laundry ingin menginfokan bahwa pesanan dengan nota ${t.invoiceNumber} (${t.quantityLabel} ${t.serviceType}) memiliki tagihan kasbon sebesar Rp ${totalFormatted}. Pembayaran dapat dilakukan saat pengambilan pakaian atau via transfer. Terima kasih!`;
                  waHref = createWhatsAppUrl(t.customer.phone, msg);
                }

                return (
                  <div
                    key={t.id}
                    className="p-4 bg-white border border-slate-100 rounded-2xl shadow-sm flex items-start gap-3 print:shadow-none print:border-b print:border-slate-200 print:rounded-none print:p-2"
                  >
                    <div
                      className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 print:hidden ${
                        isLunas
                          ? 'bg-emerald-50 text-emerald-600'
                          : 'bg-amber-50 text-amber-600'
                      }`}
                    >
                      {isLunas ? <Check className="h-5 w-5" /> : <Receipt className="h-5 w-5" />}
                    </div>
                    <div className="flex-1 flex flex-col min-w-0">
                      <div className="flex justify-between items-start gap-2 mb-1">
                        <h4 className="font-bold text-slate-900 text-base truncate">
                          {t.customer?.name || 'Pelanggan'}
                        </h4>
                        <span className="text-xs text-slate-600 font-semibold shrink-0">
                          {dateStr}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 font-medium mb-2.5 truncate">
                        {t.invoiceNumber} · {t.quantityLabel} {t.serviceType}
                      </p>

                      <div className="flex justify-between items-center mb-3">
                        <span
                          className={`text-xs font-bold px-3 py-1 rounded-full print:bg-transparent print:border print:px-1 ${
                            isLunas
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 print:text-emerald-700 print:border-emerald-200'
                              : 'bg-amber-50 text-amber-900 border border-amber-300 print:text-amber-700 print:border-amber-200'
                          }`}
                        >
                          {isLunas ? 'Lunas' : 'Kasbon (Belum Lunas)'}
                        </span>
                        <span className="font-bold text-slate-900 text-base">
                          Rp {new Intl.NumberFormat('id-ID').format(t.totalPrice)}
                        </span>
                      </div>

                      {!isLunas && (
                        <div className="flex flex-wrap items-center gap-2.5 pt-1 print:hidden">
                          {t.customer?.phone && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-12 flex-1 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border-2 border-emerald-300 px-3.5 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <MessageCircle className="h-4 w-4 shrink-0" />
                              Ingatkan WA
                            </a>
                          )}

                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => setConfirmTarget(t)}
                            className="min-h-12 flex-1 bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs active:scale-[0.98] disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            Tandai Lunas
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="mt-4 pb-2 print:hidden">
          <button
            type="button"
            onClick={handlePrint}
            className="min-h-14 w-full flex items-center justify-center gap-2 bg-blue-600 text-white text-base font-bold py-4 rounded-2xl hover:bg-blue-700 transition-colors shadow-sm shadow-blue-600/20 mb-6"
          >
            <Printer className="h-5 w-5" />
            Cetak Rekapan{' '}
            {timeFilter === 'Hari Ini'
              ? 'Harian'
              : timeFilter === 'Minggu Ini'
                ? 'Mingguan'
                : 'Bulanan'}
          </button>

          <FooterBrand />
        </div>
      </div>

      {/* Modal Konfirmasi Pelunasan Kasbon */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
          onClick={() => !isPending && setConfirmTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-paid-title"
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
                <h3 id="confirm-paid-title" className="text-base font-bold text-slate-900">
                  Konfirmasi Pelunasan
                </h3>
                <p className="text-xs text-slate-500">Status pembayaran akan diubah menjadi Lunas.</p>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Pelanggan</span>
                <span className="font-semibold text-slate-900">{confirmTarget.customer.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">No. Nota</span>
                <span className="font-semibold text-slate-900">{confirmTarget.invoiceNumber}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-slate-200/70">
                <span className="font-semibold text-slate-700">Nominal Lunas</span>
                <span className="font-bold text-blue-600 text-sm">
                  Rp {new Intl.NumberFormat('id-ID').format(confirmTarget.totalPrice)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmTarget(null)}
                className="py-3 rounded-2xl border border-slate-200 bg-white text-slate-600 text-sm font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmMarkPaid}
                className="py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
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
