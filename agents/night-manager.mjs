import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";

const STATE_FILE = "night-manager-state.json";
const REPORT_FILE = "night-manager-report.json";
const TIMEOUT_MS = 60000;
const MAX_OUTPUT = 6000;

const AGENTS = [
  { name: "Code Detective", file: "scripts/code-detective.mjs" },
  { name: "Security Agent", file: "agents/security-agent.mjs" },
  { name: "Dependency Agent", file: "agents/dependency-agent.mjs" },
  { name: "Fix Agent", file: "agents/fix-agent.mjs" },
  { name: "Quality Agent", file: "agents/quality-agent.mjs" }
];

async function save(state) {
  const temp = STATE_FILE + ".tmp";
  await fs.writeFile(temp, JSON.stringify(state, null, 2));
  await fs.rename(temp, STATE_FILE);
}

async function loadState() {
  let state;

  try {
    state = JSON.parse(await fs.readFile(STATE_FILE, "utf8"));
  } catch {
    state = {
      version: 2,
      createdAt: new Date().toISOString(),
      tasks: [],
      history: []
    };
  }

  if (!Array.isArray(state.tasks)) state.tasks = [];
  if (!Array.isArray(state.history)) state.history = [];

  for (const agent of AGENTS) {
    const exists = state.tasks.some(t => t.agentFile === agent.file);

    if (!exists) {
      state.tasks.push({
        id: `TASK-${Date.now()}-${state.tasks.length + 1}`,
        name: agent.name,
        agentFile: agent.file,
        status: "PENDING",
        attempts: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }
  }

  return state;
}

function runAgent(agent) {
  return new Promise(resolve => {
    let output = "";
    let settled = false;
    let timedOut = false;

    const startedAt = new Date().toISOString();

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
        status: timedOut ? "TIMEOUT" : code === 0 ? "PASS" : "FAIL",
        exitCode: code,
        output
      });
    });
  });
}

async function recover(state) {
  let recovered = 0;

  for (const task of state.tasks) {
    if (task.status === "RUNNING") {
      task.status = "PENDING";
      task.updatedAt = new Date().toISOString();
      task.recoveryNote = "Recovered after interrupted execution.";
      recovered++;
    }
  }

  if (recovered > 0) {
    state.history.push({
      event: "INTERRUPTED_TASK_RECOVERY",
      recovered,
      timestamp: new Date().toISOString()
    });

    await save(state);
  }

  return recovered;
}

function showQueue(state) {
  console.log("\nNIGHTGUARD AI — TASK QUEUE V2\n");

  for (const task of state.tasks) {
    console.log(
      `${task.id} | ${task.name} | ${task.status} | Attempts: ${task.attempts}`
    );
  }

  console.log("\nHistory entries:", state.history.length);
}

async function executeQueue(state) {
  const results = [];

  for (const task of state.tasks) {
    if (task.status !== "PENDING") continue;

    const agent = AGENTS.find(a => a.file === task.agentFile);

    if (!agent) continue;

    task.status = "RUNNING";
    task.attempts++;
    task.updatedAt = new Date().toISOString();

    await save(state);

    console.log("\nStarting:", task.name);

    const result = await runAgent(agent);

    task.status = result.status === "PASS"
      ? "COMPLETED"
      : "FAILED";

    task.updatedAt = new Date().toISOString();
    task.lastResult = result.status;

    const historyEntry = {
      taskId: task.id,
      taskName: task.name,
      status: task.status,
      attempt: task.attempts,
      ...result
    };

    state.history.push(historyEntry);
    results.push(historyEntry);

    await save(state);

    console.log("Result:", task.status);
  }

  const report = {
    manager: "NIGHTGUARD_NIGHT_MANAGER_V2",
    mode: "PERSISTENT_TASK_QUEUE",
    generatedAt: new Date().toISOString(),
    tasks: state.tasks,
    executionResults: results,
    historyEntries: state.history.length,
    automaticFixesEnabled: false,
    humanApprovalRequired: true,
    sourceFilesModified: false
  };

  await fs.writeFile(
    REPORT_FILE,
    JSON.stringify(report, null, 2)
  );

  console.log("Generating Morning Intelligence Report...");

  await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["scripts/morning-report.mjs"],
      { cwd: process.cwd(), stdio: "inherit" }
    );

    child.on("error", reject);
    child.on("close", code => {
      if (code === 0) resolve();
      else reject(new Error("Morning report failed: " + code));
    });
  });

  console.log("\nNIGHT MANAGER V2 COMPLETED");
  console.log("Completed:", state.tasks.filter(t => t.status === "COMPLETED").length);
  console.log("Failed:", state.tasks.filter(t => t.status === "FAILED").length);
  console.log("Pending:", state.tasks.filter(t => t.status === "PENDING").length);
  console.log("State:", STATE_FILE);
  console.log("Report:", REPORT_FILE);
}

async function main() {
  const command = process.argv[2] || "run";
  const state = await loadState();

  const recovered = await recover(state);

  if (recovered) {
    console.log("Recovered interrupted tasks:", recovered);
  }

  if (command === "list") {
    showQueue(state);
    return;
  }

  if (command === "run") {
    console.log("NIGHTGUARD AI — NIGHT MANAGER V2");
    console.log("Persistent task execution started.");
    await save(state);
    await executeQueue(state);
    return;
  }

  console.log("Usage:");
  console.log("node agents/night-manager.mjs run");
  console.log("node agents/night-manager.mjs list");
}

main().catch(error => {
  console.error("Night Manager V2 error:", error.message);
  process.exitCode = 1;
});
