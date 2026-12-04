import HeaderBrand from '@/components/HeaderBrand';
import FooterBrand from '@/components/FooterBrand';
import PhoneTrackingClient from './PhoneTrackingClient';
import { searchPublicOrdersByPhone } from '@/actions/tracking';

export const dynamic = 'force-dynamic';

export default async function PublicTrackingIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ phone?: string }>;
}) {
  const { phone } = await searchParams;
  const adminPhone = process.env.NEXT_PUBLIC_ADMIN_WHATSAPP || '6281234567890';
  const initialPhone = phone?.trim() || '';
  const initialResult =
    initialPhone.replace(/\D/g, '').length >= 8
      ? await searchPublicOrdersByPhone(initialPhone)
      : null;

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center py-6 px-4">
      <div className="w-full max-w-md bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex flex-col gap-6">
        {/* Top Header */}
        <header className="flex items-center justify-between">
          <HeaderBrand layout="row" subtitle="PELANGGAN" />
          <span className="bg-blue-50 text-blue-600 px-3 py-1.5 rounded-full text-[10px] font-bold tracking-widest uppercase shrink-0">
            LACAK
          </span>
        </header>

        {/* Judul */}
        <div>
          <p className="text-xs font-bold text-slate-400 tracking-widest uppercase mb-1">
            Pelacakan Mandiri Tanpa Login
          </p>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Cek Status Cucian Anda
          </h2>
          <p className="text-sm text-slate-500 mt-1 leading-relaxed">
            Masukkan Nomor HP / WhatsApp yang terdaftar untuk memantau progres, foto keranjang, dan rincian tagihan Anda.
          </p>
        </div>

        {/* Form & Hasil Pencarian */}
        <PhoneTrackingClient
          initialPhone={initialPhone}
          initialResult={initialResult}
          adminPhone={adminPhone}
        />

        {/* Footer */}
        <FooterBrand />
      </div>
    </div>
  );
}
