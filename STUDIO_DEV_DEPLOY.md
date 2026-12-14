# AnswerBond — Studio Dev (chain 61997) deploy record

| | |
|---|---|
| **Network** | GenLayer Studio Dev / Studio Next — chain `61997` |
| **Contract** | [`0xB0870430D186e80148aA621CAf8F838269AbcBa9`](https://explorer-studio-dev.genlayer.com/address/0xB0870430D186e80148aA621CAf8F838269AbcBa9) |
| **Deploy tx** | [`0x6f7505ee…b726a4`](https://explorer-studio-dev.genlayer.com/tx/0x6f7505ee3284d8427f038f764778811cda6074253f111892d61d75ba81b726a4) from `0xf6b378A1ffc877f2Da2e96DB7B5C614fd0015B05`, which has no role in the contract (there is no owner) |
| **Source** | [`contracts/AnswerBond.py`](contracts/AnswerBond.py) — runner `py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0` |
| **Source sha256** | `ee9b3d555a2f909a227d413c8e9394b8af8364a5d8e7e826d869737002ed6883` |

The same file, byte-identical, is in both repositories: [AnswerBondCore](https://github.com/valentinzubok/AnswerBondCore)
(contract only) and [AnswerBond](https://github.com/valentinzubok/AnswerBond) (contract + console).

## Verify the source yourself

```bash
curl -s -X POST https://studio-dev.genlayer.com/api -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"gen_getContractCode","params":["0xB0870430D186e80148aA621CAf8F838269AbcBa9"]}' \
  | python3 -c "import sys,json,base64,hashlib; print(hashlib.sha256(base64.b64decode(json.load(sys.stdin)['result'])).hexdigest())"
shasum -a 256 contracts/AnswerBond.py
# both print ee9b3d555a2f909a227d413c8e9394b8af8364a5d8e7e826d869737002ed6883
```

CI runs the same comparison on every push (`scripts/verify_deployment.py`).

## Runner

`py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0`, listed as `latest` for py-genlayer on the
[official runners page](https://sdk.genlayer.com/main/executor/v0.4.0/python-sdk/available-runners.html) on 2026-12-13
(GenVM v0.4; the `# v0.3.0` header line is accepted). A throwaway one-method contract was deployed with it first.

## Lint

`sh scripts/lint_current_sdk.sh` — `genvm-lint lint` on the file as deployed, then `check` and `typecheck` on a copy
whose header uses the runner bundled with the public linter (`1jb45aa8…`): the linter's SDK bundle does not contain
`kzybg95x…` yet (`check` on the deployed header fails with `runners/py-genlayer/kz/ybg95x….tar not found`). The
contract body is byte-identical. Result on 2026-12-13: `Lint passed (3 checks)`, `Validation passed` (17 methods:
12 view, 5 write), `No type errors found`.

## The run

All of it ran on 2026-12-13 as one state-aware script ([`scripts/chain/run.mjs`](https://github.com/valentinzubok/AnswerBond/tree/main/scripts/chain) in the project repo): it reads chain time from `get_schedule` before every deadline step and checks after each `resolve` that a round was recorded. Accounts are throwaway test keys:

* operator `0xD5DC27196d6874f788A607370F41d2d4E7babf67`
* alice `0xC0048240559cCFB0C9b6F95A9393753046F406D7`
* bob `0x53AdbD1A01270b5D0E2937Ad65CDB86A73d13043`
* carol `0xEB97f652f581D2F936Bd5bb5Ec0DEd3E352EE13b`
* dave `0x2727409fF1F2b324B692313b05bd8e2eC5CD21AB`
* stranger `0xaF75430E1f9Da855D4D86b07aF48a464b14E40Be`

The stranger runs every `resolve` and `settle` (anyone may). Every source page is a real page on `python.org`, fetched
by validators during the run; the text they read is stored on chain with each round (`get_round`).

**Answers** (all with `domains = ["python.org"]`, 1 round per challenge):

| id | Question | Answer | Stake | Challenge window | Round interval | Resolution window |
|---|---|---|---|---|---|---|
| 0 | When was Python 3.0 released? | Python 3.0 was released in 2010. | 2 GEN | 1800 s (closes 2026-12-13 19:05:47 UTC) | 60 s | 600 s |
| 1 | When was Python 3.0 released? | Python 3.0 final was released on 3 December 2008. | 1 GEN | 1200 s (closes 2026-12-13 18:55:58 UTC) | 240 s | 300 s |
| 2 | What is the file extension of Python source files? | Python source files use the .py extension. | 1 GEN | 300 s (closes 2026-12-13 18:41:07 UTC) | 60 s | 120 s |

Answer 0 is wrong (Python 3.0 was released in 2008), answer 1 is right, answer 2 is never challenged.

Every call is below, including the 14 refused ones. Results are the leader's return value or the error payload,
read from the chain with `getTransaction` after the run (`scripts/chain/enrich.mjs`).

| # | Step | Call | Sender | Result | Tx |
|---|------|------|--------|--------|----|
| 1 | post A0 (wrong answer) | `post_answer(When was Python 3.0 released?, Python 3.0 was released in 2010., ["python.org"], 1800, 1, 60, 600)` + 2 GEN | operator | SUCCESS `{"answer_id":0,"challenge_deadline":1797188747,"posted":true}` | [`0x8c4e6e76…6c9a74`](https://explorer-studio-dev.genlayer.com/tx/0x8c4e6e76d794cf8f0ee6e1a520bcccd95cef48c756ebc7979b54b4dbb76c9a74) |
| 2 | post A1 (right answer) | `post_answer(When was Python 3.0 released?, Python 3.0 final was released on 3 December…, ["python.org"], 1200, 1, 240, 300)` + 1 GEN | operator | SUCCESS `{"answer_id":1,"challenge_deadline":1797188158,"posted":true}` | [`0xaf950ea5…ea84b3`](https://explorer-studio-dev.genlayer.com/tx/0xaf950ea542a56ba676b032ee94ca099b37c8319f2eca3d06bb73cf2923ea84b3) |
| 3 | post A2 (unchallenged) | `post_answer(What is the file extension of Python source…, Python source files use the .py extension., ["python.org"], 300, 1, 60, 120)` + 1 GEN | operator | SUCCESS `{"answer_id":2,"challenge_deadline":1797187267,"posted":true}` | [`0xa4afb24b…25e1eb`](https://explorer-studio-dev.genlayer.com/tx/0xa4afb24ba17b2bab1dc6713ba8d35671180835c9fb103a69e047ff50ad25e1eb) |
| 4 | refused: post with a stake below 1 GEN | `post_answer(When was Python 3.0 released?, 2008, ["python.org"], 300, 1, 60, 120)` + 0.5 GEN | operator | **REFUSED**, 0.5 GEN credited back: `the stake is below the minimum of 1000000000000000000 wei` | [`0xeae6fed8…435bb1`](https://explorer-studio-dev.genlayer.com/tx/0xeae6fed8aba6a6511002b41653de233f272d487bc995cbd8c55ea93758435bb1) |
| 5 | refused: settle A2 before its challenge deadline | `settle(2)` | stranger | **ERROR** UserError `the challenge window is open until 1797187267` | [`0x402a88c7…085c18`](https://explorer-studio-dev.genlayer.com/tx/0x402a88c7aae79e6d2af26c618f03c711c29555d61e0011413a05ecdfb1085c18) |
| 6 | refused: operator challenges own answer | `challenge(0, https://www.python.org/download/releases/3.0/)` + 2 GEN | operator | **REFUSED**, 2 GEN credited back: `the operator cannot challenge their own answer` | [`0x5d96cdd9…e80933`](https://explorer-studio-dev.genlayer.com/tx/0x5d96cdd9afd20457e43c05cc1e5b88b97d4c78371255452300f2624701e80933) |
| 7 | refused: source on a disallowed domain | `challenge(0, https://en.wikipedia.org/wiki/History_of_Py…)` + 2 GEN | alice | **REFUSED**, 2 GEN credited back: `source_url must be on an allowed domain: python.org` | [`0x58513d71…c6542d`](https://explorer-studio-dev.genlayer.com/tx/0x58513d718fe4264062d62879aa4f087dde435dee4b7f21281e5230ae32c6542d) |
| 8 | bob challenges A0 with a page that does not mention the release | `challenge(0, https://www.python.org/about/)` + 2 GEN | bob | SUCCESS `{"answer_id":0,"challenged":true,"index":0,"resolve_deadline":1797187603}` | [`0x85fccace…b75101`](https://explorer-studio-dev.genlayer.com/tx/0x85fccace3459dd99fb83606515af49deea553d2040fe211882234ec027b75101) |
| 9 | refused: counter-bond not equal to the stake | `challenge(0, https://www.python.org/download/releases/3.0/)` + 1 GEN | carol | **REFUSED**, 1 GEN credited back: `the counter-bond must equal the stake: 2000000000000000000 wei` | [`0x5d5a301f…8b9684`](https://explorer-studio-dev.genlayer.com/tx/0x5d5a301f8ac05b9bae7d9226760e90bff746510fc4698db0f7506cfd8e8b9684) |
| 10 | carol challenges A0 with the release page | `challenge(0, https://www.python.org/download/releases/3.0/)` + 2 GEN | carol | SUCCESS `{"answer_id":0,"challenged":true,"index":1,"resolve_deadline":1797187622}` | [`0xa644a60c…ea4377`](https://explorer-studio-dev.genlayer.com/tx/0xa644a60c3155e4dcdb1d54f2d4da0b77c9b3828c1da330fad658431afeea4377) |
| 11 | refused: same source in another spelling | `challenge(0, https://WWW.python.org/download/releases/3.0)` + 2 GEN | alice | **REFUSED**, 2 GEN credited back: `this source was already filed as challenge 1` | [`0x08a6dc18…b1fc16`](https://explorer-studio-dev.genlayer.com/tx/0x08a6dc180aee40816697380052221d0d8cd5fecb0acc52e9fe16f010a0b1fc16) |
| 12 | dave challenges A1 with an unreachable page | `challenge(1, https://no-such-host.python.org/answerbond)` + 1 GEN | dave | SUCCESS `{"answer_id":1,"challenged":true,"index":0,"resolve_deadline":1797187338}` | [`0x0bfbb4a6…e0c7f0`](https://explorer-studio-dev.genlayer.com/tx/0x0bfbb4a6ca68b749984d69ed5d3b75e51b05ba1fd8c8735c0053581904e0c7f0) |
| 13 | refused: settle A0 while challenges are pending | `settle(0)` | stranger | **ERROR** UserError `challenge 0 is not decided yet and its resolution window is open` | [`0x5f960c29…869859`](https://explorer-studio-dev.genlayer.com/tx/0x5f960c29f29a0a2352d73d0dac62e927681194bebba3121ea7754b3e15869859) |
| 14 | resolve A0 challenge 1 (release page) | `resolve(0, 1)` | stranger | SUCCESS `{"contradicted":true,"finding":"judged","outcome":"final_contradicted","verdict":"contradicted"}` | [`0x8a992200…61fb7f`](https://explorer-studio-dev.genlayer.com/tx/0x8a992200cde7a1f27f08b9a447fdc246a6f70f87ea6c82ad90864a5dec61fb7f) |
| 15 | refused: resolve a decided challenge | `resolve(0, 1)` | stranger | **ERROR** UserError `this challenge is already decided: contradicted` | [`0x179ca471…35de1f`](https://explorer-studio-dev.genlayer.com/tx/0x179ca47184a01ec8426c8792469ecad010b060da773b81c0cb8f1ce47435de1f) |
| 16 | refused: settle A0 while the earlier challenge 0 is pending | `settle(0)` | stranger | **ERROR** UserError `challenge 0 is not decided yet and its resolution window is open` | [`0xa97a846a…ea0751`](https://explorer-studio-dev.genlayer.com/tx/0xa97a846a1a9dde8ce17703c0fdab5fa348584da4f3424862ab34e1ed39ea0751) |
| 17 | resolve A0 challenge 0 (about page) | `resolve(0, 0)` | stranger | SUCCESS `{"contradicted":false,"finding":"judged","outcome":"final_not_contradicted","verdict":"not_contradicted"}` | [`0xe5ddd8db…ad2670`](https://explorer-studio-dev.genlayer.com/tx/0xe5ddd8db07e10c502e67dbe997348224aaabd5e6d039d4c23c6bfdb2d2ad2670) |
| 18 | resolve A1 challenge 0 (unreachable page) | `resolve(1, 0)` | stranger | SUCCESS `{"contradicted":null,"finding":"unreadable","outcome":"no_vote","verdict":""}` | [`0xc58f7cbc…c2502c`](https://explorer-studio-dev.genlayer.com/tx/0xc58f7cbc259a9782043c11a5a51ded6ad1ac9d0aed5667b51542b2af64c2502c) |
| 19 | refused: resolve again before the round interval | `resolve(1, 0)` | stranger | **ERROR** UserError `the next round for this challenge opens at 1797187381` | [`0xc6128ef0…d2f211`](https://explorer-studio-dev.genlayer.com/tx/0xc6128ef0a69d660300bd59e478fb0bbdad3588235ec0122512493c118bd2f211) |
| 20 | refused: challenge after the answer was contradicted | `challenge(0, https://docs.python.org/3/whatsnew/3.0.html)` + 2 GEN | alice | **REFUSED**, 2 GEN credited back: `this answer was already contradicted by challenge 1` | [`0x8da8f318…26658d`](https://explorer-studio-dev.genlayer.com/tx/0x8da8f3189a68821c0d83e9fd27ad11b7ca3b1577f77d481e8ca01e3bbd26658d) |
| 21 | settle A0 | `settle(0)` | stranger | SUCCESS: outcome `contradicted`, winner 1, booked operator 2 GEN, carol 4 GEN | [`0xe036b48f…a9791f`](https://explorer-studio-dev.genlayer.com/tx/0xe036b48f1029230e2a1e775eb0ff1f49439bbff6f7ba05ec8ad4ab9678a9791f) |
| 22 | settle A2 (no challenge: operator reclaims) | `settle(2)` | stranger | SUCCESS: outcome `not_contradicted`, winner -1, booked operator 1 GEN | [`0x201e9f9d…3d671c`](https://explorer-studio-dev.genlayer.com/tx/0x201e9f9d8fff109e80a8e7341b7897bc08ed1cfa4ed181839c7781d5a83d671c) |
| 23 | refused: resolve after the resolution deadline | `resolve(1, 0)` | stranger | **ERROR** UserError `the resolution window of this challenge closed at 1797187338; without a verdict it lapses and the counter-bond goes back` | [`0x460e214b…ebdf1b`](https://explorer-studio-dev.genlayer.com/tx/0x460e214bbb11e058cd880fa4d83a46dcf2acd88c63b4c4575436dbb975ebdf1b) |
| 24 | refused: challenge after the challenge window | `challenge(1, https://www.python.org/download/releases/3.0/)` + 1 GEN | alice | **REFUSED**, 1 GEN credited back: `the challenge window closed at 1797188158` | [`0xea50e741…a055df`](https://explorer-studio-dev.genlayer.com/tx/0xea50e7413dcac0dfa113f5180f2ceef85b0010a42ec124a0ef3cb0ca95a055df) |
| 25 | settle A1 (challenge lapsed: both bonds go back) | `settle(1)` | stranger | SUCCESS: outcome `not_contradicted`, winner -1, booked dave 1 GEN, operator 1 GEN | [`0x09770006…ecd015`](https://explorer-studio-dev.genlayer.com/tx/0x09770006364364d7aa72c571b81582b12a467721ddc35df1eb229a93f2ecd015) |
| 26 | refused: withdraw with no credit | `withdraw_credit()` | bob | **ERROR** UserError `no credit for this address` | [`0x31b2041c…dd45f2`](https://explorer-studio-dev.genlayer.com/tx/0x31b2041ce34adf94ba78e61e70a618f87ae1739e346977412210048177dd45f2) |
| 27 | withdraw operator | `withdraw_credit()` | operator | SUCCESS: paid 6.5 GEN | [`0xaf5802e9…3a2111`](https://explorer-studio-dev.genlayer.com/tx/0xaf5802e98698c6728ed531e16f159b4bf4678a8bb293c4465cf3b4a40b3a2111) |
| 28 | withdraw carol | `withdraw_credit()` | carol | SUCCESS: paid 5 GEN | [`0x705854c7…36e5c3`](https://explorer-studio-dev.genlayer.com/tx/0x705854c74adb4c26705c60c263d729081257acdd3391bc27f433d85d1c36e5c3) |
| 29 | withdraw dave | `withdraw_credit()` | dave | SUCCESS: paid 1 GEN | [`0xc06a6773…401a6d`](https://explorer-studio-dev.genlayer.com/tx/0xc06a6773ce7ff137b61447eff0eb43b679519b978dae7c836c876aab07401a6d) |
| 30 | withdraw alice | `withdraw_credit()` | alice | SUCCESS: paid 7 GEN | [`0xc1faf808…d1d404`](https://explorer-studio-dev.genlayer.com/tx/0xc1faf808ee438aa0da93c345f8ea7639f2d0110fe626b759c5398e00f3d1d404) |

### What validators decided

**Answer 0, challenge 1 (carol)** — `https://www.python.org/download/releases/3.0/`, round 1 at 2026-12-13 18:37:38 UTC: fetch `ok`, 3322 chars, sha256 `3fef6a9a435af17af528754490cc92e2202a8cd35f802a049e78282ffd4cf6f8`; finding `judged`, contradicted `true`.
Quote (checked by the contract to be on the page): "Python 3.0 final was released on December 3rd, 2008.".
Reason: The page states that Python 3.0 was released in 2008, not 2010. Outcome `final_contradicted`.

**Answer 0, challenge 0 (bob)** — `https://www.python.org/about/`, round 1 at 2026-12-13 18:38:23 UTC: fetch `ok`, 3559 chars, sha256 `8e653f27fa2b788c162c125ef1ae9583219e6adcb948205ef0f2525c46857076`; finding `judged`, contradicted `false`.
Reason: The page never mentions the release date of Python 3.0, so it neither confirms nor contradicts the answer. Outcome `final_not_contradicted`.

**Answer 1, challenge 0 (dave)** — `https://no-such-host.python.org/answerbond`, round 1 at 2026-12-13 18:39:01 UTC: fetch `error`, 0 chars, sha256 `-`; finding `unreadable`, contradicted `null`.
Reason: page_error. Outcome `no_vote`.

### What the run shows

* **A wrong answer loses its stake to the earliest contradicting challenge.** Answer 0 says 2010. Carol cited the
  Python 3.0 release page; validators agreed it contradicts the answer and the contract found the quoted sentence on
  the page. Bob cited python.org/about/, which does not mention the release: validators agreed it is **not** a
  contradiction. Settle (tx above) booked carol the stake plus her own bond and the operator bob's bond.
* **Order is filing order, not resolution order.** Carol's challenge (filed second) was decided first, and `settle`
  was refused while bob's earlier challenge was still open; it went through once bob's was decided.
* **An unreadable page decides nothing.** Dave cited a host that does not exist; the round was recorded with fetch
  status `error`, no model call and no vote. A second round before the interval and a round after the resolution
  deadline were refused; with no verdict the challenge lapsed and `settle` returned both bonds (dave 1 GEN, operator 1 GEN).
* **No challenge, stake back.** Answer 2 was settled after its challenge deadline (refused before it) and the operator
  got the stake back.
* **Refusals.** Self-challenge, a source off the allowed domains, a counter-bond that is not the stake, the same source
  in another spelling, a challenge after the answer was contradicted and one after the window, and a stake below
  1 GEN were each refused in the return value with the whole value credited back; resolving a decided challenge,
  resolving early or late, settling early and withdrawing with no credit reverted with their own message.
* **Money.** Every credit was withdrawn (operator, carol, dave, alice); the wallet transfers were waited to finalization.

### End state (read from chain after the last transaction)

`get_balance` → `{"balance":"0","credits":"0","held":"0"}`; every account's `get_credit` is 0; 16 events.

* answer 0: settled, outcome `contradicted`, winner 1; booked operator 2 GEN, carol 4 GEN; #0 `https://www.python.org/about/` → `not_contradicted` (1 round); #1 `https://www.python.org/download/releases/3.0/` → `contradicted` (1 round)
* answer 1: settled, outcome `not_contradicted`, winner -1; booked dave 1 GEN, operator 1 GEN; #0 `https://no-such-host.python.org/answerbond` → `lapsed` (1 round)
* answer 2: settled, outcome `not_contradicted`, winner -1; booked operator 1 GEN; no challenges

### What this run did not show

* **A round on which validators disagree.** Every judged round was recorded on the first try, so the "disagreement
  reverts, nothing is recorded, run it again" path was not exercised on chain (the script would have resent). Unit
  tests: `test_a_consensus_failure_reverts_and_records_nothing`, `test_a_malformed_agreed_answer_reverts`.
* **Three rounds with a majority** and **an `unclear` round** (malformed answer, a quote not on the page): unit tests
  `test_three_rounds_decide_by_majority`, `test_a_contradiction_without_a_quote_on_the_page_counts_for_nothing`,
  `test_a_malformed_model_answer_counts_for_nothing`.
* **A page written to manipulate validators.** Fencing and flagging are unit-tested only
  (`test_injection_phrasing_is_flagged_and_stored_with_the_round`).
* **A page over 20,000 characters** (`test_a_page_over_the_cap_is_not_read_in_part`) and paging at scale (unit tests
  with 130 answers and 70 challenges on one answer).
* An earlier deployment of the previous version of this file (`0xFfD683CC082C06104aDc7FdD6f1B91508A73207A`) ran the
  same script. It printed refusal reasons from parsing helpers as `UserError('…')` instead of plain text; the
  contract was changed (`reason_of`) and redeployed here. Only the address above is current.
