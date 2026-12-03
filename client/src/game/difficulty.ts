// The computer opponent's difficulty as the menu offers it, and how a skirmish address is read back into a game.
// A value that is not a number would reach every bot multiplier in the simulation and turn funds and people to NaN.

/** the three settings on the Home page */
export const DIFFICULTY = { easy: 0.5, normal: 0.7, hard: 0.95 } as const;

/** a difficulty from an address: a name (easy, normal, hard) or a number above 0 and at most 2; anything else is normal */
export function parseDifficulty(raw: unknown): number {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (s in DIFFICULTY) return DIFFICULTY[s as keyof typeof DIFFICULTY];
  const n = s === '' ? NaN : Number(s);
  return Number.isFinite(n) && n > 0 && n <= 2 ? n : DIFFICULTY.normal;
}

/** a side from an address: 1 is Russia, anything else is Ukraine */
export function parseSide(raw: unknown): 0 | 1 {
  return String(raw ?? '').trim() === '1' ? 1 : 0;
}
