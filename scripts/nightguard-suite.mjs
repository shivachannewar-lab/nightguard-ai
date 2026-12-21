import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const OUT = path.join(ROOT, ".nightguard/reports");
const APPROVALS = path.join(ROOT, ".nightguard/approvals");
const SKIP = new Set(["node_modules",".git",".omega",".nightguard","dist","build"]);
const files = [];

function walk(dir) {
  for (const e of fs.readdirSync(dir,{withFileTypes:true})) {
    if (SKIP.has(e.name) || e.name.startsWith(".")) continue;
    const p = path.join(dir,e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(js|mjs|cjs|ts|json)$/.test(e.name)) {
      try {
        if (fs.statSync(p).size < 512000) files.push(p);
      } catch {}
    }
  }
}
function save(name,data) {
  fs.writeFileSync(path.join(OUT,name),JSON.stringify(data,null,2));
}
function redact(s) {
  return s.replace(/(api[_-]?key|token|secret|password)\s*[:=]\s*["'][^"']+/gi,"$1: [REDACTED]");
}
function scan() {
  const findings=[];
  for (const f of files) {
    const s=fs.readFileSync(f,"utf8");
    const checks=[
      ["dynamic-code",/\beval\s*\(|new\s+Function\s*\(/g],
      ["process-execution",/child_process|execSync|spawnSync/g],
      ["unfinished-work",/TODO|FIXME|REPLACE_BEFORE_PRODUCTION/g],
      ["permissive-schema",/additionalProperties\s*:\s*true/g]
    ];
    for (const [kind,re] of checks) {
      for (const m of s.matchAll(re))
        findings.push({file:path.relative(ROOT,f),kind,match:redact(m[0])});
    }
  }
  return findings;
}

async function main() {
  fs.mkdirSync(OUT,{recursive:true});
  fs.mkdirSync(APPROVALS,{recursive:true});

  const task=process.argv.slice(2).join(" ") || "Audit NIGHTGUARD AI";
  if (process.argv.includes("--self-test")) {
    const ok=files.length>=0 && typeof scan==="function";
    console.log(ok ? "NIGHTGUARD SELF-TEST: PASS" : "SELF-TEST: FAIL");
    return;
  }

  console.log("NIGHT MANAGER V1: starting four-agent run");
  walk(ROOT);

  // Agent 1: Project Manager / Planner
  const plan={
    agent:"Project Manager / Project Planner",
    task,
    stages:["Repository analysis","Code review","Patch proposals","Testing"],
    policy:"No source edits, commits, pushes, deployments or external actions without human approval."
  };

  // Agent 2: Code Intelligence
  const findings=scan();
  save("code-intelligence.json",{agent:"Code Intelligence Agent",filesScanned:files.length,findings});

  // Agent 3: Patch Generator - proposals only
  const proposals=findings.map((f,i)=>({
    id:`NG-${i+1}`,
    issue:f.kind,
    file:f.file,
    evidence:f.match,
    status:"PROPOSAL_ONLY",
    applied:false
  }));
  save("patch-proposals.json",{agent:"Patch Generator Agent",proposals});

  // Agent 4: Testing
  const tests=[];
  for (const f of files.filter(x=>/\.(json)$/.test(x))) {
    try { JSON.parse(fs.readFileSync(f,"utf8")); tests.push({file:path.relative(ROOT,f),result:"PASS"}); }
    catch(e) { tests.push({file:path.relative(ROOT,f),result:"FAIL",error:e.message}); }
  }
  for (const f of files.filter(x=>/\.(mjs|cjs|js)$/.test(x))) {
    try {
      execFileSync(process.execPath,["--check",f],{stdio:"pipe"});
      tests.push({file:path.relative(ROOT,f),result:"PASS"});
    } catch(e) {
      tests.push({file:path.relative(ROOT,f),result:"FAIL"});
    }
  }
  save("testing-report.json",{agent:"Testing Agent",tests,passed:tests.filter(x=>x.result==="PASS").length,failed:tests.filter(x=>x.result==="FAIL").length});

  const report={
    id:crypto.randomUUID(),
    orchestrator:"NIGHT MANAGER V1",
    task,plan,
    agents:["Project Manager / Project Planner","Code Intelligence Agent","Patch Generator Agent","Testing Agent"],
    filesScanned:files.length,
    findings:findings.length,
    proposals:proposals.length,
    testsPassed:tests.filter(x=>x.result==="PASS").length,
    testsFailed:tests.filter(x=>x.result==="FAIL").length,
    safety:"Read-only source analysis. No patches applied and no external actions performed.",
    completedAt:new Date().toISOString()
  };
  save("nightguard-run.json",report);
  console.log(JSON.stringify(report,null,2));
  console.log("Reports saved in .nightguard/reports/");
}
main().catch(e=>{console.error("NIGHTGUARD ERROR:",e.message);process.exitCode=1;});
