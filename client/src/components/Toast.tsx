import { useSyncExternalStore } from 'react';
import { t } from '../i18n';

interface Message { text: string; undo?: () => void }
let current: Message | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function show(message: Message | null) {
  clearTimeout(timer);
  current = message;
  if (message) timer = setTimeout(() => show(null), 6000);
  listeners.forEach((listener) => listener());
}

/** Message bref en bas de l'écran, avec une annulation si l'action le permet. */
export const toast = (text: string, undo?: () => void) => show({ text, undo });

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export default function Toast() {
  const message = useSyncExternalStore(subscribe, () => current);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-40 flex justify-center lg:bottom-6">
      {message && (
        <div className="rise pointer-events-auto flex items-center gap-4 rounded-2xl bg-deep px-5 py-3 text-sm font-semibold text-white shadow-xl">
          <span>{message.text}</span>
          {message.undo && (
            <button type="button" className="cursor-pointer font-extrabold text-gold" onClick={() => { message.undo!(); show(null); }}>{t('Annuler')}</button>
          )}
        </div>
      )}
    </div>
  );
}
