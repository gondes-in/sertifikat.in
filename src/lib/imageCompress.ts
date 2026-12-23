/**
 * Compress uploaded template images so they fit safely inside Firestore's 1MB document limit
 * while staying crisp for A4 landscape printing and synced across all committee laptops.
 */
export async function compressImageToDataUrl(
  file: File,
  options: { maxWidth?: number; maxChars?: number; preferPng?: boolean } = {}
): Promise<string> {
  const maxWidth = options.maxWidth ?? 2000;
  const maxChars = options.maxChars ?? 680_000;

  if (!file.type.startsWith('image/')) {
    throw new Error('Format file harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  // For small transparent logos/signatures, keep PNG if already under limit
  if (options.preferPng && file.type === 'image/png' && rawDataUrl.length <= maxChars) {
    return rawDataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gambar tidak dapat diproses.'));
    el.src = rawDataUrl;
  });

  const canvas = document.createElement('canvas');
  let width = Math.min(img.width, maxWidth);
  let height = Math.round((img.height / img.width) * width);

  const tryEncode = (mime: string, quality: number, w: number, h: number): string => {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL(mime, quality);
  };

  if (options.preferPng) {
    let out = tryEncode('image/png', 0.92, width, height);
    if (out.length <= maxChars) return out;
    width = Math.min(width, 900);
    height = Math.round((img.height / img.width) * width);
    out = tryEncode('image/webp', 0.85, width, height);
    if (out.length <= maxChars) return out;
  }

  // Adaptive JPEG compression for crisp certificate backgrounds
  for (const scale of [1, 0.82, 0.68, 0.56]) {
    const w = Math.max(800, Math.round(width * scale));
    const h = Math.round((img.height / img.width) * w);
    for (const q of [0.86, 0.76, 0.66, 0.55]) {
      const out = tryEncode('image/jpeg', q, w, h);
      if (out.length <= maxChars) return out;
    }
  }

  throw new Error('Ukuran gambar terlalu besar setelah dikompres. Coba gunakan JPG beresolusi A4 (1920×1358 px).');
}
