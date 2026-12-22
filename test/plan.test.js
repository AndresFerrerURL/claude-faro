import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { Plan, limits } from "../src/plan.js";
import { sandbox } from "./helpers.js";

const row = (kind, percent, more = {}) => ({ kind, group: "x", percent, resets_at: "2026-12-25T13:00:00.000Z", severity: "normal", is_active: false, ...more });
const report = rows => JSON.stringify({ type: "assistant", usage_report: { session: {}, rate_limits: rows && { limits: rows } } });

test("reads the limits and tells what is used", () => {
  const found = limits(["{broken", '{"type":"system"}', report([row("session", 13.4), row("weekly_all", 81), row("weekly_scoped", 12, { scope: { model: { display_name: "Fable" } }, severity: "warning" }), row("odd", null), row("something_else", 130, { resets_at: null })])].join("\n"));
  assert.deepEqual(found.map(l => [l.kind, l.only, l.used, l.low]), [["session", null, 13, false], ["weekly_all", null, 81, true], ["weekly_scoped", "Fable", 12, true], ["something_else", null, 100, true]]);
  assert.deepEqual([found[0].resets, found[3].resets], [Date.parse("2026-12-25T13:00:00Z"), null]);
  for (const nothing of ["", "null", report(null), report(undefined), '{"usage_report":3}']) assert.equal(limits(nothing), null);
});

test("asks the command, without repeating, and says if sign-in is missing", async t => {
  const s = sandbox(t), claude = `${s.root}/fake-claude`, asked = `${s.root}/asked`;
  const answer = (usage, signed) => fs.writeFileSync(claude, `#!/bin/sh\necho "$PWD $CLAUDECODE $1" >> ${asked}\nif [ "$1" = auth ]; then echo '${JSON.stringify(signed)}'; else echo '${usage}'; fi\n`, { mode: 0o755 });
  process.env.CLAUDECODE = "1";
  t.after(() => { delete process.env.CLAUDECODE; });
  const plan = new Plan(s.paths, () => claude), at = 1_000_000;
  answer("{}", { loggedIn: false });
  assert.equal(await plan.refresh(at), true);
  assert.equal(plan.data.state, "login");
  assert.equal(await plan.refresh(at + 1000), false, "not yet");
  answer("{}", { loggedIn: true, authMethod: "oauth_token" });
  await plan.refresh(at + 60_500);
  assert.equal(plan.data.state, "login", "a bare token cannot see the limits");
  answer(report([row("session", 40)]), { loggedIn: true });
  assert.equal(await plan.refresh(at + 121_000), true);
  assert.deepEqual([plan.data.state, plan.data.limits[0].used], ["ok", 40]);
  answer("{}", { loggedIn: true, authMethod: "claude.ai" });
  await plan.refresh(at + 500_000);
  assert.equal(plan.data.limits[0].used, 40, "a single failure keeps the data");
  for (const line of fs.readFileSync(asked, "utf8").trim().split("\n")) assert.match(line, /\/data\/usage {2}(-p|auth)$/);
  const none = new Plan(s.paths, () => null);
  await none.refresh(at);
  assert.equal(none.data.state, "missing");
});
