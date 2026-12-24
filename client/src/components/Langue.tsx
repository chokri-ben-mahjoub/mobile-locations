import { lang, languages, setLang, t, type Lang } from '../i18n';

export default function Langue({ className = '' }: { className?: string }) {
  return (
    <select aria-label={t('Langue')} value={lang} onChange={(e) => setLang(e.target.value as Lang)}
      className={`min-h-10 cursor-pointer text-sm font-bold [&>option]:text-black ${className}`}>
      {Object.entries(languages).map(([key, name]) => <option key={key} value={key} lang={key}>{name}</option>)}
    </select>
  );
}
