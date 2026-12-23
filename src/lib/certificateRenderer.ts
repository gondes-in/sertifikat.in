import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type { CertificateConfig, Participant } from '../types';

export const CERT_WIDTH = 2480;
export const CERT_HEIGHT = 1754;

export const DEFAULT_CERT_CONFIG: CertificateConfig = {
  theme: 'klasik',
  eventName: 'Kompetisi Sains & Inovasi Nasional 2026',
  organizer: 'Panitia Pelaksana Lomba',
  heading: 'SERTIFIKAT PENGHARGAAN',
  subtitle: 'Diberikan dengan bangga kepada',
  bodyPrefix: 'Atas partisipasi dan dedikasi dalam kegiatan',
  cityAndDate: 'Jakarta, 23 Desember 2026',
  signatory1Name: 'Nama Ketua Panitia',
  signatory1Title: 'Ketua Panitia',
  signatory2Name: 'Nama Pimpinan',
  signatory2Title: 'Penanggung Jawab',
  showQrCode: true,
  showCertificateNumber: true,
  showInstitution: true,
  showAward: true,
  showBuiltinTextOnCustom: false,
  customBgDataUrl: null,
  logoDataUrl: null,
  signature1DataUrl: null,
  signature2DataUrl: null,
  hasCustomBg: false,
  nameY: 46,
  nameFontSize: 102,
  nameColor: '#0F172A',
  institutionY: 54,
  detailY: 63,
  qrSize: 170,
  qrX: 10,
  qrY: 82,
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar'));
    img.src = src;
  });
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/).filter(Boolean);
  let line = '';
  const lines: string[] = [];

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  lines.forEach((l, i) => {
    ctx.fillText(l, x, y + i * lineHeight);
  });

  return lines.length;
}

function drawCornerOrnament(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: number,
  sy: number,
  primary: string,
  accent: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);

  ctx.strokeStyle = primary;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 96);
  ctx.lineTo(0, 0);
  ctx.lineTo(96, 0);
  ctx.stroke();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(16, 68);
  ctx.lineTo(16, 16);
  ctx.lineTo(68, 16);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(16, 36);
  ctx.lineTo(36, 16);
  ctx.lineTo(16, 16);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(46, 46, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  accent: string,
  primary: string
) {
  ctx.save();
  ctx.translate(cx, cy);

  const spikes = 28;
  ctx.fillStyle = accent;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.91;
    const angle = (Math.PI * i) / spikes;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FCFBF7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.68, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.38, cy + radius * 0.72);
  ctx.lineTo(cx - radius * 0.56, cy + radius * 1.48);
  ctx.lineTo(cx - radius * 0.25, cy + radius * 1.28);
  ctx.lineTo(cx - radius * 0.04, cy + radius * 1.5);
  ctx.lineTo(cx - radius * 0.04, cy + radius * 0.76);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + radius * 0.38, cy + radius * 0.72);
  ctx.lineTo(cx + radius * 0.56, cy + radius * 1.48);
  ctx.lineTo(cx + radius * 0.25, cy + radius * 1.28);
  ctx.lineTo(cx + radius * 0.04, cy + radius * 1.5);
  ctx.lineTo(cx + radius * 0.04, cy + radius * 0.76);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#F7F1E1';
  ctx.font = '600 42px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', cx, cy + 2);
  ctx.restore();
}

function getThemePalette(theme: CertificateConfig['theme']) {
  if (theme === 'modern') {
    return {
      bg: '#FFFFFF',
      primary: '#0F172A',
      accent: '#A88438',
      muted: '#475569',
      rule: '#CBD5E1',
      nameDefault: '#0F172A',
    };
  }
  if (theme === 'akademik') {
    return {
      bg: '#F8FAF7',
      primary: '#1B4332',
      accent: '#9E7B3B',
      muted: '#3F5046',
      rule: '#C5D1C8',
      nameDefault: '#102A1E',
    };
  }
  return {
    bg: '#FCFBF7',
    primary: '#1E3A5F',
    accent: '#9A742B',
    muted: '#475569',
    rule: '#D4C7A5',
    nameDefault: '#0F172A',
  };
}

export async function renderCertificateToCanvas(
  canvas: HTMLCanvasElement,
  config: CertificateConfig,
  participant: Pick<
    Participant,
    'barcode' | 'name' | 'institution' | 'category' | 'award' | 'certificateNumber'
  >
): Promise<void> {
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed
    }
  }

  canvas.width = CERT_WIDTH;
  canvas.height = CERT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const palette = getThemePalette(config.theme);
  const cx = CERT_WIDTH / 2;

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);

  const isCustomWithBg = config.theme === 'custom' && Boolean(config.customBgDataUrl);
  if (isCustomWithBg && config.customBgDataUrl) {
    try {
      const bgImg = await loadImage(config.customBgDataUrl);
      const scale = Math.max(CERT_WIDTH / bgImg.width, CERT_HEIGHT / bgImg.height);
      const w = bgImg.width * scale;
      const h = bgImg.height * scale;
      ctx.drawImage(bgImg, (CERT_WIDTH - w) / 2, (CERT_HEIGHT - h) / 2, w, h);
    } catch {
      // fallback solid bg
    }
  } else if (config.theme === 'klasik') {
    const grad = ctx.createRadialGradient(cx, CERT_HEIGHT / 2, 200, cx, CERT_HEIGHT / 2, 1600);
    grad.addColorStop(0, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(212,199,165,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);

    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 10;
    ctx.strokeRect(72, 72, CERT_WIDTH - 144, CERT_HEIGHT - 144);

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(96, 96, CERT_WIDTH - 192, CERT_HEIGHT - 192);

    ctx.strokeStyle = palette.rule;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(116, 116, CERT_WIDTH - 232, CERT_HEIGHT - 232);

    drawCornerOrnament(ctx, 134, 134, 1, 1, palette.primary, palette.accent);
    drawCornerOrnament(ctx, CERT_WIDTH - 134, 134, -1, 1, palette.primary, palette.accent);
    drawCornerOrnament(ctx, 134, CERT_HEIGHT - 134, 1, -1, palette.primary, palette.accent);
    drawCornerOrnament(
      ctx,
      CERT_WIDTH - 134,
      CERT_HEIGHT - 134,
      -1,
      -1,
      palette.primary,
      palette.accent
    );
  } else if (config.theme === 'modern') {
    ctx.fillStyle = palette.primary;
    ctx.fillRect(0, 0, 56, CERT_HEIGHT);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(56, 0, 10, CERT_HEIGHT);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.strokeRect(116, 84, CERT_WIDTH - 200, CERT_HEIGHT - 168);

    ctx.fillStyle = palette.accent;
    ctx.fillRect(CERT_WIDTH - 340, 84, 256, 6);
  } else if (config.theme === 'akademik') {
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 18;
    ctx.strokeRect(64, 64, CERT_WIDTH - 128, CERT_HEIGHT - 128);

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(98, 98, CERT_WIDTH - 196, CERT_HEIGHT - 196);

    ctx.fillStyle = palette.accent;
    const drawDiamond = (dx: number, dy: number, s: number) => {
      ctx.beginPath();
      ctx.moveTo(dx, dy - s);
      ctx.lineTo(dx + s, dy);
      ctx.lineTo(dx, dy + s);
      ctx.lineTo(dx - s, dy);
      ctx.closePath();
      ctx.fill();
    };
    drawDiamond(cx, 98, 12);
    drawDiamond(cx, CERT_HEIGHT - 98, 12);
    drawCornerOrnament(ctx, 124, 124, 0.9, 0.9, palette.primary, palette.accent);
    drawCornerOrnament(ctx, CERT_WIDTH - 124, 124, -0.9, 0.9, palette.primary, palette.accent);
    drawCornerOrnament(ctx, 124, CERT_HEIGHT - 124, 0.9, -0.9, palette.primary, palette.accent);
    drawCornerOrnament(
      ctx,
      CERT_WIDTH - 124,
      CERT_HEIGHT - 124,
      -0.9,
      -0.9,
      palette.primary,
      palette.accent
    );
  }

  const drawFullText = !isCustomWithBg || config.showBuiltinTextOnCustom;

  if (config.logoDataUrl && drawFullText) {
    try {
      const logoImg = await loadImage(config.logoDataUrl);
      const ratio = Math.min(280 / logoImg.width, 128 / logoImg.height);
      ctx.drawImage(logoImg, cx - (logoImg.width * ratio) / 2, 168, logoImg.width * ratio, logoImg.height * ratio);
    } catch {
      // ignore
    }
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (drawFullText) {
    const headerTop = config.logoDataUrl ? 344 : 262;
    if (config.organizer.trim()) {
      ctx.fillStyle = palette.muted;
      ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(config.organizer.trim().toUpperCase(), cx, headerTop);
    }

    ctx.fillStyle = palette.primary;
    ctx.font = '700 84px "Playfair Display", Georgia, serif';
    ctx.fillText(config.heading.trim() || 'SERTIFIKAT PENGHARGAAN', cx, headerTop + 98);

    if (config.showCertificateNumber && (participant.certificateNumber || participant.barcode)) {
      ctx.fillStyle = palette.muted;
      ctx.font = '500 28px "JetBrains Mono", monospace';
      ctx.fillText(
        participant.certificateNumber
          ? `Nomor: ${participant.certificateNumber}`
          : `Kode Peserta: ${participant.barcode}`,
        cx,
        headerTop + 174
      );
    }

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 180, headerTop + 222);
    ctx.lineTo(cx + 180, headerTop + 222);
    ctx.stroke();

    ctx.fillStyle = palette.muted;
    ctx.font = '500 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      config.subtitle.trim() || 'Diberikan kepada',
      cx,
      (CERT_HEIGHT * Math.max(25, config.nameY - 8)) / 100
    );
  } else if (config.showCertificateNumber && participant.certificateNumber) {
    // Subtle certificate number on custom image template
    ctx.fillStyle = config.nameColor || '#0F172A';
    ctx.font = '500 26px "JetBrains Mono", monospace';
    ctx.fillText(participant.certificateNumber, cx, (CERT_HEIGHT * Math.max(8, config.nameY - 12)) / 100);
  }

  // Participant Name
  const nameYPos = (CERT_HEIGHT * config.nameY) / 100;
  let effectiveFontSize = config.nameFontSize;
  const maxNameWidth = CERT_WIDTH - 360;
  ctx.font = `700 ${effectiveFontSize}px "Playfair Display", Georgia, serif`;
  while (ctx.measureText(participant.name || 'Nama Peserta').width > maxNameWidth && effectiveFontSize > 44) {
    effectiveFontSize -= 4;
    ctx.font = `700 ${effectiveFontSize}px "Playfair Display", Georgia, serif`;
  }
  ctx.fillStyle = isCustomWithBg ? config.nameColor : palette.nameDefault;
  ctx.fillText(participant.name || 'Nama Peserta', cx, nameYPos);

  if (!isCustomWithBg) {
    const measuredName = Math.min(maxNameWidth, ctx.measureText(participant.name || 'Nama Peserta').width + 120);
    ctx.strokeStyle = palette.rule;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - Math.max(360, measuredName / 2), nameYPos + effectiveFontSize * 0.62);
    ctx.lineTo(cx + Math.max(360, measuredName / 2), nameYPos + effectiveFontSize * 0.62);
    ctx.stroke();
  }

  // Institution
  if (config.showInstitution && participant.institution) {
    const instYPos = (CERT_HEIGHT * config.institutionY) / 100;
    ctx.fillStyle = isCustomWithBg ? config.nameColor : palette.muted;
    ctx.font = '600 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(participant.institution, cx, instYPos);
  }

  // Award & Category
  const detailYPos = (CERT_HEIGHT * config.detailY) / 100;
  if (config.showAward && participant.award) {
    ctx.fillStyle = isCustomWithBg ? config.nameColor : palette.primary;
    ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(participant.award, cx, detailYPos);
  }

  if (drawFullText) {
    const descStart = config.showAward && participant.award ? detailYPos + 64 : detailYPos;
    const categoryText = participant.category ? ` pada cabang ${participant.category}` : '';
    const fullBody = `${config.bodyPrefix.trim()} ${config.eventName.trim()}${categoryText}`.trim();
    ctx.fillStyle = palette.muted;
    ctx.font = '400 32px "Plus Jakarta Sans", sans-serif';
    drawWrappedText(ctx, fullBody, cx, descStart, 1720, 48);
  } else if (participant.category) {
    const catY = config.showAward && participant.award ? detailYPos + 54 : detailYPos;
    ctx.fillStyle = config.nameColor || palette.muted;
    ctx.font = '500 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(participant.category, cx, catY);
  }

  // Signatories
  if (drawFullText) {
    const sigBaseY = CERT_HEIGHT - 280;
    const leftSigX = 560;
    const rightSigX = CERT_WIDTH - 560;

    if (config.cityAndDate.trim()) {
      ctx.fillStyle = palette.muted;
      ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(config.cityAndDate.trim(), cx, sigBaseY - 120);
    }

    if (config.theme !== 'modern') {
      drawSeal(ctx, cx, sigBaseY + 18, 66, palette.accent, palette.primary);
    }

    const drawSignatureBlock = async (
      sx: number,
      name: string,
      title: string,
      sigImgData: string | null
    ) => {
      if (!name.trim() && !title.trim()) return;
      if (sigImgData) {
        try {
          const img = await loadImage(sigImgData);
          const ratio = Math.min(300 / img.width, 120 / img.height);
          ctx.drawImage(
            img,
            sx - (img.width * ratio) / 2,
            sigBaseY - 105,
            img.width * ratio,
            img.height * ratio
          );
        } catch {
          // ignore
        }
      }
      ctx.strokeStyle = palette.primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 210, sigBaseY + 26);
      ctx.lineTo(sx + 210, sigBaseY + 26);
      ctx.stroke();

      ctx.fillStyle = palette.primary;
      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(name.trim(), sx, sigBaseY + 66);

      ctx.fillStyle = palette.muted;
      ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(title.trim(), sx, sigBaseY + 104);
    };

    const hasBoth =
      Boolean(config.signatory1Name.trim() || config.signatory1Title.trim()) &&
      Boolean(config.signatory2Name.trim() || config.signatory2Title.trim());

    if (hasBoth) {
      await drawSignatureBlock(leftSigX, config.signatory1Name, config.signatory1Title, config.signature1DataUrl);
      await drawSignatureBlock(rightSigX, config.signatory2Name, config.signatory2Title, config.signature2DataUrl);
    } else if (config.signatory1Name.trim() || config.signatory1Title.trim()) {
      await drawSignatureBlock(rightSigX, config.signatory1Name, config.signatory1Title, config.signature1DataUrl);
    } else if (config.signatory2Name.trim() || config.signatory2Title.trim()) {
      await drawSignatureBlock(rightSigX, config.signatory2Name, config.signatory2Title, config.signature2DataUrl);
    }
  }

  // Optional QR Verification Code with configurable X/Y position
  if (config.showQrCode && (participant.barcode || participant.certificateNumber)) {
    try {
      const payload = participant.certificateNumber || participant.barcode;
      const qrDataUrl = await QRCode.toDataURL(payload, {
        width: 320,
        margin: 1,
        color: { dark: '#0F172A', light: '#FFFFFF' },
      });
      const qrImg = await loadImage(qrDataUrl);
      const qSize = config.qrSize;
      const qCenterX = (CERT_WIDTH * (config.qrX ?? 10)) / 100;
      const qCenterY = (CERT_HEIGHT * (config.qrY ?? 82)) / 100;
      const qX = Math.max(24, Math.min(CERT_WIDTH - qSize - 24, qCenterX - qSize / 2));
      const qY = Math.max(24, Math.min(CERT_HEIGHT - qSize - 44, qCenterY - qSize / 2));

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(qX - 10, qY - 10, qSize + 20, qSize + 20);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.strokeRect(qX - 10, qY - 10, qSize + 20, qSize + 20);
      ctx.drawImage(qrImg, qX, qY, qSize, qSize);

      ctx.fillStyle = '#334155';
      ctx.font = '500 20px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(participant.barcode || payload, qX + qSize / 2, qY + qSize + 28);
    } catch {
      // ignore QR failure
    }
  }
}

export async function generateCertificateDataUrl(
  config: CertificateConfig,
  participant: Pick<
    Participant,
    'barcode' | 'name' | 'institution' | 'category' | 'award' | 'certificateNumber'
  >
): Promise<string> {
  const canvas = document.createElement('canvas');
  await renderCertificateToCanvas(canvas, config, participant);
  return canvas.toDataURL('image/png', 1.0);
}

export async function downloadCertificatePdf(
  config: CertificateConfig,
  participant: Pick<
    Participant,
    'barcode' | 'name' | 'institution' | 'category' | 'award' | 'certificateNumber'
  >
): Promise<string> {
  const dataUrl = await generateCertificateDataUrl(config, participant);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  pdf.addImage(dataUrl, 'PNG', 0, 0, 297, 210, undefined, 'FAST');
  const safeName = (participant.name || 'peserta')
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '_');
  const safeCode = (participant.barcode || '').replace(/[^a-zA-Z0-9-]/g, '');
  const filename = safeCode ? `Sertifikat_${safeCode}_${safeName}.pdf` : `Sertifikat_${safeName}.pdf`;
  pdf.save(filename);
  return dataUrl;
}
