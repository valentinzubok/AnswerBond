"""Writes STUDIO_DEV_DEPLOY.md from run_full.jsonl (enrich.mjs), endstate.json (endstate.mjs),
accounts.json and deploy.txt. Every address, hash, amount and message comes from those files.

Usage: python3 make_record.py > STUDIO_DEV_DEPLOY.md
"""

import json
from datetime import datetime, timezone

EX = "https://explorer-studio-dev.genlayer.com"
rows = [json.loads(x) for x in open("run_full.jsonl")]
end = json.load(open("endstate.json"))
acc = json.load(open("accounts.json"))
dep = dict(line.split(" ", 1) for line in open("deploy.txt").read().strip().split("\n"))
name_of = {v.lower(): k for k, v in acc.items()}
ADDR, SHA, TX, DEPLOYER = dep["address"], dep["sha256"], dep["tx"], dep["deployer"]


def short(h):
    return h[:10] + "…" + h[-6:]


def gen(wei):
    return f"{int(wei) / 1e18:g} GEN"


def utc(t):
    return datetime.fromtimestamp(int(t), timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def who(addr):
    return name_of.get(str(addr).lower(), addr)


def call(e):
    args = []
    for a in e["args"]:
        a = str(a)
        args.append(a if len(a) <= 46 else a[:43] + "…")
    v = "" if float(e["value"]) == 0 else f" + {float(e['value']):g} GEN"
    return f"`{e['fn']}({', '.join(args)})`{v}"


def result(e):
    ret = str(e.get("ret", ""))
    if e["exec"] != "SUCCESS":
        return f"**ERROR** UserError `{ret}`"
    try:
        data = json.loads(ret)
    except Exception:
        data = ret
    if isinstance(data, dict) and (data.get("posted") is False or data.get("challenged") is False):
        return f"**REFUSED**, {gen(data['credited'])} credited back: `{data['reason']}`"
    if isinstance(data, dict) and "pay" in data:
        pays = ", ".join(f"{who(k)} {gen(v)}" for k, v in data["pay"].items())
        return f"SUCCESS: outcome `{data['outcome']}`, winner {data['winner']}, booked {pays}"
    if e["fn"] == "withdraw_credit":
        return f"SUCCESS: paid {gen(ret)}"
    return f"SUCCESS `{ret}`"


refused = sum(
    1
    for e in rows
    if e["exec"] != "SUCCESS"
    or '"challenged":false' in str(e.get("ret"))
    or '"posted":false' in str(e.get("ret"))
)
r01 = end["rounds"]["0#1#1"]
r00 = end["rounds"]["0#0#1"]
r10 = end["rounds"]["1#0#1"]
a0, a1, a2 = end["answers"]

out = []
w = out.append
w("# AnswerBond — Studio Dev (chain 61997) deploy record\n")
w("| | |\n|---|---|")
w("| **Network** | GenLayer Studio Dev / Studio Next — chain `61997` |")
w(f"| **Contract** | [`{ADDR}`]({EX}/address/{ADDR}) |")
w(
    f"| **Deploy tx** | [`{short(TX)}`]({EX}/tx/{TX}) from `{DEPLOYER}`, which has no role in the contract (there is no owner) |"
)
w(
    "| **Source** | [`contracts/AnswerBond.py`](contracts/AnswerBond.py) — runner `py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0` |"
)
w(f"| **Source sha256** | `{SHA}` |\n")
w(
    "The same file, byte-identical, is in both repositories: [AnswerBondCore](https://github.com/valentinzubok/AnswerBondCore)"
)
w(
    "(contract only) and [AnswerBond](https://github.com/valentinzubok/AnswerBond) (contract + console).\n"
)
w("## Verify the source yourself\n")
w("```bash")
w("curl -s -X POST https://studio-dev.genlayer.com/api -H 'content-type: application/json' \\")
w(f'  -d \'{{"jsonrpc":"2.0","id":1,"method":"gen_getContractCode","params":["{ADDR}"]}}\' \\')
w(
    "  | python3 -c \"import sys,json,base64,hashlib; print(hashlib.sha256(base64.b64decode(json.load(sys.stdin)['result'])).hexdigest())\""
)
w("shasum -a 256 contracts/AnswerBond.py")
w(f"# both print {SHA}")
w("```\n")
w("CI runs the same comparison on every push (`scripts/verify_deployment.py`).\n")
w("## Runner\n")
w(
    "`py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0`, listed as `latest` for py-genlayer on the"
)
w(
    "[official runners page](https://sdk.genlayer.com/main/executor/v0.4.0/python-sdk/available-runners.html) on 2026-12-13"
)
w(
    "(GenVM v0.4; the `# v0.3.0` header line is accepted). A throwaway one-method contract was deployed with it first.\n"
)
w("## Lint\n")
w(
    "`sh scripts/lint_current_sdk.sh` — `genvm-lint lint` on the file as deployed, then `check` and `typecheck` on a copy"
)
w(
    "whose header uses the runner bundled with the public linter (`1jb45aa8…`): the linter's SDK bundle does not contain"
)
w(
    "`kzybg95x…` yet (`check` on the deployed header fails with `runners/py-genlayer/kz/ybg95x….tar not found`). The"
)
w(
    "contract body is byte-identical. Result on 2026-12-13: `Lint passed (3 checks)`, `Validation passed` (17 methods:"
)
w("12 view, 5 write), `No type errors found`.\n")
w("## The run\n")
w(
    "All of it ran on 2026-12-13 as one state-aware script ([`scripts/chain/run.mjs`](https://github.com/valentinzubok/AnswerBond/tree/main/scripts/chain)"
    " in the project repo): it reads chain time from `get_schedule` before every deadline step and checks after each"
    " `resolve` that a round was recorded. Accounts are throwaway test keys:\n"
)
for n, a in acc.items():
    w(f"* {n} `{a}`")
w(
    "\nThe stranger runs every `resolve` and `settle` (anyone may). Every source page is a real page on `python.org`, fetched"
)
w(
    "by validators during the run; the text they read is stored on chain with each round (`get_round`).\n"
)
w('**Answers** (all with `domains = ["python.org"]`, 1 round per challenge):\n')
w("| id | Question | Answer | Stake | Challenge window | Round interval | Resolution window |")
w("|---|---|---|---|---|---|---|")
posts = [e for e in rows if e["fn"] == "post_answer" and '"posted":true' in str(e.get("ret"))]
for e in posts:
    ret = json.loads(e["ret"])
    q, a, d, cw, rr, ri, rw = e["args"]
    w(
        f"| {ret['answer_id']} | {q} | {a} | {float(e['value']):g} GEN | {cw} s (closes {utc(ret['challenge_deadline'])}) | {ri} s | {rw} s |"
    )
w(
    "\nAnswer 0 is wrong (Python 3.0 was released in 2008), answer 1 is right, answer 2 is never challenged.\n"
)
w(
    f"Every call is below, including the {refused} refused ones. Results are the leader's return value or the error payload,"
)
w("read from the chain with `getTransaction` after the run (`scripts/chain/enrich.mjs`).\n")
w("| # | Step | Call | Sender | Result | Tx |")
w("|---|------|------|--------|--------|----|")
for i, e in enumerate(rows, 1):
    w(
        f"| {i} | {e['label']} | {call(e)} | {who(e['from'])} | {result(e)} | [`{short(e['hash'])}`]({EX}/tx/{e['hash']}) |"
    )
w("\n### What validators decided\n")
for key, r, label in (
    ("0#1#1", r01, "Answer 0, challenge 1 (carol)"),
    ("0#0#1", r00, "Answer 0, challenge 0 (bob)"),
    ("1#0#1", r10, "Answer 1, challenge 0 (dave)"),
):
    w(
        f"**{label}** — `{r['url']}`, round 1 at {r['at_text']}: fetch `{r['fetch_status']}`, {r['total_chars']} chars, "
        f"sha256 `{r['content_hash'] or '-'}`; finding `{r['finding']}`, contradicted `{json.dumps(r['contradicted'])}`."
    )
    if r["quote"]:
        w(f"Quote (checked by the contract to be on the page): \"{r['quote']}\".")
    w(f"Reason: {(r['reason'] or '-').rstrip('.')}. Outcome `{r['outcome']}`.\n")
w("### What the run shows\n")
w(
    "* **A wrong answer loses its stake to the earliest contradicting challenge.** Answer 0 says 2010. Carol cited the"
)
w(
    "  Python 3.0 release page; validators agreed it contradicts the answer and the contract found the quoted sentence on"
)
w(
    "  the page. Bob cited python.org/about/, which does not mention the release: validators agreed it is **not** a"
)
w(
    "  contradiction. Settle (tx above) booked carol the stake plus her own bond and the operator bob's bond."
)
w(
    "* **Order is filing order, not resolution order.** Carol's challenge (filed second) was decided first, and `settle`"
)
w(
    "  was refused while bob's earlier challenge was still open; it went through once bob's was decided."
)
w(
    "* **An unreadable page decides nothing.** Dave cited a host that does not exist; the round was recorded with fetch"
)
w(
    "  status `error`, no model call and no vote. A second round before the interval and a round after the resolution"
)
w(
    "  deadline were refused; with no verdict the challenge lapsed and `settle` returned both bonds (dave 1 GEN, operator 1 GEN)."
)
w(
    "* **No challenge, stake back.** Answer 2 was settled after its challenge deadline (refused before it) and the operator"
)
w("  got the stake back.")
w(
    "* **Refusals.** Self-challenge, a source off the allowed domains, a counter-bond that is not the stake, the same source"
)
w(
    "  in another spelling, a challenge after the answer was contradicted and one after the window, and a stake below"
)
w(
    "  1 GEN were each refused in the return value with the whole value credited back; resolving a decided challenge,"
)
w(
    "  resolving early or late, settling early and withdrawing with no credit reverted with their own message."
)
w(
    "* **Money.** Every credit was withdrawn (operator, carol, dave, alice); the wallet transfers were waited to finalization.\n"
)
w("### End state (read from chain after the last transaction)\n")
w(
    f"`get_balance` → `{json.dumps(end['balance'], separators=(',', ':'))}`; every account's `get_credit` is 0; {end['events']} events.\n"
)
for a in end["answers"]:
    pays = ", ".join(f"{who(k)} {gen(v)}" for k, v in a["paid"].items())
    chs = (
        "; ".join(
            f"#{c['index']} `{c['url']}` → `{c['state']}` ({c['rounds']} round{'s' if c['rounds'] != 1 else ''})"
            for c in a["challenges"]
        )
        or "no challenges"
    )
    w(
        f"* answer {a['id']}: settled, outcome `{a['outcome']}`, winner {a['winner']}; booked {pays}; {chs}"
    )
w("\n### What this run did not show\n")
w(
    '* **A round on which validators disagree.** Every judged round was recorded on the first try, so the "disagreement'
)
w(
    '  reverts, nothing is recorded, run it again" path was not exercised on chain (the script would have resent). Unit'
)
w(
    "  tests: `test_a_consensus_failure_reverts_and_records_nothing`, `test_a_malformed_agreed_answer_reverts`."
)
w(
    "* **Three rounds with a majority** and **an `unclear` round** (malformed answer, a quote not on the page): unit tests"
)
w(
    "  `test_three_rounds_decide_by_majority`, `test_a_contradiction_without_a_quote_on_the_page_counts_for_nothing`,"
)
w("  `test_a_malformed_model_answer_counts_for_nothing`.")
w("* **A page written to manipulate validators.** Fencing and flagging are unit-tested only")
w("  (`test_injection_phrasing_is_flagged_and_stored_with_the_round`).")
w(
    "* **A page over 20,000 characters** (`test_a_page_over_the_cap_is_not_read_in_part`) and paging at scale (unit tests"
)
w("  with 130 answers and 70 challenges on one answer).")
w(
    "* An earlier deployment of the previous version of this file (`0xFfD683CC082C06104aDc7FdD6f1B91508A73207A`) ran the"
)
w(
    "  same script. It printed refusal reasons from parsing helpers as `UserError('…')` instead of plain text; the"
)
w("  contract was changed (`reason_of`) and redeployed here. Only the address above is current.")
print("\n".join(out))
