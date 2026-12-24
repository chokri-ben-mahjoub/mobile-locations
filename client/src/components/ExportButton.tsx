import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { exportContracts, type ExportFormat } from '../exportTable';
import { t } from '../i18n';
import { useContracts, useSettings } from '../queries';
import Icon from './Icon';
import { Alert, Modal } from './ui';

const formats: [ExportFormat, string, string][] = [
  ['excel', 'Excel', t('Classeur .xlsx avec mise en forme')],
  ['csv', 'CSV', t('Fichier .csv, compatible Excel')],
  ['image', t('Image'), t('Image PNG du tableau, à partager')],
];

export default function ExportButton({ className = 'btn-ghost' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const { currency } = useSettings();
  const { data: contracts } = useContracts();
  const run = useMutation({
    meta: { inline: true },
    mutationFn: (format: ExportFormat) => exportContracts(contracts ?? [], currency, format),
    onSuccess: () => setOpen(false),
  });
  return (
    <>
      <button type="button" className={className} disabled={!contracts?.length} onClick={() => setOpen(true)}>
        <Icon name="download" className="size-4" />{t('Exporter')}
      </button>
      {open && (
        <Modal title={t('Exporter les contrats')} onClose={() => setOpen(false)}>
          <Alert>{run.error?.message}</Alert>
          <ul className="space-y-2">
            {formats.map(([format, name, text]) => (
              <li key={format}>
                <button type="button" disabled={run.isPending} onClick={() => run.mutate(format)}
                  className="flex w-full cursor-pointer items-center gap-4 rounded-2xl bg-soft p-4 text-start hover:brightness-95 disabled:opacity-50">
                  <Icon name="document" /><span><span className="block font-bold">{name}</span><span className="text-sm text-muted">{text}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}
