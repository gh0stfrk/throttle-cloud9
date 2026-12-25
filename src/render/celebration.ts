/**
 * Pure helpers for the finish-line celebration. Randomness is passed in so tests can
 * seed it; in the game it is Math.random, which is fine because this is visual only
 * and never feeds back into the simulation.
 */

export type RandomFn = () => number;

export interface FireworkPlan {
  /** Seconds after the finish when the rocket launches. */
  readonly launchAt: number;
  /** Launch position across the screen, 0..1. */
  readonly xFraction: number;
  /** Burst height from the top of the screen, 0..1. */
  readonly burstYFraction: number;
  /** Index into the celebration palette for the main spark colour. */
  readonly colorIndex: number;
}

export function createFireworkSchedule(
  count: number,
  spanSeconds: number,
  paletteSize: number,
  rand: RandomFn,
): FireworkPlan[] {
  const plans: FireworkPlan[] = [];
  for (let i = 0; i < count; i += 1) {
    // Evenly spread launches with a little jitter, alternating sides so bursts don't stack.
    const slot = count > 1 ? i / (count - 1) : 0;
    const side = i % 2 === 0 ? -1 : 1;
    plans.push({
      launchAt: Math.max(0, slot * spanSeconds + (rand() - 0.5) * 0.18),
      xFraction: clamp(0.5 + side * (0.12 + rand() * 0.28), 0.12, 0.88),
      burstYFraction: 0.16 + rand() * 0.2,
      colorIndex: Math.floor(rand() * Math.max(1, paletteSize)) % Math.max(1, paletteSize),
    });
  }
  return plans.sort((a, b) => a.launchAt - b.launchAt);
}

export interface MovingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Gravity plus air drag (exponential, frame-rate independent). Screen y points down. */
export function stepParticle(p: MovingParticle, dt: number, gravity: number, drag: number): void {
  const t = Math.max(0, dt);
  const damping = Math.exp(-drag * t);
  p.vx *= damping;
  p.vy = p.vy * damping + gravity * t;
  p.x += p.vx * t;
  p.y += p.vy * t;
}

/** Initial velocity for a confetti piece fired from a bottom corner cannon toward the middle. */
export function confettiLaunchVelocity(
  fromLeft: boolean,
  speed: number,
  rand: RandomFn,
): { vx: number; vy: number } {
  // 50..78 degrees above horizontal, aimed inward.
  const angle = (50 + rand() * 28) * (Math.PI / 180);
  const dir = fromLeft ? 1 : -1;
  return { vx: Math.cos(angle) * speed * dir, vy: -Math.sin(angle) * speed };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
