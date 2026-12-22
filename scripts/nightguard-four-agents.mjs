import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const ID = new Date().toISOString().replace(/[:.]/g, "-");
const OUT = path.join(ROOT, ".nightguard/reports", ID);
const SKIP = new Set([
  ".git", "node_modules", ".omega", ".nightguard",
  "dist", "build", "coverage"
]);
const results = [];
const files = [];

fs.mkdirSync(OUT, { recursive: true });

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name) || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|mjs|cjs|ts|tsx|json|md|yml|yaml)$/.test(e.name)) {
      try {
        if (fs.statSync(p).size <= 512000) files.push(p);
      } catch {}
    }
  }
}

function save(name, data) {
  fs.writeFileSync(
    path.join(OUT, name),
    JSON.stringify(data, null, 2) + "\n",
    { flag: "wx" }
  );
}

function rel(p) {
  return path.relative(ROOT, p).split(path.sep).join("/");
}

function run(command, args, timeout = 90000) {
  const r = spawnSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    timeout,
    maxBuffer: 5 * 1024 * 1024
  });
  return {
    passed: r.status === 0,
    exitCode: r.status,
    output: String(r.stdout || "").slice(-5000),
    error: String(r.stderr || r.error?.message || "").slice(-3000)
  };
}

function record(agent, status, details = {}) {
  results.push({ agent, status, ...details });
  console.log(`[${status}] ${agent}`);
}

/* AGENT 1: PROJECT PLANNER */
function projectPlanner() {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const scripts = pkg.scripts || {};

  const tasks = [
    {
      id: "PP-01",
      title: "Repository and architecture review",
      dependencies: [],
      acceptance: "Project files and entry points are identified."
    },
    {
      id: "CI-01",
      title: "Code intelligence and risk analysis",
      dependencies: ["PP-01"],
      acceptance: "Findings include file, line, evidence and severity."
    },
    {
      id: "PG-01",
      title: "Patch proposal generation",
      dependencies: ["CI-01"],
      acceptance: "Every proposal has evidence and review instructions."
    },
    {
      id: "TA-01",
      title: "Automated testing and regression checks",
      dependencies: ["PG-01"],
      acceptance: "Available checks produce recorded results."
    }
  ];

  const plan = {
    id: crypto.randomUUID(),
    agent: "PROJECT PLANNER",
    createdAt: new Date().toISOString(),
    project: pkg.name || "NIGHTGUARD AI",
    version: pkg.version || null,
    entryPoints: files.filter(f =>
      /(^|\/)(index|main|server|quickstart)\.(js|mjs|ts)$/.test(rel(f))
    ).map(rel),
    availableCommands: scripts,
    tasks,
    executionOrder: tasks.map(t => t.id),
    policy: "No automatic source edits, deployments or Git pushes."
  };

  save("project-plan.json", plan);
  record("Project Planner", "PASS", { tasks: tasks.length });
  return plan;
}

/* AGENT 2: CODE INTELLIGENCE */
function codeIntelligence() {
  const findings = [];

  const rules = [
    ["dynamic-code", /\beval\s*\(|new\s+Function\s*\(/g, "high"],
    ["process-execution", /child_process|execSync|spawnSync/g, "review"],
    ["unfinished-work", /\bTODO\b|\bFIXME\b/g, "low"],
    ["permissive-schema", /additionalProperties\s*:\s*true/g, "medium"],
    ["disabled-test", /\b(?:describe|it|test)\.skip\s*\(/g, "medium"]
  ];

  for (const file of files) {
    let source;
    try {
      source = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }

    source.split(/\r?\n/).forEach((line, i) => {
      for (const [rule, regex, severity] of rules) {
        regex.lastIndex = 0;
        if (regex.test(line)) {
          findings.push({
            id: `CI-${findings.length + 1}`,
            file: rel(file),
            line: i + 1,
            rule,
            severity,
            evidence: line.trim().slice(0, 240),
            recommendation: {
              "dynamic-code": "Review dynamic execution and eliminate untrusted code execution.",
              "process-execution": "Review command arguments and process permissions.",
              "unfinished-work": "Confirm whether the unfinished item blocks release.",
              "permissive-schema": "Consider strict input validation.",
              "disabled-test": "Check why the test is disabled."
            }[rule]
          });
        }
      }
    });
  }

  const report = {
    agent: "CODE INTELLIGENCE",
    filesScanned: files.length,
    findingsCount: findings.length,
    findings
  };

  save("code-intelligence.json", report);
  record("Code Intelligence", "PASS", {
    files: files.length,
    findings: findings.length
  });
  return findings;
}

/* AGENT 3: PATCH GENERATOR */
function patchGenerator(findings) {
  const proposals = findings.map(f => ({
    id: `PATCH-${f.id}`,
    target: f.file,
    line: f.line,
    issue: f.rule,
    severity: f.severity,
    evidence: f.evidence,
    suggestedFix: f.recommendation,
    status: "REVIEW_REQUIRED",
    applied: false,
    approvalRequired: true
  }));

  const report = {
    agent: "PATCH GENERATOR",
    generatedAt: new Date().toISOString(),
    proposalCount: proposals.length,
    proposals,
    policy: "No source changes are applied automatically."
  };

  save("patch-proposals.json", report);
  record("Patch Generator", "PASS", {
    proposals: proposals.length,
    applied: 0
  });
  return proposals;
}

/* AGENT 4: TESTING AGENT */
function testingAgent() {
  const checks = [];

  for (const file of files.filter(f =>
    /\.(mjs|cjs|js)$/.test(f)
  )) {
    checks.push({
      name: `Syntax: ${rel(file)}`,
      ...run(process.execPath, ["--check", file], 30000)
    });
  }

  for (const file of files.filter(f => /\.json$/.test(f))) {
    try {
      JSON.parse(fs.readFileSync(file, "utf8"));
      checks.push({ name: `JSON: ${rel(file)}`, passed: true });
    } catch (e) {
      checks.push({
        name: `JSON: ${rel(file)}`,
        passed: false,
        error: e.message
      });
    }
  }

  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const available = pkg.scripts || {};

  for (const name of [
    "typecheck",
    "check:scaffold",
    "validate",
    "framework",
    "start"
  ]) {
    if (!available[name]) continue;

    checks.push({
      name: `npm run ${name}`,
      ...run("npm", ["run", name], 120000)
    });
  }

  const passed = checks.filter(c => c.passed).length;
  const failed = checks.filter(c => !c.passed).length;

  const report = {
    agent: "TESTING AGENT",
    createdAt: new Date().toISOString(),
    total: checks.length,
    passed,
    failed,
    checks,
    note: "Passing syntax and configuration checks does not prove production readiness."
  };

  save("testing-report.json", report);
  record("Testing Agent", failed ? "NEEDS_ATTENTION" : "PASS", {
    passed, failed
  });

  return report;
}

async function main() {
  console.log("\nNIGHTGUARD AI — FOUR AGENT EXECUTION\n");

  walk(ROOT);

  const plan = projectPlanner();
  const findings = codeIntelligence();
  const patches = patchGenerator(findings);
  const tests = testingAgent();

  const summary = {
    runId: ID,
    project: "NIGHTGUARD AI",
    agents: [
      "Project Planner",
      "Code Intelligence",
      "Patch Generator",
      "Testing Agent"
    ],
    filesScanned: files.length,
    findings: findings.length,
    patchProposals: patches.length,
    testsPassed: tests.passed,
    testsFailed: tests.failed,
    sourceFilesModified: false,
    originalWorkflowHistoryModified: false,
    githubPushPerformed: false,
    releaseReady: false,
    reportDirectory: rel(OUT),
    results
  };

  save("four-agent-summary.json", summary);

  console.log("\n=== FOUR AGENT SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
  console.log("\nReports: " + rel(OUT));
}

main().catch(e => {
  console.error("FOUR AGENT RUN FAILED:", e.message);
  process.exitCode = 1;
});
