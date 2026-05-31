/**
 * [LAYER: CORE]
 */
// [CORE LAYER] Feed coordinator — manages community content retrieval

import { Avatar } from '../domain/models/Avatar';

export interface CommunityPost {
  id: string;
  username: string;
  avatar: Avatar;
  likes: number;
  comments: number;
  createdAt: number;
  tags: string[];
}

// Mock data for community feed — would be replaced with API calls
const MOCK_POSTS: CommunityPost[] = [
  {
    id: 'post-1',
    username: 'PixelWarden',
    avatar: {
      id: 'demo-1',
      imageData: '',
      prompt: 'A cyberpunk warrior with neon tattoos',
      createdAt: Date.now() - 86400000,
    },
    likes: 142,
    comments: 23,
    createdAt: Date.now() - 86400000,
    tags: ['cyberpunk', 'neon'],
  },
  {
    id: 'post-2',
    username: 'NeonNomad',
    avatar: {
      id: 'demo-2',
      imageData: '',
      prompt: 'Ethereal being made of digital starlight',
      createdAt: Date.now() - 172800000,
    },
    likes: 89,
    comments: 12,
    createdAt: Date.now() - 172800000,
    tags: ['ethereal', 'starlight'],
  },
];

export class CommunityFeedCoordinator {
  async getFeed(page: number = 1, pageSize: number = 10): Promise<CommunityPost[]> {
    // In production, this would fetch from an API
    const start = (page - 1) * pageSize;
    return MOCK_POSTS.slice(start, start + pageSize);
  }

  async getPostById(id: string): Promise<CommunityPost | undefined> {
    return MOCK_POSTS.find((p) => p.id === id);
  }
}