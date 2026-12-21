import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const REPORT = "security-report.json";
const MAX_FILES = 500;
const MAX_SIZE = 1024 * 1024;

const SKIP = new Set([
  ".git",
  "node_modules",
  ".omega",
  "dist",
  "coverage"
]);

const EXTENSIONS = new Set([
  ".js", ".mjs", ".cjs", ".ts", ".tsx",
  ".jsx", ".json", ".html", ".yml", ".yaml"
]);

const RULES = [
  {
    id: "HARDCODED_SECRET",
    severity: "HIGH",
    regex: /\b(api[_-]?key|access[_-]?token|client[_-]?secret|password)\s*[:=]\s*["'][^"']{8,}["']/i,
    message: "Possible hardcoded credential. Verify manually."
  },
  {
    id: "DYNAMIC_CODE_EXECUTION",
    severity: "HIGH",
    regex: /\beval\s*\(|new\s+Function\s*\(/,
    message: "Dynamic code execution detected."
  },
  {
    id: "UNSAFE_SHELL",
    severity: "MEDIUM",
    regex: /\bshell\s*:\s*true\b/,
    message: "Shell execution is enabled. Review command construction."
  },
  {
    id: "INSECURE_HTTP",
    severity: "MEDIUM",
    regex: /http:\/\/(?!localhost|127\.0\.0\.1)[a-z0-9.-]+/i,
    message: "Non-local HTTP URL detected. Check whether HTTPS is available."
  },
  {
    id: "DISABLED_TLS_VALIDATION",
    severity: "HIGH",
    regex: /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["']?0/i,
    message: "TLS certificate validation may be disabled."
  },
  {
    id: "UNSAFE_INNER_HTML",
    severity: "MEDIUM",
    regex: /\.innerHTML\s*=/,
    message: "Direct innerHTML assignment detected. Review untrusted input handling."
  }
];

const findings = [];
let scanned = 0;
let skipped = 0;

async function scanDirectory(directory) {
  let entries;

  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch {
    skipped++;
    return;
  }

  for (const entry of entries) {
    if (scanned + skipped >= MAX_FILES) return;

    const fullPath = path.join(directory, entry.name);
    const relative = path.relative(ROOT, fullPath);

    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) {
        await scanDirectory(fullPath);
      }
      continue;
    }

    if (!entry.isFile()) continue;

    if (
      entry.name.startsWith(".env") ||
      !EXTENSIONS.has(path.extname(entry.name))
    ) {
      skipped++;
      continue;
    }

    try {
      const stat = await fs.stat(fullPath);

      if (stat.size > MAX_SIZE) {
        skipped++;
        continue;
      }

      const content = await fs.readFile(fullPath, "utf8");
      const lines = content.split(/\r?\n/);

      scanned++;

      for (let i = 0; i < lines.length; i++) {
        for (const rule of RULES) {
          if (rule.regex.test(lines[i])) {
            findings.push({
              id: rule.id,
              severity: rule.severity,
              file: relative,
              line: i + 1,
              message: rule.message,
              confidence: "HEURISTIC",
              requiresHumanReview: true
            });
          }
        }
      }
    } catch {
      skipped++;
    }
  }
}

async function main() {
  console.log("NIGHTGUARD AI — SECURITY AGENT V1");
  console.log("Read-only security inspection started.\n");

  await scanDirectory(ROOT);

  const summary = {
    HIGH: findings.filter(f => f.severity === "HIGH").length,
    MEDIUM: findings.filter(f => f.severity === "MEDIUM").length,
    LOW: findings.filter(f => f.severity === "LOW").length
  };

  const report = {
    agent: "NIGHTGUARD_SECURITY_AGENT_V1",
    mode: "READ_ONLY",
    generatedAt: new Date().toISOString(),
    filesScanned: scanned,
    filesSkipped: skipped,
    totalFindings: findings.length,
    severitySummary: summary,
    findings,
    sourceFilesModified: false,
    automaticFixesEnabled: false,
    humanReviewRequired: findings.length > 0
  };

  await fs.writeFile(
    REPORT,
    JSON.stringify(report, null, 2),
    "utf8"
  );

  console.log("Security inspection completed.");
  console.log("Files scanned:", scanned);
  console.log("Findings:", findings.length);
  console.log("HIGH:", summary.HIGH);
  console.log("MEDIUM:", summary.MEDIUM);
  console.log("Report:", REPORT);
  console.log("Source files modified: NO");
}

main().catch(error => {
  console.error("Security Agent failed:", error.message);
  process.exitCode = 1;
});
