import { useMutation, useQuery } from '@tanstack/react-query';
import { api, type BillType, type ContractDetail, type ContractRow, type Dashboard, type Settings } from './api';
import { money, sameUnit, today } from './format';

export const useContracts = () => useQuery({ queryKey: ['contracts'], queryFn: () => api<ContractRow[]>('/contracts') });
export const useContract = (id: string) => useQuery({ queryKey: ['contract', id], queryFn: () => api<ContractDetail>(`/contracts/${id}`) });
export const useDashboard = () => useQuery({ queryKey: ['dashboard'], queryFn: () => api<Dashboard>('/dashboard') });

export function useSettings(): Settings {
  const { data } = useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') });
  return data ?? { reminderLeadMonths: 1, currency: 'TND', ownerName: '' };
}
export function useMoney(): (value: number) => string {
  const { currency } = useSettings();
  return (value) => money(value, currency);
}

/** Dernier contrat de chaque local sans locataire. */
export function vacantUnits(contracts: ContractRow[]): ContractRow[] {
  const latest: ContractRow[] = [];
  for (const c of contracts) {
    if (!c.archived || contracts.some((o) => !o.archived && sameUnit(o.unitNumber, c.unitNumber))) continue;
    const i = latest.findIndex((o) => sameUnit(o.unitNumber, c.unitNumber));
    if (i < 0) latest.push(c);
    else if (c.startDate > latest[i]!.startDate) latest[i] = c;
  }
  return latest.sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, undefined, { numeric: true }));
}

/** Poste payé chaque mois : le loyer ou une facture de compteur. */
export type Item = 'rent' | BillType;
const itemPath = (id: string, item: Item, month: string) =>
  `/contracts/${id}/${item === 'rent' ? 'payments' : `bills/${item}`}/${month}`;

export interface PayArgs { id: string; item: Item; month: string; amount: number | null; paidOn?: string }
// Toute modification rafraîchit l'ensemble des données (voir main.tsx).
export const usePay = () => useMutation({
  mutationFn: ({ id, item, month, amount, paidOn = today() }: PayArgs) => api(itemPath(id, item, month), { amount, paidOn }, 'PUT'),
});
export const useUnpay = () => useMutation({
  mutationFn: ({ id, item, month }: Pick<PayArgs, 'id' | 'item' | 'month'>) => api(itemPath(id, item, month), undefined, 'DELETE'),
});
export const useVacant = () => useMutation({
  mutationFn: ({ id, vacant }: { id: string; vacant: boolean }) => api(`/contracts/${id}/vacant`, { vacant }, 'PUT'),
});
