/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Adapter — wraps external Cloudflare Workers AI API, depends on IAiService contract

import { AvatarApiResult, IAiService } from './contracts/IAiService';
import { parseAvatarApiError, postAvatarRequest } from './avatarApi';

export class CloudflareAdapter implements IAiService {
  async generateAvatar(
    prompt: string,
    referenceImage?: string,
    model?: string
  ): Promise<AvatarApiResult> {
    return this.requestAvatar({
      action: 'generate',
      prompt,
      referenceImage,
      model,
    });
  }

  async editAvatar(
    base64Image: string,
    instruction: string,
    model?: string
  ): Promise<AvatarApiResult> {
    return this.requestAvatar({
      action: 'edit',
      base64Image,
      instruction,
      model,
    });
  }

  private async requestAvatar(
    payload: Parameters<typeof postAvatarRequest>[0]
  ): Promise<AvatarApiResult> {
    const response = await postAvatarRequest(payload);

    if (!response.ok) {
      throw new Error(await parseAvatarApiError(response));
    }

    const data = await response.json();

    if (typeof data.imageUrl !== 'string' || data.imageUrl.length === 0) {
      throw new Error('Avatar API returned an invalid image response.');
    }

    if (
      typeof data.creditsRemaining !== 'number' ||
      !Number.isFinite(data.creditsRemaining) ||
      data.creditsRemaining < 0
    ) {
      throw new Error('Avatar API returned an invalid credit balance.');
    }

    return {
      imageUrl: data.imageUrl,
      creditsRemaining: data.creditsRemaining,
      creditCost: typeof data.creditCost === 'number' ? data.creditCost : 0,
    };
  }
}
