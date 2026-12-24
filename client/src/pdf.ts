import type { Contract } from './api';
import { fullDate, monthName, today } from './format';
import { lang, t } from './i18n';

/** Page A5 en paysage, en points. */
const [WIDTH, HEIGHT] = [595, 420];
const SCALE = 3;
const FONT = '"Figtree Variable", "Noto Sans Arabic Variable", sans-serif';

export interface ReceiptData { contract: Contract; month: string; amount: string; paidOn: string; ownerName: string }

/** Dessine la quittance : le navigateur met lui-même en forme les noms arabes. */
async function draw({ contract, month, amount, paidOn, ownerName }: ReceiptData): Promise<HTMLCanvasElement> {
  await Promise.all(['13px', 'bold 13px', 'bold 22px'].map((f) => document.fonts.load(`${f} ${FONT}`, 'Aأ')));
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH * SCALE, height: HEIGHT * SCALE });
  const ctx = canvas.getContext('2d')!;
  const rtl = lang === 'ar';
  ctx.scale(SCALE, SCALE);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textBaseline = 'middle';
  const box = (color: string, from: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(rtl ? WIDTH - from - width : from, y, width, height);
  };
  /** `from` part du bord de lecture ; un texte trop long est resserré dans `max`. */
  const write = (text: string, from: number, y: number, max: number, font = '13px', color = '#14262a') => {
    ctx.font = `${font} ${FONT}`;
    ctx.fillStyle = color;
    ctx.fillText(text, rtl ? WIDTH - from : from, y, max);
  };

  box('#fff', 0, 0, WIDTH, HEIGHT);
  box('#0f3a40', 0, 0, WIDTH, 70);
  write(t('QUITTANCE DE LOYER'), 36, 36, 330, 'bold 22px', '#fff');
  write(monthName(month), 400, 36, 160, 'bold 13px', '#fff');

  const rows = [
    [t('Locataire'), contract.tenantName], [t('Local'), contract.unitNumber], [t('Période'), monthName(month)],
    [t('Montant reçu'), amount], [t('Date de paiement'), fullDate(paidOn)],
  ] as const;
  rows.forEach(([label, value], i) => {
    const y = 90 + i * 30;
    if (i % 2 === 0) box('#eef3f3', 36, y, WIDTH - 72, 30);
    write(label, 48, y + 15, 140, '13px', '#52676b');
    write(value, 200, y + 15, 345, 'bold 13px');
  });

  // Déclaration, coupée entre les mots.
  ctx.font = `13px ${FONT}`;
  const lines = [''];
  for (const word of t('Je soussigné(e) reconnais avoir reçu la somme ci-dessus au titre du loyer de la période indiquée.').split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (ctx.measureText(longer).width > WIDTH - 72) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  lines.forEach((line, i) => write(line, 36, 264 + i * 19, WIDTH - 72));

  write(t('Fait le {date}', { date: fullDate(today()) }), 36, 330, 240);
  write(t('Propriétaire'), 340, 316, 219, '13px', '#52676b');
  write(ownerName, 340, 335, 219, 'bold 13px');
  box('#b9c7c9', 340, 390, 219, 1);
  write(t('Signature'), 340, 402, 219, '10px', '#52676b');
  return canvas;
}

/** Place une image JPEG sur l'unique page d'un PDF. */
function toPdf(jpeg: Uint8Array<ArrayBuffer>): Blob {
  const encoder = new TextEncoder();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let length = 0;
  const add = (part: string | Uint8Array<ArrayBuffer>) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (dictionary: string, stream?: string | Uint8Array<ArrayBuffer>) => {
    offsets.push(length);
    add(`${offsets.length} 0 obj\n${dictionary}\n`);
    if (stream) { add('stream\n'); add(stream); add('\nendstream\n'); }
    add('endobj\n');
  };
  const content = `q ${WIDTH} 0 0 ${HEIGHT} 0 0 cm /I Do Q`;
  add('%PDF-1.4\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /XObject << /I 5 0 R >> >> /Contents 4 0 R >>`);
  object(`<< /Length ${content.length} >>`, content);
  object(`<< /Type /XObject /Subtype /Image /Width ${WIDTH * SCALE} /Height ${HEIGHT * SCALE} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  const table = length;
  add(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  add(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function receiptPdf(data: ReceiptData): Promise<File> {
  const canvas = await draw(data);
  const jpeg = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('Export impossible.')))), 'image/jpeg', 0.92);
  });
  const unit = data.contract.unitNumber.replace(/[^\p{L}\p{N}]+/gu, '-');
  return new File([toPdf(new Uint8Array(await jpeg.arrayBuffer()))], `quittance-${data.month}-${unit}.pdf`, { type: 'application/pdf' });
}
