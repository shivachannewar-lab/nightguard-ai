
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const OUTPUT = path.join(ROOT, "docs", "morning-report.json");

async function readJson(file) {
  try {
    return JSON.parse(
      await fs.readFile(path.join(ROOT, file), "utf8")
    );
  } catch {
    return null;
  }
}

function latestTimestamp(reports) {
  const dates = reports
    .map(report => report?.generatedAt)
    .filter(Boolean)
    .map(value => new Date(value).getTime())
    .filter(Number.isFinite);

  return dates.length
    ? new Date(Math.max(...dates)).toISOString()
    : null;
}

async function generate() {
  const [
    state,
    manager,
    security,
    dependency,
    quality
  ] = await Promise.all([
    readJson("night-manager-state.json"),
    readJson("night-manager-report.json"),
    readJson("security-report.json"),
    readJson("dependency-report.json"),
    readJson("quality-report.json")
  ]);

  const tasks = state?.tasks ?? [];
  const history = state?.history ?? [];

  const report = {
    project: "NIGHTGUARD AI",
    reportType: "MORNING INTELLIGENCE REPORT",
    generatedAt: new Date().toISOString(),

    dataStatus: {
      stateAvailable: Boolean(state),
      managerReportAvailable: Boolean(manager),
      securityReportAvailable: Boolean(security),
      dependencyReportAvailable: Boolean(dependency),
      qualityReportAvailable: Boolean(quality)
    },

    execution: {
      manager: manager?.manager ?? null,
      mode: manager?.mode ?? null,
      totalAgents: tasks.length,
      completed: tasks.filter(t => t.status === "COMPLETED").length,
      failed: tasks.filter(t => t.status === "FAILED").length,
      pending: tasks.filter(t => t.status === "PENDING").length,
      running: tasks.filter(t => t.status === "RUNNING").length,
      historyEntries: history.length,
      latestExecutionAt: latestTimestamp(
        [manager, security, dependency, quality]
      )
    },

    agents: tasks.map(task => ({
      name: task.name,
      status: task.status,
      attempts: task.attempts,
      lastResult: task.lastResult ?? null,
      updatedAt: task.updatedAt ?? null
    })),

    security: security ? {
      generatedAt: security.generatedAt,
      filesScanned: security.filesScanned,
      filesSkipped: security.filesSkipped,
      totalFindings: security.totalFindings,
      severitySummary: security.severitySummary
    } : null,

    dependencies: dependency ? {
      generatedAt: dependency.generatedAt,
      vulnerabilities: dependency.audit?.vulnerabilities ?? null,
      outdatedPackageCount: dependency.outdated?.packageCount ?? null,
      outdatedPackages: dependency.outdated?.packages ?? [],
      automaticUpdatesEnabled: dependency.automaticUpdatesEnabled
    } : null,

    quality: quality ? {
      generatedAt: quality.generatedAt,
      totalChecks: quality.totalChecks,
      passed: quality.passed,
      failed: quality.failed,
      overallStatus: quality.overallStatus
    } : null,

    runtimeEvidence: {
      sixHourRunVerified: false,
      note: "A continuous six-hour run has not yet been verified."
    },

    safety: {
      automaticFixesEnabled: false,
      humanApprovalRequired: true,
      sourceFilesModified: false
    }
  };

  await fs.mkdir(path.dirname(OUTPUT), { recursive: true });

  await fs.writeFile(
    OUTPUT,
    JSON.stringify(report, null, 2)
  );

  console.log("NIGHTGUARD AI MORNING REPORT GENERATED");
  console.log("Output:", OUTPUT);
  console.log("Agents:", report.execution.totalAgents);
  console.log("History entries:", report.execution.historyEntries);
  console.log("Security findings:", security?.totalFindings ?? "Unavailable");
  console.log("Quality:", quality?.overallStatus ?? "Unavailable");
}

generate().catch(error => {
  console.error("Report generation failed:", error.message);
  process.exitCode = 1;
});
