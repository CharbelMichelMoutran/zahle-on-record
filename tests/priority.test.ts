import { test } from "node:test";
import assert from "node:assert/strict";
import { comparePriority, nearMeScore, priorityGroup, priorityReason, type BuildingFacts } from "../src/lib/priority";

type Emt = NonNullable<BuildingFacts["emt"]>;
type Report = NonNullable<BuildingFacts["report"]>;

const emt = (over: Partial<Emt> = {}): Emt => ({
  posting: "unsafe",
  claudePosting: "unsafe",
  claudeConfidence: 80,
  stopped: false,
  reinspection: false,
  damage: "10–30%",
  floors: 4,
  construction: [],
  occupancy: [],
  peopleInside: null,
  items: {},
  day: "2026-11-20",
  at: "2026-11-20T10:00:00Z",
  ...over,
});

const report = (over: Partial<Report> = {}): Report => ({
  colour: "red",
  shade: "red",
  day: "2026-11-10",
  at: "2026-11-10T10:00:00Z",
  residents: null,
  constructionYear: null,
  text: "",
  ...over,
});

const building = (id: string, over: Partial<BuildingFacts> = {}): BuildingFacts => ({
  id,
  name: "",
  report: null,
  emt: null,
  reportCount: 0,
  assessmentCount: 0,
  ...over,
});

const rank = (...bs: BuildingFacts[]) => [...bs].sort(comparePriority).map((b) => b.id);

test("groups: evacuation, decided alone, Claude agreed, engineer reviewed, never inspected", () => {
  assert.equal(priorityGroup(building("a", { emt: emt({ stopped: true }) })), 0);
  assert.equal(priorityGroup(building("b", { emt: emt({ claudePosting: null }) })), 1);
  assert.equal(priorityGroup(building("c", { emt: emt({ claudePosting: "unsafe", posting: "restricted" }) })), 1);
  assert.equal(priorityGroup(building("d", { emt: emt() })), 2);
  assert.equal(priorityGroup(building("e", { report: report() })), 3);
  assert.equal(priorityGroup(building("f")), null);
});

test("an engineer report newer than the volunteer posting moves the building to group 3", () => {
  const b = building("a", { emt: emt({ day: "2026-11-01" }), report: report({ day: "2026-11-15" }) });
  assert.equal(priorityGroup(b), 3);
  assert.equal(priorityReason(b), "Reviewed by an engineer");
});

test("a lower group always ranks first, whatever the colour", () => {
  const evacuatedGreen = building("evac", { emt: emt({ stopped: true, posting: "inspected", claudePosting: "inspected" }) });
  const agreedRed = building("agreed", { emt: emt() });
  const engineerRed = building("engineer", { report: report() });
  assert.deepEqual(rank(engineerRed, agreedRed, evacuatedGreen), ["evac", "agreed", "engineer"]);
});

test("decided alone ranks by the worse of the two postings", () => {
  const overrodeUnsafe = building("overrode", { emt: emt({ posting: "inspected", claudePosting: "unsafe" }) });
  const aloneRestricted = building("alone", { emt: emt({ posting: "restricted", claudePosting: null }) });
  assert.deepEqual(rank(aloneRestricted, overrodeUnsafe), ["overrode", "alone"]);
});

test("inside a group: colour, then damage, then people", () => {
  const red = building("red", { emt: emt({ damage: "0–1%" }) });
  const yellow = building("yellow", { emt: emt({ posting: "restricted", claudePosting: "restricted", damage: "60–100%" }) });
  const redMoreDamage = building("red-damage", { emt: emt({ damage: "30–60%" }) });
  const redMorePeople = building("red-people", { emt: emt({ damage: "0–1%", peopleInside: 12 }) });
  assert.deepEqual(rank(yellow, red, redMorePeople, redMoreDamage), ["red-damage", "red-people", "red", "yellow"]);
});

test("unknown people rank below a known count but above zero", () => {
  const some = building("some", { emt: emt({ peopleInside: 1 }) });
  const unknown = building("unknown", { emt: emt({ peopleInside: null }) });
  const none = building("none", { emt: emt({ peopleInside: 0 }) });
  assert.deepEqual(rank(none, unknown, some), ["some", "unknown", "none"]);
});

test("Claude's confidence: surer first for unsafe, less sure first for inspected", () => {
  const sure = building("sure", { emt: emt({ claudeConfidence: 95 }) });
  const unsure = building("unsure", { emt: emt({ claudeConfidence: 40 }) });
  assert.deepEqual(rank(unsure, sure), ["sure", "unsure"]);

  const green = { posting: "inspected", claudePosting: "inspected" } as const;
  const sureGreen = building("sure-green", { emt: emt({ ...green, claudeConfidence: 95 }) });
  const unsureGreen = building("unsure-green", { emt: emt({ ...green, claudeConfidence: 40 }) });
  assert.deepEqual(rank(sureGreen, unsureGreen), ["unsure-green", "sure-green"]);
});

test("ties go to the building that has waited longest", () => {
  const recent = building("recent", { report: report({ at: "2026-11-20T10:00:00Z" }) });
  const old = building("old", { report: report({ at: "2026-06-01T10:00:00Z" }) });
  assert.deepEqual(rank(recent, old), ["old", "recent"]);
});

test("Near me: an unsafe building 400 m away comes before a safe one 150 m away", () => {
  assert.ok(nearMeScore(400, "red") < nearMeScore(150, "green"));
  assert.equal(nearMeScore(300, null), 200);
});
