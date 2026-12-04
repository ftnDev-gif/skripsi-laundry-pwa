'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Phone,
  Search,
  Loader2,
  ChevronRight,
  Clock,
  Droplets,
  CheckCircle2,
  FileText,
  Camera,
  MessageCircle,
  PackageSearch,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import {
  searchPublicOrdersByPhone,
  PublicPhoneTrackingResult,
  PublicTrackedOrder,
} from '@/actions/tracking';
import { LaundryStatus, getServiceWorkflowType } from '@/lib/orderMapper';

interface PhoneTrackingClientProps {
  initialPhone?: string;
  initialResult?: PublicPhoneTrackingResult | null;
  adminPhone: string;
}

function getStatusBadge(status: LaundryStatus, serviceType: string, unit?: string) {
  const workflow = getServiceWorkflowType(serviceType, unit);

  switch (status) {
    case 'ANTREAN':
      return {
        label: 'Menunggu Antrean',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        icon: <Clock className="w-4 h-4 text-amber-600" />,
      };
    case 'DICUCI':
      return {
        label: 'Sedang Dicuci',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        icon: <Droplets className="w-4 h-4 text-indigo-600" />,
      };
    case 'DISETRIKA':
      return {
        label:
          workflow === 'fold'
            ? 'Sedang Dilipat'
            : workflow === 'piece_wash'
              ? 'Sedang Dikemas'
              : 'Sedang Disetrika',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        icon: <Sparkles className="w-4 h-4 text-indigo-600" />,
      };
    case 'SIAP_DIAMBIL':
      return {
        label: 'Siap Diambil',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
        icon: <CheckCircle2 className="w-4 h-4 text-blue-600" />,
      };
    case 'SELESAI':
    default:
      return {
        label: 'Selesai',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
      };
  }
}

export default function PhoneTrackingClient({
  initialPhone = '',
  initialResult = null,
  adminPhone,
}: PhoneTrackingClientProps) {
  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [result, setResult] = useState<PublicPhoneTrackingResult | null>(initialResult);
  const [errorMessage, setErrorMessage] = useState('');
  const [isPending, startTransition] = useTransition();

  const runSearch = (targetPhone: string) => {
    setErrorMessage('');
    startTransition(async () => {
      try {
        const res = await searchPublicOrdersByPhone(targetPhone);
        if (!res.success && res.error) {
          setErrorMessage(res.error);
          setResult(null);
        } else {
          setResult(res);
        }
      } catch {
        setErrorMessage('Terjadi gangguan saat memeriksa pesanan. Silakan coba lagi.');
      }
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(phoneInput);
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(amount);

  const formatDate = (isoDate: string) =>
    new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoDate));

  const activeOrders = result?.orders || [];

  const renderOrderCard = (order: PublicTrackedOrder) => {
    const statusBadge = getStatusBadge(order.status, order.serviceType, order.unit);

    return (
      <Link
        key={order.id}
        href={`/tracking/${order.invoiceNumber}`}
        className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-blue-400 hover:shadow-sm transition-all active:scale-[0.99]"
      >
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-blue-600 tracking-wide">{order.invoiceNumber}</p>
            <p className="text-xs text-slate-400 mt-0.5">{formatDate(order.createdAt)} WIB</p>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border shrink-0 ${statusBadge.badgeClass}`}
          >
            {statusBadge.icon}
            {statusBadge.label}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {order.basketPhoto && (
            <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={order.basketPhoto}
                alt={`Keranjang ${order.invoiceNumber}`}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold text-slate-900 truncate">{order.serviceType}</p>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">{order.quantityLabel}</span>
              <span className="font-bold text-slate-900 text-sm">
                {formatCurrency(order.totalPrice)}
              </span>
            </div>
            <div className="flex items-center gap-2 pt-0.5 flex-wrap">
              {order.paymentStatus === 'LUNAS' ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">
                  LUNAS
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700">
                  BELUM LUNAS
                </span>
              )}
              {order.basketPhoto && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                  <Camera className="w-3.5 h-3.5 text-blue-500" />
                  Foto keranjang
                </span>
              )}
              {order.notes && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                  <FileText className="w-3.5 h-3.5 text-blue-500" />
                  Catatan fisik
                </span>
              )}
            </div>
          </div>
        </div>

        {order.notes && (
          <p className="mt-2.5 text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 line-clamp-2 border border-slate-100">
            <span className="font-semibold text-slate-800">Catatan:</span> {order.notes}
          </p>
        )}

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-blue-600">
          <span>Lihat Detail &amp; Tahapan Progres</span>
          <ChevronRight className="w-4 h-4" />
        </div>
      </Link>
    );
  };

  const waHelpUrl = `https://wa.me/${adminPhone}?text=${encodeURIComponent(
    'Halo Sayangan Laundry, saya ingin menanyakan status cucian saya.'
  )}`;

  return (
    <div className="space-y-6">
      {/* Kartu Pencarian Nomor HP */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col space-y-2">
          <label htmlFor="tracking-phone" className="text-base font-bold text-slate-900">
            Nomor HP / WhatsApp Terdaftar
          </label>
          <div className="relative flex items-center">
            <Phone
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500"
            />
            <input
              id="tracking-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phoneInput}
              onChange={(e) => {
                setPhoneInput(e.target.value);
                setErrorMessage('');
              }}
              placeholder="Contoh: 0812 3456 7890"
              style={{ paddingLeft: '3rem' }}
              className="w-full min-h-12 rounded-xl border border-slate-300 bg-white py-3.5 pl-12 pr-4 text-base text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition-colors"
            />
          </div>
          <p className="text-sm text-slate-600">
            Bisa diawali 08... atau 628... sesuai nomor yang Anda berikan ke kasir.
          </p>
        </div>

        {errorMessage && (
          <p className="text-sm font-medium text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">
            {errorMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-semibold py-4 text-base shadow-sm active:scale-[0.98] transition-all disabled:opacity-70"
        >
          {isPending ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Mencari Cucian Aktif...</span>
            </>
          ) : (
            <>
              <Search className="w-5 h-5" />
              <span>Lacak Cucian Aktif</span>
            </>
          )}
        </button>
      </form>

      {/* Hasil: Nomor tidak terdaftar */}
      {result && result.notFound && (
        <div className="rounded-3xl bg-slate-50 border border-slate-200 p-6 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto shadow-xs">
            <PackageSearch className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Cucian Tidak Ditemukan</h3>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Nomor HP yang Anda masukkan belum memiliki pesanan terdaftar di Sayangan Laundry. Pastikan penulisan nomor sudah benar.
            </p>
          </div>
        </div>
      )}

      {/* Hasil: Semua pesanan sudah SELESAI (privasi riwayat lama disembunyikan) */}
      {result && result.hasCompletedOnly && (
        <div className="rounded-3xl bg-emerald-50/70 border border-emerald-200 p-6 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-white border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Tidak Ada Cucian Aktif Saat Ini
            </h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Halo <span className="font-semibold text-slate-800">{result.customerName}</span>, semua cucian Anda sebelumnya telah selesai dan diambil.
            </p>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              Demi privasi, riwayat transaksi yang sudah selesai tidak ditampilkan di sini. Untuk melihat bukti nota lama, silakan buka tautan nota yang dikirim lewat WhatsApp.
            </p>
          </div>
        </div>
      )}

      {/* Hasil: Daftar Cucian Aktif */}
      {result && !result.notFound && !result.hasCompletedOnly && activeOrders.length > 0 && (
        <div className="space-y-4">
          {/* Header Pemilik Nomor */}
          <div className="rounded-2xl bg-blue-600 text-white p-4 shadow-md shadow-blue-600/15 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-blue-200">
                Pelanggan Terdaftar
              </p>
              <h3 className="text-lg font-bold leading-snug">{result.customerName}</h3>
              <p className="text-xs text-blue-100 mt-0.5">{result.maskedPhone}</p>
            </div>
            <div className="text-right bg-white/15 rounded-xl px-3.5 py-2">
              <p className="text-xl font-bold leading-none">{activeOrders.length}</p>
              <p className="text-[11px] text-blue-100 mt-1">Cucian Aktif</p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Cucian Sedang Diproses / Siap Diambil ({activeOrders.length})
              </h4>
            </div>
            <div className="space-y-3">{activeOrders.map(renderOrderCard)}</div>
          </div>
        </div>
      )}

      {/* Bantuan WhatsApp */}
      <a
        href={waHelpUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full bg-white border border-slate-200 text-blue-600 rounded-2xl py-4 px-5 flex items-center justify-center gap-2 font-semibold text-sm shadow-xs hover:bg-slate-50 transition-colors"
      >
        <MessageCircle className="w-5 h-5" />
        <span>Butuh Bantuan? Hubungi WhatsApp Pengelola</span>
      </a>
    </div>
  );
}
