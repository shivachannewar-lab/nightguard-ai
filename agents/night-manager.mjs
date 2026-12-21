import fs from "node:fs/promises";
import { spawn } from "node:child_process";

const TASKS = [
  {
    name: "Code Detective V3",
    command: "node",
    args: ["scripts/code-detective.mjs"],
    report: "nightguard-report.json"
  },
  {
    name: "Fix Agent V1",
    command: "node",
    args: ["agents/fix-agent.mjs"],
    report: "fix-proposals.json"
  },
  {
    name: "Quality Agent V1",
    command: "node",
    args: ["agents/quality-agent.mjs"],
    report: "quality-report.json"
  }
];

function runTask(task) {
  return new Promise(resolve => {
    const child = spawn(task.command, task.args, {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"]
    });

    let output = "";

    child.stdout.on("data", data => output += data.toString());
    child.stderr.on("data", data => output += data.toString());

    child.on("error", error => resolve({
      name: task.name,
      status: "ERROR",
      output: error.message
    }));

    child.on("close", code => resolve({
      name: task.name,
      status: code === 0 ? "PASS" : "FAIL",
      exitCode: code,
      output: output.slice(-2000)
    }));
  });
}

async function main() {
  console.log("NIGHTGUARD AI — NIGHT MANAGER V1");
  console.log("Coordinated inspection started.\n");

  const results = [];

  for (const task of TASKS) {
    console.log("Running:", task.name);

    const result = await runTask(task);
    results.push(result);

    console.log("Result:", result.status);

    if (result.status !== "PASS") {
      console.log(result.output);
    }
  }

  const reports = {};

  for (const task of TASKS) {
    try {
      reports[task.name] = JSON.parse(
        await fs.readFile(task.report, "utf8")
      );
    } catch (error) {
      reports[task.name] = {
        status: "REPORT_UNAVAILABLE",
        error: error.message
      };
    }
  }

  const passed = results.filter(r => r.status === "PASS").length;
  const failed = results.length - passed;

  const report = {
    agent: "NIGHTGUARD_NIGHT_MANAGER_V1",
    mode: "COORDINATION_ONLY",
    generatedAt: new Date().toISOString(),
    totalAgents: TASKS.length,
    passed,
    failed,
    overallStatus: failed === 0 ? "PASS" : "REVIEW_REQUIRED",
    sourceFilesAutomaticallyModified: false,
    humanApprovalRequiredForChanges: true,
    results,
    reports
  };

  await fs.writeFile(
    "night-manager-report.json",
    JSON.stringify(report, null, 2),
    "utf8"
  );

  console.log("\nNIGHT MANAGER V1 COMPLETED");
  console.log("Agents passed:", passed);
  console.log("Agents failed:", failed);
  console.log("Report: night-manager-report.json");
  console.log("Automatic source fixes: NO");
}

main().catch(error => {
  console.error("Night Manager failed:", error.message);
  process.exitCode = 1;
});
