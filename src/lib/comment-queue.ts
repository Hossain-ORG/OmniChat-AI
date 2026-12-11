/**
 * Per-channel serialized comment processing queue with throttling.
 * Prevents viral post comment bursts from triggering Meta Graph API rate limits.
 */

const THROTTLE_MS = 450;
const channelQueues = new Map<string, Promise<void>>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function enqueueCommentTask(channelKey: string, task: () => Promise<void>): Promise<void> {
  const previous = channelQueues.get(channelKey) ?? Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(async () => {
      await task();
      await sleep(THROTTLE_MS);
    })
    .finally(() => {
      if (channelQueues.get(channelKey) === next) {
        channelQueues.delete(channelKey);
      }
    });

  channelQueues.set(channelKey, next);
  return next;
}
