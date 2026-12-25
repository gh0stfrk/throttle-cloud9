import { describe, expect, it } from 'vitest';
import { NEUTRAL_INPUT } from '../src/sim/input';
import { Simulation, type SimulationEvent } from '../src/sim/sim';
import { TRACKS } from '../src/sim/course';

function settle(sim: Simulation, steps = 240): SimulationEvent[] {
  const events: SimulationEvent[] = [];
  for (let i = 0; i < steps; i += 1) {
    sim.step(NEUTRAL_INPUT);
    events.push(...sim.events);
  }
  return events;
}

describe('spawn drop is not a stunt', () => {
  it('awards no landing or clean landing when the bike drops onto the start line', () => {
    for (const track of TRACKS) {
      for (const mode of ['rookie', 'pro'] as const) {
        const sim = new Simulation(mode, track.id);
        const events = settle(sim);
        expect(events).not.toContain('cleanLanding');
        expect(events).not.toContain('landing');
        const snap = sim.getSnapshot();
        expect(snap.cleanLandings).toBe(0);
        expect(snap.score).toBe(0);
      }
    }
  });

  it('stays quiet after a restart', () => {
    const sim = new Simulation('rookie');
    settle(sim);
    sim.restart();
    const events = settle(sim);
    expect(events).not.toContain('cleanLanding');
    expect(sim.getSnapshot().cleanLandings).toBe(0);
  });

  it('awards nothing for the drop after a crash respawn', () => {
    const sim = new Simulation('rookie');
    settle(sim);
    (sim as unknown as { respawnAtLastCheckpoint(): void }).respawnAtLastCheckpoint();
    const events = settle(sim);
    expect(events).not.toContain('cleanLanding');
    expect(events).not.toContain('landing');
    expect(sim.getSnapshot().cleanLandings).toBe(0);
  });
});
