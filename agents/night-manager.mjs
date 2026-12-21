import fs from "node:fs/promises";
import { spawn } from "node:child_process";

const OUTPUT = "night-manager-report.json";
const TIMEOUT_MS = 60_000;
const MAX_OUTPUT = 6000;

const AGENTS = [
  {
    name: "Code Detective",
    file: "scripts/code-detective.mjs"
  },
  {
    name: "Fix Agent",
    file: "agents/fix-agent.mjs"
  },
  {
    name: "Quality Agent",
    file: "agents/quality-agent.mjs"
  }
];

function runAgent(agent) {
  return new Promise(resolve => {
    const startedAt = new Date().toISOString();
    let output = "";
    let settled = false;
    let timedOut = false;

    const child = spawn(
      process.execPath,
      [agent.file],
      {
        cwd: process.cwd(),
        shell: false,
        stdio: ["ignore", "pipe", "pipe"]
      }
    );

    function finish(result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        name: agent.name,
        file: agent.file,
        startedAt,
        completedAt: new Date().toISOString(),
        ...result
      });
    }

    function collect(data) {
      output += data.toString();
      if (output.length > MAX_OUTPUT) {
        output = output.slice(-MAX_OUTPUT);
      }
    }

    child.stdout.on("data", collect);
    child.stderr.on("data", collect);

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");

      setTimeout(() => {
        if (!settled) child.kill("SIGKILL");
      }, 3000);
    }, TIMEOUT_MS);

    child.on("error", error => {
      finish({
        status: "ERROR",
        exitCode: null,
        output: error.message
      });
    });

    child.on("close", code => {
      finish({
        status: timedOut
          ? "TIMEOUT"
          : code === 0 ? "PASS" : "FAIL",
        exitCode: code,
        output
      });
    });
  });
}

async function main() {
  console.log("NIGHTGUARD AI — NIGHT MANAGER V1");
  console.log("Sequential agent coordination started.\n");

  const results = [];

  for (const agent of AGENTS) {
    console.log("Starting:", agent.name);

    const result = await runAgent(agent);
    results.push(result);

    console.log("Status:", result.status, "\n");
  }

  const passed = results.filter(
    item => item.status === "PASS"
  ).length;

  const failed = results.length - passed;

  const report = {
    manager: "NIGHTGUARD_NIGHT_MANAGER_V1",
    mode: "SEQUENTIAL_COORDINATION",
    generatedAt: new Date().toISOString(),
    totalAgents: results.length,
    passed,
    failed,
    overallStatus: failed === 0
      ? "PASS"
      : "REVIEW_REQUIRED",
    automaticFixesEnabled: false,
    humanApprovalRequired: true,
    sourceFilesModified: false,
    results
  };

  await fs.writeFile(
    OUTPUT,
    JSON.stringify(report, null, 2),
    "utf8"
  );

  console.log("NIGHT MANAGER COMPLETED");
  console.log("Agents passed:", passed);
  console.log("Agents requiring review:", failed);
  console.log("Report:", OUTPUT);
  console.log("Automatic source modifications: NO");

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error("Night Manager failed:", error.message);
  process.exitCode = 1;
});
