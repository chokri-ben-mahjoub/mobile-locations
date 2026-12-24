import { saveFile, type ContractRow } from './api';
import { duration, monthsBetween, numericDate, statuses, statusOf, today } from './format';
import { lang, t } from './i18n';

type Cell = string | number | { date: string };
export type ExportFormat = 'excel' | 'csv' | 'image';

function buildTable(contracts: ContractRow[], currency: string) {
  const paid = (day: string | null): Cell => (day ? { date: day } : t('Non payé'));
  return {
    headers: [
      t('N°'), t('Locataire'), t('Local'), t('Date de début'), t('Date de fin'), t('Durée'), t('Loyer mensuel ({currency})', { currency }),
      t('Compteur STEG'), t('Compteur SONEDE'), t('Statut'), t('Dernier loyer payé le'), t('Dernier STEG payé le'), t('Dernier SONEDE payé le'),
    ],
    rows: contracts.map((c, i): Cell[] => [
      i + 1, c.tenantName, c.unitNumber, { date: c.startDate }, { date: c.endDate }, duration(monthsBetween(c.startDate, c.endDate)),
      c.monthlyAmount, c.stegMeter ?? '', c.sonedeMeter ?? '',
      // Sans délai de rappel : le fichier distingue seulement actif, expiré et en attente.
      statuses[statusOf(c, 0)], paid(c.lastRent), paid(c.lastSteg), paid(c.lastSonede),
    ]),
  };
}
type Table = ReturnType<typeof buildTable>;

const shown = (cell: Cell) => (typeof cell === 'object' ? numericDate(cell.date) : String(cell));

function toCsv({ headers, rows }: Table): Blob {
  const escape = (cell: Cell) => {
    if (typeof cell === 'number') return String(cell).replace('.', ',');
    let text = shown(cell);
    // Un tableur exécuterait un texte qui commence comme une formule.
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const lines = [headers, ...rows].map((row) => row.map(escape).join(';'));
  // Le BOM permet à Excel de reconnaître l'arabe.
  return new Blob([`\ufeff${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' });
}

async function toExcel({ headers, rows }: Table): Promise<Blob> {
  const { default: writeExcelFile } = await import('write-excel-file/universal-single-thread');
  return writeExcelFile([{
    sheet: t('Contrats'), stickyRowsCount: 1, orientation: 'landscape', rightToLeft: lang === 'ar',
    columns: [5, 28, 12, 13, 13, 12, 16, 16, 18, 14, 18, 18, 20].map((width) => ({ width })),
    data: [
      headers.map((value) => ({ value, type: String, fontWeight: 'bold' as const, backgroundColor: '#D3E6E8', wrap: true })),
      ...rows.map((row) => row.map((cell) => {
        if (typeof cell === 'object') return { value: new Date(`${cell.date}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy' };
        if (typeof cell === 'number') return { value: cell, type: Number };
        return cell ? { value: cell, type: String } : null;
      })),
    ],
  }]).toBlob();
}

/** Dessine le tableau : le navigateur met lui-même en forme les noms arabes. */
async function toImage({ headers, rows }: Table): Promise<Blob> {
  const font = '"Figtree Variable", "Noto Sans Arabic Variable", sans-serif';
  await Promise.all(['14px', 'bold 14px', 'bold 22px'].map((f) => document.fonts.load(`${f} ${font}`, 'Aأ')));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const lines = [headers, ...rows.map((row) => row.map(shown))];
  const [pad, rowHeight, top] = [12, 34, 70];
  ctx.font = `bold 14px ${font}`;
  const widths = headers.map((_, i) => Math.ceil(Math.max(...lines.map((line) => ctx.measureText(line[i]!).width))) + 2 * pad);
  const width = widths.reduce((a, b) => a + b, 0) + 2 * pad;
  const height = top + lines.length * rowHeight + pad;
  // Les navigateurs limitent la taille d'une image : l'échelle baisse pour les longues listes.
  const scale = Math.min(2, 16_000 / Math.max(width, height));
  Object.assign(canvas, { width: width * scale, height: height * scale });
  ctx.scale(scale, scale);
  const rtl = lang === 'ar';
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'start';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  const x = (from: number) => (rtl ? width - from : from);
  ctx.fillStyle = '#0f3a40';
  ctx.font = `bold 22px ${font}`;
  ctx.fillText(`${t('Contrats de location')} — ${numericDate(today())}`, x(pad), top / 2);
  lines.forEach((line, r) => {
    const y = top + r * rowHeight;
    ctx.fillStyle = r === 0 ? '#1f6f78' : r % 2 ? '#fff' : '#eef3f3';
    ctx.fillRect(pad, y, width - 2 * pad, rowHeight);
    ctx.fillStyle = r === 0 ? '#fff' : '#14262a';
    ctx.font = `${r === 0 ? 'bold ' : ''}14px ${font}`;
    let from = pad;
    line.forEach((text, i) => {
      ctx.fillText(text, x(from + pad), y + rowHeight / 2);
      from += widths[i]!;
    });
  });
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('Export impossible.')))), 'image/png');
  });
}

export async function exportContracts(contracts: ContractRow[], currency: string, format: ExportFormat): Promise<void> {
  const table = buildTable(contracts, currency);
  const [blob, extension] = format === 'csv' ? [toCsv(table), 'csv'] as const
    : format === 'excel' ? [await toExcel(table), 'xlsx'] as const : [await toImage(table), 'png'] as const;
  saveFile(blob, `locatrack-contrats-${today()}.${extension}`);
}
