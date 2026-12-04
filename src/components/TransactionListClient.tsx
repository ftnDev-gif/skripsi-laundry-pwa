'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, PackageOpen, FileText, Plus, Receipt, MessageCircle, CheckCircle2, Clock, Camera, Eye } from 'lucide-react';
import {
  LaundryStatus,
  formatQuantityWithUnit,
  getServiceWorkflowType,
} from '@/lib/orderMapper';
import UpdateStatusButton from '@/components/UpdateStatusButton';
import { generatePickupMessage, createWhatsAppUrl } from '@/lib/whatsappTemplate';

type Customer = {
  id: string;
  name: string;
  phone: string;
};

type Transaction = {
  id: string;
  invoiceNumber: string;
  weight: number;
  unit?: string;
  quantityLabel?: string;
  serviceType: string;
  totalPrice?: number;
  paymentStatus?: string;
  status: LaundryStatus;
  notes?: string | null;
  basketPhoto?: string | null;
  createdAt: Date;
  customer: Customer;
};

interface Props {
  transactions: Transaction[];
}

export default function TransactionListClient({ transactions }: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | 'Proses' | 'Selesai'>('Semua');

  const filteredTransactions = transactions.filter((tx: Transaction) => {
    const q = searchQuery.trim().toLowerCase();
    const digitsQuery = q.replace(/\D/g, '');
    const cleanPhone = (tx.customer.phone || '').replace(/\D/g, '');
    const normalizedPhoneMatch =
      digitsQuery.length > 0 &&
      (cleanPhone.includes(digitsQuery) ||
        (digitsQuery.startsWith('0') && cleanPhone.includes(`62${digitsQuery.slice(1)}`)) ||
        (digitsQuery.startsWith('62') && cleanPhone.includes(`0${digitsQuery.slice(2)}`)));

    const matchesSearch =
      !q ||
      tx.customer.name.toLowerCase().includes(q) ||
      tx.invoiceNumber.toLowerCase().includes(q) ||
      normalizedPhoneMatch;
    
    let matchesStatus = true;
    if (statusFilter === 'Proses') {
      matchesStatus = tx.status !== 'SELESAI';
    } else if (statusFilter === 'Selesai') {
      matchesStatus = tx.status === 'SELESAI';
    }

    return matchesSearch && matchesStatus;
  });

  const getStatusDisplay = (status: LaundryStatus, serviceType: string, unit?: string) => {
    const workflow = getServiceWorkflowType(serviceType, unit);
    let result = {
      icon: <FileText className="h-6 w-6 text-slate-500" />,
      bgIcon: 'bg-slate-100',
      badgeText: status as string,
      badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
      actionText: 'Update'
    };

    switch (status) {
      case 'SELESAI':
        result = {
          icon: <CheckCircle2 className="h-6 w-6 text-emerald-600" />,
          bgIcon: 'bg-emerald-50',
          badgeText: 'Selesai',
          badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
          actionText: 'Ambil Cucian'
        };
        break;
      case 'ANTREAN':
        result = {
          icon: <FileText className="h-6 w-6 text-amber-600" />,
          bgIcon: 'bg-amber-50',
          badgeText: 'Menunggu',
          badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200',
          actionText: workflow === 'iron_only' ? 'Mulai Setrika' : 'Mulai Cuci'
        };
        break;
      case 'DICUCI':
      case 'DISETRIKA':
        result = {
          icon: <Clock className="h-6 w-6 text-indigo-600" />,
          bgIcon: 'bg-indigo-50',
          badgeText:
            status === 'DICUCI'
              ? 'Sedang Dicuci'
              : workflow === 'fold'
                ? 'Sedang Dilipat'
                : workflow === 'piece_wash'
                  ? 'Sedang Dikemas'
                  : 'Sedang Disetrika',
          badgeClass: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
          actionText:
            status === 'DICUCI'
              ? workflow === 'fold'
                ? 'Lanjut Lipat'
                : workflow === 'piece_wash'
                  ? 'Lanjut Kemas'
                  : 'Lanjut Setrika'
              : 'Siap Diambil'
        };
        break;
      case 'SIAP_DIAMBIL':
        result = {
          icon: <CheckCircle2 className="h-6 w-6 text-blue-600" />,
          bgIcon: 'bg-blue-50',
          badgeText: 'Siap Diambil',
          badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200',
          actionText: 'Selesaikan'
        };
        break;
    }
    
    return result;
  };

  const formatDateTime = (date: Date) => {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(date)).replace(/\./g, ':').replace(',', '');
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Search & Filter */}
      <div className="flex flex-col gap-3.5">
        <div className="relative flex items-center">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500"
          />
          <input
            type="text"
            placeholder="Cari nama, nomor HP, atau invoice..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '3rem' }}
            className="w-full min-h-12 pl-12 pr-4 py-3.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 transition-colors"
          />
        </div>
        
        <div className="flex p-1.5 bg-slate-100 rounded-2xl border border-slate-200 gap-1">
          {(['Semua', 'Proses', 'Selesai'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`min-h-12 flex-1 py-2.5 text-base font-bold rounded-xl transition-all ${
                statusFilter === tab
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main>
        {filteredTransactions.length === 0 ? (
          <div className="bg-slate-50 rounded-3xl p-8 border border-slate-200 text-center flex flex-col items-center justify-center mt-2">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-200/70 mb-4">
              <PackageOpen className="h-8 w-8 text-slate-500" />
            </div>
            <h4 className="text-lg font-bold text-slate-900 mb-1">Transaksi tidak ditemukan</h4>
            <p className="text-base text-slate-600 mb-5 leading-relaxed">
              {transactions.length === 0 
                ? 'Buat pesanan pertama Anda untuk mulai mengelola cucian.' 
                : 'Coba sesuaikan filter atau kata kunci pencarian Anda.'}
            </p>
            {transactions.length === 0 && (
              <Link 
                href="/transactions/new"
                className="min-h-12 inline-flex items-center justify-center px-5 py-3 bg-blue-600 text-white rounded-xl text-base font-bold shadow-sm hover:bg-blue-700 transition-colors"
              >
                <Plus className="h-5 w-5 mr-1.5" />
                Buat Transaksi Baru
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredTransactions.map((tx: Transaction) => {
              const display = getStatusDisplay(tx.status, tx.serviceType, tx.unit);
              const qtyText = tx.quantityLabel || formatQuantityWithUnit(tx.weight, tx.unit);
              const isKasbon = tx.paymentStatus === 'KASBON';
              return (
                <div key={tx.id} className="bg-white rounded-2xl p-4 border-2 border-slate-200 shadow-xs space-y-3.5">
                  {/* Header Kartu + Thumbnail Foto Keranjang */}
                  <div className="flex items-start gap-3.5">
                    <Link href={`/scan/${tx.invoiceNumber}`} className="flex-none">
                      {tx.basketPhoto ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={tx.basketPhoto}
                          alt={`Foto keranjang ${tx.customer.name}`}
                          loading="lazy"
                          className="w-14 h-14 rounded-lg object-cover border border-slate-300 shadow-xs"
                        />
                      ) : (
                        <div className={`flex w-14 h-14 items-center justify-center rounded-lg ${display.bgIcon} border border-slate-200 hover:opacity-85 transition-opacity`}>
                          {display.icon}
                        </div>
                      )}
                    </Link>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex justify-between items-start gap-2">
                        <Link href={`/scan/${tx.invoiceNumber}`} className="min-w-0 hover:underline">
                          <h4 className="text-lg font-bold text-slate-900 truncate leading-snug">{tx.customer.name}</h4>
                        </Link>
                        <span className={`inline-flex items-center px-2.5 py-1 text-xs font-bold rounded-full shrink-0 ${display.badgeClass}`}>
                          {display.badgeText}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-700">{tx.customer.phone}</p>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-slate-600 font-medium">
                          {formatDateTime(tx.createdAt)} WIB
                        </span>
                        {tx.basketPhoto && (
                          <span className="inline-flex items-center text-blue-600" title="Memiliki foto keranjang">
                            <Camera className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Body Kartu */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/transactions/receipt?id=${tx.id}`} className="text-sm text-blue-700 font-bold hover:underline">
                        {tx.invoiceNumber}
                      </Link>
                      {tx.paymentStatus && (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            isKasbon
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                          }`}
                        >
                          {isKasbon ? 'Kasbon' : 'Lunas'}
                        </span>
                      )}
                    </div>
                    <p className="text-base font-semibold text-slate-900">
                      {qtyText} &bull; {tx.serviceType}
                    </p>
                    {typeof tx.totalPrice === 'number' && (
                      <p className="text-base font-bold text-blue-700">
                        Rp {new Intl.NumberFormat('id-ID').format(tx.totalPrice)}
                      </p>
                    )}
                  </div>

                  {/* Footer Kartu */}
                  <div className="flex flex-wrap justify-between items-center gap-2.5 pt-1">
                    {/* Sisi Kiri: Tombol Outline Update Progres */}
                    <div className="flex-1 min-w-[140px]">
                      <UpdateStatusButton 
                        transactionId={tx.id} 
                        currentStatus={tx.status} 
                        serviceType={tx.serviceType}
                        actionText={display.actionText} 
                      />
                    </div>

                    {/* Sisi Kanan: Aksi WA Kondisional, Detail & Nota Digital */}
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
      </main>
    </div>
  );
}
