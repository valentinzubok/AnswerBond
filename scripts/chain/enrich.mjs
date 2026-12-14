// Adds the leader's return value / error payload and the tx timestamp to every run.log line -> run_full.jsonl
import fs from "fs";
import { createClient } from "genlayer-js";
import { studioDevnet } from "genlayer-js/chains";
import { retry } from "./lib.mjs";
const c = createClient({ chain: studioDevnet });
const out = [];
for (const line of fs.readFileSync("run.log", "utf8").trim().split("\n")) {
  const e = JSON.parse(line);
  const tx = await retry(() => c.getTransaction({ hash: e.hash }));
  const lr = [tx.consensus_data?.leader_receipt ?? []].flat()[0] || {};
  const p = lr.result?.payload;
  let ret = typeof p === "string" ? p : p?.readable ?? "";
  try { ret = JSON.parse(ret); } catch {}
  e.status = lr.result?.status;
  e.ret = typeof ret === "string" ? ret : JSON.stringify(ret);
  e.final = tx.statusName;
  e.from_chain = tx.from_address || tx.sender;
  out.push(e);
  console.log(e.label, "|", e.exec, "|", e.status, "|", String(e.ret).slice(0, 160));
}
fs.writeFileSync("run_full.jsonl", out.map((x) => JSON.stringify(x)).join("\n") + "\n");
