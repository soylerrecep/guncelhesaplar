import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';

export type SyncStatus = 'disconnected' | 'connecting' | 'synced' | 'syncing' | 'error';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  syncStatus: SyncStatus;
  setSyncStatus: React.Dispatch<React.SetStateAction<SyncStatus>>;
  authError: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<User | null>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(undefined);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('disconnected');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        setSyncStatus('connecting');
      } else {
        setSyncStatus('disconnected');
      }
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch (err: any) {
      let msg = 'Google ile giriş yapılamadı.';
      if (err?.code === 'auth/popup-closed-by-user') {
        msg = 'Giriş penceresi kapatıldı. Lütfen tekrar deneyin.';
      } else if (err?.code === 'auth/popup-blocked') {
        msg = 'Tarayıcı açılır pencereyi (popup) engelledi. Lütfen izin verip tekrar deneyin.';
      } else if (err?.code === 'auth/network-request-failed') {
        msg = 'İnternet bağlantısı kurulamadı. Bağlantınızı kontrol edin.';
      } else if (err?.message) {
        msg = err.message;
      }
      setAuthError(msg);
      return null;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
    setSyncStatus('disconnected');
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        syncStatus,
        setSyncStatus,
        authError,
        isSigningIn,
        signInWithGoogle,
        logout,
        clearAuthError
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used within a FirebaseProvider');
  }
  return ctx;
}
