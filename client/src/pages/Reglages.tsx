import { useMutation } from '@tanstack/react-query';
import { api, type Settings } from '../api';
import { useAuth } from '../auth';
import ExportButton from '../components/ExportButton';
import PasswordForm from '../components/PasswordForm';
import { toast } from '../components/Toast';
import { PageTitle } from '../components/ui';
import { roles } from '../format';
import { t } from '../i18n';
import { useSettings } from '../queries';

export default function Reglages() {
  const { user, signOut } = useAuth();
  const { reminderLeadMonths, ownerName } = useSettings();
  const save = useMutation({
    mutationFn: (changes: Partial<Settings>) => api('/settings', changes, 'PUT'),
    onSuccess: () => toast(t('Réglages enregistrés.')),
  });
  return (
    <>
      <PageTitle title={t('Réglages')} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <section className="card">
            <h2 className="text-lg font-extrabold">{t('Rappels d’expiration')}</h2>
            <p className="mt-1 mb-4 text-sm text-muted">{t('Nombre de mois avant la fin d’un contrat à partir duquel il est signalé « Expire bientôt ».')}</p>
            <form key={reminderLeadMonths} className="flex items-end gap-2" onSubmit={(e) => {
              e.preventDefault();
              save.mutate({ reminderLeadMonths: Number(new FormData(e.currentTarget).get('months')) });
            }}>
              <label className="block flex-1"><span className="label">{t('Délai (en mois)')}</span>
                <input className="input" name="months" type="number" min={1} max={24} defaultValue={reminderLeadMonths} required />
              </label>
              <button className="btn-primary" disabled={save.isPending}>{t('Enregistrer')}</button>
            </form>
          </section>
          <section className="card">
            <h2 className="text-lg font-extrabold">{t('Nom du propriétaire')}</h2>
            <p className="mt-1 mb-4 text-sm text-muted">{t('Imprimé sur les quittances et ajouté à la fin des rappels WhatsApp.')}</p>
            <form key={ownerName} className="flex items-end gap-2" onSubmit={(e) => {
              e.preventDefault();
              save.mutate({ ownerName: String(new FormData(e.currentTarget).get('ownerName')) });
            }}>
              <input className="input flex-1" name="ownerName" dir="auto" maxLength={100} aria-label={t('Nom du propriétaire')} defaultValue={ownerName} />
              <button className="btn-primary" disabled={save.isPending}>{t('Enregistrer')}</button>
            </form>
          </section>
          <section className="card">
            <h2 className="text-lg font-extrabold">{t('Export')}</h2>
            <p className="mt-1 mb-4 text-sm text-muted">{t('Tous les contrats, actifs et en attente, en Excel, CSV ou image.')}</p>
            <ExportButton />
          </section>
          <section className="card">
            <h2 className="text-lg font-extrabold">{t('Compte')}</h2>
            <p className="mt-2 font-bold">{user!.firstName} {user!.lastName}</p>
            <p className="mb-4 text-sm text-muted">{user!.email} · {roles[user!.role]}</p>
            <button type="button" onClick={signOut} className="btn-danger w-full">{t('Se déconnecter')}</button>
          </section>
        </div>
        <section className="card"><h2 className="mb-4 text-lg font-extrabold">{t('Changer le mot de passe')}</h2><PasswordForm /></section>
      </div>
    </>
  );
}
