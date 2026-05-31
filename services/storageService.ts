import { Avatar } from '../types';

const DB_NAME = 'NanoBananaDB';
const STORE_NAME = 'avatars';
const DB_VERSION = 1;
const SEED_AVATAR_PREFIX = 'seed-avatar-';
const SEED_FLAG_KEY = 'galx_example_avatars_seeded';

const createSeedAvatars = (): Avatar[] => {
  const now = Date.now();

  return [
    {
      id: `${SEED_AVATAR_PREFIX}neon-pilot`,
      imageData: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=600&h=720&fit=crop',
      prompt: 'Vivid cyberpunk pilot profile avatar with neon hair, holographic glow, and cinematic rim lighting',
      createdAt: now - 1000 * 60 * 60 * 2,
      category: 'Showcase',
    },
    {
      id: `${SEED_AVATAR_PREFIX}vinyl-mechanic`,
      imageData: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?q=80&w=600&h=600&fit=crop',
      prompt: 'Cute 3D vinyl toy mechanic avatar with oversized goggles, soft studio light, and collectible character styling',
      createdAt: now - 1000 * 60 * 60 * 8,
      category: 'Favorites',
    },
    {
      id: `${SEED_AVATAR_PREFIX}retro-ranger`,
      imageData: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?q=80&w=600&h=760&fit=crop',
      prompt: 'Retro anime ranger profile portrait with bold visor silhouette, dithered shading, and vintage sci-fi color palette',
      createdAt: now - 1000 * 60 * 60 * 24,
      category: 'Challenge Builds',
    },
    {
      id: `${SEED_AVATAR_PREFIX}forest-crystal`,
      imageData: 'https://images.unsplash.com/photo-1518020382113-a7e8fc38eac9?q=80&w=600&h=520&fit=crop',
      prompt: 'Whimsical forest crystal guardian avatar with watercolor texture, soft bloom, and fantasy guild icon composition',
      createdAt: now - 1000 * 60 * 60 * 36,
      category: 'Remixes',
    },
    {
      id: `${SEED_AVATAR_PREFIX}gold-paladin`,
      imageData: 'https://images.unsplash.com/photo-1552053831-71594a27632d?q=80&w=600&h=720&fit=crop',
      prompt: 'Golden paladin profile artwork with glowing white armor, rune details, volumetric smoke, and heroic lighting',
      createdAt: now - 1000 * 60 * 60 * 48,
      category: 'Showcase',
    },
    {
      id: `${SEED_AVATAR_PREFIX}astral-scholar`,
      imageData: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=600&h=620&fit=crop',
      prompt: 'Astral scholar avatar with surreal painted textures, luminous symbols, and editorial character portrait framing',
      createdAt: now - 1000 * 60 * 60 * 72,
      category: 'Drafts',
    },
  ];
};

class AvatarStorageService {
  private db: IDBDatabase | null = null;
  private connectionPromise: Promise<IDBDatabase> | null = null;

  private hasSeededExampleAvatars(): boolean {
    try {
      return localStorage.getItem(SEED_FLAG_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private markExampleAvatarsSeeded(): void {
    try {
      localStorage.setItem(SEED_FLAG_KEY, 'true');
    } catch {
      // Ignore storage restrictions; IndexedDB will still hold the seeded avatars.
    }
  }

  /**
   * Initializes or returns the existing database connection.
   * Implements a Singleton pattern to prevent multiple open connections.
   */
  private async getDB(): Promise<IDBDatabase> {
    if (this.db) return this.db;

    if (!this.connectionPromise) {
      this.connectionPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) {
          reject(new Error("IndexedDB is not supported in this browser."));
          return;
        }

        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };

        request.onsuccess = (event) => {
          this.db = (event.target as IDBOpenDBRequest).result;
          
          // Handle connection closing unexpectedly
          this.db.onversionchange = () => {
            this.db?.close();
            this.db = null;
            this.connectionPromise = null;
          };
          
          resolve(this.db);
        };

        request.onerror = (event) => {
          this.connectionPromise = null;
          reject(new Error(`Failed to open database: ${(event.target as IDBOpenDBRequest).error?.message}`));
        };
      });
    }

    return this.connectionPromise;
  }

  /**
   * Loads all avatars from the store.
   */
  async getAllAvatars(): Promise<Avatar[]> {
    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onsuccess = () => {
          let items = request.result as Avatar[];

          if (items.length === 0 && !this.hasSeededExampleAvatars()) {
            items = createSeedAvatars();
            items.forEach((avatar) => store.put(avatar));
            this.markExampleAvatarsSeeded();
          }

          // Sort by creation date (newest first)
          items.sort((a, b) => b.createdAt - a.createdAt);
          resolve(items);
        };

        request.onerror = () => reject(request.error);
      });
    } catch (error) {
      console.error("Storage Error (getAll):", error);
      return [];
    }
  }

  /**
   * Saves or updates a single avatar.
   */
  async saveAvatar(avatar: Avatar): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.put(avatar);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Deletes a single avatar by ID.
   */
  async deleteAvatar(id: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.delete(id);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  /**
   * Clears the entire store.
   */
  async clearStore(): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.clear();

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

// Export a singleton instance
export const avatarStorage = new AvatarStorageService();
