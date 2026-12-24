import { describe, expect, it } from 'vitest';
import { computeStats, shiftMonth, trackedMonths, type StatContract } from '../src/stats.js';

const contract = (id: string, unitNumber: string, startDate: string, endDate: string, extra: Partial<StatContract> = {}): StatContract =>
  ({ id, unitNumber, startDate, endDate, monthlyAmount: 400, archived: false, vacatedOn: null, ...extra });
const today = '2026-10-13';

describe('statistiques', () => {
  // Mêmes données et mêmes résultats que le test de l'ancienne application.
  it('encaissé, impayés, occupation', () => {
    const stats = computeStats([
      contract('a', 'A1', '2026-01-01', '2027-01-01'),
      contract('b', 'A2', '2026-06-01', '2027-06-01', { monthlyAmount: 300 }),
      contract('o', 'A3', '2025-01-01', '2025-12-01', { archived: true }),
    ], [
      { contractId: 'a', month: '2026-10', amount: 400 }, { contractId: 'a', month: '2026-09', amount: 400 },
    ], today);
    expect(stats.months).toHaveLength(12);
    expect(stats.months.at(-1)).toEqual({ month: '2026-10', expected: 700, collected: 400 });
    expect(stats.months[0]!.month).toBe('2025-11');
    expect(stats).toMatchObject({ unpaidIds: ['b'], occupiedUnits: 2, totalUnits: 3, yearCollected: 800, monthlyTotal: 700 });
  });

  it('un local reloué ne compte pas comme vacant', () => {
    const stats = computeStats([
      contract('old', 'A1', '2025-01-01', '2026-01-01', { archived: true }), contract('new', ' a1', '2026-02-01', '2027-02-01'),
    ], [], today);
    expect(stats).toMatchObject({ occupiedUnits: 1, totalUnits: 1 });
  });

  it('un contrat futur ne doit rien ce mois-ci', () => {
    expect(computeStats([contract('f', 'A1', '2026-12-01', '2027-12-01')], [], today).unpaidIds).toEqual([]);
  });

  it('suit les mois jusqu’à la sortie du locataire', () => {
    const c = contract('a', 'A1', '2025-11-20', '2027-01-01');
    expect(trackedMonths({ ...c, archived: true, vacatedOn: '2026-01-05' }, today)).toEqual(['2026-01', '2025-12', '2025-11']);
    expect(trackedMonths(c, today)[0]).toBe('2026-10');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});
