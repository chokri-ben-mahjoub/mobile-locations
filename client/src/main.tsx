import '@fontsource-variable/figtree';
import '@fontsource-variable/noto-sans-arabic';
import '@fontsource-variable/bricolage-grotesque';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import { AuthProvider } from './auth';
import MiseAJour from './components/MiseAJour';
import Toast, { toast } from './components/Toast';
import './index.css';
import './i18n';
import { applyTheme } from './theme';

applyTheme();
const queryClient: QueryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000 } },
  mutationCache: new MutationCache({
    // Loyers, listes et analyses dépendent les uns des autres : tout se rafraîchit ensemble.
    onSettled: () => { void queryClient.invalidateQueries(); },
    // Un formulaire affiche lui-même son erreur (`meta.inline`).
    onError: (error, _variables, _context, mutation) => { if (!mutation.meta?.inline) toast(error.message); },
  }),
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter><App /></BrowserRouter>
      </AuthProvider>
      <Toast />
      <MiseAJour />
    </QueryClientProvider>
  </StrictMode>,
);
