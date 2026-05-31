/**
 * Central Firebase auth + Firestore profile session state.
 */
import { useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from '../../infrastructure/firebase';
import { WorkspaceProfile, loadWorkspaceProfile } from '../../infrastructure/userProfile';

export interface FirebaseSession {
  authReady: boolean;
  user: User | null;
  profile: WorkspaceProfile | null;
  isAuthenticated: boolean;
  hasProfile: boolean;
  requiresOnboarding: boolean;
}

export function useFirebaseSession(): FirebaseSession {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<WorkspaceProfile | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);

      if (nextUser) {
        try {
          setProfile(await loadWorkspaceProfile(nextUser));
        } catch (error) {
          console.warn('Failed to load workspace profile:', error);
          setProfile(null);
        }
      } else {
        setProfile(null);
      }

      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  const isAuthenticated = Boolean(user) && !user?.isAnonymous;

  return {
    authReady,
    user,
    profile,
    isAuthenticated,
    hasProfile: profile !== null,
    requiresOnboarding: isAuthenticated && profile === null,
  };
}
