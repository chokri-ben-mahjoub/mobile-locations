import { useState } from 'react';
import { Link } from 'react-router';
import type { Dashboard } from '../api';
import ExportButton from '../components/ExportButton';
import Icon from '../components/Icon';
import { Badge, Empty, Loaded, PageTitle, Progress, Unit } from '../components/ui';
import { days, daysUntil, fullDate, monthName, percent, shortMonth, today } from '../format';
import { t } from '../i18n';
import { useContracts, useDashboard, useMoney } from '../queries';
import { monthReport, shareText } from '../share';

/** Encaissé (plein) devant attendu (clair), un mois par barre ; le mois choisi est détaillé dessous. */
function Chart({ months }: { months: Dashboard['months'] }) {
  const money = useMoney();
  const [selected, setSelected] = useState(months.length - 1);
  const top = Math.max(1, ...months.flatMap((m) => [m.expected, m.collected]));
  const m = months[selected]!;
  return (
    <section className="card">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">{t('12 derniers mois')}</h2>
        <p className="flex gap-4 text-sm text-muted">
          <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-brand" />{t('Encaissé')}</span>
          <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-brand/20" />{t('Attendu')}</span>
        </p>
      </div>
      <div className="flex gap-1 sm:gap-2">
        {months.map((x, i) => (
          <button key={x.month} type="button" aria-pressed={i === selected} onClick={() => setSelected(i)}
            aria-label={`${monthName(x.month)} : ${t('{collected} sur {expected}', { collected: money(x.collected), expected: money(x.expected) })}`}
            className="min-w-0 flex-1 cursor-pointer rounded-xl p-0.5 pb-1.5 hover:bg-soft aria-pressed:bg-soft">
            <span className="relative block h-40">
              <span className="absolute inset-x-[15%] bottom-0 rounded-t-md bg-brand/20" style={{ height: `${(x.expected / top) * 100}%` }} />
              <span className="absolute inset-x-[15%] bottom-0 rounded-t-md bg-brand" style={{ height: `${(x.collected / top) * 100}%` }} />
            </span>
            <span className={`mt-1.5 block truncate text-center text-[10px] sm:text-xs ${i === selected ? 'font-extrabold' : 'text-muted'}`}>{shortMonth(x.month)}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-brand/8 p-4">
        <div>
          <p className="font-extrabold first-letter:uppercase">{monthName(m.month)}</p>
          <p className="text-sm text-muted">{t('{collected} sur {expected}', { collected: money(m.collected), expected: money(m.expected) })}</p>
        </div>
        <p className="font-display text-2xl font-extrabold text-brand-strong">{m.expected ? percent(m.collected / m.expected) : '—'}</p>
      </div>
    </section>
  );
}

export default function Analyses() {
  const dashboard = useDashboard();
  const contracts = useContracts();
  const money = useMoney();
  return (
    <>
      <PageTitle title={t('Analyses')}>
        <ExportButton />
        <button type="button" className="btn-ghost" disabled={!dashboard.data || !contracts.data}
          onClick={() => shareText(monthReport(dashboard.data!, contracts.data!, money))}><Icon name="share" className="size-4" />{t('Partager le rapport du mois')}</button>
      </PageTitle>
      <Loaded query={dashboard}>{(stats) => {
        const sum = (key: 'expected' | 'collected') => stats.months.reduce((s, m) => s + m[key], 0);
        const rate = sum('expected') ? sum('collected') / sum('expected') : 0;
        return (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Chart months={stats.months} />
            <div className="space-y-4">
              <section className="rounded-3xl bg-deep p-5 text-white">
                <p className="text-sm text-white/75">{t('Encaissé en {year}', { year: today().slice(0, 4) })}</p>
                <p className="mt-1 mb-4 font-display text-3xl font-extrabold">{money(stats.yearCollected)}</p>
                <Progress light value={rate} />
                <p className="mt-2 text-sm text-white/75">{t('Taux d’encaissement sur 12 mois : {rate}', { rate: percent(rate) })}</p>
              </section>
              <section className="card">
                <div className="mb-3 flex items-baseline justify-between"><h2 className="font-extrabold">{t('Occupation')}</h2><span className="font-display text-2xl font-extrabold">{percent(stats.totalUnits ? stats.occupiedUnits / stats.totalUnits : 0)}</span></div>
                <Progress value={stats.totalUnits ? stats.occupiedUnits / stats.totalUnits : 0} />
                <p className="mt-2 text-sm text-muted">{t('Locaux occupés : {occupied} sur {total}', { occupied: stats.occupiedUnits, total: stats.totalUnits })}</p>
              </section>
              <section className="card">
                <h2 className="font-extrabold">{t('Ce mois-ci')}</h2>
                <p className="mt-1 text-sm text-muted">{stats.unpaidIds.length ? `${t('Impayés')} : ${stats.unpaidIds.length}` : t('Tous les loyers sont encaissés')}</p>
              </section>
            </div>
          </div>
        );
      }}</Loaded>
      <h2 className="mt-8 text-lg font-extrabold">{t('Échéances à venir')}</h2>
      <p className="mb-3 text-sm text-muted">{t('Contrats arrivant à terme dans les 6 prochains mois')}</p>
      <Loaded query={contracts}>{(all) => {
        const upcoming = all.filter((c) => !c.archived && daysUntil(c.endDate) < 180);
        return upcoming.length === 0 ? <Empty>{t('Aucune échéance dans les 6 prochains mois.')}</Empty> : (
          <ul className="space-y-2">
            {upcoming.map((c) => {
              const left = daysUntil(c.endDate);
              return (
                <li key={c.id}>
                  <Link to={`/contrats/${c.id}`} className="card flex items-center gap-3 !p-3 transition hover:border-brand">
                    <Unit>{c.unitNumber}</Unit>
                    <span className="min-w-0 flex-1"><span dir="auto" className="block truncate font-bold">{c.tenantName}</span><span className="text-sm text-muted">{fullDate(c.endDate)} · {money(c.monthlyAmount)}</span></span>
                    <Badge tone={left <= 0 ? 'bad' : left <= 30 ? 'warn' : 'info'}>{left <= 0 ? t('Expiré') : days(left)}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        );
      }}</Loaded>
    </>
  );
}
