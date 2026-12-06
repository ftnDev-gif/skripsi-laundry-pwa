'use client';

import { useState } from 'react';
import { Camera, FileText, X, ZoomIn } from 'lucide-react';

interface OrderConditionCardProps {
  basketPhoto?: string | null;
  notes?: string | null;
  title?: string;
  hidePhotoOnPrint?: boolean;
}

function isRenderablePhotoSrc(src?: string | null): src is string {
  if (!src) return false;
  const trimmed = src.trim();
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/api/uploads/') ||
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

export default function OrderConditionCard({
  basketPhoto,
  notes,
  title = 'Kondisi & Foto Keranjang',
  hidePhotoOnPrint = false,
}: OrderConditionCardProps) {
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const safePhotoSrc = isRenderablePhotoSrc(basketPhoto) ? basketPhoto.trim() : null;
  const hasPhoto = Boolean(safePhotoSrc);
  const hasNotes = Boolean(notes && notes.trim().length > 0);

  if (!hasPhoto && !hasNotes) {
    return null;
  }

  return (
    <>
      <div
        className={`bg-white border border-slate-100 rounded-3xl p-5 shadow-sm space-y-4 ${
          hidePhotoOnPrint && !hasNotes ? 'print:hidden' : ''
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              {hasPhoto ? <Camera className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 tracking-widest uppercase">
                Dokumentasi Awal
              </p>
              <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            </div>
          </div>
        </div>

        {hasPhoto && (
          <div className={hidePhotoOnPrint ? 'print:hidden' : ''}>
            <button
              type="button"
              onClick={() => setIsLightboxOpen(true)}
              className="group relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 block text-left focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={safePhotoSrc!}
                alt="Foto keranjang pakaian"
                loading="lazy"
                className="w-full h-52 object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <div className="absolute bottom-2.5 right-2.5 bg-slate-900/75 text-white text-[11px] font-medium px-2.5 py-1 rounded-full flex items-center gap-1 backdrop-blur-xs">
                <ZoomIn className="w-3.5 h-3.5" />
                <span>Perbesar</span>
              </div>
            </button>
          </div>
        )}

        {hasNotes && (
          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span>Catatan Fisik Pakaian</span>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {notes}
            </p>
          </div>
        )}
      </div>

      {/* Modal Pratinjau Foto Penuh */}
      {isLightboxOpen && hasPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/85 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
          onClick={() => setIsLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Foto keranjang pakaian ukuran penuh"
        >
          <div
            className="relative max-w-lg w-full bg-white rounded-3xl p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-white text-slate-700 shadow-md border border-slate-200 flex items-center justify-center hover:bg-slate-50"
              aria-label="Tutup foto"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={safePhotoSrc!}
              alt="Foto keranjang pakaian"
              className="w-full max-h-[75vh] object-contain rounded-2xl bg-slate-50"
            />
            {hasNotes && (
              <p className="mt-3 px-2 pb-1 text-xs text-slate-600 leading-relaxed">
                <span className="font-semibold text-slate-800">Catatan:</span> {notes}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
