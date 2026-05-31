/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Adapter — wraps Firestore-backed storage, depends on IStorageService contract

import { Avatar } from '../domain/models/Avatar';
import { IStorageService } from './contracts/IStorageService';
import { avatarStorage } from '../../services/storageService';

export class StorageAdapter implements IStorageService {
  async getAllAvatars(): Promise<Avatar[]> {
    return avatarStorage.getAllAvatars();
  }

  async saveAvatar(avatar: Avatar): Promise<void> {
    return avatarStorage.saveAvatar(avatar);
  }

  async deleteAvatar(id: string): Promise<void> {
    return avatarStorage.deleteAvatar(id);
  }

  async clearStore(): Promise<void> {
    return avatarStorage.clearStore();
  }
}