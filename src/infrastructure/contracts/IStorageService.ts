/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Adapter contract — pure interface, no implementation

import { Avatar } from '../../domain/models/Avatar';

export interface IStorageService {
  getAllAvatars(): Promise<Avatar[]>;
  saveAvatar(avatar: Avatar): Promise<void>;
  deleteAvatar(id: string): Promise<void>;
  clearStore(): Promise<void>;
}