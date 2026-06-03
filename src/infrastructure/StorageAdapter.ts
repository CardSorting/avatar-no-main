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

  async getAvatarsByCollectionId(collectionId: string): Promise<Avatar[]> {
    return avatarStorage.getAvatarsByCollectionId(collectionId);
  }

  async getVariantsByParentId(parentId: string): Promise<Avatar[]> {
    return avatarStorage.getVariantsByParentId(parentId);
  }

  async getMembersForCollectionRoot(rootId: string): Promise<Avatar[]> {
    return avatarStorage.getMembersForCollectionRoot(rootId);
  }

  subscribeMembersForCollectionRoot(
    rootId: string,
    onUpdate: (avatars: Avatar[]) => void,
    onError?: (error: Error) => void
  ): () => void {
    return avatarStorage.subscribeMembersForCollectionRoot(rootId, onUpdate, onError);
  }

  async saveAvatar(avatar: Avatar): Promise<void> {
    return avatarStorage.saveAvatar(avatar);
  }

  async saveAvatars(avatars: Avatar[]): Promise<void> {
    return avatarStorage.saveAvatars(avatars);
  }

  async deleteAvatar(id: string): Promise<void> {
    return avatarStorage.deleteAvatar(id);
  }

  async deleteAvatars(ids: string[]): Promise<void> {
    return avatarStorage.deleteAvatars(ids);
  }

  async clearStore(): Promise<void> {
    return avatarStorage.clearStore();
  }
}