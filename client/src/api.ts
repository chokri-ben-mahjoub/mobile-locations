import { t } from './i18n';

export type Role = 'administrateur' | 'gestionnaire';
export interface User { id: string; firstName: string; lastName: string; email: string; role: Role; mustChangePassword: boolean }
export interface Account extends User { isActive: boolean }
export interface Session { accessToken: string; user: User }
/** Dates en AAAA-MM-JJ, mois en AAAA-MM. `archived` : locataire sorti, local en attente. */
export interface Contract {
  id: string; tenantName: string; unitNumber: string; startDate: string; endDate: string; monthlyAmount: number;
  stegMeter: string | null; sonedeMeter: string | null; notes: string; phone: string; archived: boolean; vacatedOn: string | null;
}
/** Contrat de la liste, avec la date du dernier règlement de chaque poste. */
export interface ContractRow extends Contract {
  lastRent: string | null; lastSteg: string | null; lastSonede: string | null; paidThisMonth: boolean;
}
export type BillType = 'steg' | 'sonede';
export interface Payment { month: string; amount: number | null; paidOn: string }
export type Category = 'contrat' | 'cin' | 'etat_lieux' | 'autre';
export interface Attachment { id: string; category: Category; name: string; mime: string; day: string }
export interface ContractDetail extends Contract {
  /** Mois suivis, du plus récent au plus ancien. */
  months: string[];
  payments: Payment[]; bills: (Payment & { type: BillType })[]; attachments: Attachment[]; unitHistory: Contract[];
}
export interface Dashboard {
  months: { month: string; expected: number; collected: number }[];
  activeCount: number; monthlyTotal: number; unpaidIds: string[]; occupiedUnits: number; totalUnits: number; yearCollected: number;
}
export interface Settings { reminderLeadMonths: number; currency: string; ownerName: string }

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

// Le jeton d'accès reste en mémoire ; le jeton de rafraîchissement est un cookie httpOnly.
let accessToken: string | null = null;
let refreshing: Promise<Session | null> | null = null;

/** Jour du serveur (AAAA-MM-JJ), joint à chaque réponse. */
export let serverDay: string | null = null;

async function send(path: string, body?: unknown, method?: string, extra?: Record<string, string>): Promise<Response> {
  const headers: Record<string, string> = { ...extra };
  // Un fichier part tel quel ; le reste part en JSON.
  if (body !== undefined) headers['Content-Type'] = body instanceof Blob ? body.type || 'application/octet-stream' : 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(`/api${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers,
    body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
  }).catch(() => {
    throw new ApiError(0, t('Serveur injoignable.'));
  });
  serverDay = res.headers.get('X-Server-Day') ?? serverDay;
  if (!res.ok) {
    const data = await res.json().catch(() => ({})) as { message?: string };
    throw new ApiError(res.status, t(data.message ?? 'Une erreur est survenue.'));
  }
  return res;
}

const read = async <T>(res: Response): Promise<T> => (res.status === 204 ? undefined as T : await res.json() as T);

export const request = async <T>(path: string, body?: unknown, method?: string) => read<T>(await send(path, body, method));

let onSessionLost: () => void = () => {};
export function watchSessionLost(listener: () => void): void {
  onSessionLost = listener;
}

export function keepSession(session: Session | null): Session | null {
  accessToken = session?.accessToken ?? null;
  return session;
}

/** Un seul rafraîchissement à la fois, y compris entre onglets : le jeton est à usage unique. */
export function refreshSession(): Promise<Session | null> {
  refreshing ??= navigator.locks
    .request('refresh-session', () => request<Session>('/auth/refresh', undefined, 'POST'))
    .then(keepSession, (error: unknown) => {
      // Serveur momentanément injoignable : la session n'est pas perdue pour autant.
      if (error instanceof ApiError && error.status !== 401 && error.status !== 403) throw error;
      return keepSession(null);
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

/** Rejoue une fois la requête après rafraîchissement si le jeton a expiré. */
async function authenticated(...args: Parameters<typeof send>): Promise<Response> {
  try {
    return await send(...args);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      if (await refreshSession()) return send(...args);
      onSessionLost();
    }
    throw error;
  }
}

export const api = async <T>(path: string, body?: unknown, method?: string, extra?: Record<string, string>) =>
  read<T>(await authenticated(path, body, method, extra));

export const fetchFile = async (path: string) => (await authenticated(path)).blob();

export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  // Le navigateur lit l'adresse après le clic : on la libère un peu plus tard.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
