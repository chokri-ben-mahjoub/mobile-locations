import type { Category, Contract, Role } from './api';
import { serverDay } from './api';
import { locale, t } from './i18n';

export const roles: Record<Role, string> = { administrateur: t('Administrateur'), gestionnaire: t('Gestionnaire') };
export const categories: Record<Category, string> = {
  contrat: t('Contrat signé'), cin: t('CIN locataire'), etat_lieux: t('État des lieux'), autre: t('Autre'),
};

const amounts = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
export const money = (value: number, currency: string) => `${amounts.format(value)}\u00a0${currency}`;
export const percent = (ratio: number) => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(ratio);

const at = (day: string) => new Date(`${day}T00:00:00Z`);
const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
  return (day: string) => f.format(at(day));
};
export const numericDate = format({ day: '2-digit', month: '2-digit', year: 'numeric' });
export const fullDate = format({ day: 'numeric', month: 'long', year: 'numeric' });
export const monthName = (month: string) => format({ month: 'long', year: 'numeric' })(`${month}-01`);
export const shortMonth = (month: string) => format({ month: 'short' })(`${month}-01`);
export const shortMonthYear = (month: string) => format({ month: 'short', year: '2-digit' })(`${month}-01`);
export const period = (c: Contract) => `${numericDate(c.startDate)} ${t('→')} ${numericDate(c.endDate)}`;

/** Aujourd'hui selon le serveur. L'appareil ne sert qu'avant la première réponse. */
export const today = () => serverDay ?? new Intl.DateTimeFormat('en-CA').format(new Date());
export const daysUntil = (day: string) => Math.round((at(day).getTime() - at(today()).getTime()) / 86_400_000);

/** Ajoute des mois ; le 31 devient le dernier jour d'un mois plus court. */
export function addMonths(day: string, by: number): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(year, month + by, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + by, Math.min(date, last))).toISOString().slice(0, 10);
}

/** Mois entiers, dernier jour compris : du 1er janvier au 30 juin comme au 1er juillet, 6 mois. */
export function monthsBetween(start: string, end: string): number {
  const after = new Date(at(end).getTime() + 86_400_000).toISOString().slice(0, 10);
  let months = 0;
  while (addMonths(start, months + 1) <= after) months += 1;
  return months;
}

/** « 6 mois », « 2 ans », avec les pluriels de chaque langue. */
const unit = (name: 'day' | 'month' | 'year') => {
  const f = new Intl.NumberFormat(locale, { style: 'unit', unit: name, unitDisplay: 'long' });
  return (n: number) => f.format(n);
};
export const days = unit('day');
const monthsLabel = unit('month');
const yearsLabel = unit('year');
export const duration = (months: number) => (months === 0 ? '—' : months % 12 === 0 ? yearsLabel(months / 12) : monthsLabel(months));

export type Status = 'expired' | 'soon' | 'active' | 'vacant';
export function statusOf(c: Contract, leadMonths: number): Status {
  if (c.archived) return 'vacant';
  if (c.endDate <= today()) return 'expired';
  return addMonths(c.endDate, -leadMonths) <= today() ? 'soon' : 'active';
}
export const statuses: Record<Status, string> = {
  expired: t('Expiré'), soon: t('Expire bientôt'), active: t('Actif'), vacant: t('En attente'),
};

export const sameUnit = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Recherche sans tenir compte des accents ni des majuscules. */
export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
