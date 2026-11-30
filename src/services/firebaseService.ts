import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { SharedGroup, SharedGroupExpense } from '../types/budget';

const typedConfig = firebaseConfig as typeof firebaseConfig & { firestoreDatabaseId?: string };
const app = initializeApp(typedConfig);
export const db = typedConfig.firestoreDatabaseId
  ? getFirestore(app, typedConfig.firestoreDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);

export const googleDriveProvider = new GoogleAuthProvider();
googleDriveProvider.addScope('https://www.googleapis.com/auth/drive.appdata');

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase client is offline. Verifica tu conexión o configuración.');
    }
  }
}

export function isValidUuidV4(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim()
  );
}

export async function createSharedGroup(
  title: string,
  participants: string[]
): Promise<SharedGroup> {
  const id = crypto.randomUUID().toLowerCase();
  const cleanTitle = title.trim().slice(0, 80);
  const cleanParticipants = Array.from(
    new Set(participants.map((p) => p.trim().slice(0, 50)).filter(Boolean))
  ).slice(0, 30);

  if (!cleanTitle || cleanParticipants.length === 0) {
    throw new Error('Debes indicar un nombre y al menos un participante.');
  }

  const path = `groups/${id}`;
  try {
    await setDoc(doc(db, 'groups', id), {
      id,
      title: cleanTitle,
      participants: cleanParticipants,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, title: cleanTitle, participants: cleanParticipants };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchGroupOnce(groupId: string): Promise<SharedGroup | null> {
  const path = `groups/${groupId}`;
  try {
    const snap = await getDoc(doc(db, 'groups', groupId));
    if (!snap.exists()) return null;
    return snap.data() as SharedGroup;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToSharedGroup(
  groupId: string,
  onGroup: (group: SharedGroup | null) => void,
  onExpenses: (expenses: SharedGroupExpense[]) => void,
  onError: (err: Error) => void
): () => void {
  const groupPath = `groups/${groupId}`;
  const expensesPath = `groups/${groupId}/expenses`;

  const unsubGroup = onSnapshot(
    doc(db, 'groups', groupId),
    (snapshot) => {
      onGroup(snapshot.exists() ? (snapshot.data() as SharedGroup) : null);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, groupPath);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );

  const expensesQuery = query(
    collection(db, 'groups', groupId, 'expenses'),
    orderBy('date', 'desc')
  );

  const unsubExpenses = onSnapshot(
    expensesQuery,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as SharedGroupExpense);
      onExpenses(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, expensesPath);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubGroup();
    unsubExpenses();
  };
}

export async function addGroupParticipant(
  groupId: string,
  currentParticipants: string[],
  newName: string
): Promise<void> {
  const cleanName = newName.trim().slice(0, 50);
  if (!cleanName) return;
  if (currentParticipants.includes(cleanName)) return;
  if (currentParticipants.length >= 30) {
    throw new Error('Máximo 30 participantes por grupo.');
  }

  const path = `groups/${groupId}`;
  try {
    await updateDoc(doc(db, 'groups', groupId), {
      participants: [...currentParticipants, cleanName],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addGroupExpense(
  groupId: string,
  input: {
    description: string;
    amountCents: number;
    paidBy: string;
    splitBetween: string[];
    customShares?: Record<string, number>;
    isSettlement?: boolean;
    date: string;
  }
): Promise<SharedGroupExpense> {
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  const path = `groups/${groupId}/expenses/${id}`;

  const payload: Record<string, unknown> = {
    id,
    description: input.description.trim().slice(0, 120),
    amountCents: Math.round(input.amountCents),
    paidBy: input.paidBy.trim().slice(0, 50),
    splitBetween: input.splitBetween.slice(0, 30),
    isSettlement: Boolean(input.isSettlement),
    date: input.date,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.customShares && Object.keys(input.customShares).length > 0) {
    payload.customShares = input.customShares;
  }

  try {
    await setDoc(doc(db, 'groups', groupId, 'expenses', id), payload);
    return {
      id,
      description: String(payload.description),
      amountCents: Number(payload.amountCents),
      paidBy: String(payload.paidBy),
      splitBetween: payload.splitBetween as string[],
      customShares: input.customShares,
      isSettlement: Boolean(payload.isSettlement),
      date: input.date,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteGroupExpense(groupId: string, expenseId: string): Promise<void> {
  const path = `groups/${groupId}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'groups', groupId, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
