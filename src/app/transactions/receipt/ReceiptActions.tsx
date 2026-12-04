'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Printer, MessageCircle, ArrowLeft, Plus, ClipboardList } from 'lucide-react';
import { generateReceiptMessage, createWhatsAppUrl } from '@/lib/whatsappTemplate';

type Props = {
  invoiceNumber: string;
  customerName: string;
  totalPrice: number;
  trackingUrl: string;
  customerPhone: string;
  serviceType?: string;
  weight?: number;
  unit?: string;
  paymentStatus?: string;
  autoPrint?: boolean;
};

export default function ReceiptActions({
  invoiceNumber,
  customerName,
  totalPrice,
  trackingUrl,
  customerPhone,
  serviceType = 'Cuci & Setrika',
  weight = 0,
  unit = 'kg',
  paymentStatus,
  autoPrint = false,
}: Props) {
  const hasAutoPrinted = useRef(false);

  useEffect(() => {
    if (autoPrint && !hasAutoPrinted.current) {
      hasAutoPrinted.current = true;
      const timer = setTimeout(() => {
        window.print();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [autoPrint]);

  const handlePrint = () => {
    window.print();
  };

  const waMessage = generateReceiptMessage({
    customerName,
    invoiceNumber,
    serviceType,
    weight,
    unit,
    totalPrice,
    trackingUrl,
    paymentStatus,
  });
  const waLink = createWhatsAppUrl(customerPhone, waMessage);

  return (
    <div className="space-y-3.5 print:hidden">
      <a
        href={waLink}
        target="_blank"
        rel="noopener noreferrer"
        className="min-h-14 w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-4 px-4 rounded-2xl flex items-center justify-center transition-colors shadow-sm text-base"
      >
        <MessageCircle className="w-5 h-5 mr-2" />
        Kirim Ulang Nota via WhatsApp
      </a>

      <button
        type="button"
        onClick={handlePrint}
        className="min-h-12 w-full bg-white hover:bg-slate-50 text-slate-900 border-2 border-slate-300 font-bold py-3.5 px-4 rounded-2xl flex items-center justify-center transition-colors shadow-xs text-base"
      >
        <Printer className="w-5 h-5 mr-2 text-blue-600" />
        Cetak Struk Thermal 58mm (Opsional)
      </button>

      <div className="grid grid-cols-2 gap-3">
        <Link
          href={`/scan/${invoiceNumber}`}
          className="min-h-12 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 font-bold py-3.5 px-3 rounded-2xl flex items-center justify-center text-base transition-colors"
        >
          <ClipboardList className="w-5 h-5 mr-1.5" />
          Kelola
        </Link>
        <Link
          href="/transactions/new"
          className="min-h-12 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 font-bold py-3.5 px-3 rounded-2xl flex items-center justify-center text-base transition-colors"
        >
          <Plus className="w-5 h-5 mr-1.5" />
          Transaksi Baru
        </Link>
      </div>

      <Link
        href="/dashboard"
        className="min-h-12 w-full text-slate-700 hover:text-slate-900 hover:bg-slate-100 font-bold py-3 px-4 rounded-2xl flex items-center justify-center transition-colors text-base"
      >
        <ArrowLeft className="w-5 h-5 mr-2" />
        Kembali ke Dashboard
      </Link>
    </div>
  );
}
