// Precision tactile micro-haptics via Vibration API (Android/supported mobile browsers; no-op on iOS Safari)

class SensoryEngine {
  private lastTickAt = 0;

  vibrate(pattern: number | number[]): void {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore blocked/unsupported environments
      }
    }
  }

  // Crisp mechanical dial detent while thumb glides across books
  hapticDetent(): void {
    const now = performance.now();
    if (now - this.lastTickAt < 38) return;
    this.lastTickAt = now;
    this.vibrate(6);
  }

  // Clean subtle UI tap (tabs, ratings, settle)
  hapticStep(): void {
    const now = performance.now();
    if (now - this.lastTickAt < 30) return;
    this.lastTickAt = now;
    this.vibrate(8);
  }

  // Collector hardcover open & disc unlatch pulse
  hapticInspect(): void {
    this.vibrate([10, 22, 6]);
  }

  // Optical disc slide tactile click
  hapticDisc(): void {
    this.vibrate([5, 18, 8]);
  }

  // Hardcover 180-degree turn weight
  hapticFlip(): void {
    this.vibrate([7, 16, 11]);
  }
}

export const sensory = new SensoryEngine();
