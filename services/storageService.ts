import { Avatar } from '../types';

export interface CommunityPost {
  id: string;
  title: string;
  creatorName: string;
  creatorAvatar: string;
  creatorTier: string;
  imageUrl: string;
  prompt: string;
  likesCount: number;
  hasLiked: boolean;
  comments: { id: string; author: string; text: string; timestamp: number }[];
  tags: string[];
  collection: string;
  createdAt: number;
  isUserPost?: boolean;
  hasSaved?: boolean;
}

const DB_NAME = 'NanoBananaDB';
const STORE_NAME = 'avatars';
const COMMUNITY_STORE_NAME = 'community_posts';
const DB_VERSION = 2;
const SEED_AVATAR_PREFIX = 'seed-avatar-';
const SEED_FLAG_KEY = 'galx_example_avatars_seeded';
const SEED_COMMUNITY_FLAG_KEY = 'galx_community_posts_seeded';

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

const createSeedCommunityPosts = (): CommunityPost[] => {
  const now = Date.now();
  return [
    {
      id: 'g-1',
      title: 'Neon Cyberpunk Pilot',
      creatorName: '@neon_dreamer',
      creatorAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=400&h=520&fit=crop',
      prompt: 'Vivid portrait of a cyberpunk female pilot, neon pink hair, mechanical traits, holographic projections',
      likesCount: 245,
      hasLiked: false,
      comments: [
        { id: 'c-g1-1', author: 'pixel_monk', text: 'The neon hair is absolutely glowing! Perfect output.', timestamp: now - 3600 * 1000 },
        { id: 'c-g1-2', author: 'hologram_art', text: 'Instantly remixed this. Fits my sci-fi theme perfectly.', timestamp: now - 1200 * 1000 }
      ],
      tags: ['cyberpunk', 'neon', 'scifi'],
      collection: 'Cyberpunk',
      createdAt: now - 2 * 3600 * 1000
    },
    {
      id: 'g-2',
      title: 'Clay Mechanic Boy',
      creatorName: '@clay_sculptor',
      creatorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?q=80&w=400&h=400&fit=crop',
      prompt: 'Bubbly 3D vinyl toy character, cute stylized mechanic boy with circular goggles',
      likesCount: 189,
      hasLiked: false,
      comments: [
        { id: 'c-g2-1', author: 'toy_collector_x', text: 'Looks like a real designer vinyl toy! Love the gloss.', timestamp: now - 5 * 3600 * 1000 }
      ],
      tags: ['clay', '3dtoy', 'cute'],
      collection: '3D Art',
      createdAt: now - 5 * 3600 * 1000
    },
    {
      id: 'g-3',
      title: 'Retro Anime Ranger',
      creatorName: '@retro_shutter',
      creatorAvatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=150&h=150&fit=crop',
      creatorTier: 'STUDIO PRO',
      imageUrl: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?q=80&w=400&h=580&fit=crop',
      prompt: 'Classic 1980s retro anime manga illustration, cyberpunk ranger with glowing visor',
      likesCount: 312,
      hasLiked: false,
      comments: [],
      tags: ['anime', 'manga', 'retro'],
      collection: 'Anime',
      createdAt: now - 24 * 3600 * 1000
    },
    {
      id: 'g-4',
      title: 'Watercolor Forest Elf',
      creatorName: '@watercolor_mystic',
      creatorAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1518020382113-a7e8fc38eac9?q=80&w=400&h=300&fit=crop',
      prompt: 'Whimsical watercolor illustration, forest elf princess on a magic crystal',
      likesCount: 156,
      hasLiked: false,
      comments: [],
      tags: ['watercolor', 'elf', 'fantasy'],
      collection: 'Watercolor',
      createdAt: now - 12 * 3600 * 1000
    },
    {
      id: 'g-5',
      title: 'Golden Paladin',
      creatorName: '@paladipixel',
      creatorAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1552053831-71594a27632d?q=80&w=400&h=500&fit=crop',
      prompt: 'Heroic golden paladin in glowing white armor, Norse rune engravings',
      likesCount: 221,
      hasLiked: false,
      comments: [],
      tags: ['fantasy', 'armor', 'cinematic'],
      collection: 'Fantasy',
      createdAt: now - 48 * 3600 * 1000
    },
    {
      id: 'g-6',
      title: 'Vaporwave Singer',
      creatorName: '@gravity_hacker',
      creatorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&h=150&fit=crop',
      creatorTier: 'STUDIO PRO',
      imageUrl: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=400&h=380&fit=crop',
      prompt: 'Glitch-art vaporwave singer with purple chrome sunglasses, holographic projections',
      likesCount: 298,
      hasLiked: false,
      comments: [],
      tags: ['vaporwave', 'glitch', 'neon'],
      collection: 'Cyberpunk',
      createdAt: now - 72 * 3600 * 1000
    },
    {
      id: 'g-7',
      title: 'Moonlit Shrine Guardian',
      creatorName: '@miko_maker',
      creatorAvatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?q=80&w=400&h=520&fit=crop',
      prompt: 'Anime shrine guardian with fox-mask ornaments, moonlit fabric folds, luminous ink details',
      likesCount: 264,
      hasLiked: false,
      comments: [],
      tags: ['anime', 'guardian', 'moonlight'],
      collection: 'Anime',
      createdAt: now - 96 * 3600 * 1000
    },
    {
      id: 'g-8',
      title: 'Tiny Astral Courier',
      creatorName: '@orbitalsketch',
      creatorAvatar: 'https://images.unsplash.com/photo-1527980965255-d3b416303d12?q=80&w=150&h=150&fit=crop',
      creatorTier: 'STUDIO PRO',
      imageUrl: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?q=80&w=400&h=500&fit=crop',
      prompt: 'Cute 3D courier mascot with star satchel, toy-like silhouette, soft studio lighting',
      likesCount: 178,
      hasLiked: false,
      comments: [],
      tags: ['3dtoy', 'space', 'mascot'],
      collection: '3D Art',
      createdAt: now - 96 * 3600 * 1000
    },
    {
      id: 'g-9',
      title: 'Ink Bloom Witch',
      creatorName: '@brushspell',
      creatorAvatar: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1490750967868-88aa4486c946?q=80&w=400&h=560&fit=crop',
      prompt: 'Watercolor witch avatar with botanical cloak, ink blooms, soft transparent pigment edges',
      likesCount: 203,
      hasLiked: false,
      comments: [],
      tags: ['watercolor', 'witch', 'botanical'],
      collection: 'Watercolor',
      createdAt: now - 120 * 3600 * 1000
    },
    {
      id: 'g-10',
      title: 'Obsidian Dragon Knight',
      creatorName: '@forge_lore',
      creatorAvatar: 'https://images.unsplash.com/photo-1507591064344-4c6ce005b128?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af2176?q=80&w=400&h=520&fit=crop',
      prompt: 'Dark fantasy dragon knight, obsidian armor, ember-lit cape, cinematic crest design',
      likesCount: 336,
      hasLiked: false,
      comments: [],
      tags: ['fantasy', 'dragon', 'armor'],
      collection: 'Fantasy',
      createdAt: now - 144 * 3600 * 1000
    },
    {
      id: 'g-11',
      title: 'Chrome Alley Hacker',
      creatorName: '@cipherghost',
      creatorAvatar: 'https://images.unsplash.com/photo-1502823403499-6ccfcf4fb453?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?q=80&w=400&h=460&fit=crop',
      prompt: 'Cyberpunk hacker portrait in rain-gloss alley, chrome jacket, terminal light reflections',
      likesCount: 287,
      hasLiked: false,
      comments: [],
      tags: ['cyberpunk', 'hacker', 'chrome'],
      collection: 'Cyberpunk',
      createdAt: now - 168 * 3600 * 1000
    },
    {
      id: 'g-12',
      title: 'Porcelain Cloud Dancer',
      creatorName: '@softvolume',
      creatorAvatar: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?q=80&w=150&h=150&fit=crop',
      creatorTier: 'STUDIO PRO',
      imageUrl: 'https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?q=80&w=400&h=500&fit=crop',
      prompt: 'Elegant 3D porcelain dancer avatar floating through clouds, glossy toy finish',
      likesCount: 147,
      hasLiked: false,
      comments: [],
      tags: ['3dtoy', 'porcelain', 'clouds'],
      collection: '3D Art',
      createdAt: now - 168 * 3600 * 1000
    },
    {
      id: 'g-13',
      title: 'Sunblade Cartographer',
      creatorName: '@mapmage',
      creatorAvatar: 'https://images.unsplash.com/photo-1544723795-3fb6469f5b39?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?q=80&w=400&h=560&fit=crop',
      prompt: 'Fantasy cartographer hero with glowing map tattoos, brass compass halo, explorer cloak',
      likesCount: 192,
      hasLiked: false,
      comments: [],
      tags: ['fantasy', 'map', 'explorer'],
      collection: 'Fantasy',
      createdAt: now - 192 * 3600 * 1000
    },
    {
      id: 'g-14',
      title: 'Rain Garden Poet',
      creatorName: '@paperlantern',
      creatorAvatar: 'https://images.unsplash.com/photo-1520813792240-56fc4a3765a7?q=80&w=150&h=150&fit=crop',
      creatorTier: 'STUDIO PRO',
      imageUrl: 'https://images.unsplash.com/photo-1493246507139-91e8fad9978e?q=80&w=400&h=520&fit=crop',
      prompt: 'Soft watercolor poet avatar in rain garden, translucent umbrella, gentle blue-green wash',
      likesCount: 169,
      hasLiked: false,
      comments: [],
      tags: ['watercolor', 'rain', 'poet'],
      collection: 'Watercolor',
      createdAt: now - 216 * 3600 * 1000
    },
    {
      id: 'g-15',
      title: 'Circuit Idol Unit',
      creatorName: '@idolbyte',
      creatorAvatar: 'https://images.unsplash.com/photo-1547425260-76bcadfb4f2c?q=80&w=150&h=150&fit=crop',
      creatorTier: 'STUDIO PRO',
      imageUrl: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?q=80&w=400&h=520&fit=crop',
      prompt: 'High-energy anime idol avatar with circuit-pattern jacket, stage lights, electric smile',
      likesCount: 318,
      hasLiked: false,
      comments: [],
      tags: ['anime', 'idol', 'stage'],
      collection: 'Anime',
      createdAt: now - 240 * 3600 * 1000
    },
    {
      id: 'g-16',
      title: 'Low-Poly Grove Sprite',
      creatorName: '@polybean',
      creatorAvatar: 'https://images.unsplash.com/photo-1499996860823-5214fcc65f8f?q=80&w=150&h=150&fit=crop',
      creatorTier: 'STUDIO PRO',
      imageUrl: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?q=80&w=400&h=500&fit=crop',
      prompt: 'Low-poly 3D grove sprite with leaf cape, rounded toy proportions, collectible pose',
      likesCount: 132,
      hasLiked: false,
      comments: [],
      tags: ['3dtoy', 'sprite', 'forest'],
      collection: '3D Art',
      createdAt: now - 264 * 3600 * 1000
    },
    {
      id: 'g-17',
      title: 'Signal Ronin',
      creatorName: '@neon_katana',
      creatorAvatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=150&h=150&fit=crop',
      creatorTier: 'STUDIO PRO',
      imageUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?q=80&w=400&h=500&fit=crop',
      prompt: 'Cyberpunk ronin avatar with signal-scrambled armor, green visor, rain and neon signage',
      likesCount: 276,
      hasLiked: false,
      comments: [],
      tags: ['cyberpunk', 'ronin', 'neon'],
      collection: 'Cyberpunk',
      createdAt: now - 288 * 3600 * 1000
    },
    {
      id: 'g-18',
      title: 'Crystal Orchard Healer',
      creatorName: '@aetherbloom',
      creatorAvatar: 'https://images.unsplash.com/photo-1512316609839-ce289d3eba0a?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1497250681960-ef046c08a56e?q=80&w=400&h=520&fit=crop',
      prompt: 'Fantasy healer avatar with crystal orchard staff, luminous fruit charms, embroidered robe',
      likesCount: 238,
      hasLiked: false,
      comments: [],
      tags: ['fantasy', 'healer', 'crystal'],
      collection: 'Fantasy',
      createdAt: now - 336 * 3600 * 1000
    }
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
      // Ignore storage restrictions
    }
  }

  private hasSeededCommunityPosts(): boolean {
    try {
      return localStorage.getItem(SEED_COMMUNITY_FLAG_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private markCommunityPostsSeeded(): void {
    try {
      localStorage.setItem(SEED_COMMUNITY_FLAG_KEY, 'true');
    } catch {
      // Ignore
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
          if (!db.objectStoreNames.contains(COMMUNITY_STORE_NAME)) {
            db.createObjectStore(COMMUNITY_STORE_NAME, { keyPath: 'id' });
          }
        };

        request.onsuccess = (event) => {
          this.db = (event.target as IDBOpenDBRequest).result;
          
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

  /* =========================================================================
     Community Explore Feed Operations
     ========================================================================= */

  /**
   * Loads all community explore posts from the store.
   */
  async getAllCommunityPosts(): Promise<CommunityPost[]> {
    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(COMMUNITY_STORE_NAME, 'readwrite');
        const store = tx.objectStore(COMMUNITY_STORE_NAME);
        const request = store.getAll();

        request.onsuccess = () => {
          let items = request.result as CommunityPost[];

          if (items.length === 0 && !this.hasSeededCommunityPosts()) {
            items = createSeedCommunityPosts();
            items.forEach((post) => store.put(post));
            this.markCommunityPostsSeeded();
          }

          // Sort by creation date (newest first)
          items.sort((a, b) => b.createdAt - a.createdAt);
          resolve(items);
        };

        request.onerror = () => reject(request.error);
      });
    } catch (error) {
      console.error("Storage Error (getAllCommunityPosts):", error);
      return [];
    }
  }

  /**
   * Saves or updates a single community post.
   */
  async saveCommunityPost(post: CommunityPost): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(COMMUNITY_STORE_NAME, 'readwrite');
      const store = tx.objectStore(COMMUNITY_STORE_NAME);
      const request = store.put(post);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Deletes a community post by ID.
   */
  async deleteCommunityPost(id: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(COMMUNITY_STORE_NAME, 'readwrite');
      const store = tx.objectStore(COMMUNITY_STORE_NAME);
      const request = store.delete(id);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

// Export a singleton instance
export const avatarStorage = new AvatarStorageService();
