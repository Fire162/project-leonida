import assert from "node:assert/strict";
import test from "node:test";
import { Scene } from "three";
import { createBus, initialState } from "../src/core";
import { type Context, type World } from "../src/contract";
import { createCity } from "../src/city";
import { createRoute, sampleRoute } from "../src/city/routes";
import { CHEATS, findCheat } from "../src/phone/cheats";
import { district, ground, onRoad, plots, roadLoops, shore, spawn } from "../src/world/geography";

test("original world geography distinguishes six zones and reserves distinct interactive plots", () => {
  const names = [
    district(0, 0), district(25, -100), district(-200, 180),
    district(290, 0), district(80, 500), district(-420, 0),
  ];
  assert.equal(new Set(names).size, 6);
  assert.ok(ground(0, 0) >= 0);
  assert.ok(ground(shore(0) + 80, 0) < 0);
  assert.ok(plots.length >= 15);
  assert.equal(new Set(plots.map(p => p.id)).size, plots.length);
  for (const p of plots) assert.ok(Number.isFinite(ground(p.x, p.z)), p.id);
});

test("world traffic follows closed, finite, road-aligned routes across a modulo wrap", () => {
  assert.ok(roadLoops.length > 4);
  for (const loop of roadLoops) {
    const route = createRoute(loop);
    assert.ok(route);
    const a = sampleRoute(route, -0.4), b = sampleRoute(route, route.total - 0.4);
    assert.equal(a.index, b.index);
    for (const key of ["t", "x", "y", "z", "dx", "dz"] as const) assert.ok(Math.abs(a[key] - b[key]) < 1e-9, key);
    for (let s = 0; s < route.total; s += 13.7) {
      const p = sampleRoute(route, s);
      assert.ok(onRoad(p.x, p.z, 0.01));
      assert.ok(Math.abs(Math.hypot(p.dx, p.dz) - 1) < 1e-10);
    }
  }
  assert.equal(createRoute([{ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: NaN, y: 0, z: 2 }]), null);
});

test("arcade pursuit supports five levels, timed calm, and keeps foreign actor records", () => {
  const scene = new Scene(), state = initialState({ x: 0, y: 0, z: 0 }), bus = createBus();
  const ctx = { scene, state, bus } as Context;
  const world: World = { ground: () => 0, blocked: () => false, district,
    roadLoops, plots, spawn, gravity() {} };
  const city = createCity(ctx, world);
  state.playing = state.god = true;
  state.actors.push({ id: "foreign", kind: "vehicle", name: "Foreign marker", position: { x: 3, y: 0, z: 2 } });
  bus.emit("alert", { amount: 2, message: "Arcade challenge" });
  assert.equal(state.wanted, 2);
  bus.emit("set-wanted", 50);
  assert.equal(state.wanted, 5);
  assert.deepEqual(state.search, state.position);
  for (let i = 0; i < 16; i++) city.update?.(1 / 60);
  assert.equal(state.actors.filter(a => a.kind === "warden").length, 5);
  assert.ok(state.actors.some(a => a.kind === "traffic"));
  assert.ok(state.actors.some(a => a.id === "foreign"));
  for (let i = 0; i < 550; i++) city.update?.(.085);
  assert.equal(state.wanted, 0);
  assert.equal(state.search, null);
  city.dispose?.();
  assert.deepEqual(state.actors.map(a => a.id), ["foreign"]);
  bus.emit("set-wanted", 3);
  assert.equal(state.wanted, 0);
});

test("keyboard commands and phone dial aliases map one-to-one to safe arcade actions", () => {
  assert.equal(new Set(CHEATS.map(c => c.text)).size, CHEATS.length);
  assert.equal(new Set(CHEATS.map(c => c.code)).size, CHEATS.length);
  const bus = createBus();
  const seen: Array<number | string> = [];
  bus.on("gravity", g => seen.push(g));
  bus.on("spawn", kind => seen.push(kind));
  bus.on("cash", cash => seen.push(cash));
  bus.on("weather", weather => seen.push(weather));
  bus.on("set-wanted", level => seen.push(level));
  findCheat(" moonmode ")?.apply(bus);
  findCheat("#4444#")?.apply(bus);
  findCheat("#7777#")?.apply(bus);
  findCheat("#8888#")?.apply(bus);
  findCheat("CASHFLOW")?.apply(bus);
  findCheat("STORM")?.apply(bus);
  findCheat("MAXCOPS")?.apply(bus);
  findCheat("#0000#")?.apply(bus);
  assert.deepEqual(seen, [1.62, 25, "sports", "helicopter", 100000, "storm", 5, 0]);
  assert.equal(findCheat("UNKNOWN"), undefined);
});
