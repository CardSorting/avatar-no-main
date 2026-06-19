/** SSE topic for a batch generation stream. */
export function batchTopic(batchId: string): string {
  return `batch:${batchId}`;
}
