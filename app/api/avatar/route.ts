import { NextResponse } from 'next/server';
import { generateAvatarImage, editAvatarImage } from '../../../services/cloudflareService';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action, prompt, referenceImage, base64Image, instruction, model } = body;

    if (action === 'generate') {
      if (!prompt) {
        return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
      }
      const imageUrl = await generateAvatarImage(prompt, referenceImage, model);
      return NextResponse.json({ imageUrl });
    } else if (action === 'edit') {
      if (!base64Image || !instruction) {
        return NextResponse.json({ error: 'base64Image and instruction are required' }, { status: 400 });
      }
      const imageUrl = await editAvatarImage(base64Image, instruction, model);
      return NextResponse.json({ imageUrl });
    } else {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }
  } catch (error: any) {
    console.error('API Error in /api/avatar:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
