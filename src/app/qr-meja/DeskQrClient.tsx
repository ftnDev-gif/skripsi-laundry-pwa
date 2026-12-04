'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import { QRCodeSVG, QRCodeCanvas } from 'qrcode.react';
import {
  Droplets,
  Printer,
  Download,
  Copy,
  Check,
  ExternalLink,
  Smartphone,
  Search,
  Sparkles,
} from 'lucide-react';

interface DeskQrClientProps {
  configuredBaseUrl: string;
}

export default function DeskQrClient({ configuredBaseUrl }: DeskQrClientProps) {
  const cleanBase = (configuredBaseUrl || 'http://localhost:3000').replace(/\/$/, '');
  const trackingUrl = `${cleanBase}/tracking`;
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const hiddenQrWrapperRef = useRef<HTMLDivElement | null>(null);

  const handlePrint = () => {
    window.print();
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(trackingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback sederhana jika clipboard API diblokir
      window.prompt('Salin tautan pelacakan pelanggan berikut:', trackingUrl);
    }
  };

  const handleDownloadPosterPng = () => {
    const qrCanvas = hiddenQrWrapperRef.current?.querySelector('canvas');
    if (!qrCanvas) return;

    setIsDownloading(true);
    try {
      const width = 1000;
      const height = 1420;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const drawRoundedRect = (
        x: number,
        y: number,
        w: number,
        h: number,
        r: number
      ) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };

      // Background luar putih bersih
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, width, height);

      // Kartu Poster Utama
      drawRoundedRect(48, 48, width - 96, height - 96, 48);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();

      // Banner Atas Biru Brand
      drawRoundedRect(48, 48, width - 96, 285, 48);
      ctx.fillStyle = '#2563eb';
      ctx.fill();
      // Ratakan sudut bawah banner biru
      ctx.fillRect(48, 260, width - 96, 73);

      // Teks Header Brand
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 54px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText('Sayangan Laundry', width / 2, 165);

      ctx.fillStyle = '#dbeafe';
      ctx.font = '600 28px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText('Bersih, Rapi & Wangi', width / 2, 215);

      // Pill subtitle
      drawRoundedRect(width / 2 - 235, 248, 470, 50, 25);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText('QR CODE PELACAKAN PERMANEN', width / 2, 280);

      // Headline
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 42px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText('Cek Status Cucian Anda', width / 2, 420);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 24px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText('Pindai QR di bawah lalu masukkan Nomor HP / WhatsApp Anda', width / 2, 464);

      // Bingkai QR Code
      const qrBoxSize = 460;
      const qrBoxX = (width - qrBoxSize) / 2;
      const qrBoxY = 510;
      drawRoundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 36);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#2563eb';
      ctx.stroke();

      // Gambar QR Code di tengah bingkai
      const qrPadding = 36;
      ctx.drawImage(
        qrCanvas,
        qrBoxX + qrPadding,
        qrBoxY + qrPadding,
        qrBoxSize - qrPadding * 2,
        qrBoxSize - qrPadding * 2
      );

      // URL tujuan di bawah QR
      ctx.fillStyle = '#2563eb';
      ctx.font = '600 22px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(trackingUrl, width / 2, 1020);

      // Kotak 3 Langkah Penggunaan
      drawRoundedRect(108, 1065, width - 216, 195, 28);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 24px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText('Cara Melacak Cucian:', 146, 1112);

      ctx.fillStyle = '#334155';
      ctx.font = '500 22px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText('1. Buka kamera HP dan pindai QR Code di atas.', 146, 1156);
      ctx.fillText('2. Masukkan Nomor HP / WhatsApp yang didaftarkan di kasir.', 146, 1194);
      ctx.fillText('3. Pantau progres cucian, foto keranjang & tagihan secara langsung.', 146, 1232);

      // Alamat Footer
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748b';
      ctx.font = '500 20px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(
        '(Kampung Volley) Sayangan RT. 01 RW. 03 Bentakan, Baki, Sukoharjo',
        width / 2,
        1320
      );

      const link = document.createElement('a');
      link.download = 'QR-Meja-Sayangan-Laundry.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Canvas tersembunyi resolusi tinggi untuk export PNG */}
      <div ref={hiddenQrWrapperRef} className="hidden" aria-hidden="true">
        <QRCodeCanvas value={trackingUrl} size={512} level="H" includeMargin={false} />
      </div>

      {/* Poster Stand Meja Siap Cetak */}
      <div
        id="desk-qr-poster"
        className="bg-white rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden print:shadow-none print:border-2 print:border-slate-300"
      >
        {/* Header Poster Biru */}
        <div className="bg-blue-600 px-6 py-7 text-center text-white">
          <div className="h-14 w-14 rounded-2xl bg-white/20 flex items-center justify-center mx-auto mb-3 backdrop-blur-xs">
            <Droplets className="h-7 w-7 text-white" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Sayangan Laundry</h2>
          <p className="text-sm text-blue-100 mt-0.5">Bersih, Rapi &amp; Wangi</p>
          <span className="inline-block mt-3 px-3.5 py-1 rounded-full bg-white/15 text-[10px] font-bold tracking-widest uppercase">
            QR Code Pelacakan Permanen
          </span>
        </div>

        {/* Isi QR Poster */}
        <div className="p-6 flex flex-col items-center text-center space-y-5">
          <div>
            <h3 className="text-xl font-bold text-slate-900">Cek Status Cucian Anda</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-[260px] mx-auto leading-relaxed">
              Pindai QR di bawah untuk melacak cucian dengan Nomor HP tanpa perlu login
            </p>
          </div>

          <div className="p-4 rounded-3xl bg-white border-4 border-blue-600 shadow-md shadow-blue-600/10">
            <QRCodeSVG value={trackingUrl} size={210} level="H" />
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 text-[11px] font-semibold break-all">
            {trackingUrl}
          </div>

          {/* 3 Langkah Singkat */}
          <div className="w-full rounded-2xl bg-slate-50 border border-slate-100 p-4 text-left space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Cara Cek Progres Cucian
            </p>
            <div className="flex items-start gap-2.5 text-xs text-slate-700">
              <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <Smartphone className="w-3.5 h-3.5" />
              </div>
              <p className="pt-0.5">
                <span className="font-semibold">1. Pindai QR</span> menggunakan kamera HP Anda.
              </p>
            </div>
            <div className="flex items-start gap-2.5 text-xs text-slate-700">
              <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <Search className="w-3.5 h-3.5" />
              </div>
              <p className="pt-0.5">
                <span className="font-semibold">2. Masukkan Nomor HP</span> / WhatsApp yang didaftarkan di kasir.
              </p>
            </div>
            <div className="flex items-start gap-2.5 text-xs text-slate-700">
              <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <p className="pt-0.5">
                <span className="font-semibold">3. Pantau Status</span> cucian, foto keranjang &amp; tagihan secara real-time.
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            (Kampung Volley) Sayangan RT. 01 RW. 03 Bentakan, Baki, Sukoharjo
          </p>
        </div>
      </div>

      {/* Aksi Kasir: Cetak & Unduh (disembunyikan saat cetak) */}
      <div className="space-y-3 print:hidden">
        <button
          type="button"
          onClick={handlePrint}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.98]"
        >
          <Printer className="w-5 h-5" />
          <span>Cetak Poster QR Meja</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadPosterPng}
          disabled={isDownloading}
          className="w-full bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-semibold py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-xs transition-colors active:scale-[0.98] disabled:opacity-60"
        >
          <Download className="w-5 h-5 text-blue-600" />
          <span>{isDownloading ? 'Menyiapkan PNG...' : 'Unduh Poster QR (PNG)'}</span>
        </button>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-medium py-3 px-3 rounded-2xl flex items-center justify-center gap-1.5 text-xs transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" />
                <span className="text-emerald-700 font-semibold">Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-slate-500" />
                <span>Salin Tautan</span>
              </>
            )}
          </button>

          <Link
            href="/tracking"
            target="_blank"
            className="bg-slate-50 hover:bg-slate-100 text-blue-600 border border-slate-200 font-medium py-3 px-3 rounded-2xl flex items-center justify-center gap-1.5 text-xs transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Uji Halaman</span>
          </Link>
        </div>
      </div>

      <style>{`
        @media print {
          body {
            background-color: white !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          @page {
            size: A5 portrait;
            margin: 10mm;
          }
        }
      `}</style>
    </div>
  );
}
