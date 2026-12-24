import { useState } from 'react';
import type { ContractDetail } from '../api';
import { shortMonthYear, today } from '../format';
import { t } from '../i18n';
import { useContract, useMoney, useSettings } from '../queries';
import { reminder, unpaidMonths, whatsappLink } from '../share';
import Icon from './Icon';
import { Alert, Loaded, Modal } from './ui';

function Compose({ contract, onClose }: { contract: ContractDetail; onClose: () => void }) {
  const money = useMoney();
  const { ownerName } = useSettings();
  const unpaid = unpaidMonths(contract);
  const current = today().slice(0, 7);
  // Un seul mois au départ : d'anciens mois peuvent avoir été réglés sans être notés.
  const [months, setMonths] = useState(() => (unpaid.includes(current) ? [current] : unpaid.slice(0, 1)));
  const [edited, setEdited] = useState<string | null>(null);
  const text = edited ?? reminder(contract, [...months].sort(), money, ownerName);
  if (unpaid.length === 0) return <p className="font-bold">{t('Tous les loyers sont encaissés')}</p>;
  return (
    <div className="space-y-4">
      {!contract.phone && <Alert tone="good">{t('Aucun numéro enregistré : WhatsApp vous laissera choisir le contact.')}</Alert>}
      <div>
        <p className="label">{t('Mois à réclamer')}</p>
        <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto">
          {unpaid.map((month) => {
            const chosen = months.includes(month);
            return (
              <button key={month} type="button" aria-pressed={chosen} className={`btn !min-h-9 !rounded-full ${chosen ? 'bg-brand text-white' : 'bg-soft'}`}
                onClick={() => { setEdited(null); setMonths(chosen ? months.filter((m) => m !== month) : [...months, month]); }}>{shortMonthYear(month)}</button>
            );
          })}
        </div>
      </div>
      <label className="block"><span className="label">{t('Message')}</span>
        <textarea className="input py-2.5" dir="auto" rows={10} value={text} onChange={(e) => setEdited(e.target.value)} />
      </label>
      {months.length > 0 && (
        <a className="btn-primary w-full" href={whatsappLink(contract.phone, text)} target="_blank" rel="noreferrer" onClick={onClose}>
          <Icon name="chat" className="size-4" />{t('Ouvrir WhatsApp')}
        </a>
      )}
    </div>
  );
}

/** Rappel de loyer : l'utilisateur relit le message, puis l'envoie lui-même dans WhatsApp. */
export default function Reminder({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useContract(id);
  return (
    <Modal title={t('Rappel de loyer')} onClose={onClose}>
      <Loaded query={query}>{(contract) => <Compose contract={contract} onClose={onClose} />}</Loaded>
    </Modal>
  );
}
