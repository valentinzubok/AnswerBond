// Reads the end state from chain for the deploy record -> endstate.json
import fs from "fs";
import { read, bal, fmt } from "./lib.mjs";
const acc = JSON.parse(fs.readFileSync("accounts.json", "utf8"));
const out = { balance: JSON.parse(await read("get_balance", [])), answers: [], credits: {}, wallets: {} };
for (const id of [0, 1, 2]) {
  const a = JSON.parse(await read("get_answer", [id]));
  const ch = JSON.parse(await read("list_challenges", [id, 0, 10]));
  out.answers.push({ id, settled: a.settled, outcome: a.outcome, winner: a.winner, paid: a.paid, states: a.challenge_states, challenges: ch.items.map((c) => ({ index: c.index, url: c.url, verdict: c.verdict, state: c.state, rounds: c.rounds, void_rounds: c.void_rounds })) });
}
for (const [n, a] of Object.entries(acc)) {
  out.credits[n] = await read("get_credit", [a]);
  out.wallets[n] = fmt(await bal(a));
}
out.events = Number(await read("count_events", []));
out.rounds = {};
for (const [a, i] of [[0, 0], [0, 1], [1, 0]]) {
  const r = JSON.parse(await read("get_round", [a, i, 1]));
  delete r.page_text;
  out.rounds[`${a}#${i}#1`] = r;
}
fs.writeFileSync("endstate.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
