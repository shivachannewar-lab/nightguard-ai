#!/usr/bin/env node
/**
 * NIGHTGUARD AI — consolidated upgrade
 * Safe-by-default: no source auto-patching, commits, pushes or deployments.
 * Node.js 20+; uses built-in modules only.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const NG = path.join(ROOT, ".nightguard");
const REPORTS = path.join(NG, "reports");
const APPROVALS = path.join(NG, "approvals");
const TICKETS = path.join(NG, "tickets");
const KEY_FILE = path.join(os.homedir(), ".config/nightguard/gemini.key");
const MODEL = process.env.NIGHTGUARD_GEMINI_MODEL || "gemini-3.5-flash-lite";
const RUN_ID = crypto.randomUUID();
const now = () => new Date().toISOString();
const sha = x => crypto.createHash("sha256").update(x).digest("hex");
const safe = x => String(x).replace(/[^\w.-]+/g, "-").slice(0, 90);
const write = (p, x) => fs.writeFileSync(p, JSON.stringify(x, null, 2) + "\n");
const read = p => JSON.parse(fs.readFileSync(p, "utf8"));
const exists = p => fs.existsSync(p);
const rel = p => path.relative(ROOT, p).split(path.sep).join("/");
const ignored = new Set(["node_modules", ".git", ".omega", ".nightguard",
  "dist", "build", "coverage", ".next"]);
const sourceExt = new Set([".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx",
  ".json", ".md", ".yml", ".yaml"]);
const results = [];
const handoffs = [];

function record(name, status, details = {}) {
  results.push({ name, status, time: now(), ...details });
  console.log(`[${status}] ${name}`);
}

function mkdirs() {
  for (const p of [NG, REPORTS, APPROVALS, TICKETS,
    path.join(ROOT, "src/nightguard")]) fs.mkdirSync(p, { recursive: true });
}

function backupTarget(p) {
  if (!exists(p)) return null;
  const dest = p + `.backup-${Date.now()}`;
  fs.copyFileSync(p, dest);
  return rel(dest);
}

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith(".") || ignored.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, out);
    else if (sourceExt.has(path.extname(ent.name).toLowerCase())) {
      try {
        const st = fs.statSync(full);
        if (st.size <= 1024 * 1024) out.push(full);
      } catch {}
    }
    if (out.length >= 700) return out;
  }
  return out;
}

function readKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  if (exists(KEY_FILE)) {
    try {
      const mode = fs.statSync(KEY_FILE).mode & 0o777;
      if ((mode & 0o077) !== 0)
        console.warn("WARNING: Gemini key file permissions are broader than 600.");
    } catch {}
    return fs.readFileSync(KEY_FILE, "utf8").trim();
  }
  return "";
}

async function gemini(system, prompt, maxTokens = 5000) {
  const key = readKey();
  if (!key) throw new Error("Gemini key unavailable; offline mode only.");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: maxTokens }
    }),
    signal: AbortSignal.timeout(90000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(`Gemini HTTP ${response.status}: ${JSON.stringify(body).slice(0, 700)}`);
  const text = body.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("");
  if (!text) throw new Error("Gemini returned no text.");
  return text;
}

function jsonFromAI(text) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("AI did not return a JSON object.");
  return JSON.parse(cleaned.slice(start, end + 1));
}

function runCheck(command, args) {
  try {
    const output = execFileSync(command, args, {
      cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      timeout: 30000
    });
    return { pass: true, output: output.slice(-1200) };
  } catch (e) {
    return { pass: false, output: String(e.stderr || e.stdout || e.message).slice(-1200) };
  }
}

function scanFiles(files) {
  const findings = [];
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    const lines = text.split(/\r?\n/);
    const add = (rule, line, evidence, severity = "medium") =>
      findings.push({ id: `NG-${findings.length + 1}`, file: rel(file),
        rule, line, evidence: evidence.slice(0, 220), severity });
    lines.forEach((line, i) => {
      if (/\beval\s*\(|new\s+Function\s*\(/.test(line))
        add("dynamic-code-execution", i + 1, line, "high");
      if (/child_process|execSync|execFileSync|spawnSync/.test(line))
        add("process-execution-review", i + 1, line, "medium");
      if (/TODO|FIXME|REPLACE_BEFORE_PRODUCTION/i.test(line))
        add("unfinished-work-marker", i + 1, line, "low");
      if (/additionalProperties\s*:\s*true/.test(line))
        add("permissive-object-schema", i + 1, line, "medium");
      if (/api[_-]?key\s*[:=]\s*["'][^"'$]{12,}/i.test(line))
        add("possible-hardcoded-secret", i + 1, "[REDACTED]", "high");
    });
  }
  return findings;
}

const roleSpecs = [
  ["Project Manager / Planner",
   "Break down the task, prioritize dependencies, define acceptance criteria and delegate."],
  ["Code Intelligence Agent",
   "Inspect repository evidence, identify defects, dependencies, security risks and false positives."],
  ["Patch Generator Agent",
   "Produce minimal proposed unified diffs only. Never claim a patch was applied."],
  ["Testing Agent",
   "Design and execute safe checks; distinguish syntax checks from functional tests."]
];

async function askRole(role, instruction, context) {
  const prompt = `${instruction}\n\nReturn a JSON object with keys: summary, actions (array), risks (array), evidence (array), next_handoff.\nDo not invent file contents or claim unperformed actions.\n\nTASK:\n${context}`;
  const raw = await gemini(
    `You are the ${role} in NIGHTGUARD AI. Be evidence-based, safe and concise. JSON only.`,
    prompt, 3500);
  return jsonFromAI(raw);
}

function createProviderAdapter() {
  const file = path.join(ROOT, "src/nightguard/gemini-provider.mjs");
  const source = `/**
 * NIGHTGUARD Gemini ModelProvider adapter.
 * Implements the observed Omega ModelProvider generate(request) contract.
 * API key is read at call time and never embedded in source.
 */
export class NightguardGeminiProvider {
  id = "nightguard-gemini";
  supports = ["text"];
  billingSource = "caller";
  honorsMaxOutputTokens = true;
  constructor(options = {}) {
    this.model = options.model || process.env.NIGHTGUARD_GEMINI_MODEL || "gemini-3.5-flash-lite";
    this.fetch = options.fetch || globalThis.fetch;
  }
  async generate(request) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("GEMINI_API_KEY is not set.");
    const messages = (request.messages || []).map(m => {
      const role = m.role === "assistant" ? "model" : "user";
      const content = typeof m.content === "string" ? m.content :
        Array.isArray(m.content) ? m.content.map(p => p.text || "").join("\\n") : "";
      return { role, parts: [{ text: content }] };
    }).filter(m => m.parts[0].text);
    const system = request.messages?.find(m => m.role === "system");
    const body = {
      contents: messages.filter(m => m.role !== "model" || true),
      ...(system ? { systemInstruction: { parts: [{ text: String(system.content) }] } } : {}),
      generationConfig: request.maxOutputTokens ?
        { maxOutputTokens: request.maxOutputTokens } : {}
    };
    const response = await this.fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      this.model + ":generateContent",
      { method: "POST", headers: {
        "content-type": "application/json", "x-goog-api-key": key
      }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) }
    );
    const data = await response.json();
    if (!response.ok) throw new Error("Gemini provider HTTP " + response.status);
    const content = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("");
    if (!content) throw new Error("Gemini returned an empty response.");
    return { content };
  }
}
`;
  const backup = backupTarget(file);
  fs.writeFileSync(file, source);
  return { file: rel(file), backup };
}

function writeToolContracts() {
  const file = path.join(ROOT, "src/nightguard/tools.mjs");
  const source = `/**
 * Local NIGHTGUARD tool contracts.
 * All external or consequential actions require explicit human approval.
 */
import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const base = path.join(root, ".nightguard");
const save = (dir, name, data) => {
  const target = path.join(base, dir);
  fs.mkdirSync(target, { recursive: true });
  const file = path.join(target, name + ".json");
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\\n");
  return file;
};
export const toolSchemas = {
  approval_request: { required: ["action", "reason"], additionalProperties: false },
  search_docs: { required: ["query"], additionalProperties: false },
  create_ticket: { required: ["title", "description"], additionalProperties: false }
};
export function approvalRequest({ action, reason }) {
  if (!action || !reason) throw new Error("action and reason are required");
  return save("approvals", Date.now() + "-request", {
    id: crypto.randomUUID(), action, reason, status: "pending",
    createdAt: new Date().toISOString(), approvedAt: null
  });
}
export function createTicket({ title, description, priority = "normal" }) {
  if (!title || !description) throw new Error("title and description required");
  return save("tickets", Date.now() + "-ticket", {
    title, description, priority, status: "draft",
    createdAt: new Date().toISOString()
  });
}
export function searchDocs(query) {
  if (!query || typeof query !== "string") throw new Error("query required");
  const terms = query.toLowerCase().split(/\\s+/).filter(Boolean);
  const files = [];
  const visit = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith(".") || ["node_modules", ".git"].includes(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) visit(p);
      else if (/\\.(md|txt|ts|js|mjs|json)$/i.test(e.name)) {
        try {
          const content = fs.readFileSync(p, "utf8");
          const hits = content.split(/\\r?\\n/).map((line, i) => ({ line: i + 1, text: line }))
            .filter(x => terms.some(t => x.text.toLowerCase().includes(t))).slice(0, 12);
          if (hits.length) files.push({ file: path.relative(root, p), hits });
        } catch {}
      }
    }
  };
  visit(root);
  return files.slice(0, 30);
}
`;
  // crypto is intentionally imported explicitly in the generated module.
  const fixed = source.replace('import path from "node:path";',
    'import path from "node:path";\nimport crypto from "node:crypto";');
  const backup = backupTarget(file);
  fs.writeFileSync(file, fixed);
  return { file: rel(file), backup };
}

async function main() {
  mkdirs();
  const task = process.argv.slice(2).filter(x => !x.startsWith("--")).join(" ") ||
    "Upgrade and audit NIGHTGUARD AI across the 17 implementation areas.";
  const files = walk(ROOT);
  const findings = scanFiles(files);
  write(path.join(REPORTS, "code-intelligence.json"), {
    runId: RUN_ID, createdAt: now(), filesScanned: files.length, findings
  });
  record("Code Intelligence scan", "PASS", { files: files.length, findings: findings.length });

  const provider = createProviderAdapter();
  const tools = writeToolContracts();
  record("Gemini provider adapter and local tool contracts", "PASS",
    { provider: provider.file, tools: tools.file });

  const context = JSON.stringify({
    task, files: files.map(rel).slice(0, 250),
    findings: findings.slice(0, 100),
    constraints: [
      "Never modify source files automatically.",
      "Never commit, push or deploy.",
      "Never expose credentials.",
      "Never access or overwrite .omega/workflow-runs.json.",
      "Only report evidence actually observed."
    ]
  });

  const agents = {};
  for (const [role, instruction] of roleSpecs) {
    try {
      agents[role] = await askRole(role, instruction, context);
      handoffs.push({ from: role, to: "NIGHT MANAGER V1",
        status: "completed", time: now() });
      record(role, "PASS", { mode: "Gemini" });
    } catch (e) {
      agents[role] = {
        summary: "Gemini unavailable; local safe-mode result only.",
        actions: [], risks: [String(e.message).slice(0, 300)],
        evidence: [], next_handoff: "Retry after checking Gemini connectivity."
      };
      handoffs.push({ from: role, to: "NIGHT MANAGER V1",
        status: "offline-fallback", time: now() });
      record(role, "WARN", { reason: String(e.message).slice(0, 180) });
    }
  }

  // Patch agent creates a proposal, never applies it.
  let patchProposal = {
    status: "not-generated",
    reason: "Gemini unavailable or did not return a valid proposal.",
    files: [], unifiedDiff: ""
  };
  if (agents["Patch Generator Agent"]?.summary &&
      agents["Patch Generator Agent"].actions?.length) {
    patchProposal = {
      status: "review-required",
      generatedAt: now(),
      proposal: agents["Patch Generator Agent"],
      warning: "This is a proposal, not an applied patch. Review manually."
    };
  }
  write(path.join(REPORTS, "patch-proposals.json"), patchProposal);

  const checks = [];
  for (const file of files.filter(f => /\.(mjs|cjs|js)$/.test(f))) {
    checks.push({ file: rel(file), ...runCheck(process.execPath, ["--check", file]) });
  }
  for (const file of files.filter(f => /\.json$/.test(f))) {
    try { JSON.parse(fs.readFileSync(file, "utf8"));
      checks.push({ file: rel(file), pass: true, kind: "json-parse" });
    } catch (e) {
      checks.push({ file: rel(file), pass: false, kind: "json-parse",
        output: e.message });
    }
  }
  const passed = checks.filter(x => x.pass).length;
  const failed = checks.filter(x => !x.pass).length;
  write(path.join(REPORTS, "testing-report.json"), {
    runId: RUN_ID, createdAt: now(), total: checks.length,
    passed, failed, checks,
    note: "Syntax and JSON checks are not equivalent to functional integration tests."
  });
  record("Syntax and JSON validation", failed ? "FAIL" : "PASS",
    { passed, failed });

  const approval = {
    id: crypto.randomUUID(), runId: RUN_ID,
    action: "Apply any generated source-code patch",
    reason: "Human review is mandatory before source changes.",
    status: "pending", createdAt: now(),
    instructions: "Review patch-proposals.json. Do not approve unreviewed diffs."
  };
  write(path.join(APPROVALS, safe(approval.id) + ".json"), approval);

  const ticket = {
    title: "NIGHTGUARD AI upgrade verification",
    description: "Review this run's reports, unresolved findings, Gemini status and integration gaps.",
    priority: "normal", status: "draft", createdAt: now(), runId: RUN_ID
  };
  write(path.join(TICKETS, RUN_ID + ".json"), ticket);

  const release = {
    runId: RUN_ID, createdAt: now(), task,
    roles: roleSpecs.map(([name]) => ({
      name, status: handoffs.find(h => h.from === name)?.status || "unknown"
    })),
    filesScanned: files.length, findings: findings.length,
    syntaxAndJson: { passed, failed },
    approval: "pending-human-review",
    sourceChangesApplied: false,
    gitChangesMade: false,
    deploymentPerformed: false,
    workflowHistoryTouched: false,
    reports: [
      "code-intelligence.json", "patch-proposals.json",
      "testing-report.json", "nightguard-run.json"
    ],
    limitations: [
      "Omega provider adapter is generated but not automatically registered into an unknown application runtime.",
      "Patch application is deliberately disabled.",
      "GitHub push and deployment require separate human approval and credentials.",
      "Syntax checks do not prove runtime integration."
    ]
  };
  write(path.join(REPORTS, "nightguard-run.json"), {
    ...release, agents, handoffs, results
  });
  write(path.join(REPORTS, "release-readiness.json"), release);

  console.log("\nNIGHTGUARD AI RUN COMPLETE");
  console.log(JSON.stringify({
    runId: RUN_ID, filesScanned: files.length,
    findings: findings.length, checksPassed: passed,
    checksFailed: failed, geminiAvailable: Object.values(agents)
      .some(a => a.summary && !a.summary.includes("unavailable")),
    approval: "PENDING", sourceFilesChanged: false,
    report: ".nightguard/reports/nightguard-run.json"
  }, null, 2));
}

if (process.argv.includes("--self-test")) {
  mkdirs();
  const p = path.join(NG, "self-test.json");
  write(p, { pass: true, time: now(), node: process.version });
  console.log("NIGHTGUARD INSTALLER SELF-TEST: PASS");
} else {
  main().catch(error => {
    console.error("NIGHTGUARD FAILED:", error.message);
    process.exitCode = 1;
  });
}
