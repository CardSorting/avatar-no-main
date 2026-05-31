/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Adapter — wraps external Gemini API, depends on IAiService contract

import { IAiService } from './contracts/IAiService';
import {
  generateAvatarImage,
  editAvatarImage,
} from '../../services/geminiService';

export class GeminiAdapter implements IAiService {
  async generateAvatar(
    prompt: string,
    referenceImage?: string,
    model?: string
  ): Promise<string> {
    return generateAvatarImage(prompt, referenceImage, model);
  }

  async editAvatar(
    base64Image: string,
    instruction: string,
    model?: string
  ): Promise<string> {
    return editAvatarImage(base64Image, instruction, model);
  }
}