import { test } from "node:test";
import assert from "node:assert/strict";
import { mergedRecord, shadeOf } from "../src/lib/record";
import type { Assessment } from "../src/lib/atc20";
import type { Report } from "../src/lib/report";

test("green fades to stale exactly 6 months after its day", () => {
  const e = { colour: "green", day: "2026-05-20" } as const;
  assert.equal(shadeOf(e, "2026-11-19"), "green");
  assert.equal(shadeOf(e, "2026-11-20"), "stale");
});

test("yellow and red never fade", () => {
  assert.equal(shadeOf({ colour: "red", day: "2020-01-01" }, "2026-11-20"), "red");
  assert.equal(shadeOf({ colour: "yellow", day: "2020-01-01" }, "2026-11-20"), "yellow");
});

test("the record is newest first: a report counts on its inspection day, not its save time", () => {
  const report = { id: "r", created_at: "2026-11-20T08:00:00Z", report_date: "2026-11-01", colour: "red" } as Report;
  const assessment = { id: "a", created_at: "2026-11-10T08:00:00Z", posting: "inspected" } as Assessment;
  assert.deepEqual(mergedRecord([report], [assessment]).map((e) => e.id), ["a", "r"]);
});
