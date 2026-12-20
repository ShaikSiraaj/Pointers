import test from "node:test";
import assert from "node:assert/strict";
import { detectSpikes, clusterTopics } from "../src/lib/spike-detector.js";

const START = Date.parse("2026-11-01T00:00:00Z");
const dateOf = (day) => new Date(START + day * 86_400_000).toISOString();
function seeded(seed) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }

function buildStream(spikes) {
  const rand = seeded(7);
  const stores = ["Jubilee Hills", "Banjara Hills", "Gachibowli", "Vijayawada Central"];
  const categories = ["Billing and Payment", "Product Availability", "Store Cleanliness"];
  const events = [];
  for (let day = 0; day < 30; day += 1)
    for (const store of stores) for (const category of categories) {
      const count = 1 + Math.floor(rand() * 3); // normal days: 1-3 complaints
      for (let i = 0; i < count; i += 1) events.push({ store, category, date: dateOf(day) });
    }
  for (const spike of spikes) for (let i = 0; i < spike.extra; i += 1) events.push({ store: spike.store, category: spike.category, date: dateOf(spike.day) });
  return events;
}

test("flags a category when today exceeds 2x its 14-day average", () => {
  const events = [];
  for (let day = 0; day < 14; day += 1) events.push({ store: "A", category: "Billing", date: dateOf(day) }, { store: "A", category: "Billing", date: dateOf(day) });
  for (let i = 0; i < 6; i += 1) events.push({ store: "A", category: "Billing", date: dateOf(14) });
  const spikes = detectSpikes(events, { today: dateOf(14) });
  assert.equal(spikes.length, 1);
  assert.equal(spikes[0].category, "Billing");
  assert.equal(spikes[0].average, 2);
});

test("does not flag normal days or tiny counts", () => {
  const events = [{ store: "A", category: "Billing", date: dateOf(14) }];
  assert.deepEqual(detectSpikes(events, { today: dateOf(14) }), []);
});

test("test stream with 5 injected spikes: at least 4 detected with at most 1 false alarm", () => {
  const injected = [
    { store: "Jubilee Hills", category: "Billing and Payment", day: 18, extra: 9 },
    { store: "Banjara Hills", category: "Store Cleanliness", day: 21, extra: 9 },
    { store: "Gachibowli", category: "Product Availability", day: 23, extra: 9 },
    { store: "Vijayawada Central", category: "Billing and Payment", day: 26, extra: 9 },
    { store: "Jubilee Hills", category: "Store Cleanliness", day: 28, extra: 9 },
  ];
  const events = buildStream(injected);
  let detected = 0;
  let falseAlarms = 0;
  for (let day = 15; day < 30; day += 1) {
    for (const spike of detectSpikes(events, { today: dateOf(day) })) {
      const real = injected.some((s) => s.day === day && s.store === spike.store && s.category === spike.category);
      if (real) detected += 1; else falseAlarms += 1;
    }
  }
  assert.ok(detected >= 4, `detected ${detected}`);
  assert.ok(falseAlarms <= 1, `false alarms ${falseAlarms}`);
});

test("clusters a new complaint topic and keeps 3 example comments", () => {
  const comments = [
    "The self checkout scanner keeps freezing at the counter",
    "Self checkout scanner froze again and the counter queue grew",
    "Scanner at the self checkout counter is not working",
    "Self checkout counter scanner stuck, staff had to reset it",
    "Loved the fresh flowers near the entrance",
  ];
  const clusters = clusterTopics(comments);
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].examples.length, 3);
  assert.ok(clusters[0].size >= 3);
});
