import { useState } from 'react';
import { Avatar } from '../types';
import { CommunityPost } from '../components/saas/CommunityFeedPage';

export const useCommunityFeed = (
  workspaceName: string,
  planName: string,
  onPostSharedSuccess?: () => void,
  onTriggerError?: (msg: string) => void
) => {
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([
    {
      id: 'post-cyber-detective',
      creatorName: '@neon_dreamer',
      creatorAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO CREATOR',
      imageUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=400&h=400&fit=crop',
      prompt: 'Vivid portrait of a cyberpunk female pilot, neon pink hair, mechanical traits, holographic projections, anime cell-shaded overlay',
      likesCount: 142,
      hasLiked: false,
      comments: [
        { id: 'c1', author: 'pixel_monk', text: 'The neon hair is absolutely glowing! Perfect output.', timestamp: Date.now() - 3600 * 1000 },
        { id: 'c2', author: 'hologram_art', text: 'Instantly remixed this. Fits my sci-fi theme perfectly.', timestamp: Date.now() - 1200 * 1000 }
      ],
      tags: ['#cyberpunk', '#neonpink', '#anime', '#scifi'],
      createdAt: Date.now() - 12 * 3600 * 1000
    },
    {
      id: 'post-clay-mechanic',
      creatorName: '@clay_sculptor',
      creatorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=150&h=150&fit=crop',
      creatorTier: 'CREATIVE MASTER',
      imageUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?q=80&w=400&h=400&fit=crop',
      prompt: 'Bubbly 3D vinyl toy character, cute stylized mechanic boy with circular goggles and leather details, soft pastel studio lighting',
      likesCount: 94,
      hasLiked: false,
      comments: [
        { id: 'c3', author: 'toy_collector_x', text: 'Omg this looks like a real designer vinyl toy!', timestamp: Date.now() - 24 * 3600 * 1000 }
      ],
      tags: ['#clay', '#3dtoy', '#cute', '#vinyl'],
      createdAt: Date.now() - 2 * 24 * 3600 * 1000
    },
    {
      id: 'post-retro-comic',
      creatorName: '@retro_shutter',
      creatorAvatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=150&h=150&fit=crop',
      creatorTier: 'STUDIO PRO',
      imageUrl: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?q=80&w=400&h=400&fit=crop',
      prompt: 'A classic 1980s retro anime manga print illustration, stylish cyberpunk ranger wearing huge glowing visor, high contrast dithered pixel shading',
      likesCount: 201,
      hasLiked: false,
      comments: [
        { id: 'c4', author: 'retro_monk', text: 'Getting heavy Akira energy here. Visor color is pristine.', timestamp: Date.now() - 3 * 24 * 3600 * 1000 },
        { id: 'c5', author: 'manga_lord', text: 'How do you structure the dither shading block so cleanly?', timestamp: Date.now() - 36 * 3600 * 1000 }
      ],
      tags: ['#vintageanime', '#manga', '#1980s', '#visor'],
      createdAt: Date.now() - 4 * 24 * 3600 * 1000
    }
  ]);

  const likePost = (postId: string) => {
    setCommunityPosts(prev => prev.map(post => {
      if (post.id === postId) {
        const toggled = !post.hasLiked;
        return {
          ...post,
          hasLiked: toggled,
          likesCount: toggled ? post.likesCount + 1 : post.likesCount - 1
        };
      }
      return post;
    }));
  };

  const addComment = (postId: string, commentText: string) => {
    const authorNickname = `@${workspaceName.toLowerCase().replace(/\s+/g, '_')}`;
    setCommunityPosts(prev => prev.map(post => {
      if (post.id === postId) {
        return {
          ...post,
          comments: [
            ...post.comments,
            {
              id: `c-user-${Date.now()}-${Math.random()}`,
              author: authorNickname,
              text: commentText,
              timestamp: Date.now()
            }
          ]
        };
      }
      return post;
    }));
  };

  const shareToFeed = (avatar: Avatar) => {
    const postMockId = `user-${avatar.id}`;
    if (communityPosts.some(p => p.id === postMockId)) {
      if (onTriggerError) {
        onTriggerError("This avatar has already been pinned to Community Explore Showroom!");
      }
      return;
    }

    const brandNewPost: CommunityPost = {
      id: postMockId,
      creatorName: `@${workspaceName.toLowerCase().replace(/\s+/g, '_')}`,
      creatorAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
      creatorTier: planName.toUpperCase(),
      imageUrl: avatar.imageData,
      prompt: avatar.prompt,
      likesCount: 1, // Self-like to initialize nicely
      hasLiked: true,
      comments: [],
      tags: ['#remixed_character', '#createdon_galx', '#artist_showcase'],
      createdAt: Date.now(),
      isUserPost: true
    };

    setCommunityPosts(prev => [brandNewPost, ...prev]);
    if (onPostSharedSuccess) {
      onPostSharedSuccess();
    }
  };

  return {
    communityPosts,
    likePost,
    addComment,
    shareToFeed
  };
};
