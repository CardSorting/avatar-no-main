/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Adapter contract — pure interface, no implementation

export interface IAiService {
  generateAvatar(
    prompt: string,
    referenceImage?: string,
    model?: string
  ): Promise<string>;

  editAvatar(
    base64Image: string,
    instruction: string,
    model?: string
  ): Promise<string>;
}