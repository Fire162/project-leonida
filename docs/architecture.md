# Architecture

The runtime starts the engine, creates the world, then assembles interiors, control and vehicles, ambient city systems, and the HUD/phone. Each system consumes `Context` and, if needed, a read-only world API. No domain system imports another domain system. The fixed update clock limits catch-up; the frame loop renders the current logical state and consumes transient input once.

| Module | Owns |
| --- | --- |
| `core.ts` | Typed event subscriptions, initial world state, fixed-step accumulator |
| `world.ts` | Terrain, districts, roads, plot anchors, lighting, weather, environmental physics |
| `interiors.ts` | Accessible buildings, fictional signal challenges and contract progression |
| `player.ts` | Characters, locomotion, grounded state, vehicle controllers and camera |
| `city.ts` | Ambient residents, traffic, arcade heat progression and search indicators |
| `phone.ts` | HUD, minimap, phone, cheat bindings and synthesized sounds |
| `main.ts` | Composition, UI entry, resize, input dispatch, global modifiers |

Events and shared fields are defined in `src/contract.ts`. Cash events are signed deltas. Weather and gravity events replace the current global setting. A teleport event carries a complete position. The phone publishes open/close state so gameplay input can be suspended without blocking the application's own controls.

Gameplay data is local. The optional `?qa=1` read-only snapshot is intended for browser smoke tests; it cannot change game state.
