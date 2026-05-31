/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Adapter contract — pure interface, no implementation

import { SaasSubscription } from '../../domain/models/UserProfile';

export interface ISaasStorageService {
  getSubscription(): Promise<SaasSubscription | null>;
  saveSubscription(subscription: SaasSubscription): Promise<void>;
  clear(): Promise<void>;
}