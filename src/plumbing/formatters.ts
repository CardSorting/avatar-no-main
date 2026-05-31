/**
 * [LAYER: PLUMBING]
 */
// [PLUMBING LAYER] Pure formatting utilities — no I/O, no business logic

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatRelativeTime(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(timestamp);
}

export function truncatePrompt(prompt: string, maxLength: number = 36): string {
  return prompt.length > maxLength ? `${prompt.slice(0, maxLength)}...` : prompt;
}

export function formatCredits(credits: number): string {
  return credits.toLocaleString();
}