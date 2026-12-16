'use client';

import { useState, useEffect, useTransition, useRef } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Loader2,
  Camera,
  ImagePlus,
  Trash2,
  Printer,
  Send,
  Check,
  Search,
  RotateCcw,
  X,
  Clock,
  Minus,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import Link from 'next/link';
import {
  createTransaction,
  getCustomers,
  getServices,
  updateCustomerInfo,
} from '@/actions/transaction';
import HeaderBrand from '@/components/HeaderBrand';
import FooterBrand from '@/components/FooterBrand';
import { compressBasketImage, fileToDataUrl, formatFileSize } from '@/lib/imageCompression';
import {
  calculateSafeSubtotal,
  classifyServiceGroup,
  formatQuantityWithUnit,
  formatUnitLabel,
} from '@/lib/orderMapper';

type Customer = {
  id: string;
  name: string;
  phone: string;
  address: string | null;
};

type ServiceOption = {
  id: string | number;
  name: string;
  unit: string;
  price: number;
  estimatedDurationHours: number;
  is_active?: boolean;
  is_core?: boolean;
};

function matchesCustomerQuery(customer: Customer, query: string): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;

  if (customer.name.toLowerCase().includes(trimmed)) {
    return true;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return false;

  const cleanPhone = (customer.phone || '').replace(/\D/g, '');
  const variants = new Set<string>([digits]);
  if (digits.startsWith('0')) {
    variants.add(`62${digits.slice(1)}`);
    variants.add(digits.slice(1));
  } else if (digits.startsWith('62')) {
    variants.add(`0${digits.slice(2)}`);
    variants.add(digits.slice(2));
  } else if (digits.startsWith('8')) {
    variants.add(`62${digits}`);
    variants.add(`0${digits}`);
  }

  for (const variant of variants) {
    if (variant && cleanPhone.includes(variant)) {
      return true;
    }
  }
  return false;
}

function formatEstimationText(hours: number): string {
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  if (days >= 1 && remHours === 0) {
    return `${days} Hari (${hours} Jam)`;
  }
  return `${hours} Jam`;
}

function stripLeadingIndoCode(phone: string): string {
  const cleaned = (phone || '').replace(/\D/g, '');
  if (cleaned.startsWith('62')) return cleaned.slice(2);
  if (cleaned.startsWith('0')) return cleaned.slice(1);
  return cleaned;
}

/**
 * Konversi error apapun menjadi string murni agar React tidak pernah
 * merender objek mentah di JSX (mencegah Minified React error #441 / #31).
 */
function toSafeErrorString(input: unknown, fallback = 'Gagal menyimpan transaksi'): string {
  if (typeof input === 'string' && input.trim()) {
    return input.trim();
  }
  if (input && typeof input === 'object') {
    const obj = input as { error?: unknown; message?: unknown };
    if (typeof obj.error === 'string' && obj.error.trim()) {
      return obj.error.trim();
    }
    if (
      obj.error &&
      typeof obj.error === 'object' &&
      typeof (obj.error as { message?: unknown }).message === 'string' &&
      (obj.error as { message: string }).message.trim()
    ) {
      return (obj.error as { message: string }).message.trim();
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return obj.message.trim();
    }
  }
  return fallback;
}

export default function NewTransactionPage() {
  // Layanan langsung dari database (tanpa fallback hardcoded agar tidak berkedip)
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [serviceId, setServiceId] = useState<string>('');
  const [isLoadingServices, setIsLoadingServices] = useState<boolean>(true);
  const [quantity, setQuantity] = useState<string>('');
  const [paymentStatus, setPaymentStatus] = useState('lunas');
  const [physicalNotes, setPhysicalNotes] = useState('');

  // Foto Keranjang (Opsional — disimpan sebagai Data URL Base64 terkompresi < 500 KB)
  const [basketPhotoDataUrl, setBasketPhotoDataUrl] = useState<string | null>(null);
  const [basketPhotoInfo, setBasketPhotoInfo] = useState<string>('');
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string>('');
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  // Opsi Cetak Struk Thermal (Opsional — default tidak wajib cetak)
  const [printReceipt, setPrintReceipt] = useState(false);

  // Unified Smart Input Pelanggan State
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('new');
  const [selectedCustomerOriginal, setSelectedCustomerOriginal] = useState<Customer | null>(null);
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const comboboxRef = useRef<HTMLDivElement | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');

  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [nameError, setNameError] = useState(false);
  const [phoneError, setPhoneError] = useState(false);
  const [quantityError, setQuantityError] = useState<string>('');

  // Load customers & services dari database
  useEffect(() => {
    getCustomers().then(setCustomers).catch(console.error);
    getServices()
      .then((dbServices) => {
        if (dbServices && dbServices.length > 0) {
          setServices(dbServices);
          setServiceId(String(dbServices[0].id));
        }
      })
      .catch(console.error)
      .finally(() => {
        setIsLoadingServices(false);
      });
  }, []);

  // Tutup dropdown autocomplete jika klik di luar area input
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (comboboxRef.current && !comboboxRef.current.contains(event.target as Node)) {
        setIsCustomerDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedService =
    services.find((s) => String(s.id) === String(serviceId)) || services[0];
  const isPcsUnit = (selectedService?.unit || 'kg').toLowerCase() === 'pcs';
  const unitPrice = selectedService?.price || 0;
  const parsedQty = Number(quantity) || 0;
  const total = calculateSafeSubtotal(parsedQty, unitPrice);

  // Ambil hanya layanan aktif & kelompokkan ke 4 grup berurutan:
  // 1. Kiloan Reguler -> 2. One Day Service -> 3. Express -> 4. Layanan Satuan
  const activeServices = services.filter((s) => s.is_active !== false);
  const regularKgServices = activeServices.filter((s) => classifyServiceGroup(s) === 'reguler');
  const oneDayKgServices = activeServices.filter((s) => classifyServiceGroup(s) === 'one_day');
  const expressKgServices = activeServices.filter((s) => classifyServiceGroup(s) === 'express');
  const pieceServices = activeServices.filter((s) => classifyServiceGroup(s) === 'satuan');

  const isRegisteredCustomer = selectedCustomerId !== 'new';
  const filteredCustomers = customers
    .filter((c) => matchesCustomerQuery(c, customerName))
    .slice(0, 8);

  const handleSelectExistingCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    setSelectedCustomerOriginal(c);
    setCustomerName(c.name);
    setCustomerPhone(stripLeadingIndoCode(c.phone));
    setCustomerAddress(c.address || '');
    setIsCustomerDropdownOpen(false);
    setNameError(false);
    setPhoneError(false);
  };

  const handleResetToNewCustomer = () => {
    setSelectedCustomerId('new');
    setSelectedCustomerOriginal(null);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setIsCustomerDropdownOpen(false);
    setNameError(false);
    setPhoneError(false);
  };

  const handleServiceChange = (nextServiceId: string) => {
    const nextSvc = services.find((s) => String(s.id) === nextServiceId);
    const prevIsPcs = isPcsUnit;
    const nextIsPcs = (nextSvc?.unit || 'kg').toLowerCase() === 'pcs';

    setServiceId(nextServiceId);
    setQuantityError('');

    if (prevIsPcs !== nextIsPcs) {
      setQuantity(nextIsPcs ? '1' : '');
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError('');

    if (!file.type.startsWith('image/')) {
      setPhotoError('File harus berupa gambar (JPG, PNG, atau WEBP).');
      return;
    }

    setIsCompressingPhoto(true);
    try {
      const compressed = await compressBasketImage(file, {
        maxDimension: 960,
        quality: 0.72,
      });

      setBasketPhotoDataUrl(compressed.dataUrl);
      setBasketPhotoInfo(
        `${formatFileSize(compressed.compressedSize)} (dikompresi dari ${formatFileSize(compressed.originalSize)})`
      );
    } catch (err: unknown) {
      // Fallback jika Canvas tidak tersedia namun ukuran file asli masih < 350 KB
      if (file.size <= 350 * 1024) {
        try {
          const fallbackDataUrl = await fileToDataUrl(file);
          if (fallbackDataUrl.startsWith('data:image/') && fallbackDataUrl.length < 500 * 1024) {
            setBasketPhotoDataUrl(fallbackDataUrl);
            setBasketPhotoInfo(formatFileSize(file.size));
          } else {
            setPhotoError('Ukuran foto terlalu besar (maksimal 500 KB). Coba foto lain.');
          }
        } catch {
          setPhotoError(toSafeErrorString(err, 'Gagal memproses foto. Coba pilih foto lain.'));
        }
      } else {
        setPhotoError(toSafeErrorString(err, 'Gagal memproses foto. Coba pilih foto lain.'));
      }
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setBasketPhotoDataUrl(null);
    setBasketPhotoInfo('');
    setPhotoError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setQuantityError('');
    setNameError(false);
    setPhoneError(false);

    let hasError = false;

    if (isPcsUnit) {
      if (!parsedQty || !Number.isInteger(parsedQty) || parsedQty < 1) {
        setQuantityError('Jumlah item (Pcs) harus bilangan bulat minimal 1');
        hasError = true;
      }
    } else {
      if (!parsedQty || parsedQty <= 0) {
        setQuantityError('Berat cucian harus lebih dari 0 kg');
        hasError = true;
      }
    }

    if (!customerName.trim()) {
      setNameError(true);
      hasError = true;
    }
    if (!customerPhone.trim()) {
      setPhoneError(true);
      hasError = true;
    }

    if (hasError) return;

    const normalizedPhone = '62' + stripLeadingIndoCode(customerPhone);

    const formData = new FormData();
    if (selectedCustomerId !== 'new') {
      formData.append('customerId', selectedCustomerId);
    } else {
      formData.append('customerName', customerName.trim());
      formData.append('customerPhone', normalizedPhone);
      if (customerAddress.trim()) {
        formData.append('customerAddress', customerAddress.trim());
      }
    }

    formData.append('weight', String(parsedQty));
    formData.append('serviceId', String(serviceId));
    formData.append('paymentStatus', paymentStatus.toUpperCase());
    if (physicalNotes.trim()) {
      formData.append('physicalNotes', physicalNotes.trim());
    }
    if (basketPhotoDataUrl) {
      formData.append('basketPhoto', basketPhotoDataUrl);
    }
    formData.append('printReceipt', printReceipt ? 'true' : 'false');

    startTransition(async () => {
      try {
        // Jika kasir mengedit nomor HP / alamat pelanggan terdaftar, sinkronkan dulu ke database
        if (selectedCustomerId !== 'new' && selectedCustomerOriginal) {
          const phoneChanged =
            stripLeadingIndoCode(selectedCustomerOriginal.phone) !==
            stripLeadingIndoCode(customerPhone);
          const addressChanged =
            (selectedCustomerOriginal.address || '').trim() !== customerAddress.trim();
          const nameChanged = selectedCustomerOriginal.name.trim() !== customerName.trim();

          if (phoneChanged || addressChanged || nameChanged) {
            await updateCustomerInfo(selectedCustomerId, {
              name: customerName.trim(),
              phone: normalizedPhone,
              address: customerAddress.trim() || null,
            });
          }
        }

        const res = (await createTransaction(formData)) as unknown;
        if (res && typeof res === 'object' && 'error' in res && (res as { error?: unknown }).error) {
          setErrorMsg(toSafeErrorString((res as { error?: unknown }).error, 'Gagal menyimpan transaksi'));
        }
      } catch (err: unknown) {
        const redirectErr = err as { digest?: string } | null;
        if (typeof redirectErr?.digest === 'string' && redirectErr.digest.startsWith('NEXT_REDIRECT')) {
          throw err;
        }
        setErrorMsg(toSafeErrorString(err, 'Terjadi kesalahan saat menyimpan transaksi'));
      }
    });
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 flex justify-center py-6 px-4">
      <div className="w-full max-w-md bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100 flex flex-col gap-6">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <HeaderBrand layout="row" subtitle="KASIR" />
          <div className="bg-blue-50 text-blue-600 px-3 py-1.5 rounded-full text-[11px] font-bold tracking-widest uppercase shrink-0">
            TRANSAKSI
          </div>
        </div>

        {/* Title Section */}
        <div className="flex gap-4 items-center">
          <Link
            href="/dashboard"
            className="w-12 h-12 shrink-0 flex items-center justify-center bg-white border border-slate-300 rounded-full text-slate-800 hover:bg-slate-50 transition-colors shadow-sm"
            aria-label="Kembali ke Dashboard"
          >
            <ArrowLeft size={22} />
          </Link>
          <div>
            <p className="text-xs font-bold text-slate-600 tracking-widest uppercase mb-0.5">
              Data pelanggan dan cucian
            </p>
            <h2 className="text-2xl font-bold text-slate-900">Form Transaksi Baru</h2>
          </div>
        </div>

        {/* Main Form */}
        <div className="mt-1">
          <form className="space-y-6" onSubmit={handleSubmit}>
            {/* Kartu Data Pelanggan (Unified Smart Input) */}
            <div
              className={`rounded-2xl border-2 p-4 space-y-4 transition-colors ${
                isRegisteredCustomer
                  ? 'border-blue-300 bg-blue-50/50'
                  : 'border-slate-200 bg-slate-50/80'
              }`}
            >
              {/* Status Pelanggan & Tombol Reset */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                {isRegisteredCustomer ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-900 bg-emerald-100 border border-emerald-300 px-3 py-1 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    PELANGGAN TERDAFTAR
                  </span>
                ) : (
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-800 bg-blue-100 border border-blue-200 px-3 py-1 rounded-full">
                    PELANGGAN BARU
                  </span>
                )}

                {isRegisteredCustomer ? (
                  <button
                    type="button"
                    onClick={handleResetToNewCustomer}
                    className="min-h-9 px-3 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-100 flex items-center gap-1.5 transition-colors shadow-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-blue-600" />
                    <span>Ubah / Pelanggan Baru</span>
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-slate-600">
                    Ketik nama atau cari No. HP
                  </span>
                )}
              </div>

              {/* Unified Smart Input: Nama Pelanggan (atau Cari No. HP) */}
              <div className="flex flex-col space-y-2" ref={comboboxRef}>
                <label
                  htmlFor="unified-customer-name"
                  className="text-base font-bold text-slate-900"
                >
                  Nama Pelanggan (atau Cari No. HP)
                </label>

                <div className="relative">
                  <div className="relative flex items-center">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500"
                    />
                    <input
                      id="unified-customer-name"
                      type="text"
                      autoComplete="off"
                      value={customerName}
                      onFocus={() => {
                        if (!isRegisteredCustomer) {
                          setIsCustomerDropdownOpen(true);
                        }
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomerName(val);
                        setNameError(false);
                        // Jika kasir mengganti nama saat mode terdaftar, beralih ke pencarian / pelanggan baru
                        if (isRegisteredCustomer) {
                          setSelectedCustomerId('new');
                          setSelectedCustomerOriginal(null);
                        }
                        setIsCustomerDropdownOpen(true);
                      }}
                      placeholder="Contoh: Budi Santoso atau 0812..."
                      style={{ paddingLeft: '3rem' }}
                      className={`w-full min-h-12 rounded-xl border bg-white py-3.5 pl-12 pr-11 text-base text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-colors ${
                        nameError
                          ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                          : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                      }`}
                    />
                    {customerName && (
                      <button
                        type="button"
                        onClick={handleResetToNewCustomer}
                        aria-label="Hapus input pelanggan"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    )}
                  </div>

                  {/* Dropdown Saran Pelanggan Lama yang Cocok */}
                  {isCustomerDropdownOpen && !isRegisteredCustomer && filteredCustomers.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-30 mt-2 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
                      <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wider text-slate-600">
                        Pelanggan Terdaftar yang Cocok
                      </div>
                      <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                        {filteredCustomers.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleSelectExistingCustomer(c)}
                            className="w-full min-h-12 px-4 py-3 text-left flex items-start justify-between gap-2 hover:bg-blue-50 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-base font-bold text-slate-900 truncate">
                                {c.name}
                              </p>
                              <p className="text-sm font-semibold text-slate-700 mt-0.5">
                                {c.phone}
                              </p>
                              {c.address && (
                                <p className="text-sm text-slate-600 truncate mt-0.5">
                                  {c.address}
                                </p>
                              )}
                            </div>
                            <span className="text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg shrink-0 mt-0.5">
                              Pilih
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {nameError && (
                  <p className="text-sm font-semibold text-red-600">Nama pelanggan wajib diisi</p>
                )}
              </div>

              {/* Nomor WhatsApp */}
              <div className="flex flex-col space-y-2">
                <label htmlFor="customer-phone-input" className="text-base font-bold text-slate-900">
                  Nomor WhatsApp
                </label>
                <div className="flex">
                  <div className="flex items-center justify-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-100 px-4 text-base font-bold text-slate-800">
                    +62
                  </div>
                  <input
                    id="customer-phone-input"
                    type="tel"
                    inputMode="tel"
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      setPhoneError(false);
                    }}
                    placeholder="812 3456 7890"
                    className={`w-full min-h-12 rounded-r-xl border bg-white py-3.5 px-4 text-base text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-colors ${
                      phoneError
                        ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                        : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                    }`}
                  />
                </div>
                {phoneError && (
                  <p className="text-sm font-semibold text-red-600">Nomor WhatsApp wajib diisi</p>
                )}
              </div>

              {/* Alamat (Opsional) */}
              <div className="flex flex-col space-y-2">
                <label
                  htmlFor="customer-address-input"
                  className="text-base font-bold text-slate-900"
                >
                  Alamat <span className="text-slate-600 font-normal">(Opsional)</span>
                </label>
                <textarea
                  id="customer-address-input"
                  rows={2}
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="Contoh: Jl. Sudirman No. 12"
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 px-4 text-base text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition-colors resize-none"
                />
              </div>
            </div>

            {/* Pilih Jenis Layanan (Kiloan Reguler, Kilat / One Day, Satuan Pcs) */}
            <div className="flex flex-col space-y-2.5">
              <label className="text-base font-bold text-slate-900">Jenis Layanan</label>
              <div className="relative">
                <select
                  value={serviceId}
                  disabled={isLoadingServices || activeServices.length === 0}
                  onChange={(e) => handleServiceChange(e.target.value)}
                  className="appearance-none w-full min-h-12 rounded-xl border border-slate-300 bg-white py-3.5 pl-4 pr-11 text-base font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition-colors disabled:bg-slate-50 disabled:text-slate-500"
                >
                  {isLoadingServices ? (
                    <option value="">Memuat daftar layanan...</option>
                  ) : activeServices.length === 0 ? (
                    <option value="">Belum ada layanan aktif</option>
                  ) : (
                    <>
                      {regularKgServices.length > 0 && (
                        <optgroup label="Kiloan Reguler (Kg)">
                          {regularKgServices.map((s) => (
                            <option key={s.id} value={String(s.id)}>
                              {s.name} — Rp {new Intl.NumberFormat('id-ID').format(s.price)}/Kg
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {oneDayKgServices.length > 0 && (
                        <optgroup label="One Day Service (Kg)">
                          {oneDayKgServices.map((s) => (
                            <option key={s.id} value={String(s.id)}>
                              {s.name} — Rp {new Intl.NumberFormat('id-ID').format(s.price)}/Kg
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {expressKgServices.length > 0 && (
                        <optgroup label="Express (Kg)">
                          {expressKgServices.map((s) => (
                            <option key={s.id} value={String(s.id)}>
                              {s.name} — Rp {new Intl.NumberFormat('id-ID').format(s.price)}/Kg
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {pieceServices.length > 0 && (
                        <optgroup label="Layanan Satuan (Pcs)">
                          {pieceServices.map((s) => (
                            <option key={s.id} value={String(s.id)}>
                              {s.name} — Rp {new Intl.NumberFormat('id-ID').format(s.price)}/Pcs
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </>
                  )}
                </select>
                <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-600 pointer-events-none" />
              </div>
              {isLoadingServices ? (
                <div className="flex items-center text-sm text-slate-600 px-1 gap-1.5 font-medium">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                  <span>Memuat estimasi...</span>
                </div>
              ) : selectedService ? (
                <div className="flex items-center justify-between text-sm text-slate-700 px-1 gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                    Estimasi: {formatEstimationText(selectedService.estimatedDurationHours)}
                  </span>
                  <span className="font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md shrink-0">
                    {formatUnitLabel(selectedService.unit)}
                  </span>
                </div>
              ) : null}
            </div>

            {/* Input Kuantitas Dinamis: Berat (Kg) atau Jumlah (Pcs) */}
            <div className="flex flex-col space-y-2.5">
              <label className="text-base font-bold text-slate-900">
                {isPcsUnit ? 'Jumlah (Pcs)' : 'Berat (Kg)'}
              </label>

              {isPcsUnit ? (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(1, Math.floor(parsedQty || 1) - 1);
                      setQuantity(String(next));
                      setQuantityError('');
                    }}
                    aria-label="Kurangi jumlah"
                    className="h-12 w-12 shrink-0 rounded-xl border-2 border-slate-300 bg-white text-slate-800 hover:bg-slate-50 flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <Minus className="w-5 h-5" />
                  </button>
                  <div className="relative flex-1">
                    <input
                      type="number"
                      step="1"
                      min="1"
                      inputMode="numeric"
                      placeholder="1"
                      value={quantity}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^\d]/g, '');
                        setQuantity(raw);
                        setQuantityError('');
                      }}
                      className={`[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none w-full min-h-12 rounded-xl border bg-white py-3.5 pl-4 pr-14 text-center text-lg font-bold text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-colors ${
                        quantityError
                          ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                          : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                      }`}
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-bold text-slate-600 pointer-events-none">
                      Pcs
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.floor(parsedQty || 0) + 1;
                      setQuantity(String(next));
                      setQuantityError('');
                    }}
                    aria-label="Tambah jumlah"
                    className="h-12 w-12 shrink-0 rounded-xl border-2 border-blue-600 bg-blue-50 text-blue-700 hover:bg-blue-100 flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    inputMode="decimal"
                    placeholder="Contoh: 3.5"
                    value={quantity}
                    onChange={(e) => {
                      setQuantity(e.target.value);
                      setQuantityError('');
                    }}
                    className={`[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none w-full min-h-12 rounded-xl border bg-white py-3.5 pl-4 pr-14 text-lg font-bold text-slate-900 placeholder:text-slate-500 placeholder:font-normal focus:outline-none focus:ring-2 transition-colors ${
                      quantityError
                        ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                        : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                    }`}
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-bold text-slate-600 pointer-events-none">
                    Kg
                  </span>
                </div>
              )}

              {typeof quantityError === 'string' && quantityError.length > 0 && (
                <p className="text-sm font-semibold text-red-600">{quantityError}</p>
              )}
            </div>

            {/* Status Bayar */}
            <div className="flex flex-col space-y-2.5 pt-1">
              <label className="text-base font-bold text-slate-900">Status Bayar</label>
              <div className="grid grid-cols-2 gap-3.5">
                {/* Lunas */}
                <label
                  className={`relative min-h-14 flex cursor-pointer items-center rounded-xl border-2 p-4 transition-all duration-200 ${
                    paymentStatus === 'lunas'
                      ? 'border-blue-600 bg-blue-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_status"
                    value="lunas"
                    className="peer sr-only"
                    checked={paymentStatus === 'lunas'}
                    onChange={() => setPaymentStatus('lunas')}
                  />
                  <div
                    className={`mr-3 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      paymentStatus === 'lunas'
                        ? 'border-blue-600 bg-blue-600'
                        : 'border-slate-400 bg-white'
                    }`}
                  >
                    {paymentStatus === 'lunas' && (
                      <div className="h-2 w-2 rounded-full bg-white"></div>
                    )}
                  </div>
                  <span
                    className={`text-base font-bold ${
                      paymentStatus === 'lunas' ? 'text-blue-800' : 'text-slate-800'
                    }`}
                  >
                    Lunas
                  </span>
                </label>

                {/* Belum Lunas (Kasbon) */}
                <label
                  className={`relative min-h-14 flex cursor-pointer items-center rounded-xl border-2 p-4 transition-all duration-200 ${
                    paymentStatus === 'kasbon'
                      ? 'border-amber-500 bg-amber-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_status"
                    value="kasbon"
                    className="peer sr-only"
                    checked={paymentStatus === 'kasbon'}
                    onChange={() => setPaymentStatus('kasbon')}
                  />
                  <div
                    className={`mr-3 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      paymentStatus === 'kasbon'
                        ? 'border-amber-500 bg-amber-500'
                        : 'border-slate-400 bg-white'
                    }`}
                  >
                    {paymentStatus === 'kasbon' && (
                      <div className="h-2 w-2 rounded-full bg-white"></div>
                    )}
                  </div>
                  <span
                    className={`text-base font-bold ${
                      paymentStatus === 'kasbon' ? 'text-amber-900' : 'text-slate-800'
                    }`}
                  >
                    Kasbon
                  </span>
                </label>
              </div>
            </div>

            {/* Foto Keranjang Pakaian (Opsional) */}
            <div className="flex flex-col space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <label className="text-base font-bold text-slate-900">
                  Foto Keranjang Pakaian{' '}
                  <span className="text-slate-600 font-normal">(Opsional)</span>
                </label>
                {basketPhotoDataUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="min-h-10 px-2.5 rounded-lg text-sm font-bold text-red-600 hover:bg-red-50 flex items-center gap-1"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>

              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoChange}
                className="hidden"
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />

              {basketPhotoDataUrl ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                  <div className="relative overflow-hidden rounded-xl bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={basketPhotoDataUrl}
                      alt="Pratinjau foto keranjang"
                      className="w-full h-48 object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between px-1 gap-2">
                    <span className="text-sm font-medium text-slate-700 truncate">
                      {basketPhotoInfo}
                    </span>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="min-h-10 px-3 rounded-lg bg-blue-50 text-sm font-bold text-blue-700 hover:bg-blue-100 shrink-0"
                    >
                      Foto Ulang
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    disabled={isCompressingPhoto}
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-24 flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 py-4 px-3 text-slate-800 hover:border-blue-500 hover:bg-blue-50/50 hover:text-blue-700 transition-colors disabled:opacity-50"
                  >
                    {isCompressingPhoto ? (
                      <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                    ) : (
                      <Camera className="w-6 h-6 text-blue-600" />
                    )}
                    <span className="text-base font-bold">Ambil Foto HP</span>
                    <span className="text-xs font-medium text-slate-600">Kamera langsung</span>
                  </button>

                  <button
                    type="button"
                    disabled={isCompressingPhoto}
                    onClick={() => galleryInputRef.current?.click()}
                    className="min-h-24 flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 py-4 px-3 text-slate-800 hover:border-blue-500 hover:bg-blue-50/50 hover:text-blue-700 transition-colors disabled:opacity-50"
                  >
                    <ImagePlus className="w-6 h-6 text-slate-700" />
                    <span className="text-base font-bold">Unggah Foto</span>
                    <span className="text-xs font-medium text-slate-600">Dari galeri HP</span>
                  </button>
                </div>
              )}

              <p className="text-sm text-slate-600 leading-relaxed">
                Foto dikompresi ringan agar hemat memori &amp; memudahkan mencocokkan keranjang fisik.
              </p>
              {typeof photoError === 'string' && photoError.length > 0 && (
                <p className="text-sm font-semibold text-red-600">{photoError}</p>
              )}
            </div>

            {/* Catatan Fisik (max 150 karakter agar ringkas di thermal 58mm) */}
            <div className="flex flex-col space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-base font-bold text-slate-900">
                  Catatan Fisik Pakaian{' '}
                  <span className="text-slate-600 font-normal">(Opsional)</span>
                </label>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    physicalNotes.length >= 140 ? 'text-amber-700' : 'text-slate-600'
                  }`}
                >
                  {physicalNotes.length}/150
                </span>
              </div>
              <textarea
                rows={3}
                name="physicalNotes"
                maxLength={150}
                value={physicalNotes}
                onChange={(e) => setPhysicalNotes(e.target.value.slice(0, 150))}
                placeholder="Contoh: Noda di kerah kemeja putih, kancing jaket lepas..."
                className="w-full rounded-xl border border-slate-300 bg-white py-3.5 px-4 text-base text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition-colors resize-none"
              />
            </div>

            {/* Area Kalkulasi Total Otomatis */}
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4 border border-slate-200">
              <div className="flex flex-col">
                <span className="text-sm font-bold text-slate-600 uppercase tracking-wider">
                  Total Tagihan
                </span>
                <span className="text-base font-semibold text-slate-700 mt-0.5">
                  {parsedQty > 0
                    ? `${formatQuantityWithUnit(parsedQty, selectedService?.unit)} × Rp ${new Intl.NumberFormat('id-ID').format(unitPrice)}`
                    : isPcsUnit
                      ? 'Masukkan jumlah item'
                      : 'Masukkan berat cucian'}
                </span>
              </div>
              <span className="text-2xl font-bold text-blue-700 tracking-tight shrink-0">
                Rp {new Intl.NumberFormat('id-ID').format(total)}
              </span>
            </div>

            {/* Opsi Tambahan: Cetak Struk Thermal 58mm (Opsional — Konsep Zero-Cost) */}
            <label className="flex items-start gap-3.5 rounded-2xl border border-slate-300 bg-white p-4 cursor-pointer hover:bg-slate-50 transition-colors">
              <div className="relative flex items-center mt-0.5">
                <input
                  type="checkbox"
                  checked={printReceipt}
                  onChange={(e) => setPrintReceipt(e.target.checked)}
                  className="peer h-6 w-6 cursor-pointer appearance-none rounded-md border-2 border-slate-400 bg-white checked:border-blue-600 checked:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-1 transition-all"
                />
                <Check className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-4 w-4 text-white opacity-0 peer-checked:opacity-100 stroke-[3]" />
              </div>
              <div className="flex-1">
                <div className="flex items-center flex-wrap gap-1.5">
                  <Printer className="w-5 h-5 text-slate-700" />
                  <span className="text-base font-bold text-slate-900">
                    Cetak struk thermal 58mm
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                    Opsional
                  </span>
                </div>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Tanpa printer pun transaksi tetap tersimpan dan nota digital otomatis terkirim ke WhatsApp pelanggan.
                </p>
              </div>
            </label>

            {typeof errorMsg === 'string' && errorMsg.length > 0 && (
              <p className="text-base text-red-700 font-semibold text-center bg-red-50 border border-red-200 rounded-xl p-3.5">
                {errorMsg}
              </p>
            )}

            {/* Submit Button */}
            <div className="pt-1">
              <button
                type="submit"
                disabled={isPending || isCompressingPhoto || isLoadingServices || !selectedService}
                className="min-h-14 flex w-full items-center justify-center space-x-2 rounded-2xl bg-blue-600 py-4 px-5 text-lg font-bold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 transition-all active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isPending ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : printReceipt ? (
                  <Printer className="h-5 w-5" />
                ) : (
                  <Send className="h-5 w-5" />
                )}
                <span>
                  {isPending
                    ? 'Menyimpan & Mengirim WA...'
                    : printReceipt
                      ? 'Simpan, Kirim WA & Cetak 58mm'
                      : 'Simpan & Kirim Nota WhatsApp'}
                </span>
              </button>
            </div>
          </form>
        </div>

        {/* Footer Text */}
        <FooterBrand />
      </div>
    </div>
  );
}
