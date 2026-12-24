import { useState } from 'react';
import { Link } from 'react-router';
import type { ContractRow, Dashboard } from '../api';
import ContractForm from '../components/ContractForm';
import Icon from '../components/Icon';
import Reminder from '../components/Reminder';
import { toast } from '../components/Toast';
import { Confirm, Empty, Loaded, Modal, PageTitle, Progress, Segmented, StatusBadge, Unit } from '../components/ui';
import { days, daysUntil, fullDate, monthName, percent, period, plain, statuses, statusOf, today, type Status } from '../format';
import { t } from '../i18n';
import { useContracts, useDashboard, useMoney, usePay, useSettings, useUnpay, useVacant, vacantUnits } from '../queries';
import { monthReport, shareText } from '../share';

const sorts = {
  expiry: [t('Date d’expiration'), (a: ContractRow, b: ContractRow) => a.endDate.localeCompare(b.endDate)],
  rentDesc: [t('Loyer (décroissant)'), (a: ContractRow, b: ContractRow) => b.monthlyAmount - a.monthlyAmount],
  rentAsc: [t('Loyer (croissant)'), (a: ContractRow, b: ContractRow) => a.monthlyAmount - b.monthlyAmount],
  name: [t('Nom (A→Z)'), (a: ContractRow, b: ContractRow) => a.tenantName.localeCompare(b.tenantName)],
} as const;
type Sort = keyof typeof sorts;

/** Encaisse le loyer du mois en cours, avec annulation. */
function useCollect() {
  const pay = usePay();
  const unpay = useUnpay();
  const money = useMoney();
  return {
    pending: pay.isPending,
    collect: (c: ContractRow) => {
      const target = { id: c.id, item: 'rent' as const, month: today().slice(0, 7) };
      pay.mutate({ ...target, amount: c.monthlyAmount }, {
        onSuccess: () => toast(t('{label} encaissé', { label: `${c.unitNumber} · ${money(c.monthlyAmount)}` }), () => unpay.mutate(target)),
      });
    },
  };
}

function Hero({ stats, renew, onUnpaid }: { stats: Dashboard; renew: number; onUnpaid: () => void }) {
  const money = useMoney();
  const { month, expected, collected } = stats.months.at(-1)!;
  const tiles = [
    [t('Contrats actifs'), String(stats.activeCount)], [t('À renouveler'), String(renew)],
    [t('Occupation'), percent(stats.totalUnits ? stats.occupiedUnits / stats.totalUnits : 0)],
  ];
  return (
    <section className="relative mb-6 overflow-hidden rounded-[2rem] bg-deep p-6 text-white sm:p-8">
      <div className="absolute -top-20 -end-16 size-72 rounded-full bg-gold/15 blur-3xl" />
      <div className="relative grid gap-6 lg:grid-cols-2">
        <div>
          <p className="text-sm text-white/75 first-letter:uppercase">{monthName(month)} — {t('Encaissé ce mois')}</p>
          <p className="mt-1 mb-4 font-display text-4xl font-extrabold">{money(collected)}</p>
          <Progress light value={expected ? collected / expected : 0} />
          <p className="mt-2 text-sm text-white/75">{t('sur {amount} attendus', { amount: money(expected) })}</p>
          {stats.unpaidIds.length > 0
            ? <button type="button" onClick={onUnpaid} className="btn mt-4 bg-gold text-deep">{t('Loyers à encaisser')} ({stats.unpaidIds.length})</button>
            : stats.activeCount > 0 && <p className="mt-4 flex items-center gap-2 text-sm font-bold text-gold"><Icon name="check" />{t('Tous les loyers sont encaissés')}</p>}
        </div>
        <dl className="grid grid-cols-3 gap-2 self-end">
          {tiles.map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse justify-end rounded-2xl bg-white/8 p-3">
              <dt className="text-xs text-white/70">{label}</dt><dd className="font-display text-2xl font-extrabold">{value}</dd>
            </div>
          ))}
          <div className="col-span-3 flex items-center justify-between rounded-2xl bg-white/8 p-3">
            <dt className="text-sm text-white/70">{t('Loyer mensuel total')}</dt><dd className="font-extrabold">{money(stats.monthlyTotal)}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

function Card({ c, status, onCollect, busy }: { c: ContractRow; status: Status; onCollect: () => void; busy: boolean }) {
  const money = useMoney();
  const left = daysUntil(c.endDate);
  return (
    <li className="card relative flex flex-col gap-4 transition hover:border-brand">
      <div className="flex items-center gap-3">
        <Unit>{c.unitNumber}</Unit>
        <div className="min-w-0 flex-1">
          <Link to={`/contrats/${c.id}`} dir="auto" className="line-clamp-2 font-extrabold break-words after:absolute after:inset-0 after:rounded-3xl">{c.tenantName}</Link>
          <p className="text-sm text-muted">{money(c.monthlyAmount)}</p>
        </div>
        <StatusBadge status={status} />
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 text-sm">
        <span className="text-muted">{left > 0 && left <= 60 ? t('Encore {time}', { time: days(left) }) : t('Fin : {date}', { date: fullDate(c.endDate) })}</span>
        {c.paidThisMonth
          ? <span className="flex min-h-9 items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300"><Icon name="check" className="size-4" />{t('Payé')}</span>
          : c.startDate.slice(0, 7) <= today().slice(0, 7) && (
            <button type="button" disabled={busy} onClick={onCollect} className="btn-primary relative z-10 !min-h-9">{t('Encaisser')}</button>
          )}
      </div>
    </li>
  );
}

export default function Contrats() {
  const query = useContracts();
  const dashboard = useDashboard();
  const { reminderLeadMonths } = useSettings();
  const money = useMoney();
  const { collect, pending } = useCollect();
  const vacate = useVacant();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [sort, setSort] = useState<Sort>('expiry');
  const [adding, setAdding] = useState<string | null>(null);
  const [collecting, setCollecting] = useState(false);
  const [reminding, setReminding] = useState<string | null>(null);
  const [reactivating, setReactivating] = useState<ContractRow | null>(null);

  return (
    <>
      <PageTitle title={t('Contrats')}>
        <button type="button" className="btn-primary" onClick={() => setAdding('')}><Icon name="plus" />{t('Nouveau contrat')}</button>
      </PageTitle>
      <Loaded query={query}>{(all) => {
        const matches = (c: ContractRow) => plain(`${c.tenantName} ${c.unitNumber}`).includes(plain(search.trim()));
        const active = all.filter((c) => !c.archived);
        const renew = active.filter((c) => statusOf(c, reminderLeadMonths) !== 'active').length;
        const shown = active.filter((c) => matches(c) && (filter === 'all' || statusOf(c, reminderLeadMonths) === filter)).sort(sorts[sort][1]);
        const vacant = vacantUnits(all).filter(matches);
        if (all.length === 0) return <Empty>{t('Aucun contrat. Ajoutez le premier avec le bouton « Nouveau contrat ».')}</Empty>;
        return (
          <>
            <Loaded query={dashboard}>{(stats) => <Hero stats={stats} renew={renew} onUnpaid={() => setCollecting(true)} />}</Loaded>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <label className="relative min-w-60 flex-1">
                <Icon name="search" className="absolute start-3.5 top-3 size-5 text-muted" />
                <input className="input !ps-11" type="search" dir="auto" aria-label={t('Rechercher un locataire ou un local…')}
                  placeholder={t('Rechercher un locataire ou un local…')} value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
              <Segmented value={filter} onChange={setFilter}
                options={[['all', t('Tous')], ['expired', statuses.expired], ['soon', statuses.soon], ['active', statuses.active]]} />
              <select className="input !w-auto" aria-label={t('Trier')} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {Object.entries(sorts).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
            {shown.length === 0 ? <Empty>{t('Aucun contrat ne correspond à ces critères.')}</Empty> : (
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {shown.map((c) => <Card key={c.id} c={c} status={statusOf(c, reminderLeadMonths)} busy={pending} onCollect={() => collect(c)} />)}
              </ul>
            )}
            {vacant.length > 0 && filter === 'all' && (
              <section className="mt-8">
                <h2 className="mb-3 text-lg font-extrabold">{t('Locaux en attente')} ({vacant.length})</h2>
                <ul className="space-y-2">
                  {vacant.map((c) => (
                    <li key={c.id} className="card flex flex-wrap items-center gap-3 !p-3">
                      <Unit>{c.unitNumber}</Unit>
                      <Link to={`/contrats/${c.id}`} className="min-w-40 flex-1 text-sm text-muted hover:underline">
                        {t('Dernier locataire')} : <bdi className="font-bold text-ink">{c.tenantName}</bdi>
                      </Link>
                      <button type="button" className="btn-ghost" onClick={() => setReactivating(c)}><Icon name="undo" className="size-4" />{t('Réactiver')}</button>
                      <button type="button" className="btn-primary" onClick={() => setAdding(c.unitNumber)}>{t('Nouveau locataire')}</button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {collecting && dashboard.data && (
              <Modal title={t('Loyers à encaisser')} onClose={() => setCollecting(false)}>
                {dashboard.data.unpaidIds.length === 0 ? <p className="font-bold">{t('Tous les loyers sont encaissés')}</p> : (
                  <ul className="divide-y divide-line">
                    {dashboard.data.unpaidIds.flatMap((id) => all.filter((c) => c.id === id)).map((c) => (
                      <li key={c.id} className="flex items-center gap-3 py-2.5">
                        <Unit>{c.unitNumber}</Unit>
                        <div className="min-w-0 flex-1"><p dir="auto" className="truncate font-bold">{c.tenantName}</p><p className="text-sm text-muted">{money(c.monthlyAmount)}</p></div>
                        <button type="button" className="btn-ghost" aria-label={t('Rappel WhatsApp')} title={t('Rappel WhatsApp')} onClick={() => setReminding(c.id)}><Icon name="chat" className="size-4" /></button>
                        <button type="button" disabled={pending} className="btn-primary" onClick={() => collect(c)}>{t('Encaisser')}</button>
                      </li>
                    ))}
                  </ul>
                )}
                <button type="button" className="btn-ghost mt-4 w-full" onClick={() => shareText(monthReport(dashboard.data!, all, money))}>
                  <Icon name="share" className="size-4" />{t('Partager le rapport du mois')}
                </button>
              </Modal>
            )}
            {reactivating && (
              <Confirm title={t('Réactiver ce contrat ?')} action={t('Réactiver')} pending={vacate.isPending} onClose={() => setReactivating(null)}
                onConfirm={() => vacate.mutate({ id: reactivating.id, vacant: false }, { onSettled: () => setReactivating(null) })}>
                {t('Le local {unit} redeviendra actif avec {name} comme locataire.', { unit: reactivating.unitNumber, name: reactivating.tenantName })}
                <br /><span className="text-sm">{period(reactivating)}</span>
              </Confirm>
            )}
          </>
        );
      }}</Loaded>
      {reminding && <Reminder id={reminding} onClose={() => setReminding(null)} />}
      {adding !== null && <ContractForm unit={adding} onClose={() => setAdding(null)} />}
    </>
  );
}
