import fs from "node:fs/promises";
import { spawn } from "node:child_process";

const OUTPUT = "quality-report.json";

const CHECKS = [
  {
    name: "TypeScript Type Check",
    command: "npx",
    args: ["tsc", "--noEmit"]
  },
  {
    name: "Code Detective Syntax",
    command: "node",
    args: ["--check", "scripts/code-detective.mjs"]
  },
  {
    name: "Fix Agent Syntax",
    command: "node",
    args: ["--check", "agents/fix-agent.mjs"]
  },
  {
    name: "Quality Agent Syntax",
    command: "node",
    args: ["--check", "agents/quality-agent.mjs"]
  },
  {
    name: "Dependency Agent Syntax",
    command: "node",
    args: ["--check", "agents/dependency-agent.mjs"]
  },
  {
    name: "Security Agent Syntax",
    command: "node",
    args: ["--check", "agents/security-agent.mjs"]
  },
  {
    name: "Night Manager Syntax",
    command: "node",
    args: ["--check", "agents/night-manager.mjs"]
  },
  {
    name: "Omega Agent Validation",
    command: "npx",
    args: ["--yes", "@future-agi/omega", "validate", "--spec", "omega.agent.json"]
  }
];

function runCheck(check) {
  return new Promise(resolve => {
    const child = spawn(check.command, check.args, {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"]
    });

    let output = "";

    child.stdout.on("data", data => {
      output += data.toString();
    });

    child.stderr.on("data", data => {
      output += data.toString();
    });

    child.on("error", error => {
      resolve({
        name: check.name,
        status: "ERROR",
        output: error.message
      });
    });

    child.on("close", code => {
      resolve({
        name: check.name,
        status: code === 0 ? "PASS" : "FAIL",
        exitCode: code,
        output: output.slice(-4000)
      });
    });
  });
}

async function main() {
  console.log("NIGHTGUARD AI — QUALITY AGENT V1");
  console.log("Quality inspection started.\n");

  const results = [];

  for (const check of CHECKS) {
    console.log("Running:", check.name);

    const result = await runCheck(check);
    results.push(result);

    console.log("Result:", result.status, "\n");
  }

  const passed = results.filter(r => r.status === "PASS").length;
  const failed = results.length - passed;

  const report = {
    agent: "NIGHTGUARD_QUALITY_AGENT_V1",
    mode: "CHECK_ONLY",
    generatedAt: new Date().toISOString(),
    totalChecks: results.length,
    passed,
    failed,
    overallStatus: failed === 0 ? "PASS" : "REVIEW_REQUIRED",
    sourceFilesModified: false,
    results
  };

  await fs.writeFile(
    OUTPUT,
    JSON.stringify(report, null, 2),
    "utf8"
  );

  console.log("QUALITY INSPECTION COMPLETED");
  console.log("Passed:", passed);
  console.log("Failed:", failed);
  console.log("Report:", OUTPUT);
  console.log("Source files modified: NO");
}

main().catch(error => {
  console.error("Quality Agent failed:", error.message);
  process.exitCode = 1;
});	

0

