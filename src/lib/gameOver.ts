/**
 * Decides when a game-over state should be reported: once each time it appears for a given key.
 * It re-arms when the game-over state goes away, so a later game at the same URL is reported too.
 */
export function createGameOverTracker(): (isOver: boolean, key: string) => boolean {
  let reported: string | null = null;
  return (isOver, key) => {
    if (!isOver) {
      reported = null;
      return false;
    }
    if (reported === key) return false;
    reported = key;
    return true;
  };
}
