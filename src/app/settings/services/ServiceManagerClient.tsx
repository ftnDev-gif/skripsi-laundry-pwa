'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Lock,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Sparkles,
  Layers,
  Zap,
  Flame,
  Package,
} from 'lucide-react';
import HeaderBrand from '@/components/HeaderBrand';
import FooterBrand from '@/components/FooterBrand';
import {
  ServiceItemView,
  createServiceItem,
  updateServiceItem,
  toggleServiceActive,
  deleteServiceItem,
} from '@/actions/service';
import {
  classifyServiceGroup,
  formatUnitLabel,
  getServiceGroupSortRank,
} from '@/lib/orderMapper';

interface Props {
  initialServices: ServiceItemView[];
}

function getCategoryMeta(service: ServiceItemView) {
  const group = classifyServiceGroup(service);
  switch (group) {
    case 'reguler':
      return {
        key: group,
        label: 'Reguler',
        badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
      };
    case 'one_day':
      return {
        key: group,
        label: 'One Day',
        badgeClass: 'bg-orange-50 text-orange-900 border-orange-300',
      };
    case 'express':
      return {
        key: group,
        label: 'Express',
        badgeClass: 'bg-red-50 text-red-800 border-red-300',
      };
    case 'satuan':
    default:
      return {
        key: 'satuan' as const,
        label: 'Satuan',
        badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
      };
  }
}

function sortServices(list: ServiceItemView[]): ServiceItemView[] {
  return [...list].sort((a, b) => {
    const diff = getServiceGroupSortRank(a) - getServiceGroupSortRank(b);
    return diff !== 0 ? diff : a.id - b.id;
  });
}

function formatDuration(hours: number): string {
  const days = Math.floor(hours / 24);
  const rem = hours % 24;
  if (days >= 1 && rem === 0) {
    return `${days} Hari (${hours} Jam)`;
  }
  return `${hours} Jam`;
}

export default function ServiceManagerClient({ initialServices }: Props) {
  const router = useRouter();
  const [services, setServices] = useState<ServiceItemView[]>(sortServices(initialServices));
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

  // Modal Tambah Layanan Baru
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState<'kg' | 'pcs'>('pcs');
  const [newPrice, setNewPrice] = useState('');
  const [newHours, setNewHours] = useState('24');
  const [addError, setAddError] = useState('');

  // Modal Edit Layanan (termasuk ubah satuan untuk non-core)
  const [editTarget, setEditTarget] = useState<ServiceItemView | null>(null);
  const [editName, setEditName] = useState('');
  const [editUnit, setEditUnit] = useState<'kg' | 'pcs'>('kg');
  const [editPrice, setEditPrice] = useState('');
  const [editHours, setEditHours] = useState('');
  const [editError, setEditError] = useState('');

  // Modal Konfirmasi Hapus Layanan Non-Core
  const [deleteTarget, setDeleteTarget] = useState<ServiceItemView | null>(null);

  const activeCount = services.filter((s) => s.is_active).length;

  // 4 Kelompok Layanan Terpisah & Urut
  const regulerServices = services.filter((s) => classifyServiceGroup(s) === 'reguler');
  const oneDayServices = services.filter((s) => classifyServiceGroup(s) === 'one_day');
  const expressServices = services.filter((s) => classifyServiceGroup(s) === 'express');
  const satuanServices = services.filter((s) => classifyServiceGroup(s) === 'satuan');

  const openEditModal = (svc: ServiceItemView) => {
    setEditTarget(svc);
    setEditName(svc.name);
    setEditUnit(svc.unit === 'pcs' ? 'pcs' : 'kg');
    setEditPrice(String(svc.price));
    setEditHours(String(svc.estimatedDurationHours));
    setEditError('');
  };

  const handleToggle = (svc: ServiceItemView) => {
    if (svc.is_core) return;
    setFeedback(null);
    setTogglingId(svc.id);
    const nextActive = !svc.is_active;

    startTransition(async () => {
      try {
        const res = await toggleServiceActive(svc.id, nextActive);
        if (!res.success) {
          setFeedback({ type: 'error', text: res.error });
        } else {
          setServices((prev) =>
            sortServices(prev.map((item) => (item.id === svc.id ? res.service : item)))
          );
          setFeedback({
            type: 'success',
            text: nextActive
              ? `Layanan "${svc.name}" diaktifkan dan tampil di Form Transaksi.`
              : `Layanan "${svc.name}" dinonaktifkan sementara dari Form Transaksi.`,
          });
          router.refresh();
        }
      } catch {
        setFeedback({ type: 'error', text: 'Gagal mengubah status layanan. Coba lagi.' });
      } finally {
        setTogglingId(null);
      }
    });
  };

  const handleCreateService = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError('');
    setFeedback(null);

    const parsedPrice = Number(newPrice);
    const parsedHours = Number(newHours);

    if (!newName.trim() || newName.trim().length < 2) {
      setAddError('Nama layanan wajib diisi (minimal 2 karakter).');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setAddError('Harga layanan harus lebih dari Rp 0.');
      return;
    }
    if (!Number.isFinite(parsedHours) || parsedHours < 1) {
      setAddError('Estimasi durasi minimal 1 jam.');
      return;
    }

    startTransition(async () => {
      try {
        const res = await createServiceItem({
          name: newName.trim(),
          unit: newUnit,
          price: parsedPrice,
          estimatedDurationHours: parsedHours,
        });
        if (!res.success) {
          setAddError(res.error);
        } else {
          setServices((prev) => sortServices([...prev, res.service]));
          setIsAddOpen(false);
          setNewName('');
          setNewPrice('');
          setNewHours('24');
          setFeedback({
            type: 'success',
            text: `Layanan baru "${res.service.name}" berhasil ditambahkan!`,
          });
          router.refresh();
        }
      } catch {
        setAddError('Terjadi kesalahan saat menambahkan layanan baru.');
      }
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError('');
    setFeedback(null);

    const parsedPrice = Number(editPrice);
    const parsedHours = Number(editHours);

    if (!editName.trim() || editName.trim().length < 2) {
      setEditError('Nama layanan wajib diisi (minimal 2 karakter).');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setEditError('Harga layanan harus lebih dari Rp 0.');
      return;
    }
    if (!Number.isFinite(parsedHours) || parsedHours < 1) {
      setEditError('Estimasi durasi minimal 1 jam.');
      return;
    }

    startTransition(async () => {
      try {
        const res = await updateServiceItem(editTarget.id, {
          name: editName.trim(),
          price: parsedPrice,
          estimatedDurationHours: parsedHours,
          ...(editTarget.is_core ? {} : { unit: editUnit }),
        });
        if (!res.success) {
          setEditError(res.error);
        } else {
          setServices((prev) =>
            sortServices(prev.map((item) => (item.id === editTarget.id ? res.service : item)))
          );
          setEditTarget(null);
          setFeedback({
            type: 'success',
            text: `Perubahan layanan "${res.service.name}" berhasil disimpan.`,
          });
          router.refresh();
        }
      } catch {
        setEditError('Terjadi kesalahan saat menyimpan perubahan.');
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setFeedback(null);

    startTransition(async () => {
      try {
        const res = await deleteServiceItem(target.id);
        setDeleteTarget(null);
        if (!res.success) {
          setFeedback({ type: 'error', text: res.error });
        } else {
          setServices((prev) => prev.filter((item) => item.id !== target.id));
          setFeedback({
            type: 'success',
            text: `Layanan "${target.name}" berhasil dihapus permanen.`,
          });
          router.refresh();
        }
      } catch {
        setDeleteTarget(null);
        setFeedback({ type: 'error', text: 'Terjadi kesalahan saat menghapus layanan.' });
      }
    });
  };

  const renderServiceCard = (svc: ServiceItemView) => {
    const meta = getCategoryMeta(svc);
    const unitLabel = formatUnitLabel(svc.unit);
    const isBusy = togglingId === svc.id;

    return (
      <div
        key={svc.id}
        className={`rounded-2xl border-2 p-4 shadow-xs space-y-3.5 transition-colors ${
          svc.is_active
            ? 'bg-white border-slate-200'
            : 'bg-slate-50 border-slate-200/80 opacity-85'
        }`}
      >
        {/* Header Kartu */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center flex-wrap gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.badgeClass}`}
              >
                {meta.label}
              </span>
              {svc.is_core ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
                  <Lock className="w-3 h-3" />
                  Wajib Aktif
                </span>
              ) : !svc.is_active ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-700">
                  Disembunyikan
                </span>
              ) : null}
            </div>

            <h3 className="text-lg font-bold text-slate-900 leading-snug">{svc.name}</h3>
          </div>

          {/* Toggle Sakelar Aktif / Nonaktif */}
          <div className="shrink-0 flex flex-col items-end gap-1">
            {svc.is_core ? (
              <div
                title="Layanan utama Kiloan Reguler selalu aktif"
                className="w-14 h-8 rounded-full bg-emerald-600/80 flex items-center justify-end px-1 cursor-not-allowed"
                aria-label="Layanan wajib aktif (terkunci)"
              >
                <div className="w-6 h-6 rounded-full bg-white shadow-xs flex items-center justify-center">
                  <Lock className="w-3.5 h-3.5 text-emerald-700" />
                </div>
              </div>
            ) : (
              <button
                type="button"
                role="switch"
                aria-checked={svc.is_active}
                aria-label={`Ubah status aktif layanan ${svc.name}`}
                disabled={isPending || isBusy}
                onClick={() => handleToggle(svc)}
                className={`w-14 h-8 rounded-full flex items-center px-1 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-1 disabled:opacity-60 ${
                  svc.is_active ? 'bg-blue-600 justify-end' : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-white shadow-sm flex items-center justify-center">
                  {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />}
                </span>
              </button>
            )}
            <span className="text-xs font-bold text-slate-600">
              {svc.is_core ? 'Terkunci' : svc.is_active ? 'Aktif' : 'Nonaktif'}
            </span>
          </div>
        </div>

        {/* Info Tarif & Estimasi */}
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Tarif</p>
            <p className="text-lg font-bold text-blue-700">
              Rp {new Intl.NumberFormat('id-ID').format(svc.price)}{' '}
              <span className="text-sm font-semibold text-slate-600">/ {unitLabel}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Estimasi</p>
            <p className="text-sm font-bold text-slate-800 inline-flex items-center gap-1 mt-0.5">
              <Clock className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{formatDuration(svc.estimatedDurationHours)}</span>
            </p>
          </div>
        </div>

        {/* Tombol Edit & Hapus (Hapus khusus layanan non-core) */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => openEditModal(svc)}
            className="min-h-12 flex-1 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-bold text-base py-2.5 px-4 flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
          >
            <Pencil className="w-4 h-4 text-blue-600 shrink-0" />
            <span>{svc.is_core ? 'Edit Nama, Tarif & Durasi' : 'Edit'}</span>
          </button>

          {!svc.is_core && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => setDeleteTarget(svc)}
              className="min-h-12 px-4 rounded-xl border-2 border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-base py-2.5 flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] disabled:opacity-50 shrink-0"
              aria-label={`Hapus layanan ${svc.name}`}
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Hapus</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center py-6 px-4">
      <div className="w-full max-w-md bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex flex-col gap-6">
        {/* Top Header */}
        <header className="flex items-center justify-between">
          <HeaderBrand layout="row" subtitle="PENGATURAN" />
          <span className="bg-blue-50 text-blue-700 px-3 py-1.5 rounded-full text-xs font-bold tracking-widest uppercase">
            LAYANAN
          </span>
        </header>

        {/* Navigasi & Judul */}
        <div className="flex items-center gap-3.5">
          <Link
            href="/dashboard"
            aria-label="Kembali ke Dashboard"
            className="flex h-12 w-12 flex-none items-center justify-center rounded-full border border-slate-300 bg-slate-50 text-slate-800 shadow-sm transition-transform active:scale-95 hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <p className="text-xs font-bold text-slate-600 tracking-widest uppercase mb-0.5">
              Pengaturan Tarif &amp; Katalog
            </p>
            <h1 className="text-2xl font-bold text-slate-900">Kelola Layanan</h1>
          </div>
        </div>

        {/* Ringkasan & CTA Tambah Layanan */}
        <div className="rounded-3xl bg-blue-600 text-white p-5 shadow-md shadow-blue-600/20 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-100">
                Status Katalog Layanan
              </p>
              <p className="text-2xl font-bold mt-0.5">
                {activeCount}{' '}
                <span className="text-base font-medium text-blue-100">
                  dari {services.length} layanan aktif
                </span>
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setAddError('');
              setIsAddOpen(true);
            }}
            className="min-h-14 w-full rounded-2xl bg-white hover:bg-blue-50 text-blue-700 font-bold text-base py-3.5 px-4 flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all"
          >
            <Plus className="w-5 h-5" />
            <span>Tambah Layanan Baru</span>
          </button>
        </div>

        {/* Notifikasi Feedback */}
        {feedback && (
          <div
            className={`rounded-2xl px-4 py-3.5 text-sm font-semibold border flex items-start gap-2.5 leading-relaxed ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-red-50 border-red-300 text-red-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Grup 1: Kiloan Reguler (Kg) */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Kiloan Reguler ({regulerServices.length})
            </h2>
          </div>
          <p className="text-sm text-slate-600 -mt-1">
            Layanan utama yang selalu aktif. Anda tetap dapat mengubah harga dan durasinya kapan saja.
          </p>
          <div className="space-y-3">{regulerServices.map(renderServiceCard)}</div>
        </section>

        {/* Grup 2: One Day Service (Kg) */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-orange-600" />
            <h2 className="text-lg font-bold text-slate-900">
              One Day Service ({oneDayServices.length})
            </h2>
          </div>
          {oneDayServices.length === 0 ? (
            <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              Belum ada layanan One Day Service (durasi ~24 jam).
            </p>
          ) : (
            <div className="space-y-3">{oneDayServices.map(renderServiceCard)}</div>
          )}
        </section>

        {/* Grup 3: Express (Kg) */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-red-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Express ({expressServices.length})
            </h2>
          </div>
          {expressServices.length === 0 ? (
            <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              Belum ada layanan Express (durasi &lt; 24 jam, misal Express 6 Jam). Tekan &quot;Tambah Layanan Baru&quot; untuk menambahkan.
            </p>
          ) : (
            <div className="space-y-3">{expressServices.map(renderServiceCard)}</div>
          )}
        </section>

        {/* Grup 4: Layanan Satuan (Pcs) */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-purple-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Layanan Satuan / Pcs ({satuanServices.length})
            </h2>
          </div>
          {satuanServices.length === 0 ? (
            <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              Belum ada layanan satuan (seperti Bed Cover, Karpet, atau Sprei).
            </p>
          ) : (
            <div className="space-y-3">{satuanServices.map(renderServiceCard)}</div>
          )}
        </section>

        <FooterBrand />
      </div>

      {/* Modal Tambah Layanan Baru */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isPending && setIsAddOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-service-title"
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id="add-service-title" className="text-xl font-bold text-slate-900">
                Tambah Layanan Baru
              </h3>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setIsAddOpen(false)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form className="space-y-4" onSubmit={handleCreateService}>
              <div className="space-y-1.5">
                <label className="text-base font-bold text-slate-900">Nama Layanan</label>
                <input
                  type="text"
                  maxLength={100}
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setAddError('');
                  }}
                  placeholder="Contoh: Express 6 Jam, Cuci Karpet, Cuci Sprei"
                  className="w-full min-h-12 rounded-xl border border-slate-300 bg-white py-3 px-4 text-base text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="space-y-2">
                <label className="text-base font-bold text-slate-900">Kategori / Satuan</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setNewUnit('kg')}
                    className={`min-h-12 rounded-xl border-2 px-3 py-3 text-base font-bold transition-colors ${
                      newUnit === 'kg'
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Kiloan / Kilat (Kg)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewUnit('pcs')}
                    className={`min-h-12 rounded-xl border-2 px-3 py-3 text-base font-bold transition-colors ${
                      newUnit === 'pcs'
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Satuan (Pcs)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-base font-bold text-slate-900">
                  Tarif per {newUnit === 'pcs' ? 'Pcs' : 'Kg'} (Rp)
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-bold text-slate-600">
                    Rp
                  </span>
                  <input
                    type="number"
                    min="500"
                    step="500"
                    inputMode="numeric"
                    value={newPrice}
                    onChange={(e) => {
                      setNewPrice(e.target.value);
                      setAddError('');
                    }}
                    placeholder="Contoh: 15000"
                    style={{ paddingLeft: '3rem' }}
                    className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none w-full min-h-12 rounded-xl border border-slate-300 bg-white py-3 pl-12 pr-4 text-base font-bold text-slate-900 placeholder:text-slate-500 placeholder:font-normal focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-base font-bold text-slate-900">Estimasi Selesai (Jam)</label>
                <div className="grid grid-cols-4 gap-2">
                  {[6, 24, 48, 72].map((presetHour) => (
                    <button
                      key={presetHour}
                      type="button"
                      onClick={() => setNewHours(String(presetHour))}
                      className={`min-h-11 rounded-xl border text-sm font-bold transition-colors ${
                        Number(newHours) === presetHour
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {presetHour} Jam
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    value={newHours}
                    onChange={(e) => {
                      setNewHours(e.target.value);
                      setAddError('');
                    }}
                    placeholder="24"
                    className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none w-full min-h-12 rounded-xl border border-slate-300 bg-white py-3 pl-4 pr-14 text-base font-bold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-600">
                    Jam
                  </span>
                </div>
              </div>

              {addError && (
                <p className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {addError}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setIsAddOpen(false)}
                  className="min-h-12 rounded-2xl border-2 border-slate-300 bg-white text-slate-800 font-bold text-base hover:bg-slate-50 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="min-h-12 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-base flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Layanan</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Layanan */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isPending && setEditTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-service-title"
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id="edit-service-title" className="text-xl font-bold text-slate-900">
                Edit Layanan
              </h3>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setEditTarget(null)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form className="space-y-4" onSubmit={handleSaveEdit}>
              <div className="space-y-1.5">
                <label className="text-base font-bold text-slate-900">Nama Layanan</label>
                <input
                  type="text"
                  maxLength={100}
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    setEditError('');
                  }}
                  className="w-full min-h-12 rounded-xl border border-slate-300 bg-white py-3 px-4 text-base text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {/* Pilihan Ubah Satuan (khusus layanan non-core) */}
              {!editTarget.is_core && (
                <div className="space-y-2">
                  <label className="text-base font-bold text-slate-900">Satuan Layanan</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setEditUnit('kg')}
                      className={`min-h-12 rounded-xl border-2 px-3 py-3 text-base font-bold transition-colors ${
                        editUnit === 'kg'
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Kiloan (Kg)
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditUnit('pcs')}
                      className={`min-h-12 rounded-xl border-2 px-3 py-3 text-base font-bold transition-colors ${
                        editUnit === 'pcs'
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Satuan (Pcs)
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-base font-bold text-slate-900">
                  Tarif per {formatUnitLabel(editTarget.is_core ? editTarget.unit : editUnit)} (Rp)
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-bold text-slate-600">
                    Rp
                  </span>
                  <input
                    type="number"
                    min="500"
                    step="500"
                    inputMode="numeric"
                    value={editPrice}
                    onChange={(e) => {
                      setEditPrice(e.target.value);
                      setEditError('');
                    }}
                    style={{ paddingLeft: '3rem' }}
                    className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none w-full min-h-12 rounded-xl border border-slate-300 bg-white py-3 pl-12 pr-4 text-base font-bold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-base font-bold text-slate-900">Estimasi Selesai (Jam)</label>
                <div className="grid grid-cols-4 gap-2">
                  {[6, 24, 48, 72].map((presetHour) => (
                    <button
                      key={presetHour}
                      type="button"
                      onClick={() => setEditHours(String(presetHour))}
                      className={`min-h-11 rounded-xl border text-sm font-bold transition-colors ${
                        Number(editHours) === presetHour
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {presetHour} Jam
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    value={editHours}
                    onChange={(e) => {
                      setEditHours(e.target.value);
                      setEditError('');
                    }}
                    className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none w-full min-h-12 rounded-xl border border-slate-300 bg-white py-3 pl-4 pr-14 text-base font-bold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-600">
                    Jam
                  </span>
                </div>
              </div>

              {editError && (
                <p className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {editError}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setEditTarget(null)}
                  className="min-h-12 rounded-2xl border-2 border-slate-300 bg-white text-slate-800 font-bold text-base hover:bg-slate-50 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="min-h-12 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-base flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Perubahan</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Layanan Non-Core */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isPending && setDeleteTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-service-title"
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 id="delete-service-title" className="text-lg font-bold text-slate-900">
                  Hapus Layanan?
                </h3>
                <p className="text-sm text-slate-600">
                  Layanan yang belum pernah dipakai transaksi akan dihapus permanen.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1 text-sm">
              <p className="font-bold text-slate-900 text-base">{deleteTarget.name}</p>
              <p className="text-slate-700 font-medium">
                Rp {new Intl.NumberFormat('id-ID').format(deleteTarget.price)} /{' '}
                {formatUnitLabel(deleteTarget.unit)} · {formatDuration(deleteTarget.estimatedDurationHours)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setDeleteTarget(null)}
                className="min-h-12 rounded-2xl border-2 border-slate-300 bg-white text-slate-800 font-bold text-base hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmDelete}
                className="min-h-12 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-base flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <span>Ya, Hapus</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
