export interface Settings {
  /** chess.com username whose games are reviewed. */
  username: string;
  /** Open a review tab automatically when a game finishes. */
  autoOpen: boolean;
  /** Search depth per position. */
  depth: number;
}

export const DEFAULT_SETTINGS: Settings = {
  username: '',
  autoOpen: true,
  depth: 16,
};

export async function getSettings(): Promise<Settings> {
  const defaults: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  const stored = await chrome.storage.sync.get(defaults);
  return { ...DEFAULT_SETTINGS, ...stored } as Settings;
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await chrome.storage.sync.set(patch);
}
