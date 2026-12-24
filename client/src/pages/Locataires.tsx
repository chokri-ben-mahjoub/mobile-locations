import { Link } from 'react-router';
import type { ContractRow } from '../api';
import ExportButton from '../components/ExportButton';
import Icon, { type IconName } from '../components/Icon';
import { Empty, Loaded, PageTitle, StatusBadge, Unit } from '../components/ui';
import { numericDate, period, statusOf } from '../format';
import { t } from '../i18n';
import { useContracts, useMoney, useSettings, vacantUnits } from '../queries';

function Card({ c }: { c: ContractRow }) {
  const money = useMoney();
  const { reminderLeadMonths } = useSettings();
  const items: [IconName, string, string | null][] = [
    ['money', `${t('Loyer')} · ${money(c.monthlyAmount)}`, c.lastRent],
    ['bolt', c.stegMeter ? `STEG · ${c.stegMeter}` : 'STEG', c.lastSteg],
    ['drop', c.sonedeMeter ? `SONEDE · ${c.sonedeMeter}` : 'SONEDE', c.lastSonede],
  ];
  return (
    <li className="card relative transition hover:border-brand">
      <div className="flex items-center gap-3 border-b border-line pb-4">
        <Unit>{c.unitNumber}</Unit>
        <div className="min-w-0 flex-1">
          <Link to={`/contrats/${c.id}`} dir="auto" className="line-clamp-2 font-extrabold break-words after:absolute after:inset-0 after:rounded-3xl">{c.tenantName}</Link>
          <p className="text-sm text-muted">{period(c)}</p>
        </div>
        <StatusBadge status={statusOf(c, reminderLeadMonths)} />
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        {items.map(([icon, label, day]) => (
          <div key={icon} className="flex justify-between gap-2 text-sm sm:block">
            <dt className="flex min-w-0 items-center gap-1.5 text-muted"><Icon name={icon} className="size-4" /><span className="truncate">{label}</span></dt>
            <dd className={`font-bold ${day ? 'text-emerald-700 dark:text-emerald-300' : icon === 'money' && !c.archived ? 'text-red-700 dark:text-red-300' : 'text-muted'}`}>
              {day ? t('Payé le {date}', { date: numericDate(day) }) : t('Non payé')}
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

export default function Locataires() {
  const query = useContracts();
  return (
    <>
      <PageTitle title={t('Locataires')} subtitle={t('Dernier règlement de chaque locataire')}><ExportButton /></PageTitle>
      <Loaded query={query}>{(all) => {
        const active = all.filter((c) => !c.archived);
        const vacant = vacantUnits(all);
        if (all.length === 0) return <Empty>{t('Les contrats que vous créez apparaîtront ici.')}</Empty>;
        return (
          <>
            <h2 className="mb-3 text-lg font-extrabold">{t('Contrats actifs')} ({active.length})</h2>
            <ul className="grid gap-3 xl:grid-cols-2">{active.map((c) => <Card key={c.id} c={c} />)}</ul>
            {vacant.length > 0 && (
              <>
                <h2 className="mt-8 mb-3 text-lg font-extrabold">{t('Locaux en attente')} ({vacant.length})</h2>
                <ul className="grid gap-3 xl:grid-cols-2">{vacant.map((c) => <Card key={c.id} c={c} />)}</ul>
              </>
            )}
          </>
        );
      }}</Loaded>
    </>
  );
}
