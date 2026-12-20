import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type AccountRole = 'candidate' | 'recruiter';

export type DemoUser = {
  fullName: string;
  email: string;
  role: AccountRole;
};

type StoredAccount = DemoUser & {
  salt: string;
  passwordHash: string;
};

type DemoAuthData = {
  accounts: StoredAccount[];
  sessionEmail: string | null;
};

type AuthState = {
  user: DemoUser | null;
  storageUnavailable: boolean;
};

type DemoAuthContextValue = AuthState & {
  signIn: (email: string, password: string, role: AccountRole) => Promise<void>;
  signUp: (fullName: string, email: string, password: string, role: AccountRole) => Promise<void>;
  signOut: () => void;
};

type AuthErrorCode = 'invalid-input' | 'invalid-credentials' | 'duplicate-email' | 'storage' | 'unsupported';

export class DemoAuthError extends Error {
  constructor(readonly code: AuthErrorCode) {
    super(code);
    this.name = 'DemoAuthError';
  }
}

const STORAGE_KEY = 'nexora.demo-auth.v1';
const AUTH_EVENT = 'nexora:demo-auth-changed';
const PASSWORD_ITERATIONS = 120_000;

const DemoAuthContext = createContext<DemoAuthContextValue | null>(null);

function isRole(value: unknown): value is AccountRole {
  return value === 'candidate' || value === 'recruiter';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStoredAccount(value: unknown): value is StoredAccount {
  if (!isRecord(value)) return false;
  return typeof value.fullName === 'string' &&
    typeof value.email === 'string' &&
    isRole(value.role) &&
    typeof value.salt === 'string' &&
    typeof value.passwordHash === 'string';
}

function readAuthData(): DemoAuthData {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    throw new DemoAuthError('storage');
  }
  if (!raw) return { accounts: [], sessionEmail: null };

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new DemoAuthError('storage');
  }
  if (!isRecord(value) ||
      !Array.isArray(value.accounts) ||
      !value.accounts.every(isStoredAccount) ||
      (value.sessionEmail !== null && typeof value.sessionEmail !== 'string')) {
    throw new DemoAuthError('storage');
  }
  return { accounts: value.accounts, sessionEmail: value.sessionEmail };
}

function writeAuthData(data: DemoAuthData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    throw new DemoAuthError('storage');
  }
}

function userFromData(data: DemoAuthData): DemoUser | null {
  if (!data.sessionEmail) return null;
  const account = data.accounts.find((entry) => entry.email === data.sessionEmail);
  if (!account) return null;
  return { fullName: account.fullName, email: account.email, role: account.role };
}

function readInitialState(): AuthState {
  try {
    const data = readAuthData();
    return { user: userFromData(data), storageUnavailable: false };
  } catch {
    return { user: null, storageUnavailable: true };
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  try {
    return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
  } catch {
    throw new DemoAuthError('storage');
  }
}

async function hashPassword(password: string, salt?: Uint8Array): Promise<{ salt: string; hash: string }> {
  if (!globalThis.crypto?.subtle) throw new DemoAuthError('unsupported');
  try {
    const saltBytes = salt ?? crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBytes, iterations: PASSWORD_ITERATIONS, hash: 'SHA-256' },
      key,
      256,
    );
    return { salt: bytesToBase64(saltBytes), hash: bytesToBase64(new Uint8Array(bits)) };
  } catch (error) {
    if (error instanceof DemoAuthError) throw error;
    throw new DemoAuthError('unsupported');
  }
}

function hashesMatch(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function notifyAuthChanged(): void {
  window.dispatchEvent(new Event(AUTH_EVENT));
}

export function dashboardPath(role: AccountRole): string {
  return role === 'recruiter' ? '/recruiter' : '/dashboard';
}

async function createAccount(fullName: string, email: string, password: string, role: AccountRole): Promise<void> {
  const normalizedName = fullName.trim();
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedName || !normalizedEmail || password.length < 8) {
    throw new DemoAuthError('invalid-input');
  }

  const data = readAuthData();
  if (data.accounts.some((account) => account.email === normalizedEmail)) {
    throw new DemoAuthError('duplicate-email');
  }

  const credentials = await hashPassword(password);
  const account: StoredAccount = {
    fullName: normalizedName,
    email: normalizedEmail,
    role,
    salt: credentials.salt,
    passwordHash: credentials.hash,
  };
  writeAuthData({
    accounts: [...data.accounts, account],
    sessionEmail: normalizedEmail,
  });
  notifyAuthChanged();
}

async function authenticate(email: string, password: string, role: AccountRole): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) throw new DemoAuthError('invalid-input');

  const data = readAuthData();
  const account = data.accounts.find((entry) => entry.email === normalizedEmail && entry.role === role);
  if (!account) throw new DemoAuthError('invalid-credentials');

  const credentials = await hashPassword(password, base64ToBytes(account.salt));
  if (!hashesMatch(credentials.hash, account.passwordHash)) {
    throw new DemoAuthError('invalid-credentials');
  }

  writeAuthData({ ...data, sessionEmail: account.email });
  notifyAuthChanged();
}

function endSession(): void {
  const data = readAuthData();
  writeAuthData({ ...data, sessionEmail: null });
  notifyAuthChanged();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(readInitialState);

  const refresh = useCallback(() => {
    try {
      const data = readAuthData();
      setState({ user: userFromData(data), storageUnavailable: false });
    } catch {
      setState({ user: null, storageUnavailable: true });
    }
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === STORAGE_KEY) refresh();
    };
    window.addEventListener(AUTH_EVENT, refresh);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(AUTH_EVENT, refresh);
      window.removeEventListener('storage', handleStorage);
    };
  }, [refresh]);

  const signIn = useCallback(async (email: string, password: string, role: AccountRole) => {
    await authenticate(email, password, role);
    refresh();
  }, [refresh]);

  const signUp = useCallback(async (fullName: string, email: string, password: string, role: AccountRole) => {
    await createAccount(fullName, email, password, role);
    refresh();
  }, [refresh]);

  const signOut = useCallback(() => {
    endSession();
    refresh();
  }, [refresh]);

  return (
    <DemoAuthContext.Provider value={{ ...state, signIn, signUp, signOut }}>
      {children}
    </DemoAuthContext.Provider>
  );
}

export function useDemoAuth(): DemoAuthContextValue {
  const context = useContext(DemoAuthContext);
  if (!context) throw new Error('useDemoAuth must be used within AuthProvider');
  return context;
}
