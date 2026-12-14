// AnswerBond lifecycle on Studio Dev. State-aware and resumable: every step has a label, done
// steps are kept in done.json and skipped on rerun. Waits use chain time read from get_schedule.
import fs from "fs";
import { createClient } from "genlayer-js";
import { studioDevnet } from "genlayer-js/chains";
import { acct, rpc, bal, call, read, retry, GEN, fmt } from "./lib.mjs";

const RELEASE = "https://www.python.org/download/releases/3.0/";
const ABOUT = "https://www.python.org/about/";
const DEAD = "https://no-such-host.python.org/answerbond";
const WIKI = "https://en.wikipedia.org/wiki/History_of_Python";
const Q = "When was Python 3.0 released?";
const names = ["operator", "alice", "bob", "carol", "dave", "stranger"];
const A = Object.fromEntries(names.map((n) => [n, acct(n)]));
const done = fs.existsSync("done.json") ? JSON.parse(fs.readFileSync("done.json", "utf8")) : {};
const save = () => fs.writeFileSync("done.json", JSON.stringify(done, null, 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = async (fn, args) => JSON.parse(await read(fn, args));
const reader = createClient({ chain: studioDevnet });

function payloads(s) {
  return [...new Set((s.match(/"payload":"(?:[^"\\]|\\.){0,600}/g) || []).map((x) => x.slice(11)))];
}
async function detail(hash) {
  const tx = await retry(() => reader.getTransaction({ hash }));
  const s = JSON.stringify(tx, (k, v) => (typeof v === "bigint" ? v.toString() : v));
  return payloads(s).slice(0, 2).join(" | ");
}

async function step(label, who, fn, args, value = 0n, final = false) {
  if (done[label]) {
    console.log("skip", label);
    return done[label];
  }
  const r = await call(A[who], fn, args, value, final);
  const msg = await detail(r.hash).catch((e) => "detail failed: " + e.message);
  const entry = { label, who, from: A[who].address, fn, args: args.map(String), value: fmt(value), hash: r.hash, exec: r.exec, msg, at: new Date().toISOString() };
  fs.appendFileSync("run.log", JSON.stringify(entry) + "\n");
  done[label] = entry;
  save();
  console.log(label, r.exec, msg.slice(0, 200));
  return entry;
}

async function chainNow(aid) {
  return (await J("get_schedule", [aid])).now;
}
async function waitUntil(aid, t, why) {
  for (;;) {
    const now = await chainNow(aid);
    if (now >= t) return now;
    console.log(`waiting ${t - now}s for ${why}`);
    await sleep(Math.min(60, t - now + 5) * 1000);
  }
}

// A consensus round whose validators disagree records nothing even if the leader says SUCCESS:
// check the challenge's round count and resend until it moved.
async function resolveRound(label, aid, i, untilVerdict = true) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const c0 = await J("get_challenge", [aid, i]);
    if (untilVerdict && c0.verdict) return;
    if (c0.rounds > 0) {
      const a = await J("get_answer", [aid]);
      await waitUntil(aid, c0.last_round_at + a.round_interval, "round interval");
    }
    const lab = attempt === 1 ? label : `${label} (attempt ${attempt})`;
    await step(lab, "stranger", "resolve", [aid, i]);
    const c1 = await J("get_challenge", [aid, i]);
    if (c1.rounds === c0.rounds) console.log("round not recorded (validators disagreed?), resending");
    else if (!untilVerdict || c1.verdict) return;
  }
  throw new Error("no verdict: " + label);
}

for (const n of names) {
  if ((await bal(A[n].address)) < 20n * GEN) await retry(() => rpc("sim_fundAccount", [A[n].address, 100e18]));
}
fs.writeFileSync("accounts.json", JSON.stringify(Object.fromEntries(names.map((n) => [n, A[n].address])), null, 1));

// --- answers -----------------------------------------------------------------------------
await step("post A0 (wrong answer)", "operator", "post_answer", [Q, "Python 3.0 was released in 2010.", '["python.org"]', "1800", "1", "60", "600"], 2n * GEN);
await step("post A1 (right answer)", "operator", "post_answer", [Q, "Python 3.0 final was released on 3 December 2008.", '["python.org"]', "1200", "1", "240", "300"], GEN);
await step("post A2 (unchallenged)", "operator", "post_answer", ["What is the file extension of Python source files?", "Python source files use the .py extension.", '["python.org"]', "300", "1", "60", "120"], GEN);
await step("refused: post with a stake below 1 GEN", "operator", "post_answer", [Q, "2008", '["python.org"]', "300", "1", "60", "120"], GEN / 2n);
const ids = (await J("list_answers", [0, 50])).items;
console.log(ids.map((x) => [x.answer_id, x.answer]));
await step("refused: settle A2 before its challenge deadline", "stranger", "settle", [2]);

// --- challenges on A0 ----------------------------------------------------------------------
await step("refused: operator challenges own answer", "operator", "challenge", [0, RELEASE], 2n * GEN);
await step("refused: source on a disallowed domain", "alice", "challenge", [0, WIKI], 2n * GEN);
await step("bob challenges A0 with a page that does not mention the release", "bob", "challenge", [0, ABOUT], 2n * GEN);
await step("refused: counter-bond not equal to the stake", "carol", "challenge", [0, RELEASE], GEN);
await step("carol challenges A0 with the release page", "carol", "challenge", [0, RELEASE], 2n * GEN);
await step("refused: same source in another spelling", "alice", "challenge", [0, "https://WWW.python.org/download/releases/3.0"], 2n * GEN);
await step("dave challenges A1 with an unreachable page", "dave", "challenge", [1, DEAD], GEN);
await step("refused: settle A0 while challenges are pending", "stranger", "settle", [0]);

// --- validators decide ---------------------------------------------------------------------
await resolveRound("resolve A0 challenge 1 (release page)", 0, 1);
await step("refused: resolve a decided challenge", "stranger", "resolve", [0, 1]);
await step("refused: settle A0 while the earlier challenge 0 is pending", "stranger", "settle", [0]);
await resolveRound("resolve A0 challenge 0 (about page)", 0, 0);
await resolveRound("resolve A1 challenge 0 (unreachable page)", 1, 0, false);
await step("refused: resolve again before the round interval", "stranger", "resolve", [1, 0]);
await step("refused: challenge after the answer was contradicted", "alice", "challenge", [0, "https://docs.python.org/3/whatsnew/3.0.html"], 2n * GEN);
console.log("A0 challenges", JSON.stringify((await J("list_challenges", [0, 0, 10])).items.map((c) => [c.index, c.verdict, c.rounds])));
await step("settle A0", "stranger", "settle", [0]);

// --- deadlines -----------------------------------------------------------------------------
const a2 = await J("get_answer", [2]);
await waitUntil(2, a2.challenge_deadline, "A2 challenge deadline");
await step("settle A2 (no challenge: operator reclaims)", "stranger", "settle", [2]);
const c10 = await J("get_challenge", [1, 0]);
await waitUntil(1, c10.resolve_deadline, "A1 challenge 0 resolution deadline");
await step("refused: resolve after the resolution deadline", "stranger", "resolve", [1, 0]);
const a1 = await J("get_answer", [1]);
await waitUntil(1, a1.challenge_deadline, "A1 challenge deadline");
await step("refused: challenge after the challenge window", "alice", "challenge", [1, RELEASE], GEN);
await step("settle A1 (challenge lapsed: both bonds go back)", "stranger", "settle", [1]);

// --- money out -----------------------------------------------------------------------------
await step("refused: withdraw with no credit", "bob", "withdraw_credit", []);
for (const n of ["operator", "carol", "dave", "alice"]) {
  const credit = BigInt(await read("get_credit", [A[n].address]));
  console.log(n, "credit", fmt(credit));
  if (credit > 0n) await step(`withdraw ${n}`, n, "withdraw_credit", [], 0n, true);
}
console.log("balance", await read("get_balance", []));
console.log("DONE");
