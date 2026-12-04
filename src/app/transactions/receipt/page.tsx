import React from 'react';
import { prisma } from '@/lib/prisma';
import { formatUnitLabel, mapOrderToTransactionView } from '@/lib/orderMapper';
import { notFound } from 'next/navigation';
import { Droplets, CheckCircle2, AlertTriangle, Info, FileText, CalendarClock } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import ReceiptActions from './ReceiptActions';
import OrderConditionCard from '@/components/OrderConditionCard';

export const dynamic = 'force-dynamic';

export default async function ReceiptPage({
  searchParams,
}: {
  searchParams: Promise<{ invoice?: string; id?: string; wa?: string; autoprint?: string }>;
}) {
  const { invoice, id, wa, autoprint } = await searchParams;

  if (!invoice && !id) {
    notFound();
  }

  const numericId = id ? Number(id) : NaN;

  const rawOrder = await prisma.order.findFirst({
    where: {
      OR: [
        ...(invoice ? [{ invoiceCode: invoice }] : []),
        ...(id && !Number.isNaN(numericId) ? [{ id: numericId }] : []),
        ...(id && Number.isNaN(numericId) ? [{ invoiceCode: id }] : []),
      ],
    },
    include: {
      customer: true,
      orderItems: {
        include: { service: true },
      },
    },
  });

  if (!rawOrder) {
    notFound();
  }

  const transaction = mapOrderToTransactionView(rawOrder);
  const unitLabel = formatUnitLabel(transaction.unit);
  const formattedTotal = new Intl.NumberFormat('id-ID').format(transaction.totalPrice);
  const formattedUnitPrice = new Intl.NumberFormat('id-ID').format(transaction.pricePerKg);

  const formattedEntryDate = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(transaction.createdAt);

  const formattedShortEntryDate = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(transaction.createdAt);

  const formattedEstimatedDate = transaction.estimatedCompletionDate
    ? new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(transaction.estimatedCompletionDate))
    : null;

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const trackingUrl = `${baseUrl.replace(/\/$/, '')}/tracking/${transaction.invoiceNumber}`;

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:py-8 print:min-h-0 print:bg-white print:p-0">
      {/* =================================================================
          1. TAMPILAN NOTA DIGITAL (LAYAR HP / BROWSER) - TIDAK IKUT CETAK
         ================================================================= */}
      <div className="max-w-md mx-auto space-y-4 print:hidden">
        {/* Banner Status Penyimpanan & WhatsApp Gateway */}
        {wa === 'sent' && (
          <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-800">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold text-emerald-900">Transaksi Tersimpan &amp; WhatsApp Terkirim</p>
              <p className="mt-0.5">
                Tautan nota digital telah dikirim otomatis ke WhatsApp pelanggan tanpa memerlukan printer.
              </p>
            </div>
          </div>
        )}

        {wa === 'queued' && (
          <div className="flex items-start gap-3 rounded-2xl bg-blue-50 border border-blue-200 p-4 text-blue-800">
            <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold text-blue-900">Transaksi Tersimpan</p>
              <p className="mt-0.5">
                Notifikasi WhatsApp otomatis sedang nonaktif. Gunakan tombol Kirim WhatsApp di bawah bila ingin mengirim manual.
              </p>
            </div>
          </div>
        )}

        {wa === 'failed' && (
          <div className="flex items-start gap-3 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-amber-800">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold text-amber-900">Transaksi Tersimpan (WA Otomatis Gagal)</p>
              <p className="mt-0.5">
                Pengiriman otomatis via Fonnte tidak berhasil. Anda tetap bisa mengirim nota langsung lewat tombol WhatsApp di bawah.
              </p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-[2rem] shadow-sm border border-slate-100 overflow-hidden">
          {/* Header */}
          <div className="p-6 border-b border-slate-100 flex flex-col items-center text-center">
            <div className="h-14 w-14 bg-blue-600 rounded-2xl flex items-center justify-center mb-3">
              <Droplets className="text-white h-7 w-7" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Sayangan Laundry</h1>
            <p className="text-sm text-slate-500 mt-1">Bersih, Rapi &amp; Wangi</p>
            <p className="text-xs text-slate-400 mt-1">
              (Kampung Volley) Sayangan RT. 01 RW. 03 Bentakan, Baki, Sukoharjo
            </p>
            <p className="text-xs text-slate-400 mt-1">{formattedEntryDate} WIB</p>
          </div>

          {/* Identitas Pesanan & Rincian */}
          <div className="p-6 space-y-5">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs text-slate-500 mb-0.5">No. Invoice</p>
                <p className="font-bold text-slate-900">{transaction.invoiceNumber}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500 mb-0.5">Status Pembayaran</p>
                {transaction.paymentStatus === 'LUNAS' ? (
                  <span className="inline-block px-2.5 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-full border border-emerald-100">
                    Lunas
                  </span>
                ) : (
                  <span className="inline-block px-2.5 py-1 bg-amber-50 text-amber-700 text-xs font-bold rounded-full border border-amber-100">
                    Kasbon (Belum Lunas)
                  </span>
                )}
              </div>
            </div>

            <div>
              <p className="text-xs text-slate-500 mb-0.5">Pelanggan</p>
              <p className="font-semibold text-slate-900">{transaction.customer.name}</p>
              <p className="text-sm text-slate-500">{transaction.customer.phone}</p>
              {transaction.customer.address && (
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {transaction.customer.address}
                </p>
              )}
            </div>

            <div className="border-t border-slate-100 pt-5 mt-2">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Rincian Layanan</h3>

              <div className="flex justify-between items-center mb-1.5 text-sm gap-2">
                <span className="text-slate-700 font-medium">
                  {transaction.serviceType} ({transaction.quantityLabel})
                </span>
                <span className="font-semibold text-slate-900 shrink-0">
                  Rp {formattedTotal}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs text-slate-500 mb-3">
                <span>
                  Tarif: Rp {formattedUnitPrice} / {unitLabel}
                </span>
              </div>

              {formattedEstimatedDate && (
                <div className="flex items-center justify-between text-xs bg-blue-50/60 border border-blue-100 rounded-xl px-3 py-2 mb-4 text-blue-800">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <CalendarClock className="w-3.5 h-3.5 text-blue-600" />
                    Estimasi Selesai
                  </span>
                  <span className="font-bold">{formattedEstimatedDate} WIB</span>
                </div>
              )}

              {transaction.notes && (
                <div className="mb-4 rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-1">
                    <FileText className="w-3.5 h-3.5 text-blue-600" />
                    <span>Catatan Fisik Pakaian</span>
                  </div>
                  <p className="text-xs text-slate-700 whitespace-pre-line">{transaction.notes}</p>
                </div>
              )}

              <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                <span className="font-bold text-slate-900">Total Tagihan</span>
                <span className="font-bold text-blue-600 text-lg">Rp {formattedTotal}</span>
              </div>
            </div>
          </div>

          {/* QR Code Tracking Section */}
          <div className="p-6 bg-slate-50/50 flex flex-col items-center border-t border-slate-100">
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm mb-3">
              <QRCodeSVG value={trackingUrl} size={136} level="M" />
            </div>
            <p className="text-xs text-slate-500 text-center max-w-[220px]">
              Pindai QR ini untuk cek progres cucian Anda
            </p>
          </div>

          {/* Footer Note */}
          <div className="bg-slate-100/50 p-4 text-center">
            <p className="text-xs text-slate-500 font-medium">
              Pengambilan pakaian wajib menunjukkan nota/QR ini.
            </p>
          </div>
        </div>

        {/* Foto Keranjang di Nota Digital (print:hidden — tidak ikut cetak thermal) */}
        {transaction.basketPhoto && (
          <div className="print:hidden">
            <OrderConditionCard
              basketPhoto={transaction.basketPhoto}
              notes={null}
              title="Foto Keranjang Pakaian"
              hidePhotoOnPrint
            />
          </div>
        )}

        <ReceiptActions
          invoiceNumber={transaction.invoiceNumber}
          customerName={transaction.customer.name}
          totalPrice={transaction.totalPrice}
          trackingUrl={trackingUrl}
          customerPhone={transaction.customer.phone}
          serviceType={transaction.serviceType}
          weight={transaction.weight}
          unit={transaction.unit}
          paymentStatus={transaction.paymentStatus}
          autoPrint={autoprint === '1'}
        />
      </div>

      {/* =================================================================
          2. LAYOUT KHUSUS CETAK THERMAL 58MM (HANYA TAMPIL SAAT PRINT)
             Ringkas, tajam, monokrom, siap dijepit ke keranjang/kemasan
         ================================================================= */}
      <div className="hidden print:block thermal-58mm-ticket text-black bg-white mx-auto">
        <div className="text-center pb-2 border-b border-dashed border-black">
          <div className="text-[13px] font-extrabold tracking-wide uppercase">
            SAYANGAN LAUNDRY
          </div>
          <div className="text-[9px] font-medium">Bersih, Rapi &amp; Wangi</div>
          <div className="text-[8px] mt-0.5">{formattedShortEntryDate} WIB</div>
        </div>

        <div className="py-2 border-b border-dashed border-black space-y-1 text-[10px] leading-tight">
          <div className="text-center font-extrabold text-[12px] tracking-wide">
            {transaction.invoiceNumber}
          </div>
          <div className="flex justify-between gap-2 pt-1">
            <span className="shrink-0">Nama:</span>
            <span className="font-bold text-right truncate">{transaction.customer.name}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="shrink-0">HP:</span>
            <span className="font-medium text-right">{transaction.customer.phone}</span>
          </div>
        </div>

        <div className="py-2 border-b border-dashed border-black space-y-1 text-[10px] leading-tight">
          <div className="font-bold">{transaction.serviceType}</div>
          <div className="flex justify-between gap-2">
            <span>
              {transaction.quantityLabel} x Rp {formattedUnitPrice}
            </span>
            <span className="font-bold">Rp {formattedTotal}</span>
          </div>
          <div className="flex justify-between items-center pt-1 font-extrabold text-[11px]">
            <span>TOTAL</span>
            <span>Rp {formattedTotal}</span>
          </div>
          <div className="pt-1 text-center">
            <span className="inline-block border border-black px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
              {transaction.paymentStatus === 'LUNAS' ? 'LUNAS' : 'KASBON / BELUM LUNAS'}
            </span>
          </div>
        </div>

        {transaction.notes && (
          <div className="py-1.5 border-b border-dashed border-black text-[9px] leading-snug">
            <span className="font-bold">Catatan: </span>
            <span>{transaction.notes}</span>
          </div>
        )}

        <div className="pt-2.5 pb-1 flex flex-col items-center text-center">
          <QRCodeSVG value={trackingUrl} size={132} level="M" fgColor="#000000" bgColor="#ffffff" />
          <div className="text-[9px] font-bold mt-1.5 uppercase tracking-wide">
            {transaction.invoiceNumber}
          </div>
          <div className="text-[8px] mt-0.5">Scan QR / Jepit ke Keranjang</div>
        </div>
      </div>

      <style>{`
        @media print {
          @page {
            size: 58mm auto;
            margin: 2mm;
          }
          html, body {
            width: 58mm !important;
            background-color: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .thermal-58mm-ticket {
            width: 54mm !important;
            max-width: 54mm !important;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
          }
        }
      `}</style>
    </div>
  );
}
