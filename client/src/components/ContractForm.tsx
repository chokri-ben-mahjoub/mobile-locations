import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api, type Contract } from '../api';
import { addMonths, duration, monthsBetween, sameUnit, today } from '../format';
import { t } from '../i18n';
import { useContracts, useSettings } from '../queries';
import { Alert, Modal } from './ui';

const LENGTHS = [6, 12, 24, 36];

/** Nouveau contrat, modification (`contract`) ou nouveau locataire d'un local (`unit`). */
export default function ContractForm({ contract, unit = '', onClose }: { contract?: Contract; unit?: string; onClose: () => void }) {
  const { currency } = useSettings();
  const { data: contracts = [] } = useContracts();
  const navigate = useNavigate();
  /** Les compteurs appartiennent au local : ceux de son dernier contrat sont repris. */
  const metersOf = (name: string) => {
    const last = contracts.filter((c) => name.trim() && sameUnit(c.unitNumber, name)).sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
    return { steg: last?.stegMeter ?? '', sonede: last?.sonedeMeter ?? '' };
  };
  const [start, setStart] = useState(contract?.startDate ?? today());
  const [end, setEnd] = useState(contract?.endDate ?? addMonths(today(), 12));
  const [meters, setMeters] = useState(() => (contract ? { steg: contract.stegMeter ?? '', sonede: contract.sonedeMeter ?? '' } : metersOf(unit)));
  const [typed, setTyped] = useState(Boolean(contract));
  const setMeter = (value: Partial<typeof meters>) => { setTyped(true); setMeters({ ...meters, ...value }); };

  const save = useMutation({
    meta: { inline: true },
    mutationFn: (body: object) => (contract
      ? api<undefined>(`/contracts/${contract.id}`, body, 'PUT') : api<{ id: string }>('/contracts', body)),
    onSuccess: (created) => { onClose(); if (created) void navigate(`/contrats/${created.id}`); },
  });

  return (
    <Modal title={contract ? t('Modifier le contrat') : unit ? t('Nouveau locataire — {unit}', { unit }) : t('Nouveau contrat')} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        save.mutate({
          tenantName: data.get('tenantName'), unitNumber: data.get('unitNumber'), notes: data.get('notes'), phone: data.get('phone'),
          startDate: start, endDate: end, monthlyAmount: Number(data.get('monthlyAmount')),
          stegMeter: meters.steg, sonedeMeter: meters.sonede,
        });
      }}>
        <Alert>{save.error?.message}</Alert>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="label">{t('Nom du locataire')}</span>
            <input className="input" name="tenantName" dir="auto" maxLength={150} defaultValue={contract?.tenantName} required />
          </label>
          <label className="block"><span className="label">{t('Numéro de local (ex : A1-1)')}</span>
            <input className="input" name="unitNumber" dir="auto" maxLength={60} defaultValue={contract?.unitNumber ?? unit} required
              onChange={(e) => { if (!typed) setMeters(metersOf(e.target.value)); }} />
          </label>
          <label className="block sm:col-span-2"><span className="label">{t('Téléphone (WhatsApp)')}</span>
            <input className="input" name="phone" type="tel" dir="ltr" autoComplete="off" maxLength={30} placeholder="98 123 456" defaultValue={contract?.phone} />
          </label>
          <label className="block"><span className="label">{t('Date de début')}</span>
            <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
          </label>
          <label className="block"><span className="label">{t('Date de fin')}</span>
            <input className="input" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} required />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Durée rapide')}>
          {LENGTHS.map((n) => {
            const chosen = Boolean(start && end) && monthsBetween(start, end) === n;
            return (
              <button key={n} type="button" aria-pressed={chosen} disabled={!start} onClick={() => setEnd(addMonths(start, n))}
                className={`btn !min-h-9 !rounded-full ${chosen ? 'bg-brand text-white' : 'bg-soft'}`}>{duration(n)}</button>
            );
          })}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block"><span className="label">{t('Loyer mensuel ({currency})', { currency })}</span>
            <input className="input" name="monthlyAmount" type="number" min="0" step="0.001" inputMode="decimal" defaultValue={contract?.monthlyAmount} required />
          </label>
          <label className="block"><span className="label">{t('Compteur STEG')}</span>
            <input className="input" maxLength={60} value={meters.steg} onChange={(e) => setMeter({ steg: e.target.value })} />
          </label>
          <label className="block"><span className="label">{t('Compteur SONEDE')}</span>
            <input className="input" maxLength={60} value={meters.sonede} onChange={(e) => setMeter({ sonede: e.target.value })} />
          </label>
        </div>
        <p className="text-sm text-muted">{t('Le compteur reste le même pour ce local, même en cas de changement de locataire.')}</p>
        <label className="block"><span className="label">{t('Notes')}</span>
          <textarea className="input py-2.5" name="notes" dir="auto" rows={3} maxLength={5000} defaultValue={contract?.notes} />
        </label>
        <button className="btn-primary w-full" disabled={save.isPending}>{contract ? t('Enregistrer') : t('Ajouter le contrat')}</button>
      </form>
    </Modal>
  );
}
