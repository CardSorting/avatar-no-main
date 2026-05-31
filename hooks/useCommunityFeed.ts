import { useState, useEffect } from 'react';
import { Avatar } from '../types';
import { avatarStorage, CommunityPost } from '../services/storageService';

export const useCommunityFeed = (
  workspaceName: string,
  planName: string,
  onPostSharedSuccess?: () => void,
  onTriggerError?: (msg: string) => void
) => {
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);

  useEffect(() => {
    const fetchPosts = async () => {
      try {
        const items = await avatarStorage.getAllCommunityPosts();
        setCommunityPosts(items);
      } catch (err) {
        console.error("Failed to load community feed:", err);
      }
    };
    fetchPosts();
  }, []);

  const likePost = async (postId: string) => {
    const updated = communityPosts.map(post => {
      if (post.id === postId) {
        const toggled = !post.hasLiked;
        const updatedPost = {
          ...post,
          hasLiked: toggled,
          likesCount: toggled ? post.likesCount + 1 : post.likesCount - 1
        };
        avatarStorage.saveCommunityPost(updatedPost);
        return updatedPost;
      }
      return post;
    });
    setCommunityPosts(updated);
  };

  const addComment = async (postId: string, commentText: string) => {
    const authorNickname = `@${workspaceName.toLowerCase().replace(/\s+/g, '_')}`;
    const updated = communityPosts.map(post => {
      if (post.id === postId) {
        const updatedPost = {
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
        avatarStorage.saveCommunityPost(updatedPost);
        return updatedPost;
      }
      return post;
    });
    setCommunityPosts(updated);
  };

  const shareToFeed = async (avatar: Avatar) => {
    const postSharedId = `user-${avatar.id}`;
    if (communityPosts.some(p => p.id === postSharedId)) {
      if (onTriggerError) {
        onTriggerError("This avatar has already been pinned to Community Explore Showroom!");
      }
      return;
    }

    const brandNewPost: CommunityPost = {
      id: postSharedId,
      title: 'Shared Avatar Design',
      creatorName: `@${workspaceName.toLowerCase().replace(/\s+/g, '_')}`,
      creatorAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
      creatorTier: planName.toUpperCase(),
      imageUrl: avatar.imageData,
      prompt: avatar.prompt,
      likesCount: 1,
      hasLiked: true,
      comments: [],
      tags: ['remix_design', 'artist_showcase'],
      collection: 'Remixes',
      createdAt: Date.now(),
      isUserPost: true
    };

    await avatarStorage.saveCommunityPost(brandNewPost);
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
