import assert from "node:assert/strict";
import test from "node:test";
import { loadSourcePageStatuses } from "../apps/producer/src/lib/sourcePageStatus.ts";

const active = () => false;
test("AC-SRC-11: disabled and unknown capabilities never request workspaces", async () => {
  for (const enabled of [false, undefined, null, "true"]) {
    let reads = 0;
    assert.deepEqual(await loadSourcePageStatuses(async () => ({ enabled }), async () => {
      reads++; return { items: ["unexpected"] };
    }, active), []);
    assert.equal(reads, 0);
  }
});
test("AC-SRC-11: enabled capability preserves every page marker", async () => {
  const items = ["NONE", "MAKING", "READY", "FAILED"].map((state) => ({ state }));
  assert.deepEqual(await loadSourcePageStatuses(async () => ({ enabled: true }),
    async () => ({ items }), active), items);
});
test("AC-SRC-11: failed config never reads status and the next refresh recovers", async () => {
  let reads = 0;
  const read = async () => { reads++; return { items: ["ready"] }; };
  await assert.rejects(loadSourcePageStatuses(async () => { throw new Error("offline"); }, read, active), /offline/);
  assert.equal(reads, 0);
  assert.deepEqual(await loadSourcePageStatuses(async () => ({ enabled: true }), read, active), ["ready"]);
  assert.equal(reads, 1);
});
test("AC-SRC-11: each refresh rechecks capability without retaining old markers", async () => {
  let enabled = true, configs = 0, reads = 0;
  const config = async () => { configs++; return { enabled }; };
  const read = async () => { reads++; return { items: ["ready"] }; };
  assert.deepEqual(await loadSourcePageStatuses(config, read, active), ["ready"]);
  enabled = false;
  assert.deepEqual(await loadSourcePageStatuses(config, read, active), []);
  enabled = true;
  assert.deepEqual(await loadSourcePageStatuses(config, read, active), ["ready"]);
  assert.equal(configs, 3); assert.equal(reads, 2);
});
test("AC-SRC-11: cancellation before config prevents all traffic", async () => {
  await loadSourcePageStatuses(() => assert.fail("config after cancellation"),
    () => assert.fail("status after cancellation"), () => true);
});
test("AC-SRC-11: leaving the account or screen during config prevents the workspace request", async () => {
  let cancelled = false;
  assert.deepEqual(await loadSourcePageStatuses(async () => {
    cancelled = true; return { enabled: true };
  }, () => assert.fail("late status request"), () => cancelled), []);
});
test("AC-SRC-11: leaving during status ignores the previous account response", async () => {
  let cancelled = false;
  assert.deepEqual(await loadSourcePageStatuses(async () => ({ enabled: true }), async () => {
    cancelled = true; return { items: ["private old account marker"] };
  }, () => cancelled), []);
});
test("AC-SRC-11: a status failure remains retryable", async () => {
  const config = async () => ({ enabled: true });
  await assert.rejects(loadSourcePageStatuses(config, async () => { throw new Error("status offline"); }, active), /status offline/);
  assert.deepEqual(await loadSourcePageStatuses(config, async () => ({ items: [] }), active), []);
});
