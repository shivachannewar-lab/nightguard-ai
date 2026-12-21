/**
 * Local NIGHTGUARD tool contracts.
 * All external or consequential actions require explicit human approval.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const root = process.cwd();
const base = path.join(root, ".nightguard");
const save = (dir, name, data) => {
  const target = path.join(base, dir);
  fs.mkdirSync(target, { recursive: true });
  const file = path.join(target, name + ".json");
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  return file;
};
export const toolSchemas = {
  approval_request: { required: ["action", "reason"], additionalProperties: false },
  search_docs: { required: ["query"], additionalProperties: false },
  create_ticket: { required: ["title", "description"], additionalProperties: false }
};
export function approvalRequest({ action, reason }) {
  if (!action || !reason) throw new Error("action and reason are required");
  return save("approvals", Date.now() + "-request", {
    id: crypto.randomUUID(), action, reason, status: "pending",
    createdAt: new Date().toISOString(), approvedAt: null
  });
}
export function createTicket({ title, description, priority = "normal" }) {
  if (!title || !description) throw new Error("title and description required");
  return save("tickets", Date.now() + "-ticket", {
    title, description, priority, status: "draft",
    createdAt: new Date().toISOString()
  });
}
export function searchDocs(query) {
  if (!query || typeof query !== "string") throw new Error("query required");
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const files = [];
  const visit = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith(".") || ["node_modules", ".git"].includes(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) visit(p);
      else if (/\.(md|txt|ts|js|mjs|json)$/i.test(e.name)) {
        try {
          const content = fs.readFileSync(p, "utf8");
          const hits = content.split(/\r?\n/).map((line, i) => ({ line: i + 1, text: line }))
            .filter(x => terms.some(t => x.text.toLowerCase().includes(t))).slice(0, 12);
          if (hits.length) files.push({ file: path.relative(root, p), hits });
        } catch {}
      }
    }
  };
  visit(root);
  return files.slice(0, 30);
}
