import Link from 'next/link';
import { headers } from 'next/headers';
import { ArrowLeft } from 'lucide-react';
import HeaderBrand from '@/components/HeaderBrand';
import FooterBrand from '@/components/FooterBrand';
import DeskQrClient from './DeskQrClient';

export const dynamic = 'force-dynamic';

export default async function DeskQrPage() {
  const headerList = await headers();
  const host = headerList.get('x-forwarded-host') || headerList.get('host');
  const proto = headerList.get('x-forwarded-proto') || 'http';
  const requestOrigin = host ? `${proto}://${host}` : '';
  const configured = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');

  const resolvedBaseUrl =
    configured && (!configured.includes('localhost') || !requestOrigin || requestOrigin.includes('localhost'))
      ? configured
      : requestOrigin || 'http://localhost:3000';

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center py-6 px-4 print:bg-white print:p-0">
      <div className="w-full max-w-md bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex flex-col gap-6 print:shadow-none print:border-none print:p-0 print:max-w-none">
        {/* Header Kasir (disembunyikan saat cetak) */}
        <header className="flex items-center justify-between print:hidden">
          <HeaderBrand subtitle="KASIR" layout="row" />
          <span className="bg-blue-50 text-blue-600 px-3 py-1.5 rounded-full text-[10px] font-bold tracking-widest uppercase">
            QR MEJA
          </span>
        </header>

        {/* Navigasi & Judul (disembunyikan saat cetak) */}
        <div className="flex items-center gap-3 print:hidden">
          <Link
            href="/dashboard"
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500 shadow-sm transition-transform active:scale-95 hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <p className="text-xs font-bold text-slate-400 tracking-widest uppercase mb-0.5">
              Cetak Satu Kali untuk Meja Kasir
            </p>
            <h1 className="text-2xl font-bold text-slate-900">QR Code Permanen</h1>
          </div>
        </div>

        {/* Poster QR & Tombol Cetak / Unduh */}
        <DeskQrClient configuredBaseUrl={resolvedBaseUrl} />

        {/* Footer (disembunyikan saat cetak) */}
        <div className="print:hidden">
          <FooterBrand />
        </div>
      </div>
    </div>
  );
}
