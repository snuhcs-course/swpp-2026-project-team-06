/** AC-SRC-11: config is public even when the workspace routes are disabled. */
export async function loadSourcePageStatuses<T>(
  config: () => Promise<{ enabled: boolean }>,
  read: () => Promise<{ items: T[] }>,
  cancelled: () => boolean,
): Promise<T[]> {
  if (cancelled()) return [];
  const capability = await config();
  if (cancelled() || capability.enabled !== true) return [];
  const result = await read();
  return cancelled() ? [] : result.items;
}
