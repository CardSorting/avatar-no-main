/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Adapter — wraps external Cloudflare Workers AI API, depends on IAiService contract

import { IAiService } from './contracts/IAiService';

const AVATAR_API_URL =
  process.env.NEXT_PUBLIC_AVATAR_API_URL || 'http://localhost:4000/api/avatar';

export class CloudflareAdapter implements IAiService {
  async generateAvatar(
    prompt: string,
    referenceImage?: string,
    model?: string
  ): Promise<string> {
    const response = await fetch(AVATAR_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'generate',
        prompt,
        referenceImage,
        model,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Generation failed: ${response.statusText}`);
    }

    const data = await response.json();
    return data.imageUrl;
  }

  async editAvatar(
    base64Image: string,
    instruction: string,
    model?: string
  ): Promise<string> {
    const response = await fetch(AVATAR_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'edit',
        base64Image,
        instruction,
        model,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Edit failed: ${response.statusText}`);
    }

    const data = await response.json();
    return data.imageUrl;
  }
}
