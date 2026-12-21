import { test } from "node:test";
import assert from "node:assert/strict";
import { fromClaude, type ClaudeFilter } from "../src/lib/query-filter";

// An empty answer from Claude: every field present, no conditions.
const blank: ClaudeFilter = {
  mapColour: [],
  needsEngineerReport: false,
  engineerColour: [],
  engineerFrom: "",
  engineerTo: "",
  builtFrom: null,
  builtTo: null,
  mentions: [],
  needsVolunteer: false,
  posting: [],
  volunteerFrom: "",
  volunteerTo: "",
  claude: "any",
  confidenceMin: null,
  confidenceMax: null,
  evacuation: null,
  reinspection: null,
  damageAtLeast: "",
  floorsMin: null,
  floorsMax: null,
  construction: [],
  occupancy: [],
  itemRatings: [],
  reviewedByEngineer: "any",
  peopleMin: null,
  peopleMax: null,
  recordsMin: null,
  sort: "priority",
  limit: null,
  understood: true,
};

test("valid values from Claude are kept", () => {
  const f = fromClaude({ ...blank, needsVolunteer: true, posting: ["Unsafe"], confidenceMin: 80, itemRatings: ["s3=severe"] });
  assert.ok(f);
  assert.deepEqual(f.volunteer?.posting, ["unsafe"]);
  assert.equal(f.volunteer?.confidenceMin, 80);
  assert.deepEqual(f.volunteer?.items, [{ id: "S3", ratings: ["severe"] }]);
});

test("values outside the allowed lists are dropped, not passed on", () => {
  const f = fromClaude({
    ...blank,
    mapColour: ["purple", "red"],
    needsVolunteer: true,
    posting: ["collapsed"],
    volunteerFrom: "last week",
    claude: "DROP TABLE",
    itemRatings: ["Z9=severe", "S3=awful"],
    sort: "random",
  });
  assert.ok(f);
  assert.deepEqual(f.mapColour, ["red"]);
  assert.deepEqual(f.volunteer?.posting, []);
  assert.equal(f.volunteer?.from, null);
  assert.equal(f.volunteer?.claude, "any");
  assert.deepEqual(f.volunteer?.items, []);
  assert.equal(f.sort, "priority");
});

test("no engineer or volunteer condition unless Claude asks for one", () => {
  const f = fromClaude({ ...blank, engineerColour: ["red"], posting: ["unsafe"] });
  assert.equal(f?.engineer, null);
  assert.equal(f?.volunteer, null);
});
