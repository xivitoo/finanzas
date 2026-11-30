import { useState } from 'react';
import { createSharedGroup } from '../services/firebaseService';
import type { SharedGroup } from '../types/budget';
import { IconClose, IconPlus, IconTrash } from './Icons';

interface NewGroupModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (group: SharedGroup) => Promise<void>;
}

export function NewGroupModal({ open, onClose, onCreated }: NewGroupModalProps) {
  const [title, setTitle] = useState('');
  const [participants, setParticipants] = useState<string[]>(['', '']);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleParticipantChange = (idx: number, val: string) => {
    setParticipants((prev) => prev.map((p, i) => (i === idx ? val : p)));
  };

  const handleAddRow = () => {
    if (participants.length >= 30) return;
    setParticipants((prev) => [...prev, '']);
  };

  const handleRemoveRow = (idx: number) => {
    if (participants.length <= 2) return;
    setParticipants((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanTitle = title.trim();
    const cleanParticipants = Array.from(
      new Set(participants.map((p) => p.trim()).filter(Boolean))
    );

    if (!cleanTitle) {
      setError('Escribe un nombre para el grupo.');
      return;
    }
    if (cleanParticipants.length < 2) {
      setError('Añade al menos 2 participantes distintos.');
      return;
    }

    setCreating(true);
    try {
      const created = await createSharedGroup(cleanTitle, cleanParticipants);
      await onCreated(created);
      setTitle('');
      setParticipants(['', '']);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el grupo.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-neutral-950/40 dark:bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Crear grupo de cuentas claras"
    >
      <div className="w-full sm:max-w-md max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-neutral-50/98 dark:bg-[#0f0f0f]/98 backdrop-blur-md border-t sm:border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
          <h2 className="text-lg font-semibold text-neutral-950 dark:text-neutral-100">
            Nuevo grupo compartido
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
            aria-label="Cerrar"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="native-scroll p-6 space-y-5 pb-safe">
          <div>
            <label
              htmlFor="group-title"
              className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5"
            >
              Nombre del grupo
            </label>
            <input
              id="group-title"
              type="text"
              placeholder="Escapada Rural, Cena viernes..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              autoFocus
              className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3.5 text-sm text-neutral-950 dark:text-white"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Participantes
              </span>
              <button
                type="button"
                onClick={handleAddRow}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-neutral-900 dark:text-neutral-100 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 flex items-center gap-1"
              >
                <IconPlus className="w-4 h-4" />
                Añadir persona
              </button>
            </div>

            <div className="space-y-2">
              {participants.map((p, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder={`Participante ${idx + 1}`}
                    value={p}
                    onChange={(e) => handleParticipantChange(idx, e.target.value)}
                    maxLength={50}
                    className="flex-1 min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3.5 text-sm text-neutral-950 dark:text-white"
                  />
                  {participants.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
                      aria-label="Quitar participante"
                    >
                      <IconTrash className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
            Se generará un enlace único privado (#/g/uuid) para compartirlo sin que nadie necesite cuenta ni contraseña.
          </p>

          {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold text-sm transition active:scale-[0.98] disabled:opacity-50"
          >
            {creating ? 'Creando enlace único...' : 'Crear grupo y abrir sala'}
          </button>
        </form>
      </div>
    </div>
  );
}
