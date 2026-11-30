import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, type User } from 'firebase/auth';
import type { LocalBackupPayload } from '../types/budget';
import { auth, googleDriveProvider } from './firebaseService';

const BACKUP_FILE_NAME = 'backup_presupuesto.json';

// In-memory access token cache (never stored in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export interface DriveConnectionState {
  connected: boolean;
  userEmail: string | null;
  displayName: string | null;
}

export function subscribeDriveAuth(
  onUpdate: (state: DriveConnectionState) => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onUpdate({
        connected: true,
        userEmail: user.email,
        displayName: user.displayName,
      });
    } else if (!isSigningIn) {
      if (!user) {
        cachedAccessToken = null;
      }
      onUpdate({
        connected: Boolean(user && cachedAccessToken),
        userEmail: user?.email ?? null,
        displayName: user?.displayName ?? null,
      });
    }
  });
}

export function hasDriveToken(): boolean {
  return Boolean(cachedAccessToken);
}

export async function connectGoogleDrive(): Promise<DriveConnectionState> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleDriveProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se pudo obtener el permiso de acceso a Google Drive.');
    }
    cachedAccessToken = credential.accessToken;
    return {
      connected: true,
      userEmail: result.user.email,
      displayName: result.user.displayName,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        'Este dominio no está autorizado en Firebase Auth. Añádelo en Firebase Console → Authentication → Settings → Authorized domains.'
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('El navegador bloqueó la ventana emergente. Permite los popups para continuar.');
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Se cerró la ventana de inicio de sesión antes de completar la conexión.');
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function disconnectGoogleDrive(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export interface DriveBackupFileInfo {
  id: string;
  modifiedTime: string;
}

export async function findDriveBackupFile(): Promise<DriveBackupFileInfo | null> {
  if (!cachedAccessToken) return null;

  const queryParams = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name='${BACKUP_FILE_NAME}' and trashed=false`,
    fields: 'files(id,name,modifiedTime)',
    pageSize: '1',
  });

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?${queryParams.toString()}`,
    {
      headers: { Authorization: `Bearer ${cachedAccessToken}` },
    }
  );

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('La sesión de Google Drive ha expirado. Vuelve a conectar.');
  }
  if (!res.ok) {
    throw new Error('Error al consultar Google Drive.');
  }

  const data = (await res.json()) as { files?: { id: string; modifiedTime: string }[] };
  const first = data.files?.[0];
  return first ? { id: first.id, modifiedTime: first.modifiedTime } : null;
}

export async function uploadBackupToDrive(
  payload: LocalBackupPayload
): Promise<{ modifiedTime: string }> {
  if (!cachedAccessToken) {
    throw new Error('Conecta tu cuenta de Google Drive primero.');
  }

  const existing = await findDriveBackupFile();
  const boundary = '-------xiviot_backup_boundary';
  const metadata = existing
    ? { name: BACKUP_FILE_NAME, mimeType: 'application/json' }
    : { name: BACKUP_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(payload)}\r\n` +
    `--${boundary}--`;

  const endpoint = existing
    ? `https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=multipart&fields=id,modifiedTime`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime`;

  const res = await fetch(endpoint, {
    method: existing ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${cachedAccessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('La sesión de Google Drive ha expirado. Vuelve a conectar.');
  }
  if (!res.ok) {
    throw new Error('No se pudo subir la copia de seguridad a Google Drive.');
  }

  const result = (await res.json()) as { id: string; modifiedTime: string };
  return { modifiedTime: result.modifiedTime || new Date().toISOString() };
}

export async function downloadBackupFromDrive(): Promise<{
  payload: LocalBackupPayload;
  modifiedTime: string;
} | null> {
  if (!cachedAccessToken) {
    throw new Error('Conecta tu cuenta de Google Drive primero.');
  }

  const existing = await findDriveBackupFile();
  if (!existing) return null;

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${existing.id}?alt=media`,
    {
      headers: { Authorization: `Bearer ${cachedAccessToken}` },
    }
  );

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('La sesión de Google Drive ha expirado. Vuelve a conectar.');
  }
  if (!res.ok) {
    throw new Error('No se pudo descargar la copia de seguridad desde Google Drive.');
  }

  const parsed = (await res.json()) as LocalBackupPayload;
  if (!parsed || parsed.version !== 1) {
    throw new Error('El archivo de copia en Drive no tiene un formato válido.');
  }

  return { payload: parsed, modifiedTime: existing.modifiedTime };
}
