import { saveFile, type Contract, type ContractDetail, type ContractRow, type Dashboard } from './api';
import { toast } from './components/Toast';
import { monthName, percent } from './format';
import { t } from './i18n';

/** Partage un texte par l'appareil (WhatsApp, SMS…), ou le copie si l'appareil ne sait pas partager. */
export async function shareText(text: string): Promise<void> {
  if (navigator.share) {
    // Une fenêtre de partage refermée n'est pas une erreur.
    await navigator.share({ text }).catch(() => {});
    return;
  }
  await navigator.clipboard.writeText(text).then(() => toast(t('Texte copié.')), () => toast(t('Copie impossible.')));
}

/** Partage un fichier par l'appareil, ou l'enregistre si l'appareil ne sait pas partager les fichiers. */
export async function shareFile(file: File): Promise<void> {
  if (!navigator.canShare?.({ files: [file] })) return saveFile(file, file.name);
  await navigator.share({ files: [file] }).catch((error: unknown) => {
    // Fenêtre refermée : rien à faire. Partage refusé par le navigateur : le fichier est enregistré.
    if (!(error instanceof DOMException && error.name === 'AbortError')) saveFile(file, file.name);
  });
}

/** Mois suivis dont le loyer n'est pas encaissé, du plus récent au plus ancien. */
export const unpaidMonths = (c: ContractDetail) => c.months.filter((month) => !c.payments.some((p) => p.month === month));

/** Conversation WhatsApp avec le message prêt ; sans numéro, WhatsApp fait choisir le contact. */
export function whatsappLink(phone: string, text: string): string {
  const digits = phone.replace(/[^\d+]/g, '').replace(/^(\+|00)/, '');
  // Un numéro à 8 chiffres est tunisien.
  return `https://wa.me/${digits.length === 8 ? `216${digits}` : digits}?text=${encodeURIComponent(text)}`;
}

export const reminder = (c: Contract, months: string[], money: (n: number) => string, ownerName: string) => [
  t('Bonjour {name},', { name: c.tenantName }),
  '',
  t('Sauf erreur de notre part, le loyer du local {unit} reste à régler :', { unit: c.unitNumber }),
  ...months.map((month) => `• ${monthName(month)} : ${money(c.monthlyAmount)}`),
  ...(months.length > 1 ? [`${t('Total')} : ${money(c.monthlyAmount * months.length)}`] : []),
  '',
  t('Si vous avez déjà payé, ne tenez pas compte de ce message. Merci.'),
  ...(ownerName ? [ownerName] : []),
].join('\n');

export function monthReport(stats: Dashboard, contracts: ContractRow[], money: (n: number) => string): string {
  const { month, expected, collected } = stats.months.at(-1)!;
  const unpaid = contracts.filter((c) => stats.unpaidIds.includes(c.id));
  return [
    `${t('RAPPORT LOCATIF')} — ${monthName(month)}`,
    '─────────────────',
    `${t('Attendu')} : ${money(expected)}`,
    `${t('Encaissé')} : ${money(collected)} (${percent(expected ? collected / expected : 0)})`,
    '',
    ...(unpaid.length
      ? [`${t('Impayés')} (${unpaid.length}) :`, ...unpaid.map((c) => `• ${c.unitNumber} — ${c.tenantName} : ${money(c.monthlyAmount)}`)]
      : [t('Tous les loyers sont encaissés')]),
  ].join('\n');
}
