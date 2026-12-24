import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, fetchFile, saveFile, type Attachment, type Category, type ContractDetail } from '../api';
import { categories, fullDate } from '../format';
import { t } from '../i18n';
import Icon from './Icon';
import { Confirm, Modal } from './ui';

const MAX_SIZE = 2 * 1024 * 1024;

/** Réduit une photo de téléphone à 1600 pixels ; un PDF part tel quel. */
async function prepare(file: File): Promise<Blob> {
  if (file.type === 'application/pdf') return file;
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(t('Formats acceptés : PDF, JPEG ou PNG.'));
  });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)),
  });
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('Formats acceptés : PDF, JPEG ou PNG.')))), 'image/jpeg', 0.8);
  });
}

function useFile(id: string, enabled = true) {
  return useQuery({ queryKey: ['attachment', id], queryFn: () => fetchFile(`/attachments/${id}`), enabled, staleTime: Infinity });
}

function Picture({ file, className }: { file: Attachment; className: string }) {
  const { data } = useFile(file.id, file.mime !== 'application/pdf');
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!data) return;
    const next = URL.createObjectURL(data);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [data]);
  if (url) return <img src={url} alt={file.name} className={className} />;
  return <span className="grid h-28 w-full place-items-center bg-soft text-muted"><Icon name="document" className="size-8" /></span>;
}

export default function Attachments({ contract }: { contract: ContractDetail }) {
  const [category, setCategory] = useState<Category>('contrat');
  const [viewing, setViewing] = useState<Attachment | null>(null);
  const [removing, setRemoving] = useState<Attachment | null>(null);
  const add = useMutation({
    mutationFn: async (file: File) => {
      const blob = await prepare(file);
      if (blob.size > MAX_SIZE) throw new Error(t('Fichier trop lourd : 2 Mo au maximum.'));
      const name = blob === file ? file.name : `${file.name.replace(/\.[^.]*$/, '')}.jpg`;
      return api(`/attachments/contract/${contract.id}?category=${category}`, blob, 'POST', { 'X-Nom-Fichier': encodeURIComponent(name) });
    },
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/attachments/${id}`, undefined, 'DELETE'), onSettled: () => setRemoving(null) });
  const save = useMutation({ mutationFn: async (file: Attachment) => saveFile(await fetchFile(`/attachments/${file.id}`), file.name) });

  return (
    <>
      {contract.attachments.length === 0
        ? <p className="text-sm text-muted">{t('Aucune pièce jointe. Ajoutez une photo du contrat, de la CIN ou de l’état des lieux.')}</p>
        : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {contract.attachments.map((file) => (
              <li key={file.id} className="relative overflow-hidden rounded-2xl border border-line">
                <button type="button" className="block w-full cursor-pointer text-start"
                  onClick={() => (file.mime === 'application/pdf' ? save.mutate(file) : setViewing(file))}>
                  <Picture file={file} className="h-28 w-full object-cover" />
                  <span className="block p-2.5 text-sm"><span className="block font-bold">{categories[file.category]}</span><span className="text-xs text-muted">{fullDate(file.day)}</span></span>
                </button>
                <button type="button" aria-label={t('Supprimer')} onClick={() => setRemoving(file)}
                  className="absolute end-2 top-2 grid size-9 cursor-pointer place-items-center rounded-xl bg-surface/90 text-red-700 dark:text-red-300"><Icon name="trash" className="size-4" /></button>
              </li>
            ))}
          </ul>
        )}
      <div className="mt-4 flex gap-2">
        <select className="input" aria-label={t('Type de document')} value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          {Object.entries(categories).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        <label className={`btn-primary shrink-0 focus-within:ring-4 focus-within:ring-brand/30 ${add.isPending ? 'opacity-50' : ''}`}>
          <Icon name="plus" className="size-4" />{add.isPending ? t('Envoi…') : t('Ajouter')}
          <input type="file" accept="image/*,application/pdf" className="sr-only" disabled={add.isPending}
            onChange={(e) => { const file = e.target.files?.[0]; if (file) add.mutate(file); e.target.value = ''; }} />
        </label>
      </div>
      {viewing && (
        <Modal title={categories[viewing.category]} onClose={() => setViewing(null)}>
          <Picture file={viewing} className="max-h-[70dvh] w-full rounded-2xl object-contain" />
          <button type="button" className="btn-ghost mt-4 w-full" onClick={() => save.mutate(viewing)}><Icon name="download" className="size-4" />{t('Télécharger')}</button>
        </Modal>
      )}
      {removing && (
        <Confirm danger title={t('Supprimer cette pièce jointe ?')} action={t('Supprimer')} pending={remove.isPending}
          onClose={() => setRemoving(null)} onConfirm={() => remove.mutate(removing.id)}>{t('Cette action est irréversible.')}</Confirm>
      )}
    </>
  );
}
