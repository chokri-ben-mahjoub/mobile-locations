import { useMutation } from '@tanstack/react-query';
import { useAuth } from '../auth';
import { t } from '../i18n';
import { Alert } from './ui';

export default function PasswordForm() {
  const { changePassword } = useAuth();
  const change = useMutation({ mutationFn: changePassword, meta: { inline: true } });
  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const data = new FormData(form);
      change.mutate(
        { currentPassword: String(data.get('current')), newPassword: String(data.get('next')) },
        { onSuccess: () => form.reset() },
      );
    }}>
      <Alert>{change.error?.message}</Alert>
      <Alert tone="good">{change.isSuccess && t('Mot de passe modifié.')}</Alert>
      <label className="block"><span className="label">{t('Mot de passe actuel')}</span>
        <input className="input" type="password" name="current" autoComplete="current-password" required />
      </label>
      <label className="block"><span className="label">{t('Nouveau mot de passe (10 caractères minimum)')}</span>
        <input className="input" type="password" name="next" autoComplete="new-password" minLength={10} required />
      </label>
      <button className="btn-primary w-full" disabled={change.isPending}>{t('Changer le mot de passe')}</button>
    </form>
  );
}
