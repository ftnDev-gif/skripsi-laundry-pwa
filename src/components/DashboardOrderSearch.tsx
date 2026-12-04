'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Search,
  Loader2,
  X,
  Camera,
  Eye,
  Receipt,
  FileText,
  ZoomIn,
} from 'lucide-react';
import { searchOrdersForCashier } from '@/actions/transaction';
import { LaundryStatus, getServiceWorkflowType } from '@/lib/orderMapper';

interface CashierSearchOrder {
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
  customer: {
    id: string;
    name: string;
    phone: string;
    address: string | null;
  };
}

function formatStatusLabel(status: LaundryStatus, serviceType: string, unit?: string) {
  const workflow = getServiceWorkflowType(serviceType, unit);
  switch (status) {
    case 'ANTREAN':
      return { text: 'Menunggu', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
    case 'DICUCI':
      return { text: 'Dicuci', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    case 'DISETRIKA':
      return {
        text:
          workflow === 'fold'
            ? 'Dilipat'
            : workflow === 'piece_wash'
              ? 'Dikemas'
              : 'Disetrika',
        cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      };
    case 'SIAP_DIAMBIL':
      return { text: 'Siap Diambil', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'SELESAI':
    default:
      return { text: 'Selesai', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
}

export default function DashboardOrderSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CashierSearchOrder[] | null>(null);
  const [previewOrder, setPreviewOrder] = useState<CashierSearchOrder | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      return;
    }

    startTransition(async () => {
      try {
        const found = await searchOrdersForCashier(trimmed);
        setResults(found);
      } catch {
        setResults([]);
      }
    });
  };

  const handleClear = () => {
    setQuery('');
    setResults(null);
  };

  return (
    <section className="space-y-3.5">
      <div>
        <p className="text-xs font-bold tracking-wider text-slate-600 uppercase mb-1.5">
          Cari Cepat Tanpa Scan QR
        </p>
        <form onSubmit={handleSearch} className="flex gap-2.5">
          <div className="relative flex-1 flex items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) {
                  setResults(null);
                }
              }}
              placeholder="No. HP (08...), nama, atau resi..."
              style={{ paddingLeft: '3rem' }}
              className="w-full min-h-12 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white py-3.5 pl-12 pr-10 text-base text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200/70"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={isPending || query.trim().length < 2}
            className="min-h-12 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-base font-bold shadow-xs transition-colors disabled:opacity-50 shrink-0 flex items-center justify-center"
          >
            {isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Cari'}
          </button>
        </form>
      </div>

      {/* Hasil Pencarian Pesanan Kasir */}
      {results !== null && (
        <div className="rounded-3xl bg-slate-50 border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-bold text-slate-800">
              Hasil Pencarian ({results.length})
            </span>
            <button
              type="button"
              onClick={handleClear}
              className="min-h-9 px-3 rounded-lg text-sm font-bold text-blue-700 hover:bg-blue-50"
            >
              Tutup
            </button>
          </div>

          {results.length === 0 ? (
            <p className="text-sm font-medium text-slate-600 text-center py-4">
              Pesanan dengan kata kunci &quot;{query}&quot; tidak ditemukan.
            </p>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-0.5">
              {results.map((order) => {
                const badge = formatStatusLabel(order.status, order.serviceType, order.unit);
                return (
                  <div
                    key={order.id}
                    className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-xs space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      {order.basketPhoto ? (
                        <button
                          type="button"
                          onClick={() => setPreviewOrder(order)}
                          className="relative w-14 h-14 rounded-lg overflow-hidden border border-slate-300 bg-slate-100 shrink-0 group"
                          title="Perbesar foto keranjang"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={order.basketPhoto}
                            alt={`Keranjang ${order.invoiceNumber}`}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-slate-900/25 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <ZoomIn className="w-4 h-4 text-white" />
                          </div>
                        </button>
                      ) : (
                        <div className="w-14 h-14 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 border border-slate-200">
                          <Camera className="w-6 h-6" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-slate-900 text-base truncate">
                            {order.customer.name}
                          </h4>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border shrink-0 ${badge.cls}`}
                          >
                            {badge.text}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-700 truncate mt-0.5">
                          {order.customer.phone}
                        </p>
                        <p className="text-sm text-slate-800 mt-1 truncate">
                          <span className="font-bold text-blue-700">{order.invoiceNumber}</span>{' '}
                          · {order.quantityLabel} ·{' '}
                          <span
                            className={
                              order.paymentStatus === 'KASBON'
                                ? 'text-amber-800 font-bold'
                                : 'text-emerald-800 font-bold'
                            }
                          >
                            {order.paymentStatus === 'KASBON' ? 'Kasbon' : 'Lunas'}
                          </span>
                        </p>
                      </div>
                    </div>

                    {order.notes && (
                      <div className="flex items-start gap-2 text-sm text-slate-700 bg-slate-50 rounded-xl px-3 py-2 border border-slate-200">
                        <FileText className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{order.notes}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-2.5 pt-1 border-t border-slate-100">
                      <Link
                        href={`/scan/${order.invoiceNumber}`}
                        className="min-h-12 flex-1 py-2.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                        <span>Kelola &amp; Cocokkan</span>
                      </Link>
                      <Link
                        href={`/transactions/receipt?invoice=${order.invoiceNumber}`}
                        className="min-h-12 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Receipt className="w-4 h-4" />
                        <span>Nota</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Lightbox Foto Keranjang untuk Pencocokan Cepat */}
      {previewOrder && previewOrder.basketPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewOrder(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative max-w-md w-full bg-white rounded-3xl p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewOrder(null)}
              className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-white text-slate-700 shadow-md border border-slate-200 flex items-center justify-center"
              aria-label="Tutup foto"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <p className="text-xs font-bold text-blue-600">{previewOrder.invoiceNumber}</p>
              <h4 className="text-base font-bold text-slate-900">{previewOrder.customer.name}</h4>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewOrder.basketPhoto}
              alt={`Foto keranjang ${previewOrder.invoiceNumber}`}
              className="w-full max-h-[65vh] object-contain rounded-2xl bg-slate-50"
            />
            {previewOrder.notes && (
              <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3">
                <span className="font-semibold text-slate-800">Catatan fisik:</span>{' '}
                {previewOrder.notes}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
