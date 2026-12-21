import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const MAX_FILES = 500;
const MAX_FILE_SIZE = 1024 * 1024;
const REPORT = "nightguard-report.json";

const SKIP = new Set([
  "node_modules",
  ".git",
  ".omega",
  "dist",
  "build"
]);

const findings = [];
let scanned = 0;
let skipped = 0;

const CHECKS = [
  {
    pattern: /\beval\s*\(/,
    issue: "Potential dynamic eval usage",
    severity: "HIGH",
    explanation: "Review dynamic code execution carefully."
  },
  {
    pattern: /\bnew\s+Function\s*\(/,
    issue: "Dynamic Function constructor",
    severity: "HIGH",
    explanation: "Review dynamically generated code."
  },
  {
    pattern: /\bexec\s*\(/,
    issue: "Potential command execution",
    severity: "MEDIUM",
    explanation: "Review command execution and input validation."
  },
  {
    pattern: /\bTODO\b|\bFIXME\b/,
    issue: "Unresolved development marker",
    severity: "INFO",
    explanation: "Check whether this task still needs attention."
  },
  {
    pattern: /\bconsole\.log\s*\(/,
    issue: "Console logging",
    severity: "INFO",
    explanation: "Informational only; logging is not automatically a defect."
  }
];

async function inspectDirectory(directory) {
  if (scanned >= MAX_FILES) return;

  const entries = await fs.readdir(directory, {
    withFileTypes: true
  });

  for (const entry of entries) {
    if (scanned >= MAX_FILES) break;
    if (SKIP.has(entry.name)) continue;
    if (entry.name.startsWith(".")) continue;

    const fullPath = path.join(directory, entry.name);
    const relativePath = path.relative(ROOT, fullPath);

    if (entry.isSymbolicLink()) continue;

    if (entry.isDirectory()) {
      await inspectDirectory(fullPath);
      continue;
    }

    if (!entry.isFile()) continue;
    if (relativePath === REPORT) continue;
    if (relativePath === "scripts/code-detective.mjs") continue;

    const extension = path.extname(entry.name);

    if (![".js", ".mjs", ".cjs", ".ts", ".json"].includes(extension)) {
      continue;
    }

    const stat = await fs.stat(fullPath);

    if (stat.size > MAX_FILE_SIZE) {
      skipped++;
      continue;
    }

    scanned++;

    const content = await fs.readFile(fullPath, "utf8");
    const lines = content.split(/\r?\n/);

    lines.forEach((line, index) => {
      for (const check of CHECKS) {
        if (check.pattern.test(line)) {
          findings.push({
            file: relativePath,
            line: index + 1,
            issue: check.issue,
            severity: check.severity,
            confidence: "HEURISTIC",
            explanation: check.explanation,
            requiresHumanReview: true
          });
        }
      }
    });
  }
}

try {
  console.log("NIGHTGUARD AI — CODE DETECTIVE V3");
  console.log("Read-only source inspection started.\n");

  await inspectDirectory(ROOT);

  const summary = {
    HIGH: findings.filter(f => f.severity === "HIGH").length,
    MEDIUM: findings.filter(f => f.severity === "MEDIUM").length,
    LOW: findings.filter(f => f.severity === "LOW").length,
    INFO: findings.filter(f => f.severity === "INFO").length
  };

  const report = {
    project: path.basename(ROOT),
    scannedAt: new Date().toISOString(),
    mode: "READ_ONLY",
    scanner: "NIGHTGUARD_CODE_DETECTIVE_V3",
    filesScanned: scanned,
    filesSkipped: skipped,
    totalFindings: findings.length,
    severitySummary: summary,
    note: "Heuristic findings only. No vulnerability is confirmed automatically.",
    findings
  };

  await fs.writeFile(
    REPORT,
    JSON.stringify(report, null, 2),
    "utf8"
  );

  console.log("Inspection completed.\n");
  console.log("Files scanned:", scanned);
  console.log("Files skipped:", skipped);
  console.log("Total findings:", findings.length);

  console.log("\nSEVERITY SUMMARY");

  for (const [severity, count] of Object.entries(summary)) {
    console.log(`${severity}: ${count}`);
  }

  console.log("\nReport:", REPORT);
  console.log("Source files were not modified.");

} catch (error) {
  console.error("Inspection failed:", error.message);
  process.exitCode = 1;
}
