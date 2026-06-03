/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Adapter contract — pure interface, no implementation

import { Avatar } from '../../domain/models/Avatar';

export interface IStorageService {
  getAllAvatars(): Promise<Avatar[]>;
  getAvatarsByCollectionId(collectionId: string): Promise<Avatar[]>;
  getVariantsByParentId(parentId: string): Promise<Avatar[]>;
  getMembersForCollectionRoot(rootId: string): Promise<Avatar[]>;
  subscribeMembersForCollectionRoot(
    rootId: string,
    onUpdate: (avatars: Avatar[]) => void,
    onError?: (error: Error) => void
  ): () => void;
  saveAvatar(avatar: Avatar): Promise<void>;
  saveAvatars(avatars: Avatar[]): Promise<void>;
  deleteAvatar(id: string): Promise<void>;
  deleteAvatars(ids: string[]): Promise<void>;
  clearStore(): Promise<void>;
}