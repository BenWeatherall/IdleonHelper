// Input that is read back and sent again only when it did not show (ADR 0070).

/** Longer than the longest stall measured, about 1 s (#292). */
const SHOWS_MS = 1500;
const POLL_MS = 50;
const SENDS = 3;

/** Sends until `isDone`; false when it never showed. `send` looks anew where it
 *  has to go, and is not called again once it is done. */
export const sendUntil = async (
  { wait, now }: { wait: (ms: number) => Promise<void>; now: () => number },
  {
    send,
    isDone,
    showsMs = SHOWS_MS,
    sends = SENDS,
  }: {
    send: () => Promise<void>;
    isDone: () => Promise<boolean>;
    showsMs?: number;
    sends?: number;
  }
): Promise<boolean> => {
  for (let sent = 0; sent < sends; sent++) {
    await send();
    for (const end = now() + showsMs; ;) {
      // Asked before the read, so the last read is never an early one.
      const isLast = now() >= end;
      if (await isDone()) {
        return true;
      }
      if (isLast) {
        break;
      }
      await wait(POLL_MS);
    }
  }
  return false;
};
