import { useState } from 'react';
import type { DriveConnectionState } from '../services/googleDriveBackupService';
import { IconCheck, IconCloud, IconClose, IconDownload } from './Icons';

interface SettingsBackupModalProps {
  open: boolean;
  onClose: () => void;
  driveState: DriveConnectionState;
  lastBackupTime: string | null;
  autoSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onConnectDrive: () => Promise<void>;
  onDisconnectDrive: () => Promise<void>;
  onManualBackup: () => Promise<void>;
  onRestoreBackup: () => Promise<void>;
  isInstallable: boolean;
  isStandalone: boolean;
  isIOS: boolean;
  onInstallPWA: () => Promise<boolean>;
}

export function SettingsBackupModal({
  open,
  onClose,
  driveState,
  lastBackupTime,
  autoSyncStatus,
  onConnectDrive,
  onDisconnectDrive,
  onManualBackup,
  onRestoreBackup,
  isInstallable,
  isStandalone,
  isIOS,
  onInstallPWA,
}: SettingsBackupModalProps) {
  const [busy, setBusy] = useState<'connect' | 'backup' | 'restore' | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const formattedLastBackup = lastBackupTime
    ? new Date(lastBackupTime).toLocaleString('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Sin copias recientes';

  const handleConnect = async () => {
    setBusy('connect');
    setError(null);
    setFeedback(null);
    try {
      await onConnectDrive();
      setFeedback('Google Drive conectado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al conectar Google Drive.');
    } finally {
      setBusy(null);
    }
  };

  const handleBackup = async () => {
    setBusy('backup');
    setError(null);
    setFeedback(null);
    try {
      await onManualBackup();
      setFeedback('Copia guardada en la carpeta privada de Google Drive.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir la copia.');
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmRestore = async () => {
    setBusy('restore');
    setError(null);
    setFeedback(null);
    try {
      await onRestoreBackup();
      setConfirmRestore(false);
      setFeedback('Datos restaurados correctamente desde Google Drive.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo restaurar la copia.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-neutral-950/40 dark:bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes y copia de seguridad"
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-neutral-50/98 dark:bg-[#0f0f0f]/98 backdrop-blur-md border-t sm:border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
          <div>
            <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              Finanzas by XivIoT
            </p>
            <h2 className="text-lg font-semibold text-neutral-950 dark:text-neutral-100 leading-tight">
              Ajustes y copia en Drive
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition"
            aria-label="Cerrar"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>

        <div className="native-scroll p-6 space-y-6 pb-safe">
          <section className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                  Copia de seguridad en Google Drive
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  Guarda tu presupuesto local en una carpeta privada de la app en tu Drive, invisible en tus carpetas habituales.
                </p>
              </div>
              <IconCloud className="w-5 h-5 text-neutral-500 shrink-0 mt-0.5" />
            </div>

            {!driveState.connected ? (
              <button
                type="button"
                onClick={handleConnect}
                disabled={busy === 'connect'}
                className="w-full min-h-[48px] flex items-center justify-center gap-3 rounded-xl bg-white dark:bg-[#171717] border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white font-medium text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800 transition active:scale-[0.98]"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                {busy === 'connect' ? 'Conectando...' : 'Conectar Google Drive'}
              </button>
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-neutral-950 dark:text-neutral-100 truncate">
                      {driveState.userEmail || driveState.displayName || 'Cuenta conectada'}
                    </span>
                    <button
                      type="button"
                      onClick={onDisconnectDrive}
                      className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white transition"
                    >
                      Desvincular
                    </button>
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 font-tabular">
                    Última copia: {formattedLastBackup}
                    {autoSyncStatus === 'syncing' && ' · Sincronizando...'}
                    {autoSyncStatus === 'synced' && ' · Al día'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleBackup}
                    disabled={busy !== null}
                    className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 font-medium text-sm transition active:scale-[0.98] disabled:opacity-50"
                  >
                    {busy === 'backup' ? 'Guardando...' : 'Guardar copia ahora'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmRestore(true)}
                    disabled={busy !== null}
                    className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 font-medium text-sm transition active:scale-[0.98] disabled:opacity-50"
                  >
                    Restaurar desde Drive
                  </button>
                </div>

                {confirmRestore && (
                  <div className="rounded-2xl bg-neutral-100 dark:bg-[#1c1c1c] border border-neutral-300 dark:border-neutral-700 p-4 space-y-3">
                    <p className="text-xs text-neutral-800 dark:text-neutral-200 leading-relaxed">
                      ¿Restaurar desde Google Drive? Se reemplazarán tus ingresos, fijos, suscripciones, gastos y enlaces guardados actuales por el archivo <span className="font-mono">backup_presupuesto.json</span>.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleConfirmRestore}
                        disabled={busy === 'restore'}
                        className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold transition active:scale-[0.98]"
                      >
                        {busy === 'restore' ? 'Restaurando...' : 'Confirmar restauración'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRestore(false)}
                        className="min-h-[44px] px-4 rounded-xl text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 transition"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {feedback && (
              <p className="text-xs font-medium text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                <IconCheck className="w-4 h-4 shrink-0" />
                <span>{feedback}</span>
              </p>
            )}
            {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
          </section>

          <div className="border-t border-neutral-200 dark:border-neutral-800 pt-5 space-y-3">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
              Finanzas by XivIoT · Almacenamiento local
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Tus datos personales de Finanzas by XivIoT se guardan exclusivamente en este dispositivo mediante IndexedDB, sin cuentas ni servidores intermedios.
            </p>

            {!isStandalone && isInstallable && (
              <button
                type="button"
                onClick={onInstallPWA}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-medium transition active:scale-[0.98]"
              >
                <IconDownload className="w-4 h-4" />
                Instalar aplicación
              </button>
            )}

            {!isStandalone && isIOS && (
              <div className="rounded-2xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 p-4 space-y-1.5">
                <p className="text-xs font-semibold text-neutral-950 dark:text-neutral-100">
                  Recomendado en iPhone y iPad (Safari)
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Pulsa el botón <strong>Compartir</strong> en Safari y selecciona <strong>Añadir a la pantalla de inicio</strong>. Así evitarás que Safari limpie tus datos locales tras 7 días sin uso.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
