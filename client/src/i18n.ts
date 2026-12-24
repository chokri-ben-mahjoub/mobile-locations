// Traduction : le texte français sert de clé. Pour ajouter une langue, ajouter un dictionnaire ici.
import { ar } from './ar';
import { en } from './en';

export type Lang = 'fr' | 'ar' | 'en';
export const languages: Record<Lang, string> = { fr: 'Français', ar: 'العربية', en: 'English' };

const pick = (value: string | null | undefined): Lang | undefined => (value && value in languages ? value as Lang : undefined);
export const lang: Lang = pick(localStorage.getItem('langue')) ?? pick(navigator.language.slice(0, 2)) ?? 'fr';
/** Format des dates et des montants. */
export const locale = { fr: 'fr-FR', ar: 'ar-TN', en: 'en-GB' }[lang];
const dictionary: Record<string, string> = { fr: {}, ar, en }[lang];

document.documentElement.lang = lang;
document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';

/** La page est rechargée : les textes définis au chargement des modules changent aussi. */
export function setLang(value: Lang): void {
  localStorage.setItem('langue', value);
  location.reload();
}

export function t(french: string, values?: Record<string, string | number>): string {
  const text = dictionary[french] ?? french;
  return values ? text.replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all)) : text;
}
