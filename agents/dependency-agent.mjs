import path from "node:path";
import fs from "node:fs/promises";
import { spawn } from "node:child_process";

const REPORT = "dependency-report.json";
const TIMEOUT_MS = 90000;
const NPM_CLI = path.resolve(path.dirname(process.execPath), "../lib/node_modules/npm/bin/npm-cli.js");

function runNpm(args) {
  return new Promise(resolve => {
    let stdout = "";
    let stderr = "";
    let settled = false;

    const child = spawn(process.execPath, [NPM_CLI, ...args], {
      cwd: process.cwd(),
      shell: false,
      stdio: ["ignore", "pipe", "pipe"]
    });

    const timer = setTimeout(() => {
      child.kill("SIGTERM");
    }, TIMEOUT_MS);

    function finish(result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    }

    child.stdout.on("data", data => {
      stdout += data.toString();
    });

    child.stderr.on("data", data => {
      stderr += data.toString();
    });

    child.on("error", error => {
      finish({
        exitCode: null,
        stdout,
        stderr: error.message
      });
    });

    child.on("close", code => {
      finish({ exitCode: code, stdout, stderr });
    });
  });
}

function parseJson(output) {
  try {
    return JSON.parse(output);
  } catch {
    return null;
  }
}

async function main() {
  console.log("NIGHTGUARD AI — DEPENDENCY AGENT V1");
  console.log("Read-only dependency inspection started.\n");

  const packageExists = await fs.access("package.json")
    .then(() => true)
    .catch(() => false);

  if (!packageExists) {
    throw new Error("package.json not found.");
  }

  const lockExists = await fs.access("package-lock.json")
    .then(() => true)
    .catch(() => false);

  console.log("Running npm audit...");

  const audit = await runNpm(["audit", "--json"]);

  console.log("Running npm outdated...");

  const outdated = await runNpm(["outdated", "--json"]);

  const auditData = parseJson(audit.stdout);
  const outdatedData = parseJson(outdated.stdout);

  const vulnerabilities =
    auditData?.metadata?.vulnerabilities ?? null;

  const outdatedPackages = outdatedData &&
    typeof outdatedData === "object"
      ? Object.keys(outdatedData)
      : [];

  const report = {
    agent: "NIGHTGUARD_DEPENDENCY_AGENT_V1",
    mode: "READ_ONLY",
    generatedAt: new Date().toISOString(),
    packageFileFound: true,
    lockFileFound: lockExists,
    audit: {
      status: auditData
        ? "COMPLETED"
        : audit.exitCode === null ? "ERROR" : "UNAVAILABLE",
      exitCode: audit.exitCode,
      vulnerabilities,
      detailsAvailable: Boolean(auditData)
    },
    outdated: {
      status: outdatedData
        ? "COMPLETED"
        : outdated.exitCode === null ? "ERROR" : "UNAVAILABLE",
      exitCode: outdated.exitCode,
      packageCount: outdatedPackages.length,
      packages: outdatedPackages
    },
    changesApplied: false,
    automaticUpdatesEnabled: false,
    humanApprovalRequired: true
  };

  await fs.writeFile(
    REPORT,
    JSON.stringify(report, null, 2),
    "utf8"
  );

  console.log("\nDEPENDENCY INSPECTION COMPLETED");
  console.log("Lockfile found:", lockExists);
  console.log("Audit status:", report.audit.status);
  console.log("Outdated status:", report.outdated.status);
  console.log("Outdated packages:", outdatedPackages.length);
  console.log("Report:", REPORT);
  console.log("Packages modified: NO");
}

main().catch(error => {
  console.error("Dependency Agent failed:", error.message);
  process.exitCode = 1;
});
