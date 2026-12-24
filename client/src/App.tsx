import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router';
import type { User } from './api';
import { useAuth } from './auth';
import Icon, { type IconName } from './components/Icon';
import Langue from './components/Langue';
import PasswordForm from './components/PasswordForm';
import { roles } from './format';
import { t } from './i18n';
import Analyses from './pages/Analyses';
import Connexion from './pages/Connexion';
import Contrat from './pages/Contrat';
import Contrats from './pages/Contrats';
import Locataires from './pages/Locataires';
import Reglages from './pages/Reglages';
import Utilisateurs from './pages/Utilisateurs';
import { applyTheme, toggleTheme } from './theme';

/** L'API contrôle elle aussi l'accès aux pages réservées. */
const pages: { path: string; label: string; icon: IconName; admin?: boolean; element: ReactNode }[] = [
  { path: '/', label: t('Contrats'), icon: 'home', element: <Contrats /> },
  { path: '/locataires', label: t('Locataires'), icon: 'users', element: <Locataires /> },
  { path: '/analyses', label: t('Analyses'), icon: 'chart', element: <Analyses /> },
  { path: '/utilisateurs', label: t('Utilisateurs'), icon: 'lock', admin: true, element: <Utilisateurs /> },
  { path: '/reglages', label: t('Réglages'), icon: 'settings', element: <Reglages /> },
];

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className={`flex items-center gap-2.5 font-display text-xl font-extrabold ${light ? 'text-white' : ''}`}>
      <img src="/Icon-192.png" alt="" className="size-9 rounded-xl" /><span>LocaTrack</span>
    </Link>
  );
}

function ThemeButton({ className }: { className: string }) {
  const [dark, setDark] = useState(applyTheme);
  return (
    <button type="button" onClick={() => setDark(toggleTheme())} className={className}
      aria-label={dark ? t('Passer au thème clair') : t('Passer au thème sombre')}>
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  );
}

function Shell({ user }: { user: User }) {
  const { signOut } = useAuth();
  const { pathname } = useLocation();
  // Chaque page s'ouvre en haut.
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const allowed = pages.filter((p) => !p.admin || user.role === 'administrateur');
  return (
    <div className="min-h-screen lg:ps-68">
      <aside className="fixed inset-y-3 start-3 z-20 hidden w-62 flex-col rounded-[2rem] bg-deep p-4 text-white lg:flex">
        <div className="px-2 pt-1"><Logo light /></div>
        <nav className="mt-8 space-y-1.5">
          {allowed.map((p) => (
            <NavLink key={p.path} to={p.path} end={p.path === '/'}
              className={({ isActive }) => `flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-bold transition ${isActive ? 'bg-gold text-deep' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}>
              <Icon name={p.icon} />{p.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto rounded-2xl bg-white/8 p-3">
          <p className="truncate text-sm font-bold">{user.firstName} {user.lastName}</p>
          <p className="truncate text-sm text-white/65">{roles[user.role]}</p>
          <div className="mt-3 flex gap-2">
            <Langue className="min-w-0 flex-1 rounded-xl bg-white/10 px-2 hover:bg-white/20" />
            <ThemeButton className="grid size-10 cursor-pointer place-items-center rounded-xl bg-white/10 hover:bg-white/20" />
            <button type="button" onClick={signOut} aria-label={t('Se déconnecter')} title={t('Se déconnecter')}
              className="grid size-10 cursor-pointer place-items-center rounded-xl bg-white/10 hover:bg-white/20"><Icon name="logout" /></button>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-canvas/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <div className="flex items-center gap-2">
          <Langue className="btn-ghost !min-h-10 !px-2" />
          <ThemeButton className="btn-ghost !min-h-10 !px-2.5" />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-10">
        <Routes>
          {allowed.map((p) => <Route key={p.path} path={p.path} element={<div key={p.path} className="rise">{p.element}</div>} />)}
          <Route path="/contrats/:id" element={<Contrat />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex gap-0.5 border-t border-line bg-surface px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
        {allowed.map((p) => (
          <NavLink key={p.path} to={p.path} end={p.path === '/'}
            className={({ isActive }) => `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-bold ${isActive ? 'bg-deep text-gold' : 'text-muted'}`}>
            <Icon name={p.icon} /><span className="max-w-full truncate">{p.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

const Center = ({ children }: { children: ReactNode }) => <div className="grid min-h-screen place-items-center p-6 text-center">{children}</div>;

export default function App() {
  const { user, loading, error, retry, signOut } = useAuth();
  if (loading) {
    return (
      <Center><p className="animate-pulse text-muted">{t('Chargement…')}<br /><span className="text-sm">{t('Le premier accès peut prendre une minute.')}</span></p></Center>
    );
  }
  if (error) {
    return <Center><div><p className="mb-4 font-semibold">{error}</p><button type="button" className="btn-primary" onClick={retry}>{t('Réessayer')}</button></div></Center>;
  }
  if (!user) return <Connexion />;
  if (user.mustChangePassword) {
    return (
      <div className="grid min-h-screen place-items-center p-4">
        <div className="card w-full max-w-md">
          <h1 className="text-2xl font-extrabold">{t('Bienvenue, {name}', { name: user.firstName })}</h1>
          <p className="mt-1 mb-5 text-muted">{t('Remplacez le mot de passe provisoire par le vôtre.')}</p>
          <PasswordForm />
          <button type="button" onClick={signOut} className="btn-ghost mt-3 w-full">{t('Se déconnecter')}</button>
        </div>
      </div>
    );
  }
  return <Shell user={user} />;
}
