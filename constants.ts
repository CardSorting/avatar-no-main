/**
 * Legacy root constants shim.
 *
 * The original repo re-exported these from ./src/plumbing/constants (which no
 * longer exists after the Next.js migration). Kept for backward compatibility
 * with any scripts that import from "../constants". Values mirror
 * backend/priv/gacha/index.json ("model") and the default forge prompt.
 */
export const OPENROUTER_MODEL = "google/gemini-2.5-flash-image";
export const DEFAULT_AVATAR_PROMPT = "Studio portrait, cinematic lighting";
