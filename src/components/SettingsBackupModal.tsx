import { useMemo, useRef, useState } from 'react';
import type { LocalBackupPayload } from '../types/budget';
import {
  IconAlertTriangle,
  IconArchive,
  IconCheckCircle,
  IconClose,
  IconCopy,
  IconDownload,
  IconShare,
  IconUpload,
} from './Icons';

interface SettingsBackupModalProps {
  open: boolean;
  onClose: () => void;
  lastBackupTime: string | null;
  onExportData: () => Promise<LocalBackupPayload>;
  onImportData: (payload: LocalBackupPayload) => Promise<void>;
  onRecordExportTime: (isoTime: string) => void;
  isInstallable: boolean;
  isStandalone: boolean;
  isIOS: boolean;
  onInstallPWA: () => Promise<boolean>;
}

function validateBackupPayload(raw: unknown): LocalBackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('El contenido no es un objeto JSON válido.');
  }

  const candidate = raw as Partial<LocalBackupPayload>;
  if (candidate.version !== 1) {
    throw new Error('Versión de copia de seguridad no compatible.');
  }

  if (
    !Array.isArray(candidate.incomes) ||
    !Array.isArray(candidate.fixedExpenses) ||
    !Array.isArray(candidate.subscriptions) ||
    !Array.isArray(candidate.variableExpenses) ||
    !Array.isArray(candidate.savedGroups)
  ) {
    throw new Error('Faltan secciones obligatorias en el archivo de copia.');
  }

  const goalCents = Number(candidate.config?.monthlySavingsGoalCents ?? 0);
  if (!Number.isFinite(goalCents) || goalCents < 0) {
    throw new Error('La meta de ahorro de la copia no es válida.');
  }

  return {
    version: 1,
    exportedAt:
      typeof candidate.exportedAt === 'string'
        ? candidate.exportedAt
        : new Date().toISOString(),
    config: {
      id: 'default',
      monthlySavingsGoalCents: Math.round(goalCents),
      updatedAt:
        typeof candidate.config?.updatedAt === 'string'
          ? candidate.config.updatedAt
          : new Date().toISOString(),
    },
    incomes: candidate.incomes,
    fixedExpenses: candidate.fixedExpenses,
    subscriptions: candidate.subscriptions,
    variableExpenses: candidate.variableExpenses,
    savedGroups: candidate.savedGroups,
    investments: Array.isArray(candidate.investments) ? candidate.investments : [],
  };
}

function buildBackupFilename(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `finanzas-xiviot-${y}-${m}-${d}.json`;
}

function triggerJsonDownload(jsonText: string, filename: string): void {
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SettingsBackupModal({
  open,
  onClose,
  lastBackupTime,
  onExportData,
  onImportData,
  onRecordExportTime,
  isInstallable,
  isStandalone,
  isIOS,
  onInstallPWA,
}: SettingsBackupModalProps) {
  const [busy, setBusy] = useState<'download' | 'share' | 'copy' | 'import' | null>(null);
  const [pendingImport, setPendingImport] = useState<LocalBackupPayload | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedJson, setPastedJson] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canShareFiles = useMemo(() => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return false;
    }
    if (typeof navigator.canShare !== 'function') {
      return false;
    }
    try {
      const probe = new File(['{}'], 'probe.json', { type: 'application/json' });
      return navigator.canShare({ files: [probe] });
    } catch {
      return false;
    }
  }, []);

  if (!open) return null;

  const formattedLastBackup = lastBackupTime
    ? new Date(lastBackupTime).toLocaleString('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Sin exportaciones recientes';

  const handleDownloadJson = async () => {
    setBusy('download');
    setError(null);
    setFeedback(null);
    try {
      const payload = await onExportData();
      const jsonText = JSON.stringify(payload, null, 2);
      const filename = buildBackupFilename();
      triggerJsonDownload(jsonText, filename);
      onRecordExportTime(new Date().toISOString());
      setFeedback(`Copia descargada (${filename}). Puedes guardarla en tu Drive o enviarla por WhatsApp.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar la copia.');
    } finally {
      setBusy(null);
    }
  };

  const handleShareFile = async () => {
    setBusy('share');
    setError(null);
    setFeedback(null);
    try {
      const payload = await onExportData();
      const jsonText = JSON.stringify(payload, null, 2);
      const filename = buildBackupFilename();
      const file = new File([jsonText], filename, { type: 'application/json' });

      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: 'Copia de seguridad · Finanzas by XivIoT',
          text: 'Copia de seguridad de mi presupuesto en Finanzas by XivIoT.',
        });
        onRecordExportTime(new Date().toISOString());
        setFeedback('Archivo compartido correctamente.');
      } else {
        triggerJsonDownload(jsonText, filename);
        onRecordExportTime(new Date().toISOString());
        setFeedback('Archivo descargado. Ya puedes adjuntarlo en WhatsApp o subirlo a Google Drive.');
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudo compartir el archivo.');
    } finally {
      setBusy(null);
    }
  };

  const handleCopyJson = async () => {
    setBusy('copy');
    setError(null);
    setFeedback(null);
    try {
      const payload = await onExportData();
      const jsonText = JSON.stringify(payload);
      await navigator.clipboard.writeText(jsonText);
      onRecordExportTime(new Date().toISOString());
      setFeedback('Copia JSON copiada al portapapeles. Puedes pegarla en un chat de WhatsApp o nota.');
    } catch {
      setError('No se pudo copiar al portapapeles. Prueba con Descargar copia (.json).');
    } finally {
      setBusy(null);
    }
  };

  const handleWhatsAppTextClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    setError(null);
    setFeedback(null);
    try {
      const payload = await onExportData();
      const jsonText = JSON.stringify(payload);
      onRecordExportTime(new Date().toISOString());

      if (canShareFiles) {
        e.preventDefault();
        const filename = buildBackupFilename();
        const file = new File([JSON.stringify(payload, null, 2)], filename, {
          type: 'application/json',
        });
        await navigator.share({
          files: [file],
          title: 'Copia de seguridad · Finanzas by XivIoT',
          text: 'Copia de seguridad de Finanzas by XivIoT',
        });
        setFeedback('Copia lista para enviar.');
        return;
      }

      if (navigator.clipboard) {
        await navigator.clipboard.writeText(jsonText).catch(() => undefined);
      }

      if (jsonText.length <= 1600) {
        e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(jsonText)}`;
      } else {
        triggerJsonDownload(JSON.stringify(payload, null, 2), buildBackupFilename());
        e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(
          'Copia de seguridad de Finanzas by XivIoT (adjunta el archivo .json descargado o pega el texto copiado).'
        )}`;
      }
      setFeedback('Copia preparada para enviar por WhatsApp.');
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError('No se pudo preparar el envío por WhatsApp.');
    }
  };

  const handleDriveUploadLinkClick = async () => {
    setError(null);
    try {
      const payload = await onExportData();
      const jsonText = JSON.stringify(payload, null, 2);
      triggerJsonDownload(jsonText, buildBackupFilename());
      onRecordExportTime(new Date().toISOString());
      setFeedback('Archivo .json descargado. Súbelo en la pestaña de Google Drive.');
    } catch {
      setError('No se pudo preparar el archivo para subir a Drive.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFeedback(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const validated = validateBackupPayload(parsed);
      setPendingImport(validated);
    } catch (err) {
      setPendingImport(null);
      setError(
        err instanceof Error
          ? err.message
          : 'El archivo seleccionado no es una copia válida de Finanzas by XivIoT.'
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleParsePastedJson = () => {
    setError(null);
    setFeedback(null);
    if (!pastedJson.trim()) {
      setError('Pega primero el contenido JSON de tu copia de seguridad.');
      return;
    }
    try {
      const parsed = JSON.parse(pastedJson.trim()) as unknown;
      const validated = validateBackupPayload(parsed);
      setPendingImport(validated);
    } catch (err) {
      setPendingImport(null);
      setError(
        err instanceof Error
          ? err.message
          : 'El texto pegado no corresponde a una copia válida.'
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setBusy('import');
    setError(null);
    setFeedback(null);
    try {
      await onImportData(pendingImport);
      setPendingImport(null);
      setShowPasteBox(false);
      setPastedJson('');
      setFeedback('Copia importada correctamente. Tus datos locales ya están actualizados.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo importar la copia.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[var(--md-scrim)] backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Exportar e importar copia de seguridad"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] border-t sm:border border-[var(--md-outline-variant)]/50 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--md-outline-variant)]/35 shrink-0">
          <div>
            <p className="text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
              Finanzas by XivIoT
            </p>
            <h2 className="text-lg font-semibold text-[var(--md-on-surface)] leading-tight">
              Copia de seguridad local
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition"
            aria-label="Cerrar"
          >
            <IconClose width={20} height={20} className="w-5 h-5" />
          </button>
        </div>

        <div className="native-scroll overflow-y-auto p-6 space-y-6 pb-safe">
          {/* Sección 1: Exportar copia */}
          <section className="space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--md-on-surface)]">
                  Exportar copia de seguridad
                </h3>
                <p className="text-xs text-[var(--md-on-surface-variant)] mt-1 leading-relaxed">
                  Descarga tu copia en un archivo <span className="font-code">.json</span> para guardarla donde quieras, enviártela por WhatsApp o subirla a tu Google Drive.
                </p>
              </div>
              <IconArchive
                width={20}
                height={20}
                className="w-5 h-5 text-[var(--md-secondary)] shrink-0 mt-0.5"
              />
            </div>

            <p className="text-xs text-[var(--md-on-surface-variant)] font-tabular">
              Última exportación: {formattedLastBackup}
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleDownloadJson}
                disabled={busy !== null}
                className="w-full min-h-[48px] px-4 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] hover:opacity-90 text-sm font-semibold flex items-center justify-center gap-2 md-transition active:scale-[0.98] disabled:opacity-50"
              >
                <IconDownload width={16} height={16} className="w-4 h-4 shrink-0" />
                <span>{busy === 'download' ? 'Generando archivo...' : 'Descargar copia (.json)'}</span>
              </button>

              {canShareFiles && (
                <button
                  type="button"
                  onClick={handleShareFile}
                  disabled={busy !== null}
                  className="w-full min-h-[44px] px-4 rounded-full bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/45 text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] text-xs font-semibold flex items-center justify-center gap-2 md-transition active:scale-[0.98] disabled:opacity-50"
                >
                  <IconShare width={16} height={16} className="w-4 h-4 shrink-0" />
                  <span>Compartir archivo (WhatsApp, Drive...)</span>
                </button>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <a
                  href="https://wa.me/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleWhatsAppTextClick}
                  className="min-h-[44px] px-3 rounded-full bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/45 text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] text-xs font-semibold flex items-center justify-center gap-1.5 md-transition active:scale-[0.98]"
                >
                  <IconShare width={14} height={14} className="w-3.5 h-3.5 shrink-0" />
                  <span>WhatsApp</span>
                </a>

                <a
                  href="https://drive.google.com/drive/my-drive"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleDriveUploadLinkClick}
                  className="min-h-[44px] px-3 rounded-full bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/45 text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] text-xs font-semibold flex items-center justify-center gap-1.5 md-transition active:scale-[0.98]"
                >
                  <IconUpload width={14} height={14} className="w-3.5 h-3.5 shrink-0" />
                  <span>Subir a Drive</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyJson}
                  disabled={busy !== null}
                  className="min-h-[44px] px-3 rounded-full bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/45 text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] text-xs font-semibold flex items-center justify-center gap-1.5 md-transition active:scale-[0.98] disabled:opacity-50"
                >
                  <IconCopy width={14} height={14} className="w-3.5 h-3.5 shrink-0" />
                  <span>Copiar JSON</span>
                </button>
              </div>
            </div>
          </section>

          {/* Sección 2: Importar copia */}
          <section className="border-t border-[var(--md-outline-variant)]/35 pt-5 space-y-3.5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--md-on-surface)]">
                Importar copia de seguridad
              </h3>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-1 leading-relaxed">
                Restaura tus ingresos, gastos fijos, suscripciones, movimientos y enlaces de grupo desde un archivo <span className="font-code">.json</span> o pegando el texto copiado.
              </p>
            </div>

            <div className="space-y-2.5">
              <label className="w-full min-h-[48px] px-4 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:opacity-90 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer md-transition active:scale-[0.98]">
                <IconUpload width={16} height={16} className="w-4 h-4 shrink-0" />
                <span>Seleccionar archivo (.json)</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={() => setShowPasteBox((prev) => !prev)}
                className="w-full min-h-[44px] px-3 rounded-full text-xs font-medium text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition"
              >
                {showPasteBox
                  ? 'Ocultar cuadro de texto JSON'
                  : '¿Recibiste la copia por texto? Pegar JSON'}
              </button>

              {showPasteBox && (
                <div className="space-y-2">
                  <textarea
                    rows={4}
                    placeholder='Pega aquí el contenido JSON que empieza por {"version":1,...}'
                    value={pastedJson}
                    onChange={(e) => setPastedJson(e.target.value)}
                    className="w-full rounded-2xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/60 p-3 text-xs font-code text-[var(--md-on-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)]"
                  />
                  <button
                    type="button"
                    onClick={handleParsePastedJson}
                    className="w-full min-h-[44px] px-4 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-xs font-semibold md-transition active:scale-[0.98]"
                  >
                    Comprobar texto JSON
                  </button>
                </div>
              )}

              {pendingImport && (
                <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-4 space-y-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[var(--md-on-surface)]">
                      ¿Reemplazar los datos actuales con esta copia?
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)] font-tabular">
                      Exportada el{' '}
                      {new Date(pendingImport.exportedAt).toLocaleString('es-ES', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)] font-tabular pt-1">
                      {pendingImport.incomes.length} ingresos · {pendingImport.fixedExpenses.length}{' '}
                      fijos · {pendingImport.subscriptions.length} suscripciones ·{' '}
                      {pendingImport.variableExpenses.length} gastos ·{' '}
                      {pendingImport.savedGroups.length} grupos ·{' '}
                      {(pendingImport.investments ?? []).length} inversiones
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmImport}
                      disabled={busy === 'import'}
                      className="min-h-[44px] px-5 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-xs font-semibold md-transition active:scale-[0.98] disabled:opacity-50"
                    >
                      {busy === 'import' ? 'Importando...' : 'Confirmar importación'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingImport(null)}
                      className="min-h-[44px] px-4 rounded-full text-xs font-medium text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] md-transition"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {feedback && (
              <p className="text-xs font-medium text-[var(--md-success)] flex items-start gap-1.5">
                <IconCheckCircle width={16} height={16} className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{feedback}</span>
              </p>
            )}
            {error && (
              <p className="text-xs font-medium text-[var(--md-error)] flex items-start gap-1.5">
                <IconAlertTriangle width={16} height={16} className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </p>
            )}
          </section>

          {/* Sección 3: Almacenamiento local e instalación */}
          <div className="border-t border-[var(--md-outline-variant)]/35 pt-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--md-on-surface)]">
              Finanzas by XivIoT · 100% en tu dispositivo
            </h3>
            <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
              Tus datos personales se almacenan únicamente en este dispositivo mediante IndexedDB, sin cuentas ni sincronización automática en la nube. Haz una exportación periódica para conservar tu historial.
            </p>

            {!isStandalone && isInstallable && (
              <button
                type="button"
                onClick={onInstallPWA}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-sm font-semibold md-transition active:scale-[0.98]"
              >
                <IconDownload width={16} height={16} className="w-4 h-4" />
                Instalar aplicación
              </button>
            )}

            {!isStandalone && isIOS && (
              <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/40 p-4 space-y-1.5">
                <p className="text-xs font-semibold text-[var(--md-on-surface)]">
                  Recomendado en iPhone y iPad (Safari)
                </p>
                <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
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
