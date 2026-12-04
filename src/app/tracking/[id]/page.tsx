import React from 'react';
import Link from 'next/link';
import { MessageCircle, Phone, Sparkles, AlertCircle, Search, CalendarClock } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { mapOrderToTransactionView } from '@/lib/orderMapper';
import HeaderBrand from '@/components/HeaderBrand';
import FooterBrand from '@/components/FooterBrand';
import OrderConditionCard from '@/components/OrderConditionCard';
import TrackingStepper from '@/components/TrackingStepper';

export const dynamic = 'force-dynamic';

export default async function TrackingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const rawOrder = await prisma.order.findUnique({
    where: { invoiceCode: id },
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
      <div className="min-h-screen w-full bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-[2rem] shadow-sm text-center max-w-md w-full border border-slate-100">
          <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <AlertCircle size={32} />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">Transaksi Tidak Ditemukan</h1>
          <p className="text-sm font-medium text-slate-500 mb-6 leading-relaxed">
            Mohon maaf, kami tidak dapat menemukan pesanan dengan nomor invoice{' '}
            <strong className="text-slate-800">{id}</strong>. Pastikan nomor sudah benar.
          </p>
          <Link
            href="/tracking"
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 px-6 rounded-2xl transition-colors inline-block w-full"
          >
            Lacak dengan Nomor HP
          </Link>
        </div>
      </div>
    );
  }

  const formattedDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(transaction.createdAt);

  const formattedEstimation = transaction.estimatedCompletionDate
    ? new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(transaction.estimatedCompletionDate))
    : null;

  const formattedPrice = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(transaction.totalPrice);

  const adminPhone = process.env.NEXT_PUBLIC_ADMIN_WHATSAPP || '6281234567890';
  const waMessage = encodeURIComponent(
    `Halo Sayangan Laundry, saya ingin menanyakan pesanan dengan nomor resi ${transaction.invoiceNumber}`
  );
  const waUrl = `https://wa.me/${adminPhone}?text=${waMessage}`;

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center py-6 px-4">
      <div className="w-full max-w-md bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex flex-col gap-6">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <HeaderBrand layout="row" subtitle="PELANGGAN" />
          <div className="bg-blue-50 text-blue-600 px-3 py-1.5 rounded-full text-[10px] font-bold tracking-widest uppercase shrink-0">
            PELACAKAN
          </div>
        </div>

        {/* Title Section */}
        <div>
          <p className="text-xs font-bold text-slate-400 tracking-widest uppercase mb-0.5">
            Pelacakan pesanan
          </p>
          <h2 className="text-2xl font-bold text-slate-900">Status Cucian Kamu</h2>
        </div>

        {/* Kartu Informasi Resi Biru */}
        <div className="bg-blue-600 rounded-3xl p-6 text-white shadow-md relative overflow-hidden">
          <div className="absolute right-6 top-6 text-blue-200">
            <Sparkles size={24} />
          </div>

          <p className="text-[11px] font-bold text-blue-200 tracking-wider uppercase mb-1">
            Nomor Resi
          </p>
          <h3 className="text-2xl font-bold tracking-wide mb-7">{transaction.invoiceNumber}</h3>

          <div className="flex justify-between items-end">
            <div>
              <p className="text-[11px] font-medium text-blue-200 mb-0.5">Nama pelanggan</p>
              <p className="font-bold text-sm max-w-[155px] truncate">{transaction.customer.name}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-medium text-blue-200 mb-0.5">Tanggal masuk</p>
              <p className="font-bold text-sm">{formattedDate}</p>
            </div>
          </div>

          {formattedEstimation && transaction.status !== 'SELESAI' && (
            <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between text-xs text-blue-100">
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5" />
                Estimasi selesai
              </span>
              <span className="font-semibold text-white">{formattedEstimation} WIB</span>
            </div>
          )}
        </div>

        {/* Garis Waktu (Stepper) Progres Cucian */}
        <TrackingStepper
          serviceType={transaction.serviceType}
          unit={transaction.unit}
          status={transaction.status}
        />

        {/* Rincian Tagihan */}
        <div>
          <p className="text-[11px] font-bold text-slate-400 tracking-widest uppercase mb-1">
            Ringkasan
          </p>
          <h3 className="text-lg font-bold text-slate-900 mb-3">Rincian Tagihan</h3>

          <div className="bg-white border border-slate-100 rounded-3xl p-5 shadow-sm">
            <div className="flex justify-between items-start gap-2 mb-5">
              <div>
                <p className="font-semibold text-slate-900 text-[15px] mb-1">
                  {transaction.serviceType}
                </p>
                <p className="text-xs font-medium text-slate-500">
                  {transaction.unit === 'pcs'
                    ? `Jumlah item ${transaction.quantityLabel}`
                    : `Berat cucian ${transaction.quantityLabel}`}
                </p>
              </div>
              <p className="font-bold text-slate-900 text-lg shrink-0">{formattedPrice}</p>
            </div>

            <hr className="border-slate-100 border-dashed mb-4" />

            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold text-slate-500">Status pembayaran</span>
              {transaction.paymentStatus === 'LUNAS' ? (
                <span className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">
                  LUNAS
                </span>
              ) : (
                <span className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700">
                  BELUM LUNAS
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Foto Keranjang & Catatan Fisik Pakaian (tampil jika diisi) */}
        <OrderConditionCard
          basketPhoto={transaction.basketPhoto}
          notes={transaction.notes}
          title="Foto Keranjang & Catatan Fisik"
        />

        {/* Tombol Lacak Pesanan Lain */}
        <Link
          href="/tracking"
          className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-2xl py-3.5 px-5 flex items-center justify-center gap-2 font-semibold text-sm hover:bg-slate-100 transition-colors"
        >
          <Search size={18} className="text-blue-600" />
          <span>Lacak Cucian Aktif dengan Nomor HP</span>
        </Link>

        {/* Tombol Hubungi WhatsApp */}
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full bg-white border border-slate-200 text-blue-600 rounded-2xl py-4 px-5 flex items-center justify-between font-bold text-sm shadow-sm hover:bg-slate-50 transition-colors"
        >
          <MessageCircle size={18} />
          <span>Hubungi WhatsApp Pengelola</span>
          <Phone size={18} />
        </a>

        {/* Footer Text */}
        <FooterBrand />
      </div>
    </div>
  );
}
