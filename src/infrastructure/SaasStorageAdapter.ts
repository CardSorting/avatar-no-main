/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Adapter — wraps localStorage for SaaS state

import { ISaasStorageService } from './contracts/ISaasStorageService';
import { SaasSubscription } from '../domain/models/UserProfile';

const SAAS_KEY = 'nanobanana_saas_data';

export class SaasStorageAdapter implements ISaasStorageService {
  async getSubscription(): Promise<SaasSubscription | null> {
    try {
      const cached = localStorage.getItem(SAAS_KEY);
      if (!cached) return null;
      const parsed = JSON.parse(cached);
      if (parsed && parsed.subscription) {
        return parsed.subscription as SaasSubscription;
      }
      return null;
    } catch {
      return null;
    }
  }

  async saveSubscription(subscription: SaasSubscription): Promise<void> {
    try {
      const existing = localStorage.getItem(SAAS_KEY);
      const data = existing ? JSON.parse(existing) : {};
      data.subscription = subscription;
      localStorage.setItem(SAAS_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to persist SaaS state to localStorage:', e);
    }
  }

  async clear(): Promise<void> {
    localStorage.removeItem(SAAS_KEY);
  }
}