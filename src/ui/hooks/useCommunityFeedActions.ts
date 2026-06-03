import { useState, useEffect } from 'react';
import { Avatar } from '../../domain/models/Avatar';
import { avatarStorage, CommunityPost } from '../../../services/storageService';
import { auth } from '../../infrastructure/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { buildPublicCollectionFromAvatars } from '../../domain/rules/PublicCollection';

export const useCommunityFeedActions = (
  workspaceName: string,
  planName: string,
  onPostSharedSuccess?: (message: string) => void,
  onTriggerError?: (msg: string) => void
) => {
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [isSignedIn, setIsSignedIn] = useState(Boolean(auth.currentUser));

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setIsSignedIn(Boolean(user));
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchPosts = async () => {
      try {
        const items = await avatarStorage.getAllCommunityPosts({
          maxPosts: 120,
          maxCommentsPerPost: 20,
        });
        if (cancelled) return;
        setCommunityPosts(items);
      } catch (err) {
        console.error('Failed to load community feed:', err);
      }
    };
    fetchPosts();

    return () => {
      cancelled = true;
    };
  }, []);

  const requireAuth = (): boolean => {
    const user = auth.currentUser;
    if (!user || user.isAnonymous) {
      onTriggerError?.('Sign in to interact with the community feed.');
      return false;
    }
    return true;
  };

  const likePost = async (postId: string) => {
    if (!requireAuth()) return;

    const post = communityPosts.find((p) => p.id === postId);
    if (!post) return;

    const user = auth.currentUser!;
    const toggled = !post.hasLiked;
    const previousPost = post;

    setCommunityPosts((currentPosts) => currentPosts.map((p) => {
      if (p.id !== postId) return p;

      return {
        ...p,
        hasLiked: toggled,
        likesCount: toggled ? p.likesCount + 1 : p.likesCount - 1,
      };
    }));

    try {
      await avatarStorage.likeCommunityPost(postId, user.uid, toggled);
    } catch (error) {
      console.error('Failed to like community post:', error);
      onTriggerError?.('Unable to update like. Please try again.');
      setCommunityPosts((currentPosts) => currentPosts.map((p) => (p.id === postId ? previousPost : p)));
    }
  };

  const addComment = async (postId: string, commentText: string) => {
    if (!requireAuth()) return;

    const authorNickname = `@${workspaceName.toLowerCase().replace(/\s+/g, '_')}`;
    const newComment = {
      id: `c-user-${Date.now()}-${Math.random()}`,
      author: authorNickname,
      text: commentText,
      timestamp: Date.now(),
    };
    const previousPost = communityPosts.find((p) => p.id === postId);

    setCommunityPosts((currentPosts) => currentPosts.map((p) => {
      if (p.id === postId) {
        return {
          ...p,
          comments: [...p.comments, newComment].slice(-20),
          commentsCount: (p.commentsCount ?? p.comments.length) + 1,
        };
      }
      return p;
    }));

    try {
      await avatarStorage.addCommunityComment(postId, newComment);
    } catch (error) {
      console.error('Failed to add community comment:', error);
      onTriggerError?.('Unable to post comment. Please try again.');
      if (previousPost) {
        setCommunityPosts((currentPosts) => currentPosts.map((p) => (p.id === postId ? previousPost : p)));
      }
    }
  };

  const shareToFeed = async (avatar: Avatar) => {
    if (!requireAuth()) return;

    const user = auth.currentUser!;
    const postSharedId = `user-${avatar.id}`;

    if (communityPosts.some((p) => p.id === postSharedId)) {
      onTriggerError?.('This avatar has already been pinned to Community Explore Showroom!');
      return;
    }

    const brandNewPost: CommunityPost = {
      id: postSharedId,
      title: 'Shared Avatar Design',
      creatorName: `@${workspaceName.toLowerCase().replace(/\s+/g, '_')}`,
      creatorAvatar:
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
      creatorTier: planName.toUpperCase(),
      imageUrl: avatar.imageData,
      prompt: avatar.prompt,
      likesCount: 1,
      hasLiked: true,
      comments: [],
      tags: ['remix_design', 'artist_showcase'],
      collection: 'Remixes',
      createdAt: Date.now(),
      isUserPost: true,
      creatorId: user.uid,
      likedBy: [user.uid],
    };

    try {
      await avatarStorage.saveCommunityPost(brandNewPost);
      setCommunityPosts((prev) => [brandNewPost, ...prev]);
      onPostSharedSuccess?.('Avatar published to the community feed.');
    } catch (error) {
      console.error('Failed to share avatar to community feed:', error);
      onTriggerError?.('Unable to share avatar. Please try again.');
    }
  };

  const shareCollectionToDiscover = async (rootId: string, avatars: Avatar[]) => {
    if (!requireAuth()) return;

    const user = auth.currentUser!;
    const built = buildPublicCollectionFromAvatars(rootId, avatars, {
      creatorId: user.uid,
      creatorName: `@${workspaceName.toLowerCase().replace(/\s+/g, '_')}`,
      creatorAvatar:
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
      creatorTier: planName.toUpperCase(),
      tags: ['variant_collection', 'avatar_studio'],
    });

    if (!built) {
      onTriggerError?.(
        'Publish a variant collection with at least a base avatar and one style variant.'
      );
      return;
    }

    try {
      const outcome = await avatarStorage.savePublicCollection({
        ...built,
        likesCount: 1,
        likedBy: [user.uid],
        hasLiked: true,
      });
      onPostSharedSuccess?.(
        outcome === 'updated'
          ? 'Collection updated on Discover.'
          : 'Collection published on Discover.'
      );
    } catch (error) {
      console.error('Failed to publish public collection:', error);
      const message =
        error instanceof Error && error.message.includes('original publisher')
          ? error.message
          : 'Unable to publish collection to Discover. Please try again.';
      onTriggerError?.(message);
    }
  };

  return {
    communityPosts,
    isSignedIn,
    likePost,
    addComment,
    shareToFeed,
    shareCollectionToDiscover,
  };
};
