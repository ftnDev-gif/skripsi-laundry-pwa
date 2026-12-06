/**
 * Kompresi gambar ringan di sisi klien (Canvas API) -> Data URL Base64 (< 500 KB)
 * Dirancang agar hemat memori di smartphone spesifikasi rendah dan siap
 * disimpan langsung ke kolom PostgreSQL tanpa bergantung pada filesystem Vercel.
 */

export interface CompressedImageResult {
  dataUrl: string;
  previewUrl: string;
  originalSize: number;
  compressedSize: number;
}

const MAX_DATA_URL_LENGTH = 480 * 1024; // ~480 KB (< batas server 500 KB)

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((base64.length * 3) / 4);
}

function renderToJpegDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): string {
  let targetWidth = img.naturalWidth || img.width;
  let targetHeight = img.naturalHeight || img.height;

  if (targetWidth > maxDimension || targetHeight > maxDimension) {
    const ratio = Math.min(maxDimension / targetWidth, maxDimension / targetHeight);
    targetWidth = Math.max(1, Math.round(targetWidth * ratio));
    targetHeight = Math.max(1, Math.round(targetHeight * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar');
  }

  // Latar putih untuk gambar PNG transparan agar rapi saat dikonversi ke JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressBasketImage(
  file: File,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<CompressedImageResult> {
  const initialMaxDim = options.maxDimension ?? 960;
  const initialQuality = options.quality ?? 0.72;
  const originalSize = file.size;

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Gagal membaca file gambar'));
      image.src = objectUrl;
    });

    // Kompresi bertahap hingga ukuran Data URL aman di bawah 480 KB
    const attempts: Array<{ maxDim: number; quality: number }> = [
      { maxDim: initialMaxDim, quality: initialQuality },
      { maxDim: 800, quality: 0.6 },
      { maxDim: 640, quality: 0.5 },
      { maxDim: 520, quality: 0.42 },
    ];

    let dataUrl = '';
    for (const attempt of attempts) {
      dataUrl = renderToJpegDataUrl(img, attempt.maxDim, attempt.quality);
      if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
        break;
      }
    }

    if (!dataUrl.startsWith('data:image/')) {
      throw new Error('Gagal mengompresi foto keranjang');
    }

    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      throw new Error('Ukuran foto masih terlalu besar setelah kompresi. Coba ambil foto lain.');
    }

    return {
      dataUrl,
      previewUrl: dataUrl,
      originalSize,
      compressedSize: estimateBase64Bytes(dataUrl),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.readAsDataURL(file);
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
