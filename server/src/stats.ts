/** Dates en AAAA-MM-JJ, mois en AAAA-MM : l'ordre alphabétique est l'ordre du temps. */
export interface StatContract {
  id: string; unitNumber: string; startDate: string; endDate: string; monthlyAmount: number;
  archived: boolean; vacatedOn: string | null;
}
export interface StatPayment { contractId: string; month: string; amount: number }

export function shiftMonth(month: string, by: number): string {
  const [year, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** Dernier mois suivi : le mois en cours, ou celui de la sortie du locataire (à défaut, la fin du contrat passée). */
export function lastMonth(c: Pick<StatContract, 'archived' | 'vacatedOn' | 'endDate'>, today: string): string {
  const end = c.archived ? c.vacatedOn ?? c.endDate : today;
  return (end < today ? end : today).slice(0, 7);
}

/** Mois suivis d'un contrat, du plus récent au plus ancien. */
export function trackedMonths(c: StatContract, today: string): string[] {
  const months: string[] = [];
  const first = c.startDate.slice(0, 7);
  for (let m = lastMonth(c, today); m >= first; m = shiftMonth(m, -1)) months.push(m);
  return months;
}

const unit = (c: StatContract) => c.unitNumber.trim().toLowerCase();
const round = (n: number) => Math.round(n * 1000) / 1000;

export function computeStats(contracts: StatContract[], payments: StatPayment[], today: string) {
  const current = today.slice(0, 7);
  const collected = new Map<string, number>();
  for (const p of payments) collected.set(p.month, (collected.get(p.month) ?? 0) + p.amount);

  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(current, i - 11)).map((month) => ({
    month,
    expected: round(contracts
      .filter((c) => c.startDate.slice(0, 7) <= month && month <= lastMonth(c, today))
      .reduce((sum, c) => sum + c.monthlyAmount, 0)),
    collected: round(collected.get(month) ?? 0),
  }));

  const active = contracts.filter((c) => !c.archived);
  const paid = new Set(payments.filter((p) => p.month === current).map((p) => p.contractId));
  const occupied = new Set(active.map(unit));
  const vacant = new Set(contracts.filter((c) => c.archived).map(unit).filter((u) => !occupied.has(u)));
  return {
    months,
    activeCount: active.length,
    monthlyTotal: round(active.reduce((sum, c) => sum + c.monthlyAmount, 0)),
    // Un contrat qui commence plus tard n'a encore rien à payer.
    unpaidIds: active.filter((c) => !paid.has(c.id) && c.startDate.slice(0, 7) <= current)
      .sort((a, b) => b.monthlyAmount - a.monthlyAmount).map((c) => c.id),
    occupiedUnits: occupied.size,
    totalUnits: occupied.size + vacant.size,
    yearCollected: round([...collected].filter(([m]) => m.startsWith(today.slice(0, 4))).reduce((s, [, n]) => s + n, 0)),
  };
}
