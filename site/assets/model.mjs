export const workstreams = { kernel: "Kernel", server: "Server", desktop: "Desktop" };
export const statuses = {
  implemented: "Implemented", "in-progress": "In progress", todo: "To do", unclear: "Status unclear",
};
export const verificationStates = {
  "not-run": "Host checks not run",
  "host-checked": "Host checks passed",
  "target-verified": "Target verified",
  failed: "Host checks failed",
  unknown: "Host checks unclear",
};
export const hostCheckStates = {
  "host-checked": "Host checks passed",
  "not-run": "Host checks not run",
  failed: "Host checks failed",
  unknown: "Host checks unclear",
};
export const targetCheckStates = {
  "target-verified": "Target verified",
  "target-not-run": "Target checks not run",
  "target-failed": "Target checks failed",
};
export const annealStates = {
  verified: "Verified", partial: "Partial coverage", pending: "Pending evidence", stale: "Stale evidence",
  unsupported: "Unsupported", failed: "Failed", deferred: "Deferred",
};
export const formalVerificationStates = {
  "not-run": "Not run",
  verified: "Verified (all scopes)",
  partial: "Partially verified",
  pending: "Pending evidence",
  stale: "Stale evidence",
  failed: "Failed",
  unsupported: "Unsupported",
  deferred: "Deferred",
};
export const formalVerificationFilters = {
  "any-verified": "Any verified proof",
  verified: "Verified (all scopes)",
  partial: "Partially verified",
  pending: "Pending evidence",
  stale: "Stale evidence",
  failed: "Failed",
  unsupported: "Unsupported",
  deferred: "Deferred",
  "not-run": "Not run",
};
export const annealScopes = {
  "standalone-helper": "Standalone helper", "kernel-product": "Kbuild product", "server-product": "Server product",
  "desktop-product": "Desktop product, including GPUI, Kit and Fractal", gpui: "GPUI", kit: "Kit", fractal: "Fractal",
};
const workstreamScopes = {
  kernel: ["standalone-helper", "kernel-product"], server: ["server-product"],
  desktop: ["desktop-product", "gpui", "kit", "fractal"],
};
export const verificationChecks = { buildVerification: "Build", parityVerification: "Parity", contractVerification: "Contracts" };
export const checkStates = { "not-run": "Not run", verified: "Passed", failed: "Failed" };
const checkKeyPrefixes = { buildVerification: "build", parityVerification: "parity", contractVerification: "contract" };
const checkOptionOrder = ["verified", "not-run", "failed"];
const extraCheckFilters = Object.fromEntries(
  Object.entries(verificationChecks).flatMap(([field, label]) =>
    checkOptionOrder.map(state => [
      `${checkKeyPrefixes[field]}-${state}`,
      `${label} ${checkStates[state].toLowerCase()}`,
    ]))
);
export const checkFilters = { ...hostCheckStates, ...targetCheckStates, ...extraCheckFilters };
export const designStates = {
  ready: "Design ready", conditional: "Design conditional",
  incomplete: "Design incomplete", unknown: "Design readiness unclear",
};
export const defaults = { workstream: "all", status: "all", verification: "all", checks: "all", q: "" };

function withFallback(value, options) {
  return Object.hasOwn(options, value) ? value : "all";
}

export function readFilters(params) {
  const statusOptions = { ...statuses, blocked: "Blocked" };
  return {
    workstream: withFallback(params.get("workstream"), workstreams),
    status: withFallback(params.get("status"), statusOptions),
    verification: withFallback(params.get("verification"), formalVerificationFilters),
    checks: withFallback(params.get("checks"), checkFilters),
    q: (params.get("q") ?? "").slice(0, 160),
  };
}

export function writeFilters(params, filters) {
  for (const [key, defaultValue] of Object.entries(defaults)) {
    const value = filters[key] ?? defaultValue;
    if (value === defaultValue) params.delete(key);
    else params.set(key, value);
  }
  return params;
}

export function formalVerificationState(task) {
  return task.anneal ? task.anneal.status : "not-run";
}

export function hasVerifiedProof(task) {
  return Boolean(task.anneal && (
    task.anneal.status === "verified" ||
    task.anneal.scopes.some(scope => scope.status === "verified")
  ));
}

export function verifiedScopeLines(task) {
  if (!task.anneal) return [];
  return task.anneal.scopes
    .filter(scope => scope.status === "verified")
    .map(scope => {
      const name = annealScopes[scope.scope];
      const ratio = scope.coverage ? ` ${scope.coverage.verified}/${scope.coverage.total}` : "";
      return `${name}:${ratio} verified`;
    });
}

export function rowFormalState(task) {
  const state = formalVerificationState(task);
  return task.status === "todo" && state === "not-run" ? null : state;
}

export function rowChecks(task) {
  const items = taskChecks(task);
  return items.length === 1 && items[0].dimension === "host" && items[0].value === "not-run" ? [] : items;
}

export function matchesFormalVerification(task, verification) {
  if (verification === "all") return true;
  if (verification === "any-verified") return hasVerifiedProof(task);
  return formalVerificationState(task) === verification;
}

export function matchesCheck(task, check) {
  if (check === "all") return true;
  if (Object.hasOwn(hostCheckStates, check)) return task.verification === check;
  if (check === "target-verified") {
    return task.verification === "target-verified" || task.targetVerification === "verified";
  }
  if (check === "target-not-run") return task.targetVerification === "not-run";
  if (check === "target-failed") return task.targetVerification === "failed";
  for (const [field, prefix] of Object.entries(checkKeyPrefixes)) {
    if (check.startsWith(`${prefix}-`)) return task[field] === check.slice(prefix.length + 1);
  }
  return false;
}

export function availableCheckFilters(tasks, selected = "all") {
  const result = {};
  for (const [key, label] of Object.entries(checkFilters)) {
    if (key === selected || tasks.some(task => matchesCheck(task, key))) {
      result[key] = label;
    }
  }
  return result;
}

export function taskChecks(task) {
  const items = [];
  if (task.verification === "target-verified") {
    items.push({ dimension: "target", label: "Target runtime", value: "verified", text: "Target verified", badge: "Target verified" });
  } else {
    const hostText = { "host-checked": "Host checks passed", "not-run": "Not run", failed: "Failed", unknown: "Unclear" };
    const hostBadge = { "host-checked": "Host passed", "not-run": "Host not run", failed: "Host failed", unknown: "Host unclear" };
    items.push({
      dimension: "host",
      label: "Host checks",
      value: task.verification,
      text: hostText[task.verification],
      badge: hostBadge[task.verification],
    });
  }
  if (task.targetVerification && !(task.verification === "target-verified" && task.targetVerification === "verified")) {
    const targetText = { verified: "Target verified", "not-run": "Not run", failed: "Failed" };
    const targetBadge = { verified: "Target verified", "not-run": "Target not run", failed: "Target failed" };
    items.push({
      dimension: "target",
      label: "Target runtime",
      value: task.targetVerification,
      text: targetText[task.targetVerification],
      badge: targetBadge[task.targetVerification],
    });
  }
  for (const [key, label] of Object.entries(verificationChecks)) {
    if (task[key]) {
      items.push({
        dimension: checkKeyPrefixes[key],
        label,
        value: task[key],
        text: checkStates[task[key]],
        badge: `${label} ${checkStates[task[key]].toLowerCase()}`,
      });
    }
  }
  return items;
}

export function taskView(tasks, filters) {
  const words = filters.q.trim().toLowerCase().split(/\s+/u).filter(Boolean);
  const scoped = tasks.filter(task => filters.workstream === "all" || task.workstream === filters.workstream);
  const counts = { implemented: 0, "in-progress": 0, todo: 0, unclear: 0, blocked: 0 };
  for (const task of scoped) {
    counts[task.status]++;
    if (task.blocked) counts.blocked++;
  }
  const verification = filters.verification ?? "all";
  const checks = filters.checks ?? "all";
  const matches = scoped.filter(task => {
    const statusMatches = filters.status === "all" ||
      (filters.status === "blocked" ? task.blocked : task.status === filters.status);
    const verificationMatches = matchesFormalVerification(task, verification);
    const checksMatches = matchesCheck(task, checks);
    const text = [task.id, task.title].join(" ").toLowerCase();
    return statusMatches && verificationMatches && checksMatches && words.every(word => text.includes(word));
  });
  return { matches, counts, total: scoped.length };
}

function objectWithKeys(value, keys) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function validText(value, limit) {
  return typeof value === "string" && value.trim() === value && value.length > 0 && value.length <= limit &&
    !/[\u0000-\u001f\u007f]/u.test(value);
}

function publicLink(link) {
  if (!objectWithKeys(link, ["label", "url"]) || !validText(link.label, 60) || !validText(link.url, 250)) return false;
  try {
    const url = new URL(link.url);
    return url.origin === "https://github.com" && !url.username && !url.password &&
      /^\/imagine-engineering\/rust-linux-build(?:\/|$)/u.test(url.pathname);
  } catch {
    return false;
  }
}

function validAnneal(anneal, workstream) {
  if (!objectWithKeys(anneal, ["status", "scopes"]) || typeof anneal.status !== "string" ||
      !Object.hasOwn(annealStates, anneal.status) || !Array.isArray(anneal.scopes) || !anneal.scopes.length) return false;
  const seen = new Set();
  for (const item of anneal.scopes) {
    const keys = ["scope", "status"];
    if (item && Object.hasOwn(item, "coverage")) keys.push("coverage");
    if (item && Object.hasOwn(item, "evidence")) keys.push("evidence");
    if (!objectWithKeys(item, keys) || !workstreamScopes[workstream]?.includes(item.scope) || seen.has(item.scope) ||
        typeof item.status !== "string" || !Object.hasOwn(annealStates, item.status)) return false;
    seen.add(item.scope);
    if (keys.includes("coverage")) {
      if (!objectWithKeys(item.coverage, ["verified", "total"])) return false;
      const { verified, total } = item.coverage;
      if (!Number.isSafeInteger(total) || !Number.isSafeInteger(verified) || total < 1 ||
          verified < 0 || verified > total || (verified === total) !== (item.status === "verified")) return false;
    }
    if (item.status === "verified" && !keys.includes("coverage")) return false;
    if (keys.includes("evidence") && (item.status !== "verified" || typeof item.evidence !== "string" ||
        !/^https:\/\/github\.com\/imagine-engineering\/rust-linux-build\/(?:(?:issues|pull)\/[1-9][0-9]{0,8}|commit\/[0-9a-f]{40})$/u.test(item.evidence))) return false;
  }
  const allVerified = anneal.scopes.every(item => item.status === "verified");
  return (anneal.status === "verified") === allVerified;
}

export function validateSnapshot(snapshot) {
  if (!objectWithKeys(snapshot, ["schema", "snapshotUpdatedAt", "tasks"]) ||
      snapshot.schema !== "rust-linux-build.snapshot/v1" || !Array.isArray(snapshot.tasks)) {
    throw new Error("Invalid public snapshot format");
  }
  const timestamp = snapshot.snapshotUpdatedAt;
  if (timestamp === null ? snapshot.tasks.length > 0 :
      typeof timestamp !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(timestamp) ||
      Number.isNaN(Date.parse(timestamp)) || new Date(timestamp).toISOString().replace(".000Z", "Z") !== timestamp) {
    throw new Error("Invalid public snapshot timestamp");
  }
  const seen = new Set();
  for (const task of snapshot.tasks) {
    const keys = ["id", "workstream", "title", "status", "blocked", "verification", "design", "links"];
    if (task && Object.hasOwn(task, "summary")) keys.push("summary");
    if (task && Object.hasOwn(task, "targetVerification")) keys.push("targetVerification");
    if (task && Object.hasOwn(task, "anneal")) keys.push("anneal");
    const checks = Object.keys(verificationChecks).filter(key => task && Object.hasOwn(task, key));
    keys.push(...checks);
    if (!objectWithKeys(task, keys) ||
        (keys.includes("targetVerification") && !["not-run", "verified", "failed"].includes(task.targetVerification)) ||
        (keys.includes("anneal") && !validAnneal(task.anneal, task.workstream)) ||
        checks.some(key => typeof task[key] !== "string" || !Object.hasOwn(checkStates, task[key])) ||
        !Object.hasOwn(workstreams, task.workstream) || typeof task.id !== "string" ||
        !/^(kernel|server|desktop)-\d{3,6}$/u.test(task.id) || !task.id.startsWith(task.workstream + "-") || seen.has(task.id) ||
        !validText(task.title, 110) || (keys.includes("summary") && !validText(task.summary, 360)) ||
        !Object.hasOwn(statuses, task.status) || typeof task.blocked !== "boolean" ||
        (task.blocked && task.status === "implemented") ||
        !Object.hasOwn(verificationStates, task.verification) ||
        (task.design !== null && !Object.hasOwn(designStates, task.design)) ||
        !Array.isArray(task.links) || task.links.length > 4 || !task.links.every(publicLink)) {
      throw new Error("Invalid or duplicate task in public snapshot");
    }
    seen.add(task.id);
  }
  return snapshot;
}
