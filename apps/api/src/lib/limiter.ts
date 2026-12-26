/**
 * Fixed-window counters in process memory (ADR-0004 §8, SPEC-0003 §5.3).
 * Bounded: the least recently used keys are evicted, so many distinct IPs or emails cannot
 * exhaust memory. Counters reset when the process restarts.
 */
export class Limiter {
  private readonly entries = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly maxEntries = 10_000) {}

  /**
   * Counts one hit for `key`. Returns 0 when allowed, otherwise the seconds until the window resets.
   */
  hit(key: string, max: number, windowSeconds: number, now = Date.now()): number {
    let entry = this.entries.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowSeconds * 1000 };
    }
    this.entries.delete(key); // re-insert to mark as most recently used
    entry.count += 1;
    this.entries.set(key, entry);
    if (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    return entry.count > max ? Math.ceil((entry.resetAt - now) / 1000) : 0;
  }

  /**
   * Without counting: returns the seconds to wait if `key` already reached `max` in its current
   * window, otherwise 0. Pair with `hit` after the fact to count only failures.
   */
  check(key: string, max: number, now = Date.now()): number {
    const entry = this.entries.get(key);
    if (!entry || entry.resetAt <= now || entry.count < max) return 0;
    return Math.ceil((entry.resetAt - now) / 1000);
  }
}
