import { deleteApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

function createFirestoreClient() {
  try {
    return initializeFirestore(
      app,
      { experimentalAutoDetectLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreClient();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const PRIMARY_ADMIN_EMAIL = 'abhishekoffl01@gmail.com';
export const STAFF_ID_EMAIL_DOMAIN = 'staff.joystiq.app';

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

export function resolveStaffCredentials(loginIdRaw: string): {
  loginId: string;
  authEmail: string;
} {
  const loginId = String(loginIdRaw || '').trim().toLowerCase();
  if (loginId.length < 3 || loginId.length > 120) {
    throw new Error('Employee Login ID must be between 3 and 120 characters.');
  }
  if (!/^[a-z0-9._%+\-@]+$/.test(loginId)) {
    throw new Error(
      'Login ID may only contain letters, numbers, dots (.), hyphens (-), underscores (_), or an email address.'
    );
  }
  if (loginId.includes('@')) {
    if (!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(loginId)) {
      throw new Error('Please enter a valid email address or a simple username (e.g. rahul01).');
    }
    return { loginId, authEmail: loginId };
  }
  if (!/^[a-z0-9][a-z0-9._\-]{2,39}$/.test(loginId)) {
    throw new Error(
      'Login ID must start with a letter or number and be 3–40 characters (e.g. rahul01, desk_1).'
    );
  }
  return {
    loginId,
    authEmail: `${loginId}@${STAFF_ID_EMAIL_DOMAIN}`,
  };
}

function mapStaffAuthError(err: unknown, mode: 'login' | 'create'): Error {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return new Error(
      'Email/Password sign-in is not enabled in Firebase Authentication yet. Enable "Email/Password" in Firebase Console → Authentication → Sign-in method.'
    );
  }
  if (mode === 'login') {
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-email'
    ) {
      return new Error('Invalid Login ID or password. Please check with the café owner.');
    }
    if (code === 'auth/too-many-requests') {
      return new Error('Too many failed sign-in attempts. Please wait a few minutes and try again.');
    }
    if (code === 'auth/user-disabled') {
      return new Error('This employee account has been disabled.');
    }
  } else {
    if (code === 'auth/email-already-in-use') {
      return new Error(
        'That Login ID is already registered. Choose a new Login ID (for example, add a number) or re-enable the existing employee below.'
      );
    }
    if (code === 'auth/weak-password') {
      return new Error('Password is too weak. Use at least 8 characters with letters and numbers.');
    }
    if (code === 'auth/invalid-email') {
      return new Error('Please enter a valid Login ID (e.g. rahul01) or email address.');
    }
  }
  return err instanceof Error ? err : new Error('Authentication request failed.');
}

export async function signInWithGoogleAdmin() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'your domain';
      throw new Error(
        `Domain "${host}" is not authorized yet in Firebase Auth. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`
      );
    }
    throw err;
  }
}

export async function signInWithStaffCredentials(loginIdRaw: string, password: string) {
  const { authEmail } = resolveStaffCredentials(loginIdRaw);
  if (!password || password.length < 6) {
    throw new Error('Please enter your password.');
  }
  try {
    const result = await signInWithEmailAndPassword(auth, authEmail, password);
    return result.user;
  } catch (err) {
    throw mapStaffAuthError(err, 'login');
  }
}

/**
 * Provisions a new Firebase Email/Password user on an isolated secondary Firebase app
 * instance so the signed-in Owner session on the primary `auth` instance is never interrupted.
 */
export async function createStaffAuthAccount(
  loginIdRaw: string,
  password: string
): Promise<{ uid: string; loginId: string; authEmail: string }> {
  const { loginId, authEmail } = resolveStaffCredentials(loginIdRaw);
  if (authEmail.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('That email belongs to the primary Owner account.');
  }
  if (password.length < 8 || password.length > 72) {
    throw new Error('Employee password must be between 8 and 72 characters.');
  }

  const secondaryName = `staff-provision-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
    return {
      uid: cred.user.uid,
      loginId,
      authEmail,
    };
  } catch (err) {
    throw mapStaffAuthError(err, 'create');
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }
}

export async function signOutAdmin() {
  await signOut(auth);
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
