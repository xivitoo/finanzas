import { useState } from 'react';
import { createSharedGroup } from '../services/firebaseService';
import type { SharedGroup } from '../types/budget';
import { IconAlertTriangle, IconClose, IconPlus, IconTrash } from './Icons';

interface NewGroupModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (group: SharedGroup) => Promise<void>;
}

const inputCls =
  'min-h-[44px] rounded-2xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/60 px-3.5 text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)] focus:border-transparent';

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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--md-scrim)] backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Crear grupo de cuentas claras"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[90dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] border-t sm:border border-[var(--md-outline-variant)]/50 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--md-outline-variant)]/35 shrink-0">
          <h2 className="text-lg font-semibold text-[var(--md-on-surface)]">
            Nuevo grupo compartido
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
            aria-label="Cerrar"
          >
            <IconClose width={20} height={20} className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="native-scroll overflow-y-auto p-6 space-y-5 pb-safe">
          <div>
            <label
              htmlFor="group-title"
              className="block text-xs font-medium text-[var(--md-on-surface-variant)] mb-1.5"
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
              className={`w-full ${inputCls}`}
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                Participantes
              </span>
              <button
                type="button"
                onClick={handleAddRow}
                className="min-h-[40px] px-3.5 rounded-full text-xs font-semibold text-[var(--md-secondary)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1"
              >
                <IconPlus width={16} height={16} className="w-4 h-4" />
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
                    className={`flex-1 ${inputCls}`}
                  />
                  {participants.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-error-container)]/50"
                      aria-label="Quitar participante"
                    >
                      <IconTrash width={16} height={16} className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
            Se generará un enlace único privado (<span className="font-code">#/g/uuid</span>) para compartirlo sin que nadie necesite cuenta ni contraseña.
          </p>

          {error && (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-error)]">
              <IconAlertTriangle width={14} height={14} className="w-3.5 h-3.5 shrink-0" />
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[48px] rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] font-semibold text-sm md-transition hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
          >
            {creating ? 'Creando enlace único...' : 'Crear grupo y abrir sala'}
          </button>
        </form>
      </div>
    </div>
  );
}
