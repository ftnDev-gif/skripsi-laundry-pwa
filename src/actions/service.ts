'use server';

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { getServiceGroupSortRank } from '@/lib/orderMapper';

export interface ServiceItemView {
  id: number;
  name: string;
  unit: string;
  price: number;
  estimatedDurationHours: number;
  is_active: boolean;
  is_core: boolean;
}

const CORE_SERVICE_NAMES = new Set([
  'cuci & setrika (komplit)',
  'cuci lipat (cuci saja)',
  'setrika saja',
]);

const DEFAULT_SERVICES_SEED: Array<{
  name: string;
  unit: 'kg' | 'pcs';
  price: number;
  estimatedDurationHours: number;
  is_core: boolean;
  is_active: boolean;
}> = [
  {
    name: 'Cuci & Setrika (Komplit)',
    unit: 'kg',
    price: 6000,
    estimatedDurationHours: 48,
    is_core: true,
    is_active: true,
  },
  {
    name: 'Cuci Lipat (Cuci Saja)',
    unit: 'kg',
    price: 4000,
    estimatedDurationHours: 48,
    is_core: true,
    is_active: true,
  },
  {
    name: 'Setrika Saja',
    unit: 'kg',
    price: 3000,
    estimatedDurationHours: 24,
    is_core: true,
    is_active: true,
  },
  {
    name: 'Cuci & Setrika Kilat (One Day)',
    unit: 'kg',
    price: 10000,
    estimatedDurationHours: 24,
    is_core: false,
    is_active: true,
  },
  {
    name: 'Cuci Selimut',
    unit: 'pcs',
    price: 15000,
    estimatedDurationHours: 48,
    is_core: false,
    is_active: true,
  },
  {
    name: 'Cuci Bed Cover',
    unit: 'pcs',
    price: 25000,
    estimatedDurationHours: 72,
    is_core: false,
    is_active: true,
  },
  {
    name: 'Cuci Boneka',
    unit: 'pcs',
    price: 15000,
    estimatedDurationHours: 48,
    is_core: false,
    is_active: true,
  },
];

function mapServiceRecord(s: {
  id: number;
  name: string;
  unit: string;
  price: number | string | { toString(): string };
  estimatedDurationHours: number;
  is_active?: boolean;
  is_core?: boolean;
}): ServiceItemView {
  return {
    id: s.id,
    name: s.name,
    unit: (s.unit || 'kg').toLowerCase(),
    price: Number(s.price),
    estimatedDurationHours: s.estimatedDurationHours,
    is_active: s.is_active ?? true,
    is_core: s.is_core ?? false,
  };
}

export async function ensureBaseServicesReady() {
  const existing = await prisma.service.findMany({
    select: { id: true, name: true, is_core: true, is_active: true },
  });

  const byName = new Map<string, { id: number; name: string; is_core: boolean; is_active: boolean }>();
  for (const row of existing) {
    byName.set(row.name.toLowerCase(), row);
  }

  for (const preset of DEFAULT_SERVICES_SEED) {
    const found = byName.get(preset.name.toLowerCase());
    if (!found) {
      await prisma.service.create({
        data: preset,
      });
    } else if (CORE_SERVICE_NAMES.has(preset.name.toLowerCase()) && (!found.is_core || !found.is_active)) {
      await prisma.service.update({
        where: { id: found.id },
        data: { is_core: true, is_active: true },
      });
    }
  }
}

export async function getAllServicesForAdmin(): Promise<ServiceItemView[]> {
  await ensureBaseServicesReady();

  const rows = await prisma.service.findMany({
    orderBy: { id: 'asc' },
  });

  const mapped: ServiceItemView[] = rows.map(mapServiceRecord);
  mapped.sort((a, b) => {
    const rankDiff = getServiceGroupSortRank(a) - getServiceGroupSortRank(b);
    if (rankDiff !== 0) return rankDiff;
    return a.id - b.id;
  });

  return mapped;
}

export async function createServiceItem(input: {
  name: string;
  unit: string;
  price: number;
  estimatedDurationHours: number;
}): Promise<{ success: true; service: ServiceItemView } | { success: false; error: string }> {
  const name = (input.name || '').trim();
  const unit = (input.unit || 'kg').toLowerCase() === 'pcs' ? 'pcs' : 'kg';
  const price = Math.round(Number(input.price));
  const estimatedDurationHours = Math.round(Number(input.estimatedDurationHours));

  if (!name || name.length < 2) {
    return { success: false, error: 'Nama layanan minimal 2 karakter.' };
  }
  if (name.length > 100) {
    return { success: false, error: 'Nama layanan maksimal 100 karakter.' };
  }
  if (!Number.isFinite(price) || price <= 0) {
    return { success: false, error: 'Tarif layanan harus lebih dari Rp 0.' };
  }
  if (!Number.isFinite(estimatedDurationHours) || estimatedDurationHours < 1) {
    return { success: false, error: 'Estimasi durasi minimal 1 jam.' };
  }

  const duplicate = await prisma.service.findFirst({
    where: {
      name: {
        equals: name,
        mode: 'insensitive',
      },
    },
  });

  if (duplicate) {
    return { success: false, error: `Layanan "${name}" sudah terdaftar.` };
  }

  try {
    const created = await prisma.service.create({
      data: {
        name,
        unit,
        price,
        estimatedDurationHours,
        is_core: false,
        is_active: true,
      },
    });

    revalidatePath('/settings/services');
    revalidatePath('/transactions/new');
    revalidatePath('/dashboard');

    return { success: true, service: mapServiceRecord(created) };
  } catch (err) {
    console.error('Gagal menambah layanan baru:', err);
    return { success: false, error: 'Gagal menyimpan layanan baru ke database.' };
  }
}

export async function updateServiceItem(
  serviceId: number,
  input: {
    name: string;
    price: number;
    estimatedDurationHours: number;
    unit?: string;
  }
): Promise<{ success: true; service: ServiceItemView } | { success: false; error: string }> {
  const id = Number(serviceId);
  const name = (input.name || '').trim();
  const price = Math.round(Number(input.price));
  const estimatedDurationHours = Math.round(Number(input.estimatedDurationHours));

  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, error: 'ID layanan tidak valid.' };
  }
  if (!name || name.length < 2) {
    return { success: false, error: 'Nama layanan minimal 2 karakter.' };
  }
  if (!Number.isFinite(price) || price <= 0) {
    return { success: false, error: 'Tarif layanan harus lebih dari Rp 0.' };
  }
  if (!Number.isFinite(estimatedDurationHours) || estimatedDurationHours < 1) {
    return { success: false, error: 'Estimasi durasi minimal 1 jam.' };
  }

  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing) {
    return { success: false, error: 'Layanan tidak ditemukan.' };
  }

  const duplicate = await prisma.service.findFirst({
    where: {
      id: { not: id },
      name: {
        equals: name,
        mode: 'insensitive',
      },
    },
  });

  if (duplicate) {
    return { success: false, error: `Nama layanan "${name}" sudah digunakan layanan lain.` };
  }

  const nextUnit =
    !existing.is_core && input.unit
      ? input.unit.toLowerCase() === 'pcs'
        ? 'pcs'
        : 'kg'
      : undefined;

  try {
    const updated = await prisma.service.update({
      where: { id },
      data: {
        name,
        price,
        estimatedDurationHours,
        ...(nextUnit ? { unit: nextUnit } : {}),
        ...(existing.is_core ? { is_active: true } : {}),
      },
    });

    revalidatePath('/settings/services');
    revalidatePath('/transactions/new');
    revalidatePath('/dashboard');

    return { success: true, service: mapServiceRecord(updated) };
  } catch (err) {
    console.error('Gagal memperbarui layanan:', err);
    return { success: false, error: 'Gagal menyimpan perubahan layanan.' };
  }
}

export async function deleteServiceItem(
  serviceId: number
): Promise<{ success: true; deletedId: number } | { success: false; error: string }> {
  const id = Number(serviceId);
  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, error: 'ID layanan tidak valid.' };
  }

  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing) {
    return { success: false, error: 'Layanan tidak ditemukan.' };
  }

  if (existing.is_core) {
    return {
      success: false,
      error: 'Layanan Kiloan Reguler wajib aktif dan tidak dapat dihapus.',
    };
  }

  const usageCount = await prisma.orderItem.count({
    where: { serviceId: id },
  });

  if (usageCount > 0) {
    return {
      success: false,
      error:
        'Layanan sudah memiliki riwayat transaksi dan tidak dapat dihapus. Gunakan sakelar nonaktif untuk menyembunyikannya.',
    };
  }

  try {
    await prisma.service.delete({ where: { id } });

    revalidatePath('/settings/services');
    revalidatePath('/transactions/new');
    revalidatePath('/dashboard');

    return { success: true, deletedId: id };
  } catch (err) {
    console.error('Gagal menghapus layanan:', err);
    return { success: false, error: 'Gagal menghapus layanan dari database.' };
  }
}

export async function toggleServiceActive(
  serviceId: number,
  nextActive: boolean
): Promise<{ success: true; service: ServiceItemView } | { success: false; error: string }> {
  const id = Number(serviceId);
  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, error: 'ID layanan tidak valid.' };
  }

  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing) {
    return { success: false, error: 'Layanan tidak ditemukan.' };
  }

  if (existing.is_core && !nextActive) {
    return {
      success: false,
      error: 'Layanan Kiloan Reguler wajib aktif dan tidak dapat dinonaktifkan.',
    };
  }

  try {
    const updated = await prisma.service.update({
      where: { id },
      data: {
        is_active: Boolean(nextActive),
      },
    });

    revalidatePath('/settings/services');
    revalidatePath('/transactions/new');
    revalidatePath('/dashboard');

    return { success: true, service: mapServiceRecord(updated) };
  } catch (err) {
    console.error('Gagal mengubah status aktif layanan:', err);
    return { success: false, error: 'Gagal mengubah status layanan.' };
  }
}
