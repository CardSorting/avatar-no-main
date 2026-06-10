import { Avatar } from '../src/domain/models/Avatar';
import { normalizeAvatarLineage, toStoredAvatar } from '../src/domain/rules/CollectionLineage';
import {
  buildPublicCollectionFromAvatars,
  PUBLIC_COLLECTION_SEED_ROOT_IDS,
  toFirestorePublicCollection,
  type PublicCollection,
} from '../src/domain/rules/PublicCollection';
import { auth, db } from '../src/infrastructure/firebase';
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  orderBy,
  updateDoc,
  arrayUnion,
  arrayRemove,
  increment,
  limit as limitDocs,
  onSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';

function requireSignedInUser() {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in is required for this operation.');
  }
  return user;
}

function isFirestorePermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const maybeFirebaseError = error as { code?: unknown; message?: unknown };
  return maybeFirebaseError.code === 'permission-denied'
    || (typeof maybeFirebaseError.message === 'string'
      && maybeFirebaseError.message.includes('Missing or insufficient permissions'));
}

export interface CommunityPost {
  id: string;
  creatorId?: string;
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
  likedBy?: string[];
  commentsCount?: number;
}

interface CommunityPostLoadOptions {
  maxPosts?: number;
  maxCommentsPerPost?: number;
}

const DEFAULT_COMMUNITY_POST_LIMIT = 150;
const DEFAULT_COMMUNITY_COMMENT_PREVIEW_LIMIT = 20;

const SEED_AVATAR_PREFIX = 'seed-avatar-';
const SEED_FLAG_KEY = 'galx_example_avatars_seeded';
const SEED_COMMUNITY_FLAG_KEY = 'galx_community_posts_seeded';
const SEED_PUBLIC_COLLECTIONS_FLAG_KEY = 'galx_public_collections_seeded';

export type { PublicCollection } from '../src/domain/rules/PublicCollection';

const createSeedAvatars = (): Avatar[] => {
  const now = Date.now();
  const neonCollectionId = 'collection_seed_neon_pilot';
  const vinylCollectionId = 'collection_seed_vinyl_mechanic';

  return [
    {
      id: `${SEED_AVATAR_PREFIX}neon-pilot`,
      imageData: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=600&h=720&fit=crop',
      prompt: 'Vivid cyberpunk pilot profile avatar with neon hair, holographic glow, and cinematic rim lighting',
      createdAt: now - 1000 * 60 * 60 * 2,
      collectionId: neonCollectionId,
    },
    {
      id: `${SEED_AVATAR_PREFIX}neon-pilot-neon-noir`,
      imageData: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=600&h=720&fit=crop',
      prompt: 'Neon noir style edit of cyberpunk pilot avatar with deeper shadows and magenta rim light',
      createdAt: now - 1000 * 60 * 60 * 3,
      parentId: `${SEED_AVATAR_PREFIX}neon-pilot`,
      collectionId: neonCollectionId,
    },
    {
      id: `${SEED_AVATAR_PREFIX}neon-pilot-holo-scan`,
      imageData: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=600&h=720&fit=crop',
      prompt: 'Holographic scanline style edit of cyberpunk pilot avatar with cyan glitch accents',
      createdAt: now - 1000 * 60 * 60 * 4,
      parentId: `${SEED_AVATAR_PREFIX}neon-pilot`,
      collectionId: neonCollectionId,
    },
    {
      id: `${SEED_AVATAR_PREFIX}vinyl-mechanic`,
      imageData: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?q=80&w=600&h=600&fit=crop',
      prompt: 'Cute 3D vinyl toy mechanic avatar with oversized goggles, soft studio light, and collectible character styling',
      createdAt: now - 1000 * 60 * 60 * 8,
      collectionId: vinylCollectionId,
    },
    {
      id: `${SEED_AVATAR_PREFIX}vinyl-mechanic-pastel`,
      imageData: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=600&h=600&fit=crop',
      prompt: 'Pastel matte vinyl toy restyle of mechanic avatar with softer palette and clay highlights',
      createdAt: now - 1000 * 60 * 60 * 9,
      parentId: `${SEED_AVATAR_PREFIX}vinyl-mechanic`,
      collectionId: vinylCollectionId,
    },
    {
      id: `${SEED_AVATAR_PREFIX}retro-ranger`,
      imageData: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?q=80&w=600&h=760&fit=crop',
      prompt: 'Retro anime ranger profile portrait with bold visor silhouette, dithered shading, and vintage sci-fi color palette',
      createdAt: now - 1000 * 60 * 60 * 24,
    },
    {
      id: `${SEED_AVATAR_PREFIX}forest-crystal`,
      imageData: 'https://images.unsplash.com/photo-1518020382113-a7e8fc38eac9?q=80&w=600&h=520&fit=crop',
      prompt: 'Whimsical forest crystal guardian avatar with watercolor texture, soft bloom, and fantasy guild icon composition',
      createdAt: now - 1000 * 60 * 60 * 36,
    },
    {
      id: `${SEED_AVATAR_PREFIX}gold-paladin`,
      imageData: 'https://images.unsplash.com/photo-1552053831-71594a27632d?q=80&w=600&h=720&fit=crop',
      prompt: 'Golden paladin profile artwork with glowing white armor, rune details, volumetric smoke, and heroic lighting',
      createdAt: now - 1000 * 60 * 60 * 48,
    },
    {
      id: `${SEED_AVATAR_PREFIX}astral-scholar`,
      imageData: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=600&h=620&fit=crop',
      prompt: 'Astral scholar avatar with surreal painted textures, luminous symbols, and editorial character portrait framing',
      createdAt: now - 1000 * 60 * 60 * 72,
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

const compactCommunityPost = (
  post: CommunityPost,
  maxCommentsPerPost: number
): CommunityPost => {
  const comments = post.comments ?? [];

  return {
    ...post,
    comments: comments.slice(-maxCommentsPerPost),
    commentsCount: post.commentsCount ?? comments.length,
  };
};

class AvatarStorageService {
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
   * Writes demo posts to Firestore (empty comments on create per security rules).
   * Called once per browser when the feed is empty and a signed-in user loads it.
   */
  private async persistCommunitySeedPosts(
    posts: CommunityPost[],
    creatorId: string
  ): Promise<number> {
    let written = 0;

    for (const post of posts) {
      const ref = doc(db, 'community_posts', post.id);
      const existing = await getDoc(ref);
      if (existing.exists()) continue;

      const seedDoc: CommunityPost = {
        id: post.id,
        title: post.title,
        creatorName: post.creatorName,
        creatorAvatar: post.creatorAvatar,
        creatorTier: post.creatorTier,
        imageUrl: post.imageUrl,
        prompt: post.prompt,
        likesCount: post.likesCount,
        hasLiked: false,
        comments: [],
        tags: post.tags ?? [],
        collection: post.collection,
        createdAt: post.createdAt,
        creatorId,
        likedBy: [],
      };

      await setDoc(ref, seedDoc);
      written += 1;
    }

    return written;
  }

  /**
   * Loads all avatars from Firestore for the signed-in user.
   */
  async getAllAvatars(): Promise<Avatar[]> {
    const user = auth.currentUser;
    if (!user) {
      return [];
    }

    const avatarsRef = collection(db, 'users', user.uid, 'avatars');
    const q = query(avatarsRef, orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    let items = snapshot.docs.map((docSnap) => docSnap.data() as Avatar);

    if (items.length === 0 && !this.hasSeededExampleAvatars()) {
      items = createSeedAvatars();
      for (const avatar of items) {
        await setDoc(doc(db, 'users', user.uid, 'avatars', avatar.id), avatar);
      }
      this.markExampleAvatarsSeeded();
    }

    return normalizeAvatarLineage(items);
  }

  /**
   * Loads avatars that share a batch collection id (parent base + style variants).
   * Requires composite index: collectionId + createdAt on `avatars`.
   */
  async getAvatarsByCollectionId(collectionId: string): Promise<Avatar[]> {
    const user = requireSignedInUser();
    const avatarsRef = collection(db, 'users', user.uid, 'avatars');
    const q = query(
      avatarsRef,
      where('collectionId', '==', collectionId),
      orderBy('createdAt', 'desc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => docSnap.data() as Avatar);
  }

  /**
   * Loads style variants for a parent base avatar id.
   * Requires composite index: parentId + createdAt on `avatars`.
   */
  async getVariantsByParentId(parentId: string): Promise<Avatar[]> {
    const user = requireSignedInUser();
    const avatarsRef = collection(db, 'users', user.uid, 'avatars');
    const q = query(
      avatarsRef,
      where('parentId', '==', parentId),
      orderBy('createdAt', 'desc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => docSnap.data() as Avatar);
  }

  /**
   * Loads a parent-anchored collection: by shared collectionId when indexed,
   * otherwise base document + variants query.
   */
  async getMembersForCollectionRoot(rootId: string): Promise<Avatar[]> {
    const user = requireSignedInUser();
    const rootRef = doc(db, 'users', user.uid, 'avatars', rootId);
    const rootSnap = await getDoc(rootRef);
    const root = rootSnap.exists() ? (rootSnap.data() as Avatar) : null;

    if (root?.collectionId) {
      const byCollectionId = await this.getAvatarsByCollectionId(root.collectionId);
      const merged = root && !byCollectionId.some((avatar) => avatar.id === root.id)
        ? [root, ...byCollectionId]
        : byCollectionId;
      return normalizeAvatarLineage(merged);
    }

    const variants = await this.getVariantsByParentId(rootId);
    return normalizeAvatarLineage(root ? [root, ...variants] : variants);
  }

  /**
   * Live subscription for a parent-anchored collection (collectionId query or parentId variants).
   */
  subscribeMembersForCollectionRoot(
    rootId: string,
    onUpdate: (avatars: Avatar[]) => void,
    onError?: (error: Error) => void
  ): Unsubscribe {
    const user = requireSignedInUser();
    const rootRef = doc(db, 'users', user.uid, 'avatars', rootId);
    const avatarsRef = collection(db, 'users', user.uid, 'avatars');

    let rootAvatar: Avatar | null = null;
    let queryMembers: Avatar[] = [];
    let collectionUnsub: Unsubscribe | null = null;
    let variantsUnsub: Unsubscribe | null = null;

    const publish = () => {
      const merged =
        rootAvatar && !queryMembers.some((avatar) => avatar.id === rootAvatar!.id)
          ? [rootAvatar, ...queryMembers]
          : queryMembers.length > 0
            ? queryMembers
            : rootAvatar
              ? [rootAvatar]
              : [];
      onUpdate(normalizeAvatarLineage(merged));
    };

    const attachQuery = () => {
      collectionUnsub?.();
      variantsUnsub?.();
      collectionUnsub = null;
      variantsUnsub = null;

      if (rootAvatar?.collectionId) {
        const collectionQuery = query(
          avatarsRef,
          where('collectionId', '==', rootAvatar.collectionId),
          orderBy('createdAt', 'desc')
        );
        collectionUnsub = onSnapshot(
          collectionQuery,
          (snapshot) => {
            queryMembers = snapshot.docs.map((docSnap) => docSnap.data() as Avatar);
            publish();
          },
          (error) => onError?.(error)
        );
        return;
      }

      const variantsQuery = query(
        avatarsRef,
        where('parentId', '==', rootId),
        orderBy('createdAt', 'desc')
      );
      variantsUnsub = onSnapshot(
        variantsQuery,
        (snapshot) => {
          queryMembers = snapshot.docs.map((docSnap) => docSnap.data() as Avatar);
          publish();
        },
        (error) => onError?.(error)
      );
    };

    const rootUnsub = onSnapshot(
      rootRef,
      (snapshot) => {
        rootAvatar = snapshot.exists() ? (snapshot.data() as Avatar) : null;
        attachQuery();
        publish();
      },
      (error) => onError?.(error)
    );

    return () => {
      rootUnsub();
      collectionUnsub?.();
      variantsUnsub?.();
    };
  }

  /**
   * Saves or updates a single avatar in Firestore.
   */
  async saveAvatar(avatar: Avatar): Promise<void> {
    const user = requireSignedInUser();
    const stored = normalizeAvatarLineage([avatar])[0];
    await setDoc(doc(db, 'users', user.uid, 'avatars', stored.id), stored, { merge: true });
  }

  /** Batch-persist lineage repairs (Firestore limit: 500 ops per commit). */
  async saveAvatars(avatars: Avatar[]): Promise<void> {
    if (avatars.length === 0) return;

    const user = requireSignedInUser();
    const stored = normalizeAvatarLineage(avatars).map(toStoredAvatar);
    const chunkSize = 400;

    for (let offset = 0; offset < stored.length; offset += chunkSize) {
      const chunk = stored.slice(offset, offset + chunkSize);
      const batch = writeBatch(db);

      for (const avatar of chunk) {
        batch.set(doc(db, 'users', user.uid, 'avatars', avatar.id), avatar, { merge: true });
      }

      await batch.commit();
    }
  }

  /**
   * Deletes a single avatar by ID from Firestore.
   */
  async deleteAvatar(id: string): Promise<void> {
    await this.deleteAvatars([id]);
  }

  /**
   * Deletes multiple avatars in one batch commit (collection cascade deletes).
   */
  async deleteAvatars(ids: string[]): Promise<void> {
    if (ids.length === 0) return;

    const user = requireSignedInUser();
    const uniqueIds = [...new Set(ids)];
    const batch = writeBatch(db);

    for (const id of uniqueIds) {
      batch.delete(doc(db, 'users', user.uid, 'avatars', id));
    }

    await batch.commit();
  }

  /**
   * Clears all avatars for the signed-in user.
   */
  async clearStore(): Promise<void> {
    const user = requireSignedInUser();
    const avatarsRef = collection(db, 'users', user.uid, 'avatars');
    const snapshot = await getDocs(avatarsRef);

    for (const docSnap of snapshot.docs) {
      await deleteDoc(doc(db, 'users', user.uid, 'avatars', docSnap.id));
    }
  }

  /* =========================================================================
     Community Explore Feed Operations
     ========================================================================= */

  /**
   * Loads all community explore posts from the store.
   */
  async getAllCommunityPosts(options: CommunityPostLoadOptions = {}): Promise<CommunityPost[]> {
    const maxPosts = options.maxPosts ?? DEFAULT_COMMUNITY_POST_LIMIT;
    const maxCommentsPerPost = options.maxCommentsPerPost ?? DEFAULT_COMMUNITY_COMMENT_PREVIEW_LIMIT;

    try {
      const postsRef = collection(db, 'community_posts');
      const q = query(postsRef, orderBy('createdAt', 'desc'), limitDocs(maxPosts));
      const snapshot = await getDocs(q);
      let items = snapshot.docs.map((docSnap) =>
        compactCommunityPost(docSnap.data() as CommunityPost, maxCommentsPerPost)
      );

      const user = auth.currentUser;
      const seeds = createSeedCommunityPosts()
        .slice(0, maxPosts)
        .map((post) => compactCommunityPost(post, maxCommentsPerPost));

      if (items.length === 0 && user && !user.isAnonymous && !this.hasSeededCommunityPosts()) {
        try {
          await this.persistCommunitySeedPosts(seeds, user.uid);
          this.markCommunityPostsSeeded();
          const retry = await getDocs(q);
          items = retry.docs.map((docSnap) =>
            compactCommunityPost(docSnap.data() as CommunityPost, maxCommentsPerPost)
          );
        } catch (seedError) {
          if (!isFirestorePermissionError(seedError)) {
            console.warn('Failed to persist community seed posts to Firestore:', seedError);
          }
        }
      }

      if (items.length === 0) {
        items = seeds;
      }

      if (user) {
        const creatorName = `@${(user.displayName || user.email?.split('@')[0] || 'creator').toLowerCase()}`;
        items = items.map((item) => {
          const likedBy = item.likedBy || [];
          return {
            ...item,
            hasLiked: likedBy.includes(user.uid),
            isUserPost:
              item.creatorId === user.uid ||
              item.creatorName.toLowerCase() === creatorName,
          };
        });
      }

      return items;
    } catch (error) {
      if (!isFirestorePermissionError(error)) {
        console.warn('Failed to load community posts from Firestore; falling back to local seeds:', error);
      }
      return createSeedCommunityPosts()
        .slice(0, maxPosts)
        .map((post) => compactCommunityPost(post, maxCommentsPerPost));
    }
  }

  /**
   * Saves or updates a single community post.
   */
  async saveCommunityPost(post: CommunityPost): Promise<void> {
    const user = requireSignedInUser();

    const ref = doc(db, 'community_posts', post.id);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error('Community post already exists. Use like or comment actions instead.');
    }

    const safePost: CommunityPost = {
      ...post,
      creatorId: user.uid,
      likedBy: post.likedBy || (post.hasLiked ? [user.uid] : []),
      likesCount: post.likesCount ?? 0,
      hasLiked: post.hasLiked ?? false,
      comments: post.comments ?? [],
      commentsCount: post.commentsCount ?? (post.comments ?? []).length,
    };

    await setDoc(ref, safePost);
  }

  /**
   * Atomically likes or unlikes a community post in Firestore.
   */
  async likeCommunityPost(postId: string, userId: string, hasLiked: boolean): Promise<void> {
    const user = requireSignedInUser();
    if (user.uid !== userId) {
      throw new Error('Cannot like posts on behalf of another user.');
    }
    const docRef = doc(db, 'community_posts', postId);
    const incrementVal = hasLiked ? 1 : -1;
    await updateDoc(docRef, {
      likesCount: increment(incrementVal),
      likedBy: hasLiked ? arrayUnion(userId) : arrayRemove(userId),
    });
  }

  /**
   * Atomically appends a comment to a community post in Firestore.
   */
  async addCommunityComment(
    postId: string,
    comment: { id: string; author: string; text: string; timestamp: number }
  ): Promise<void> {
    requireSignedInUser();
    const docRef = doc(db, 'community_posts', postId);
    await updateDoc(docRef, {
      comments: arrayUnion(comment),
      commentsCount: increment(1),
    });
  }

  /**
   * Deletes a community post by ID.
   */
  async deleteCommunityPost(id: string): Promise<void> {
    requireSignedInUser();
    await deleteDoc(doc(db, 'community_posts', id));
  }

  /* =========================================================================
     Public collections (multi-avatar trees on Discover)
     ========================================================================= */

  private createSeedPublicCollections(): PublicCollection[] {
    const avatars = createSeedAvatars();
    const collections: PublicCollection[] = [];

    for (const rootId of PUBLIC_COLLECTION_SEED_ROOT_IDS) {
      const built = buildPublicCollectionFromAvatars(rootId, avatars, {
        creatorId: 'galx-seed',
        creatorName: '@galx_studio',
        creatorAvatar:
          'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
        creatorTier: 'STUDIO PRO',
        tags: ['variant_collection', 'showcase'],
      });
      if (built) {
        collections.push({
          ...built,
          likesCount: built.memberCount * 40,
          likedBy: [],
          hasLiked: false,
        });
      }
    }

    return collections;
  }

  private hasSeededPublicCollections(): boolean {
    try {
      return localStorage.getItem(SEED_PUBLIC_COLLECTIONS_FLAG_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private markPublicCollectionsSeeded(): void {
    try {
      localStorage.setItem(SEED_PUBLIC_COLLECTIONS_FLAG_KEY, 'true');
    } catch {
      // Ignore
    }
  }

  private async persistPublicCollectionSeeds(
    collections: PublicCollection[],
    creatorId: string
  ): Promise<number> {
    let written = 0;

    for (const collection of collections) {
      const ref = doc(db, 'public_collections', collection.id);
      const existing = await getDoc(ref);
      if (existing.exists()) continue;

      await setDoc(ref, {
        ...toFirestorePublicCollection(collection),
        creatorId,
        likedBy: [],
        likesCount: collection.likesCount,
      });
      written += 1;
    }

    return written;
  }

  async getAllPublicCollections(maxItems = 80): Promise<PublicCollection[]> {
    try {
      const ref = collection(db, 'public_collections');
      const q = query(ref, orderBy('updatedAt', 'desc'), limitDocs(maxItems));
      const snapshot = await getDocs(q);
      let items = snapshot.docs.map(
        (docSnap) => docSnap.data() as PublicCollection
      );

      const seeds = this.createSeedPublicCollections();
      const user = auth.currentUser;

      if (items.length === 0 && user && !user.isAnonymous && !this.hasSeededPublicCollections()) {
        try {
          await this.persistPublicCollectionSeeds(seeds, user.uid);
          this.markPublicCollectionsSeeded();
          const retry = await getDocs(q);
          items = retry.docs.map((docSnap) => docSnap.data() as PublicCollection);
        } catch (seedError) {
          if (!isFirestorePermissionError(seedError)) {
            console.warn('Failed to persist public collection seeds:', seedError);
          }
        }
      }

      if (items.length === 0) {
        items = seeds;
      }

      if (user) {
        items = items.map((item) => ({
          ...item,
          hasLiked: (item.likedBy ?? []).includes(user.uid),
        }));
      }

      return items;
    } catch (error) {
      if (!isFirestorePermissionError(error)) {
        console.warn('Failed to load public collections; using local seeds:', error);
      }
      return this.createSeedPublicCollections();
    }
  }

  async getPublicCollectionById(collectionId: string): Promise<PublicCollection | null> {
    try {
      const ref = doc(db, 'public_collections', collectionId);
      const snapshot = await getDoc(ref);
      if (!snapshot.exists()) {
        const fallback = this.createSeedPublicCollections().find(
          (entry) => entry.id === collectionId
        );
        return fallback ?? null;
      }

      const item = snapshot.data() as PublicCollection;
      const user = auth.currentUser;
      if (!user) return item;

      return {
        ...item,
        hasLiked: (item.likedBy ?? []).includes(user.uid),
      };
    } catch (error) {
      if (!isFirestorePermissionError(error)) {
        console.warn('Failed to load public collection:', error);
      }
      return (
        this.createSeedPublicCollections().find((entry) => entry.id === collectionId) ??
        null
      );
    }
  }

  async getPublishedCollectionRootIdsForUser(userId: string): Promise<string[]> {
    try {
      const ref = collection(db, 'public_collections');
      const q = query(
        ref,
        where('creatorId', '==', userId),
        orderBy('updatedAt', 'desc'),
        limitDocs(100)
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map((docSnap) => {
        const data = docSnap.data() as PublicCollection;
        return data.rootId || data.id;
      });
    } catch (error) {
      if (!isFirestorePermissionError(error)) {
        console.warn('Failed to load published collection ids:', error);
      }
      return [];
    }
  }

  async savePublicCollection(
    collection: PublicCollection
  ): Promise<'created' | 'updated'> {
    const user = requireSignedInUser();
    const ref = doc(db, 'public_collections', collection.id);
    const existing = await getDoc(ref);
    const payload = toFirestorePublicCollection(collection);
    const now = Date.now();

    if (existing.exists()) {
      const existingData = existing.data() as PublicCollection;
      if (existingData.creatorId !== user.uid) {
        throw new Error('Only the original publisher can update this public collection.');
      }

      await updateDoc(ref, {
        title: payload.title,
        subtitle: payload.subtitle,
        coverImageUrl: payload.coverImageUrl,
        members: payload.members,
        memberCount: payload.memberCount,
        variantCount: payload.variantCount,
        tags: payload.tags,
        creatorName: payload.creatorName,
        creatorAvatar: payload.creatorAvatar,
        creatorTier: payload.creatorTier,
        updatedAt: now,
        ...(payload.studioCollectionId
          ? { studioCollectionId: payload.studioCollectionId }
          : {}),
      });
      return 'updated';
    }

    await setDoc(ref, {
      ...payload,
      creatorId: user.uid,
      likedBy: [user.uid],
      likesCount: payload.likesCount ?? 1,
      createdAt: payload.createdAt ?? now,
      updatedAt: now,
    });
    return 'created';
  }

  async likePublicCollection(
    collectionId: string,
    userId: string,
    hasLiked: boolean
  ): Promise<void> {
    const user = requireSignedInUser();
    if (user.uid !== userId) {
      throw new Error('Cannot like collections on behalf of another user.');
    }

    const docRef = doc(db, 'public_collections', collectionId);
    const incrementVal = hasLiked ? 1 : -1;
    await updateDoc(docRef, {
      likesCount: increment(incrementVal),
      likedBy: hasLiked ? arrayUnion(userId) : arrayRemove(userId),
      updatedAt: Date.now(),
    });
  }
}

// Export a singleton instance
export const avatarStorage = new AvatarStorageService();
