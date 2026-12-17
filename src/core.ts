import { copy, type Bus, type Events, type State, type Vec } from "./contract";

type Subscription = { dispatch(payload: unknown): void };

/**
 * Synchronous, typed local events. Listeners added during an emission start
 * with the next emission; listeners removed before their turn do not run.
 * A listener failure does not prevent siblings from observing the event.
 */
export function createBus(): Bus {
  const topics = new Map<keyof Events, Set<Subscription>>();
  return {
    on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void) {
      const subscription: Subscription = { dispatch: payload => listener(payload as Events[K]) };
      const listeners = topics.get(event) ?? new Set<Subscription>();
      topics.set(event, listeners);
      listeners.add(subscription);
      return () => {
        listeners.delete(subscription);
        if (!listeners.size && topics.get(event) === listeners) topics.delete(event);
      };
    },
    emit<K extends keyof Events>(event: K, payload: Events[K]) {
      const listeners = topics.get(event);
      if (!listeners) return;
      const failures: unknown[] = [];
      for (const subscription of [...listeners]) {
        if (!listeners.has(subscription)) continue;
        try {
          subscription.dispatch(payload);
        } catch (error) {
          failures.push(error);
        }
      }
      if (failures.length === 1) throw failures[0];
      if (failures.length > 1) throw new AggregateError(failures, `Events failed: ${String(event)}`);
    },
  };
}

/** No mutable positions or collections are shared across states or characters. */
export function initialState(spawn: Vec = { x: 24, y: 0, z: 65 }): State {
  return {
    playing: false,
    active: 0,
    characters: [
      { name: "Luna", position: copy(spawn), heading: 0, health: 100, stamina: 100 },
      { name: "Jace", position: { x: spawn.x + 7, y: spawn.y, z: spawn.z + 5 }, heading: 0, health: 100, stamina: 100 },
    ],
    position: copy(spawn),
    heading: 0,
    cash: 0,
    health: 100,
    stamina: 100,
    wanted: 0,
    weather: "sunny",
    density: 1,
    gravity: 9.81,
    god: false,
    superjump: false,
    time: 16 * 60,
    speed: 0,
    vehicle: null,
    interior: null,
    noise: 0,
    search: null,
    waypoint: null,
    surface: "Oceanside",
    actors: [],
    feed: [],
    mission: "",
    contract: null,
    switching: false,
  };
}

/**
 * Use seconds. Runs at most maxSteps callbacks per frame and returns the
 * fractional remainder for rendering interpolation. Excess wall time after
 * a stalled/hidden frame is intentionally discarded to avoid a catch-up spiral.
 */
export function createClock(step = 1 / 60, maxSteps = 5) {
  if (!Number.isFinite(step) || step <= 0) throw new RangeError("step must be finite and positive");
  if (!Number.isSafeInteger(maxSteps) || maxSteps <= 0) throw new RangeError("maxSteps must be a positive integer");
  let remainder = 0;
  return {
    advance(delta: number, fn: (dt: number) => void): number {
      const elapsed = Number.isFinite(delta) ? Math.min(step * maxSteps, Math.max(0, delta)) : 0;
      remainder += elapsed;
      // A tiny relative tolerance keeps binary rounding from losing a tick.
      const tolerance = step * 1e-10;
      let ticks = 0;
      while (ticks < maxSteps && remainder + tolerance >= step) {
        remainder = Math.max(0, remainder - step);
        ticks++;
        fn(step);
      }
      return Math.min(1, remainder / step);
    },
    reset(): void { remainder = 0; },
  };
}
