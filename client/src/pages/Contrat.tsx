import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, type BillType, type ContractDetail } from '../api';
import Attachments from '../components/Attachments';
import ContractForm from '../components/ContractForm';
import Icon, { type IconName } from '../components/Icon';
import MonthsPanel from '../components/MonthsPanel';
import Reminder from '../components/Reminder';
import { Confirm, Loaded, Progress, Segmented, StatusBadge, Unit } from '../components/ui';
import { days, daysUntil, duration, fullDate, monthsBetween, period, statusOf } from '../format';
import { t } from '../i18n';
import { useContract, useMoney, useSettings, useVacant } from '../queries';
import { unpaidMonths } from '../share';

function Detail({ contract: c }: { contract: ContractDetail }) {
  const navigate = useNavigate();
  const money = useMoney();
  const { reminderLeadMonths } = useSettings();
  const [bill, setBill] = useState<BillType>('steg');
  const [open, setOpen] = useState<'edit' | 'tenant' | 'vacate' | 'reactivate' | 'delete' | 'remind' | null>(null);
  const close = () => setOpen(null);
  const vacate = useVacant();
  const remove = useMutation({ mutationFn: () => api(`/contracts/${c.id}`, undefined, 'DELETE'), onSuccess: () => navigate('/', { replace: true }) });

  const left = daysUntil(c.endDate);
  const total = left - daysUntil(c.startDate);
  const elapsed = total > 0 ? 1 - left / total : 1;
  const occupied = c.unitHistory.some((o) => !o.archived);
  const facts: [IconName, string, ReactNode][] = [
    ['money', t('Loyer mensuel'), money(c.monthlyAmount)], ['clock', t('Durée'), duration(monthsBetween(c.startDate, c.endDate))],
    ['bolt', t('Compteur STEG'), c.stegMeter], ['drop', t('Compteur SONEDE'), c.sonedeMeter],
    ['phone', t('Téléphone'), c.phone && <a className="hover:underline" dir="ltr" href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>{c.phone}</a>],
  ];
  return (
    <div className="rise">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/" className="btn-ghost"><Icon name="left" className="size-4 rtl:rotate-180" />{t('Contrats')}</Link>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost" onClick={() => setOpen('edit')}><Icon name="edit" className="size-4" />{t('Modifier')}</button>
          <button type="button" className="btn-danger" aria-label={t('Supprimer')} onClick={() => setOpen('delete')}><Icon name="trash" className="size-4" /></button>
        </div>
      </div>
      <section className="mb-4 rounded-[2rem] bg-deep p-6 text-white sm:p-8">
        <div className="flex items-center gap-4">
          <Unit light>{c.unitNumber}</Unit>
          <h1 dir="auto" className="min-w-0 flex-1 text-2xl font-extrabold break-words sm:text-3xl">{c.tenantName}</h1>
          <span className="rounded-full bg-white"><StatusBadge status={statusOf(c, reminderLeadMonths)} /></span>
        </div>
        <div className="mt-6"><Progress light value={elapsed} /></div>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm text-white/80">
          <span>{period(c)}</span>
          <span className="font-bold">{c.archived ? c.vacatedOn && t('Sorti le {date}', { date: fullDate(c.vacatedOn) }) : left <= 0 ? t('Contrat arrivé à échéance') : t('Encore {time}', { time: days(left) })}</span>
        </div>
      </section>
      {c.archived && (
        <div className="card mb-4 flex flex-wrap items-center gap-3">
          <p className="min-w-60 flex-1 font-semibold">{occupied ? t('Ancien contrat : ce local a un nouveau locataire.') : t('Local en attente — ancien locataire sorti.')}</p>
          {!occupied && (
            <>
              <button type="button" className="btn-ghost" onClick={() => setOpen('reactivate')}>{t('Réactiver')}</button>
              <button type="button" className="btn-primary" onClick={() => setOpen('tenant')}>{t('Nouveau locataire')}</button>
            </>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <section className="card">
            <dl className="grid grid-cols-2 gap-4">
              {facts.map(([icon, label, value]) => (
                <div key={label}><dt className="flex items-center gap-1.5 text-sm text-muted"><Icon name={icon} className="size-4" />{label}</dt><dd className="mt-0.5 font-bold">{value || '—'}</dd></div>
              ))}
            </dl>
            {c.notes && <p dir="auto" className="mt-4 rounded-2xl bg-soft p-4 text-sm whitespace-pre-wrap">{c.notes}</p>}
            {!c.archived && <button type="button" className="btn-ghost mt-4 h-auto w-full py-2" onClick={() => setOpen('vacate')}>{t('Locataire sorti — mettre le local en attente')}</button>}
          </section>
          <section className="card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold">{t('Loyers')}</h2>
              {unpaidMonths(c).length > 0 && <button type="button" className="btn-ghost" onClick={() => setOpen('remind')}><Icon name="chat" className="size-4" />{t('Rappel WhatsApp')}</button>}
            </div>
            <MonthsPanel contract={c} item="rent" />
          </section>
        </div>
        <div className="space-y-4">
          <section className="card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold">{t('Factures')}</h2>
              <Segmented value={bill} onChange={setBill} options={[['steg', 'STEG'], ['sonede', 'SONEDE']]} />
            </div>
            <MonthsPanel key={bill} contract={c} item={bill} />
          </section>
          <section className="card"><h2 className="mb-3 text-lg font-extrabold">{t('Pièces jointes')}</h2><Attachments contract={c} /></section>
          {c.unitHistory.length > 1 && (
            <section className="card">
              <h2 className="mb-3 text-lg font-extrabold">{t('Historique de ce local')}</h2>
              <ul className="space-y-2">
                {c.unitHistory.map((o) => (
                  <li key={o.id}>
                    <Link to={`/contrats/${o.id}`} aria-current={o.id === c.id ? 'page' : undefined}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-soft p-3 text-sm aria-[current]:ring-2 aria-[current]:ring-brand">
                      <span className="min-w-0"><span dir="auto" className="block truncate font-bold">{o.tenantName}</span><span className="text-muted">{period(o)}</span></span>
                      <span className="shrink-0 font-bold text-muted">{o.archived ? t('Ancien') : t('Actuel')}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
      {open === 'edit' && <ContractForm contract={c} onClose={close} />}
      {open === 'remind' && <Reminder id={c.id} onClose={close} />}
      {open === 'tenant' && <ContractForm unit={c.unitNumber} onClose={close} />}
      {open === 'vacate' && (
        <Confirm title={t('Mettre ce local en attente ?')} action={t('Confirmer')} pending={vacate.isPending} onClose={close}
          onConfirm={() => vacate.mutate({ id: c.id, vacant: true }, { onSettled: close })}>
          {t('Le contrat sera clôturé aujourd’hui. Ses paiements restent dans l’historique du local.')}
        </Confirm>
      )}
      {open === 'reactivate' && (
        <Confirm title={t('Réactiver ce contrat ?')} action={t('Réactiver')} pending={vacate.isPending} onClose={close}
          onConfirm={() => vacate.mutate({ id: c.id, vacant: false }, { onSettled: close })}>
          {t('Le local {unit} redeviendra actif avec {name} comme locataire.', { unit: c.unitNumber, name: c.tenantName })}
        </Confirm>
      )}
      {open === 'delete' && (
        <Confirm danger title={t('Supprimer ce contrat ?')} action={t('Supprimer')} pending={remove.isPending || remove.isSuccess} onClose={close} onConfirm={() => remove.mutate()}>
          {t('Ses paiements, factures et pièces jointes seront aussi supprimés. Cette action est irréversible.')}
        </Confirm>
      )}
    </div>
  );
}

export default function Contrat() {
  const { id = '' } = useParams();
  const query = useContract(id);
  return <Loaded query={query}>{(contract) => <Detail key={contract.id} contract={contract} />}</Loaded>;
}
