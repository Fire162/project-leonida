import assert from "node:assert/strict";
import test from "node:test";
import { createBus, createClock, initialState } from "../src/core";

test("local event subscriptions receive typed payloads only in their own bus and topic", () => {
  const bus = createBus(), other = createBus();
  const seen: string[] = [];
  const off = bus.on("weather", weather => seen.push(weather));
  other.emit("weather", "fog");
  bus.emit("cash", 12);
  bus.emit("weather", "rain");
  bus.emit("weather", "sunny");
  off();
  off();
  bus.emit("weather", "fog");
  assert.deepEqual(seen, ["rain", "sunny"]);
});

test("lane disposal and subscription during dispatch have deterministic effects", () => {
  const bus = createBus();
  const log: string[] = [];
  let first = true;
  let offSecond = () => {};
  bus.on("switch", () => {
    log.push("first");
    if (first) {
      first = false;
      offSecond();
      bus.on("switch", () => log.push("added"));
    }
  });
  offSecond = bus.on("switch", () => log.push("removed"));
  bus.emit("switch", undefined);
  assert.deepEqual(log, ["first"]);
  bus.emit("switch", undefined);
  assert.deepEqual(log, ["first", "first", "added"]);
});

test("nested events complete synchronously and a failure does not silence other listeners", () => {
  const bus = createBus();
  const seen: number[] = [];
  bus.on("cash", n => seen.push(n));
  bus.on("arrive", () => { bus.emit("cash", 8); throw Error("reward UI failed"); });
  bus.on("arrive", () => seen.push(9));
  assert.throws(() => bus.emit("arrive", "pier"), /reward UI failed/);
  assert.deepEqual(seen, [8, 9]);
});

test("initial state has independent collections and position/protagonist snapshots", () => {
  const spawn = { x: 9, y: 3, z: -14 };
  const a = initialState(spawn), b = initialState(spawn);
  a.position.x = 0;
  a.characters[0].position.y = 99;
  a.actors.push({ id: "example", name: "Walker", kind: "resident", position: { x: 0, y: 0, z: 0 } });
  a.feed.push("example");
  assert.equal(spawn.x, 9);
  assert.equal(a.characters[0].position.x, 9);
  assert.equal(a.position.y, 3);
  assert.equal(b.characters[0].position.y, 3);
  assert.deepEqual(b.actors, []);
  assert.deepEqual(b.feed, []);
  assert.notDeepEqual(b.characters[0].position, b.characters[1].position);
  assert.deepEqual([b.playing, b.gravity, b.health, b.wanted, b.weather], [false, 9.81, 100, 0, "sunny"]);
});

test("fixed-step clock reproduces the same simulated time for differently sliced frame deltas", () => {
  const clock = createClock(0.01, 30);
  const seen: number[] = [];
  clock.advance(0.001, dt => seen.push(dt));
  clock.advance(0.019, dt => seen.push(dt));
  const alpha = clock.advance(0.027, dt => seen.push(dt));
  assert.deepEqual(seen, [0.01, 0.01, 0.01, 0.01]);
  assert.ok(Math.abs(alpha - 0.7) < 1e-12);
  clock.reset();
  const combined: number[] = [];
  assert.ok(Math.abs(clock.advance(0.047, dt => combined.push(dt)) - alpha) < 1e-12);
  assert.deepEqual(combined, seen);
});

test("clock bounds hidden-tab catch-up and rejects invalid elapsed samples and setup", () => {
  const clock = createClock(0.01, 5);
  let ticks = 0;
  clock.advance(0.005, () => ticks++);
  clock.advance(300, () => ticks++);
  assert.equal(ticks, 5);
  assert.ok(Math.abs(clock.advance(-1, () => ticks++) - 0.5) < 1e-12);
  clock.advance(NaN, () => ticks++);
  clock.advance(Infinity, () => ticks++);
  assert.equal(ticks, 5);
  clock.reset();
  assert.equal(clock.advance(0, () => ticks++), 0);
  assert.throws(() => createClock(0), RangeError);
  assert.throws(() => createClock(0.01, 1.5), RangeError);
});
