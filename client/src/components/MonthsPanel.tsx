import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { saveFile, type ContractDetail, type Payment } from '../api';
import { fullDate, monthName, shortMonthYear, today } from '../format';
import { t } from '../i18n';
import { useMoney, usePay, useSettings, useUnpay, type Item } from '../queries';
import { receiptPdf } from '../pdf';
import { shareFile } from '../share';
import Icon from './Icon';
import { toast } from './Toast';
import { Alert, Modal } from './ui';

/** Montant et date d'un mois déjà payé ; quittance et annulation. */
function EditMonth({ contract, item, payment, onClose }: { contract: ContractDetail; item: Item; payment: Payment; onClose: () => void }) {
  const { currency, ownerName } = useSettings();
  const money = useMoney();
  const pay = usePay();
  const unpay = useUnpay();
  const target = { id: contract.id, item, month: payment.month };
  const pdf = useMutation({
    meta: { inline: true },
    mutationFn: async (deliver: (file: File) => unknown) => {
      await deliver(await receiptPdf({ contract, month: payment.month, amount: money(payment.amount ?? 0), paidOn: payment.paidOn, ownerName }));
    },
  });
  return (
    <Modal title={monthName(payment.month)} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const amount = String(data.get('amount'));
        pay.mutate({ ...target, amount: amount === '' ? null : Number(amount), paidOn: String(data.get('paidOn')) }, { onSuccess: onClose });
      }}>
        <Alert>{pay.error?.message ?? unpay.error?.message ?? pdf.error?.message}</Alert>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">{t('Montant payé')} ({currency})</span>
            <input className="input" name="amount" type="number" min="0" step="0.001" inputMode="decimal" defaultValue={payment.amount ?? ''} required={item === 'rent'} />
          </label>
          <label className="block"><span className="label">{t('Date de paiement')}</span>
            <input className="input" name="paidOn" type="date" defaultValue={payment.paidOn} required />
          </label>
        </div>
        <button className="btn-primary w-full" disabled={pay.isPending}>{t('Enregistrer')}</button>
      </form>
      <div className="mt-3 grid gap-2">
        {item === 'rent' && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button type="button" className="btn-ghost" disabled={pdf.isPending} onClick={() => pdf.mutate((file) => saveFile(file, file.name))}>
              <Icon name="download" className="size-4" />{t('Quittance PDF')}
            </button>
            <button type="button" className="btn-ghost" disabled={pdf.isPending} onClick={() => pdf.mutate(shareFile)}>
              <Icon name="share" className="size-4" />{t('Partager la quittance')}
            </button>
          </div>
        )}
        <button type="button" className="btn-danger" disabled={unpay.isPending} onClick={() => unpay.mutate(target, { onSuccess: onClose })}>{t('Annuler ce paiement')}</button>
      </div>
    </Modal>
  );
}

/** Mois d'un poste : un clic encaisse un mois impayé, ou ouvre un mois payé. */
export default function MonthsPanel({ contract, item }: { contract: ContractDetail; item: Item }) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState<Payment | null>(null);
  const pay = usePay();
  const unpay = useUnpay();
  const payments: Payment[] = item === 'rent' ? contract.payments : contract.bills.filter((b) => b.type === item);
  const paid = new Map(payments.map((p) => [p.month, p]));
  // Un mois payé hors de la période suivie (dates modifiées ensuite) reste visible et corrigeable.
  const months = [...new Set([...contract.months, ...paid.keys()])].sort().reverse();
  const shown = expanded ? months : months.slice(0, 12);

  const collect = (month: string) => {
    const target = { id: contract.id, item, month };
    pay.mutate({ ...target, amount: item === 'rent' ? contract.monthlyAmount : null }, {
      onSuccess: () => toast(t('{label} encaissé', { label: monthName(month) }), () => unpay.mutate(target)),
    });
  };
  if (months.length === 0) return <p className="text-sm text-muted">{t('Le contrat n’a pas encore commencé.')}</p>;
  return (
    <>
      <p className="mb-3 text-sm text-muted">
        <span className="font-bold text-ink">{t('{paid} payés sur {total}', { paid: months.filter((m) => paid.has(m)).length, total: months.length })}</span>
        {' — '}{t('Touchez un mois pour l’encaisser, ou un mois payé pour le corriger.')}
      </p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {shown.map((month) => {
          const p = paid.get(month);
          return (
            <li key={month}>
              <button type="button" disabled={pay.isPending} onClick={() => (p ? setEditing(p) : collect(month))}
                title={p ? t('Payé le {date}', { date: fullDate(p.paidOn) }) : t('Non payé')}
                className={`flex min-h-11 w-full cursor-pointer items-center justify-center gap-1 rounded-xl border px-1 text-sm font-bold disabled:cursor-wait ${p
                  ? 'border-transparent bg-emerald-500/15 text-emerald-800 dark:text-emerald-200' : 'border-line text-muted hover:bg-soft'} ${month === today().slice(0, 7) ? '!border-brand' : ''}`}>
                {p && <Icon name="check" className="size-4" />}{shortMonthYear(month)}<span className="sr-only">{p ? t('Payé') : t('Non payé')}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {months.length > 12 && (
        <button type="button" className="btn-ghost mt-3 w-full" onClick={() => setExpanded(!expanded)}>
          {expanded ? t('Réduire') : t('Afficher tous les mois ({count})', { count: months.length })}
        </button>
      )}
      {editing && <EditMonth contract={contract} item={item} payment={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
