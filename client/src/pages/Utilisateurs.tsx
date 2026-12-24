import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type Account } from '../api';
import { useAuth } from '../auth';
import Icon from '../components/Icon';
import { Alert, Badge, Loaded, Modal, PageTitle } from '../components/ui';
import { roles } from '../format';
import { t } from '../i18n';

interface Temporary { email: string; password: string }

function UserForm({ account, onClose, onPassword }: { account?: Account; onClose: () => void; onPassword: (temporary: Temporary) => void }) {
  const self = useAuth().user!.id === account?.id;
  const save = useMutation({
    meta: { inline: true },
    mutationFn: (body: Record<string, unknown>) => (account
      ? api<undefined>(`/users/${account.id}`, body, 'PUT') : api<{ temporaryPassword: string }>('/users', body)),
    onSuccess: (created, body) => { onClose(); if (created) onPassword({ email: String(body.email), password: created.temporaryPassword }); },
  });
  const reset = useMutation({
    meta: { inline: true },
    mutationFn: () => api<{ temporaryPassword: string }>(`/users/${account!.id}/password`, undefined, 'POST'),
    onSuccess: ({ temporaryPassword }) => { onClose(); onPassword({ email: account!.email, password: temporaryPassword }); },
  });
  return (
    <Modal title={account ? t('Modifier l’utilisateur') : t('Nouvel utilisateur')} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        save.mutate({
          firstName: data.get('firstName'), lastName: data.get('lastName'), email: data.get('email'),
          // Ses propres droits ne sont pas modifiables : ces champs sont alors désactivés.
          role: self ? account.role : data.get('role'), isActive: self || data.get('isActive') === 'on',
        });
      }}>
        <Alert>{save.error?.message ?? reset.error?.message}</Alert>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="label">{t('Prénom')}</span><input className="input" name="firstName" minLength={2} maxLength={60} defaultValue={account?.firstName} required /></label>
          <label className="block"><span className="label">{t('Nom')}</span><input className="input" name="lastName" minLength={2} maxLength={60} defaultValue={account?.lastName} required /></label>
          <label className="block"><span className="label">{t('Adresse e-mail')}</span><input className="input" name="email" type="email" maxLength={200} defaultValue={account?.email} required /></label>
          <label className="block"><span className="label">{t('Rôle')}</span>
            <select className="input" name="role" defaultValue={account?.role ?? 'gestionnaire'} disabled={self}>
              {Object.entries(roles).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
        </div>
        <p className="text-sm text-muted">{t('Le gestionnaire utilise toute l’application, sauf la gestion des utilisateurs.')}</p>
        {account && !self && (
          <label className="flex items-center gap-3 font-semibold"><input type="checkbox" name="isActive" className="size-5 accent-brand" defaultChecked={account.isActive} />{t('Compte actif')}</label>
        )}
        <button className="btn-primary w-full" disabled={save.isPending}>{account ? t('Enregistrer') : t('Créer le compte')}</button>
        {account && !self && <button type="button" className="btn-ghost w-full" disabled={reset.isPending} onClick={() => reset.mutate()}>{t('Remplacer le mot de passe')}</button>}
      </form>
    </Modal>
  );
}

export default function Utilisateurs() {
  const query = useQuery({ queryKey: ['users'], queryFn: () => api<Account[]>('/users') });
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [temporary, setTemporary] = useState<Temporary | null>(null);
  return (
    <>
      <PageTitle title={t('Utilisateurs')}><button type="button" className="btn-primary" onClick={() => setEditing('new')}><Icon name="plus" />{t('Nouvel utilisateur')}</button></PageTitle>
      <Loaded query={query}>{(users) => (
        <ul className="space-y-2">
          {users.map((u) => (
            <li key={u.id} className="card flex flex-wrap items-center gap-3 !p-4">
              <div className="min-w-0 flex-1"><p className="truncate font-bold">{u.firstName} {u.lastName}</p><p className="truncate text-sm text-muted">{u.email}</p></div>
              <Badge tone={u.role === 'administrateur' ? 'info' : 'neutral'}>{roles[u.role]}</Badge>
              {!u.isActive && <Badge tone="bad">{t('Désactivé')}</Badge>}
              <button type="button" className="btn-ghost" onClick={() => setEditing(u)}><Icon name="edit" className="size-4" />{t('Modifier')}</button>
            </li>
          ))}
        </ul>
      )}</Loaded>
      {editing && <UserForm account={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onPassword={setTemporary} />}
      {temporary && (
        <Modal title={t('Mot de passe provisoire')} onClose={() => setTemporary(null)}>
          <p className="text-muted">{t('Transmettez-le à {email}. Il ne sera plus affiché et devra être changé à la première connexion.', { email: temporary.email })}</p>
          <p dir="ltr" className="my-5 rounded-2xl bg-soft p-4 text-center font-mono text-xl font-bold select-all">{temporary.password}</p>
          <button type="button" className="btn-primary w-full" onClick={() => setTemporary(null)}>{t('Fermer')}</button>
        </Modal>
      )}
    </>
  );
}
