"use strict";

const $ = id => document.getElementById(id);
const show = (id, value) => { $(id).textContent = value ?? "Unavailable"; };
const dateText = value => {
  if (!value) return "Not available";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "Invalid timestamp" : d.toLocaleString();
};

async function loadReport() {
  const error = $("error");
  try {
    error.textContent = "";
    const response = await fetch("./morning-report.json?t=" + Date.now(), {
      cache: "no-store"
    });
    if (!response.ok) throw new Error("HTTP " + response.status);

    const r = await response.json();
    const e = r.execution || {};
    const s = r.security || {};
    const d = r.dependencies || {};
    const q = r.quality || {};
    const rt = r.runtimeEvidence || {};
    const severity = s.severitySummary || {};
    const vulnerabilities = d.vulnerabilities || {};

    show("totalAgents", e.totalAgents);
    show("completed", e.completed);
    show("failed", e.failed);
    show("pending", e.pending);
    show("findings", s.totalFindings);
    show("scanned", s.filesScanned);
    show("vulnerabilities", vulnerabilities.total);
    show("outdated", d.outdatedPackageCount);

    show("qualityStatus", q.overallStatus || "UNAVAILABLE");
    show("qualityChecks", q.totalChecks == null
      ? "Quality checks unavailable"
      : `Checks: ${q.passed ?? 0}/${q.totalChecks} | Failed: ${q.failed ?? 0}`);
    show("qualityTime", "Quality report: " + dateText(q.generatedAt));

    show("manager", e.manager);
    show("mode", e.mode);
    show("history", e.historyEntries);
    show("lastExecution", dateText(e.latestExecutionAt));

    show("runtimeStatus", rt.sixHourRunVerified
      ? "SIX-HOUR RUN VERIFIED" : "NOT VERIFIED");
    show("runtimeNote", rt.note);

    show("highThreats", severity.HIGH);
    show("mediumThreats", severity.MEDIUM);
    show("lowThreats", severity.LOW);

    const grid = $("agentGrid");
    grid.replaceChildren();

    (Array.isArray(r.agents) ? r.agents : []).forEach(agent => {
      const card = document.createElement("div");
      card.className = "card";

      const name = document.createElement("div");
      name.className = "label";
      name.textContent = String(agent.name || "UNKNOWN AGENT").toUpperCase();

      const status = document.createElement("div");
      status.className = "value";
      status.textContent = agent.status || "UNKNOWN";

      const result = document.createElement("div");
      result.className = "muted";
      result.textContent = "RESULT: " + (agent.lastResult ?? "N/A");

      const attempts = document.createElement("div");
      attempts.className = "muted";
      attempts.textContent = "ATTEMPTS: " + (agent.attempts ?? "N/A");

      card.append(name, status, result, attempts);
      grid.appendChild(card);
    });

    const activity = $("activityLog");
    activity.replaceChildren();
    (Array.isArray(r.agents) ? r.agents : []).forEach(agent => {
      const line = document.createElement("p");
      line.textContent = `> ${agent.name || "Agent"} | ${agent.status || "Unknown"} | ${agent.lastResult ?? "N/A"}`;
      activity.appendChild(line);
    });
    if (!r.agents?.length) activity.textContent = "No agent activity recorded.";

    show("securityTime", "SECURITY REPORT: " + dateText(s.generatedAt));
    show("dependencyTime", "DEPENDENCY REPORT: " + dateText(d.generatedAt));
    show("generatedTime", "DASHBOARD DATA GENERATED: " + dateText(r.generatedAt));
    show("systemStatus", "REPORT LOADED");
  } catch (err) {
    show("systemStatus", "DATA ERROR");
    error.textContent = "REPORT ERROR: " + err.message;
  }
}

$("refreshButton").addEventListener("click", loadReport);
loadReport().catch(console.error);
setInterval(() => loadReport().catch(console.error), 30000);
console.log("NIGHTGUARD AI: Automatic report refresh enabled.");
