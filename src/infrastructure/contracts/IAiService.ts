/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Adapter contract — pure interface, no implementation

export interface AvatarApiResult {
  imageUrl: string;
  creditsRemaining: number;
  creditCost: number;
}

export interface IAiService {
  generateAvatar(
    prompt: string,
    referenceImage?: string,
    model?: string
  ): Promise<AvatarApiResult>;

  editAvatar(
    base64Image: string,
    instruction: string,
    model?: string
  ): Promise<AvatarApiResult>;
}
