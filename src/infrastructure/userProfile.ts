/**
 * Firestore-backed workspace profile loading.
 */
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db } from './firebase';
import { SubscriptionTier } from '../domain/models/UserProfile';

export interface WorkspaceProfile {
  uid: string;
  workspaceName: string;
  email: string;
  tier: SubscriptionTier;
  stylePreset: string;
}

export interface OnboardingProfileInput {
  uid: string;
  workspaceName: string;
  email: string;
  purpose?: string;
  stylePreset: string;
  subscription: {
    tier: SubscriptionTier;
    planName: string;
    creditsRemaining: number;
    creditsLimit: number;
    priceMonthly: number;
    status: string;
    expiresAt: number;
    autoRenew: boolean;
  };
}

export async function loadWorkspaceProfile(user: User): Promise<WorkspaceProfile | null> {
  const snapshot = await getDoc(doc(db, 'users', user.uid));
  if (!snapshot.exists()) {
    return null;
  }

  const data = snapshot.data();
  if (!data?.subscription) {
    return null;
  }

  if (data.uid && data.uid !== user.uid) {
    console.warn('Firestore profile uid mismatch for signed-in user.');
    return null;
  }

  return {
    uid: user.uid,
    workspaceName: data.workspaceName || user.displayName || 'Creator',
    email: user.email || data.email || '',
    tier: (data.subscription?.tier as SubscriptionTier) || 'free',
    stylePreset: data.stylePreset || 'cyberpunk',
  };
}

export async function hasCompletedOnboarding(user: User): Promise<boolean> {
  const profile = await loadWorkspaceProfile(user);
  return profile !== null;
}

export async function createUserProfile(input: OnboardingProfileInput): Promise<void> {
  const { auth } = await import('./firebase');
  const currentUser = auth.currentUser;

  if (!currentUser || currentUser.uid !== input.uid) {
    throw new Error('Profile creation requires an authenticated session.');
  }

  if (currentUser.email && input.email !== currentUser.email) {
    throw new Error('Profile email must match the signed-in account.');
  }

  const ref = doc(db, 'users', input.uid);
  const existing = await getDoc(ref);

  const payload = {
    uid: input.uid,
    workspaceName: input.workspaceName,
    email: input.email,
    purpose: input.purpose,
    stylePreset: input.stylePreset,
    subscription: input.subscription,
    createdAt: Date.now(),
  };

  if (existing.exists()) {
    throw new Error('A profile already exists for this account.');
  }

  await setDoc(ref, payload);
}
