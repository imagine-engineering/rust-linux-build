import assert from "node:assert/strict";
import test from "node:test";
import {
  availableCheckFilters, defaults, formalVerificationState, formalVerificationStates,
  hasVerifiedProof, readFilters, rowChecks, rowFormalState, taskChecks, taskView,
  validateSnapshot, verifiedScopeLines, writeFilters,
} from "../site/assets/model.mjs";

function example(id, workstream, title, status, verification, blocked = false) {
  return { id, workstream, title, status, verification, blocked, design: "ready", links: [], summary: "Test example" };
}

const tasks = [
  example("kernel-001", "kernel", "Prepare the test lane", "implemented", "host-checked"),
  example("kernel-002", "kernel", "Run the test lane", "in-progress", "not-run", true),
  example("server-001", "server", "Package the fixture", "todo", "not-run"),
  example("desktop-001", "desktop", "Verify the window", "unclear", "unknown"),
];
const document = { schema: "rust-linux-build.snapshot/v1", snapshotUpdatedAt: "2026-01-02T10:00:00Z", tasks };

test("counts each primary status once, with blockers shown independently", () => {
  const { counts, total } = taskView(tasks, defaults);
  assert.deepEqual(counts, { implemented: 1, "in-progress": 1, todo: 1, unclear: 1, blocked: 1 });
  assert.equal(total, 4);
});

test("combines independent formal verification and checks filters within a workstream", () => {
  const view = taskView(tasks, {
    workstream: "kernel", status: "blocked", q: "LANE RUN", verification: "not-run", checks: "not-run",
  });
  assert.deepEqual(view.matches.map(task => task.id), ["kernel-002"]);
  assert.equal(view.total, 2);
  assert.equal(view.counts.implemented, 1);
  assert.equal(taskView(tasks, { ...defaults, verification: "not-run", checks: "host-checked" }).matches.length, 1);
  assert.equal(taskView(tasks, { ...defaults, verification: "verified", checks: "host-checked" }).matches.length, 0);
  assert.equal(taskView(tasks, { ...defaults, q: "desktop-001" }).matches.length, 1);
  assert.equal(taskView(tasks, { ...defaults, workstream: "server", status: "implemented" }).matches.length, 0);
});

test("restores shareable filter state for verification and checks independently and ignores unknown choices", () => {
  const filters = readFilters(new URLSearchParams("workstream=desktop&status=bogus&verification=deferred&checks=unknown&q=window"));
  assert.deepEqual(filters, {
    workstream: "desktop", status: "all", verification: "deferred", checks: "unknown", q: "window",
  });
  const params = writeFilters(new URLSearchParams("status=bad&other=kept"), filters);
  assert.equal(params.toString(), "other=kept&workstream=desktop&verification=deferred&checks=unknown&q=window");

  const rejectedMixed = readFilters(new URLSearchParams("verification=host-checked&checks=anneal-verified"));
  assert.deepEqual(rejectedMixed, defaults);
});

test("maps Formal verification exclusively to task.anneal so stage breakdowns are mutually exclusive", () => {
  const stageTasks = [
    example("kernel-001", "kernel", "Unverified host-checked task", "implemented", "host-checked"),
    {
      ...example("kernel-002", "kernel", "Stale Anneal task", "implemented", "host-checked"),
      anneal: { status: "stale", scopes: [{ scope: "standalone-helper", status: "stale" }] },
    },
    {
      ...example("kernel-003", "kernel", "Verified Anneal task", "implemented", "host-checked"),
      anneal: { status: "verified", scopes: [{ scope: "kernel-product", status: "verified", coverage: { verified: 2, total: 2 } }] },
    },
  ];
  assert.equal(formalVerificationState(stageTasks[0]), "not-run");
  assert.equal(formalVerificationState(stageTasks[1]), "stale");
  assert.equal(formalVerificationState(stageTasks[2]), "verified");
  assert.deepEqual(Object.values(formalVerificationStates), [
    "Not run", "Verified (all scopes)", "Partially verified", "Pending evidence", "Stale evidence", "Failed", "Unsupported", "Deferred",
  ]);
  const sum = Object.keys(formalVerificationStates)
    .reduce((total, state) => total + stageTasks.filter(task => formalVerificationState(task) === state).length, 0);
  assert.equal(sum, stageTasks.length);
  assert.equal(taskView(stageTasks, { ...defaults, verification: "not-run" }).matches.length, 1);
  assert.equal(taskView(stageTasks, { ...defaults, verification: "stale" }).matches.length, 1);
  assert.equal(taskView(stageTasks, { ...defaults, verification: "verified" }).matches.length, 1);
  assert.equal(taskView(stageTasks, { ...defaults, verification: "any-verified" }).matches.length, 1);
});

test("matches partially and fully verified proofs under any-verified and extracts inline scope lines", () => {
  const partialTask = {
    ...example("kernel-1701", "kernel", "Seed word helper", "implemented", "host-checked"),
    anneal: {
      status: "partial",
      scopes: [
        { scope: "standalone-helper", status: "verified", coverage: { verified: 1, total: 1 } },
        { scope: "kernel-product", status: "pending" },
      ],
    },
  };
  const pendingTask = {
    ...example("kernel-1746", "kernel", "JBD2 recovery", "in-progress", "host-checked"),
    anneal: { status: "pending", scopes: [{ scope: "kernel-product", status: "pending" }] },
  };
  assert.equal(hasVerifiedProof(partialTask), true);
  assert.equal(hasVerifiedProof(pendingTask), false);
  assert.deepEqual(verifiedScopeLines(partialTask), ["Standalone helper: 1/1 verified"]);
  assert.deepEqual(verifiedScopeLines(pendingTask), []);
  assert.deepEqual(
    taskView([partialTask, pendingTask], { ...defaults, verification: "any-verified" }).matches.map(t => t.id),
    ["kernel-1701"],
  );
  const filters = readFilters(new URLSearchParams("verification=any-verified"));
  assert.equal(filters.verification, "any-verified");
  assert.equal(writeFilters(new URLSearchParams(), filters).toString(), "verification=any-verified");
});

test("accepts an empty snapshot and rejects duplicate rows or an invalid timestamp", () => {
  const empty = { ...document, snapshotUpdatedAt: null, tasks: [] };
  assert.equal(validateSnapshot(empty), empty);
  assert.equal(validateSnapshot(document), document);
  assert.throws(() => validateSnapshot({ ...document, tasks: [...tasks, tasks[0]] }), /duplicate/);
  assert.throws(() => validateSnapshot({ ...document, milestoneTotal: 50 }), /format/);
  assert.throws(() => validateSnapshot({ ...document, snapshotUpdatedAt: "2026-02-30T10:00:00Z" }), /timestamp/);
});

test("rejects private or unsafe links and fields outside the public schema", () => {
  for (const url of [
    "https://github.com/imagine-engineering/rust-linux/blob/main/data",
    "https://github.com/imagine-engineering/rust-linux-build-malicious",
    "https://example.com/imagine-engineering/rust-linux-build",
    "javascript:alert(1)",
  ]) {
    assert.throws(() => validateSnapshot({ ...document, tasks: [{ ...tasks[0], links: [{ label: "Doc", url }] }] }));
  }
  assert.throws(() => validateSnapshot({ ...document, tasks: [{ ...tasks[0], sourceCommit: "123" }] }));
  const task = { ...tasks[0], design: null, links: [{ label: "Doc", url: "https://github.com/imagine-engineering/rust-linux-build/blob/main/README.md" }] };
  assert.doesNotThrow(() => validateSnapshot({ ...document, tasks: [task] }));
});

test("displays explicit target evidence independently of host checks and formal verification", () => {
  const host = { ...tasks[0], targetVerification: "not-run" };
  const both = { ...host, targetVerification: "verified" };
  assert.doesNotThrow(() => validateSnapshot({ ...document, tasks: [host] }));
  assert.throws(() => validateSnapshot({ ...document, tasks: [{ ...host, targetVerification: "pending-raw" }] }));
  assert.equal(taskView([host], { ...defaults, checks: "host-checked" }).matches.length, 1);
  assert.equal(taskView([host], { ...defaults, checks: "target-not-run" }).matches.length, 1);
  assert.equal(taskView([host], { ...defaults, checks: "target-verified" }).matches.length, 0);
  assert.equal(taskView([both], { ...defaults, checks: "target-verified" }).matches.length, 1);
  assert.equal(taskView([both], { ...defaults, verification: "not-run", checks: "target-verified" }).matches.length, 1);
  assert.deepEqual(
    taskChecks({ ...tasks[0], verification: "target-verified", targetVerification: "verified" }).map(item => [item.label, item.text]),
    [["Target runtime", "Target verified"]],
  );
  assert.equal(taskView([host], { ...defaults, q: host.summary }).matches.length, 0);
});

test("accepts a title-only row from the approved expansion", () => {
  const { summary, ...row } = tasks[0];
  assert.doesNotThrow(() => validateSnapshot({ ...document, tasks: [row] }));
  assert.throws(() => validateSnapshot({ ...document, tasks: [{ ...row, scope: "private" }] }));
  assert.throws(() => validateSnapshot({ ...document, tasks: [{ ...row, task: "private:1.1" }] }));
});

test("keeps scoped Anneal coverage separate from host, build, parity, contract and runtime checks", () => {
  const scoped = {
    ...tasks[0],
    buildVerification: "verified",
    parityVerification: "verified",
    contractVerification: "failed",
    targetVerification: "not-run",
    anneal: {
      status: "partial",
      scopes: [
        { scope: "standalone-helper", status: "verified", coverage: { verified: 1, total: 1 } },
        { scope: "kernel-product", status: "pending" },
      ],
    },
  };
  assert.doesNotThrow(() => validateSnapshot({ ...document, tasks: [scoped] }));
  assert.equal(taskView([scoped], { ...defaults, verification: "partial" }).matches.length, 1);
  assert.equal(taskView([scoped], { ...defaults, verification: "verified" }).matches.length, 0);
  assert.equal(taskView([tasks[0]], { ...defaults, verification: "pending" }).matches.length, 0);
  for (const checks of ["host-checked", "target-not-run", "build-verified", "parity-verified", "contract-failed"]) {
    assert.equal(taskView([scoped], { ...defaults, checks }).matches.length, 1);
  }
  assert.equal(taskView([scoped], { ...defaults, verification: "partial", checks: "build-verified" }).matches.length, 1);
  assert.equal(taskView([scoped], { ...defaults, verification: "not-run", checks: "build-verified" }).matches.length, 0);
  assert.deepEqual(
    taskChecks(scoped).map(item => [item.label, item.text]),
    [
      ["Host checks", "Host checks passed"],
      ["Target runtime", "Not run"],
      ["Build", "Passed"],
      ["Parity", "Passed"],
      ["Contracts", "Failed"],
    ],
  );
});

test("hides check dimensions with 0 tasks while retaining an actively selected URL filter", () => {
  const available = availableCheckFilters(tasks);
  assert.deepEqual(Object.keys(available), ["host-checked", "not-run", "unknown"]);
  assert.equal(Object.hasOwn(available, "build-verified"), false);
  assert.equal(Object.hasOwn(available, "target-verified"), false);

  const preserved = availableCheckFilters(tasks, "target-verified");
  assert.equal(Object.hasOwn(preserved, "target-verified"), true);
});

test("omits redundant Not run badges on task rows while keeping unverified active/implemented rows flagged", () => {
  const todoPlain = example("kernel-010", "kernel", "Pending task", "todo", "not-run");
  const todoDeferred = {
    ...example("desktop-010", "desktop", "Deferred desktop task", "todo", "not-run"),
    anneal: { status: "deferred", scopes: [{ scope: "desktop-product", status: "deferred" }] },
  };
  const inProgressPlain = example("kernel-011", "kernel", "Active task", "in-progress", "not-run");
  const implHostChecked = example("kernel-012", "kernel", "Implemented task", "implemented", "host-checked");

  assert.equal(rowFormalState(todoPlain), null);
  assert.deepEqual(rowChecks(todoPlain), []);
  assert.equal(formalVerificationState(todoPlain), "not-run");
  assert.equal(taskChecks(todoPlain).length, 1);

  assert.equal(rowFormalState(todoDeferred), "deferred");
  assert.deepEqual(rowChecks(todoDeferred), []);

  assert.equal(rowFormalState(inProgressPlain), "not-run");
  assert.deepEqual(rowChecks(inProgressPlain), []);

  assert.equal(rowFormalState(implHostChecked), "not-run");
  assert.deepEqual(rowChecks(implHostChecked).map(item => item.badge), ["Host passed"]);
});

test("rejects an Anneal pass without complete approved coverage and private fields inside Anneal", () => {
  const scope = { scope: "kernel-product", status: "verified", coverage: { verified: 2, total: 2 } };
  const row = { ...tasks[0], anneal: { status: "verified", scopes: [scope] } };
  assert.doesNotThrow(() => validateSnapshot({ ...document, tasks: [row] }));
  for (const item of [
    { ...scope, coverage: undefined }, { ...scope, coverage: { verified: 1, total: 2 } },
    { ...scope, coverage: { verified: 2, total: 2, config: "private" } },
    { ...scope, scope: "desktop-product" }, { ...scope, privateReceipt: "raw/receipt.json" },
    { ...scope, evidence: "https://github.com/imagine-engineering/rust-linux-build/issues/1?private=receipt" },
    { ...scope, evidence: "https://github.com/imagine-engineering/rust-linux/issues/1" },
  ]) {
    assert.throws(() => validateSnapshot({ ...document, tasks: [{ ...row, anneal: { status: "verified", scopes: [item] } }] }));
  }
});
