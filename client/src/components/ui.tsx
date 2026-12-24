import { useEffect, useRef, type ReactNode } from 'react';
import { statuses, type Status } from '../format';
import Icon from './Icon';
import { t } from '../i18n';

const tones = {
  good: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
  warn: 'bg-amber-500/20 text-amber-900 dark:text-amber-200',
  bad: 'bg-red-500/15 text-red-800 dark:text-red-200',
  info: 'bg-sky-500/15 text-sky-800 dark:text-sky-200',
  neutral: 'bg-soft text-muted',
};
export type Tone = keyof typeof tones;

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

export function PageTitle({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-muted first-letter:uppercase">{subtitle}</p>}
      </div>
      {children && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: {
  value: T; onChange: (value: T) => void; options: [T, ReactNode][];
}) {
  // Sur téléphone, l'onglet choisi peut se trouver hors de la partie visible.
  const active = useRef<HTMLButtonElement>(null);
  const shown = useRef(value);
  useEffect(() => {
    // Pas à l'ouverture : la page descendrait jusqu'aux onglets.
    if (shown.current !== value) active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    shown.current = value;
  }, [value]);
  return (
    <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-soft p-1" role="group">
      {options.map(([key, label]) => (
        <button key={key} ref={key === value ? active : undefined} type="button" aria-pressed={key === value} onClick={() => onChange(key)}
          className={`min-h-9 cursor-pointer rounded-xl px-3.5 text-sm font-bold whitespace-nowrap transition ${key === value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Alert({ children, tone = 'bad' }: { children: ReactNode; tone?: 'bad' | 'good' }) {
  if (!children) return null;
  return <p role="alert" className={`rounded-2xl px-4 py-3 text-sm font-semibold ${tones[tone]}`}>{children}</p>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-3xl border border-dashed border-line px-6 py-10 text-center text-muted">{children}</p>;
}

/** Chargement ou erreur d'une requête ; affiche `children` une fois les données là. */
export function Loaded<T>({ query, children }: {
  query: { data: T | undefined; error: Error | null }; children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) return <Alert>{query.error.message}</Alert>;
  return <div className="h-40 animate-pulse rounded-3xl bg-soft" aria-label={t('Chargement')} />;
}

/** Fenêtre modale native : feuille en bas sur téléphone, centrée sur ordinateur. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}
      className="rise m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-surface p-5 text-ink backdrop:bg-black/50 sm:m-auto sm:max-w-xl sm:rounded-3xl sm:p-7">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold">{title}</h2>
        <button type="button" onClick={onClose} className="btn-ghost !min-h-10 !px-2.5" aria-label={t('Fermer')}><Icon name="close" /></button>
      </div>
      {children}
    </dialog>
  );
}

/** Demande confirmation avant une action importante. */
export function Confirm({ title, action, danger = false, pending, onConfirm, onClose, children }: {
  title: string; action: string; danger?: boolean; pending: boolean; onConfirm: () => void; onClose: () => void; children: ReactNode;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-muted">{children}</p>
      <div className="mt-6 flex gap-2">
        <button type="button" className="btn-ghost flex-1" onClick={onClose}>{t('Annuler')}</button>
        <button type="button" className={`${danger ? 'btn-danger' : 'btn-primary'} flex-1`} disabled={pending} onClick={onConfirm}>{action}</button>
      </div>
    </Modal>
  );
}

const statusTones: Record<Status, Tone> = { expired: 'bad', soon: 'warn', active: 'good', vacant: 'neutral' };
export const StatusBadge = ({ status }: { status: Status }) => <Badge tone={statusTones[status]}>{statuses[status]}</Badge>;

/** Numéro de local dans une pastille. */
export function Unit({ children, light = false }: { children: string; light?: boolean }) {
  return (
    <span dir="auto" className={`grid h-12 min-w-12 max-w-24 shrink-0 place-items-center rounded-2xl px-2 text-center text-xs leading-tight font-extrabold break-words ${light ? 'bg-white/15 text-white' : 'bg-brand/12 text-brand-strong'}`}>{children}</span>
  );
}

export function Progress({ value, light = false }: { value: number; light?: boolean }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full ${light ? 'bg-white/20' : 'bg-soft'}`}>
      <div className={`h-full rounded-full ${light ? 'bg-gold' : 'bg-brand'}`} style={{ width: `${Math.min(1, Math.max(0, value)) * 100}%` }} />
    </div>
  );
}
