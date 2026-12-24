import type { Contract, ContractRow, Dashboard } from './api';
import { toast } from './components/Toast';
import { fullDate, monthName, percent } from './format';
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

export const receipt = (c: Contract, month: string, amount: string, paidOn: string) => [
  t('QUITTANCE DE LOYER'),
  '─────────────────',
  `${t('Période')} : ${monthName(month)}`,
  `${t('Locataire')} : ${c.tenantName}`,
  `${t('Local')} : ${c.unitNumber}`,
  `${t('Montant reçu')} : ${amount}`,
  `${t('Date de paiement')} : ${fullDate(paidOn)}`,
  '',
  t('Je soussigné(e) reconnais avoir reçu la somme ci-dessus au titre du loyer de la période indiquée.'),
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
