# AnswerBond

<p align="center"><img src="assets/logo.png" alt="AnswerBond" width="140" /></p>

<p align="center">
  <strong>A bond on an AI agent's factual answer: anyone who cites a page that clearly contradicts it takes the stake, and GenLayer validators decide whether the page does.</strong>
</p>

<p align="center">
  <a href="https://valentinzubok.github.io/AnswerBond/"><img src="https://img.shields.io/badge/Live-Console-f5b942?style=flat-square" alt="Live console" /></a>
  <a href="https://github.com/valentinzubok/AnswerBond/actions/workflows/ci.yml"><img src="https://github.com/valentinzubok/AnswerBond/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/GenLayer-Studio%20Dev%2061997-f5b942?style=flat-square" alt="Studio Dev" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT" /></a>
</p>

---

## The trust problem

AI agents answer factual questions all day, and nothing is at stake when they are wrong. An operator who says "our
agent is accurate" asks you to trust them; a single model asked "is this answer right?" can be steered by the page it
reads, and "I could not find it" quietly becomes "it is false". A bond fixes the incentive only if nobody controls the
decision: not the operator who would lose the stake, not the challenger who would win it.

**AnswerBond lets an operator stake GEN behind one answer and name, up front, the sources a challenge may cite. Anyone
can put up an equal counter-bond with one page from those sources. Validators read the page and must agree on a single
boolean: does it clearly contradict the answer? Only an explicit contradiction, backed by a sentence that is really on
the page, moves the stake. A page that says nothing about the claim is not a contradiction; a page nobody can read
decides nothing.** This repository holds the contract and a web console:
**https://valentinzubok.github.io/AnswerBond/**. The contract alone is
[AnswerBondCore](https://github.com/valentinzubok/AnswerBondCore) (byte-identical file).

```
post_answer(question, answer, domains, challenge_window, rounds_required, round_interval, resolve_window)
                  PAYABLE, value = the stake (>= 1 GEN). Everything is fixed here. No owner, no setters.
challenge(answer_id, source_url)
                  PAYABLE, value = exactly the stake. Anyone but the operator, strictly BEFORE the challenge
                  deadline, one per address, one per source (any spelling). The URL must be https on an allowed
                  domain or a subdomain of one. Nothing is fetched here. Challenges queue in filing order.
resolve(answer_id, index)
                  anyone, one round of one challenge, strictly BEFORE that challenge's resolution deadline and a
                  full round_interval after its previous round. Validators fetch the page (whole, <= 20,000
                  chars, or not at all) and MUST AGREE on `contradicted`. A "true" must quote the page, and the
                  contract checks the quote is on it. 1 or 3 rounds decide by majority, counted in code.
settle(answer_id)
                  anyone, once the outcome is fixed. Books who is owed what:
                    stake        -> the EARLIEST-FILED challenge decided contradicted, else the operator
                    counter-bond -> the operator if its challenge was decided not contradicted,
                                    otherwise back to its challenger (contradicted, lapsed or moot)
withdraw_credit() pays out what settle booked and what a refused payable call credited
get_answer / list_answers(offset, limit) / list_challenges(id, offset, limit) / get_round(id, i, k)
get_schedule(id) / preview_settlement(id) / get_credit / get_balance / get_events(offset, limit)
```

### How this differs from CiteGuard and DualSource Desk

| | CiteGuard | DualSource Desk | **AnswerBond** |
|---|---|---|---|
| Question asked | Does the source I registered still support my claim? | Which of two sources answers the question? | Does a page a challenger found clearly **contradict** this answer? |
| Who picks the page | The claim's publisher, at registration | The asker, two pages | The **challenger**, but only from domains the operator named in advance |
| Money | None | None | Stake vs. equal counter-bond; the loser's bond goes to the winner |
| Burden of proof | Re-checks support over time | Symmetric comparison | **Asymmetric**: silence, vagueness or an unreadable page never moves the stake; only an explicit contradiction with a quote that is on the page does |
| Many parties | One publisher | One asker | Many challengers queued in filing order; a failed challenge never blocks a later one |

## Risk table: what an operator or a challenger can check before committing GEN

| Risk | What stops it | Named tests |
|---|---|---|
| The operator does not pay when wrong | The stake is escrowed at `post_answer`; it can only leave through `settle` | `test_the_stake_is_escrowed_at_post`, `test_contradicted_challenger_takes_both_bonds` |
| The operator edits the answer, the sources or the windows after a challenge | Everything is fixed at creation; no owner, no setters; `resolve` and `settle` take ids only | `test_no_owner_and_no_setters`, `test_every_rule_is_fixed_at_creation`, `test_resolve_and_settle_take_an_id_and_an_index_only` |
| A challenger cites a site the operator never agreed to | The source host must be an allowed domain or its subdomain; lookalikes, `user@host`, `http`, `..` segments and whitespace are refused before anything is held | `test_a_disallowed_source_is_refused_with_credit` (9 cases), `test_a_subdomain_of_an_allowed_domain_is_accepted` |
| The operator challenges their own answer to recover the stake | The operator's address is refused | `test_self_challenge_is_refused_with_credit` |
| The operator's second wallet files a weak challenge first to lock real challengers out | Challenges queue in filing order and never block each other; a failed challenge only pays its counter-bond to the operator | `test_a_failed_challenge_does_not_block_a_later_one`, `test_a_second_challenge_is_queued_not_blocked` |
| A second challenge races the first one | The earliest-filed **contradicted** challenge wins, not the first resolved; settle waits until every earlier challenge is final; later ones get their bond back | `test_the_earliest_filed_contradiction_wins_not_the_first_resolved`, `test_settle_waits_for_an_earlier_pending_challenge_until_it_lapses`, `test_a_later_challenge_is_refunded_after_an_earlier_win`, `test_a_later_not_contradicted_challenge_still_pays_the_operator` |
| Spam or duplicate challenges | Counter-bond = stake exactly; one challenge per address; one per source in any spelling (case, slash, fragment, `:443`); none after the answer is contradicted | `test_the_counter_bond_must_equal_the_stake`, `test_one_challenge_per_address`, `test_the_same_source_in_another_spelling_is_refused` (4 cases), `test_a_challenge_after_the_answer_was_contradicted_is_refused_with_credit` |
| A page that does not mention the claim counts as a contradiction | The prompt says so in plain rules, and the consensus principle binds it: silence, vagueness, another topic or "someone disputes it" is `false` | `test_a_page_that_does_not_mention_the_claim_is_not_contradicted`, `test_the_prompt_says_silence_is_not_a_contradiction`, `test_the_principle_binds_contradicted_and_has_no_strict_eq_fallback` |
| A model "finds" a contradiction that is not on the page | `contradicted: true` must carry a sentence of 12-400 chars that appears on the page read (whitespace and case folded); checked inside each validator's answer and again by the contract after consensus | `test_a_contradiction_without_a_quote_on_the_page_counts_for_nothing` (5 cases), `test_a_forged_agreed_contradiction_without_the_quote_reverts`, `test_a_quote_matches_across_whitespace_and_case` |
| An unfetchable page counts against someone | Fetch error or empty page: a round that counts for neither side, kept as evidence, no model call. A challenge with no verdict by its deadline lapses and **both** bonds go back | `test_an_unfetchable_page_is_a_round_that_counts_for_nothing`, `test_an_empty_page_counts_for_nothing`, `test_an_unreadable_challenge_lapses_and_both_bonds_go_back`, `test_an_unreadable_round_still_waits_a_full_interval` |
| A verdict from part of a page | A page is read whole (<= 20,000 chars) or not at all; a longer page is an unreadable round with its hash and length stored | `test_a_page_over_the_cap_is_not_read_in_part`, `test_a_page_at_the_cap_is_read_whole` |
| The page (or the operator's answer) talks the model into a verdict | Question, answer and page are fenced as untrusted data, fence markers scrubbed; instruction-like phrasing is flagged to the model and stored with the round (and with the answer at post) | `test_the_page_question_and_answer_are_fenced`, `test_fence_markers_inside_the_page_are_scrubbed`, `test_injection_phrasing_is_flagged_and_stored_with_the_round`, `test_injection_in_the_operators_answer_is_flagged_at_post` |
| Validators agree loosely and still disagree on who is paid | `prompt_comparative` binds the one bit that moves money; disagreement reverts and records nothing. No `strict_eq` fallback (strict_eq only freezes the fetched page) | `test_a_consensus_failure_reverts_and_records_nothing`, `test_a_malformed_agreed_answer_reverts` (5 cases) |
| A malformed or evasive model answer decides | Only a JSON boolean counts; `"true"`, `1`, `null`, a list, prose or a model error is an `unclear` round that counts for nothing | `test_a_malformed_model_answer_counts_for_nothing` (8 cases), `test_a_json_string_answer_is_parsed` |
| One odd reading decides | `rounds_required` = 3 decides by majority, rounds a full interval apart, each re-fetching the page and storing its hash; an even number is refused | `test_three_rounds_decide_by_majority`, `test_two_agreeing_rounds_of_three_are_final`, `test_a_round_before_the_interval_is_refused`, `test_each_round_refetches_and_records_the_page_hash` |
| Transaction order at a deadline decides | Challenge only `now < challenge_deadline`; resolve only `now < resolve_deadline` (checked before any fetch); settle of an unchallenged answer only at or after the challenge deadline. `get_schedule` derives from the same comparisons | `test_challenge_at_or_after_the_deadline_is_refused_with_credit`, `test_challenge_one_second_before_the_deadline_is_accepted`, `test_resolve_at_or_after_the_resolution_deadline_is_refused`, `test_resolve_one_second_before_the_resolution_deadline_is_accepted`, `test_settle_of_an_unchallenged_answer_before_the_deadline_is_refused`, `test_settle_at_the_challenge_deadline_is_accepted`, `test_the_schedule_never_offers_challenge_and_settle_of_an_unchallenged_answer_together`, `test_the_schedule_matches_what_resolve_accepts`, `test_the_resolve_window_fits_every_round`, `test_a_challenge_filed_late_still_gets_its_full_resolution_window` |
| Money goes to someone else, or twice | Settle books only to the operator and this answer's challengers, once, and the amounts must add up to the stake plus every counter-bond; the verdict never pays in the same transaction; `withdraw_credit` pays after the books | `test_unchallenged_operator_reclaims_the_stake`, `test_not_contradicted_operator_takes_both_bonds`, `test_settle_happens_once`, `test_anyone_may_settle_but_money_goes_only_to_the_parties`, `test_settle_books_before_any_transfer`, `test_resolve_and_challenge_after_settle_are_refused`, `test_preview_settlement_matches_settle` |
| A refused payable call swallows the money | `post_answer` and `challenge` never raise once value is attached: the whole amount becomes a credit; no value means a plain revert | `test_a_refused_post_never_raises_and_credits_everything` (19 cases), `test_a_post_without_value_is_refused`, `test_a_challenge_without_value_raises_and_records_nothing`, `test_a_challenge_on_an_unknown_answer_is_refused_with_credit`, `test_withdraw_credit_pays_back_once`, `test_a_refusal_reason_is_plain_text_however_the_runtime_prints_it` (3 cases) |
| A challenge fetches inside a payable call | `challenge` holds the bond and stores the URL only; every fetch happens in `resolve`, which carries no value | `test_a_challenge_does_not_fetch` |
| The evidence disappears | Every round is stored for good: URL, fetch status, sha-256 and length of the page, the page text read, `contradicted`, quote, reason, flags, who and when | `test_every_round_is_kept_with_its_evidence`, `test_events_record_each_step` |
| The registry fills up | No cap: `TreeMap`s, at least 1 GEN per answer, paged views | `test_many_answers_have_no_cap_and_are_paged`, `test_many_challenges_on_one_answer_are_paged` |
| The books drift | balance == held + credits after every step of a 300-step random run, and 0 at the end | `test_the_books_balance_through_a_random_run` |
| The console calls a posted bond refused because another bond was settled between its credit reads (steward request) | The console decides a post or a challenge from **that transaction's own return value**, read from its receipt: `posted` / `challenged`, then the `answer_id` / `index` (checked against the record at that id: my address, my stake) or the `credited` amount. The operator's aggregate credit is not an input, so a concurrent `settle` of an older bond cannot flip the result; an unreadable return value shows "Result not readable", never a refusal. Contract unchanged | console (vitest): `race: a concurrent settle credits the operator between the reads` > `posted bond is reported as posted although credit rose by >= the new stake`, `a refused bond is still refused when a withdrawal empties the credit between the reads`; `txReturn` tests on receipt shapes from Studio Dev |

### What you still trust (limits, stated plainly)

* **The allowed domains.** Validators judge what the page says. An operator who allows a site challengers can edit (an
  open wiki, a forum) lets a challenger write their own evidence. Allow only sources you would accept as an authority. Subdomains are included, so never allow a domain whose
  subdomains anyone can claim (`github.io`, `blogspot.com`).
* **The page at the time of the round.** The page is fetched when a round runs, not when the challenge is filed. Each
  round stores the text it read and its sha-256, so an edit between filing and resolution is visible, not prevented.
* **"Clearly contradicts" is a judgment.** Validators' models must agree on it; the contract proves the quoted sentence
  is on the page, not that the sentence contradicts the answer.
* **Second wallets.** The operator's own address cannot challenge, and a weak challenge from a second wallet blocks
  nobody. But an operator who knows the answer is wrong can file a genuine contradicting page from a second wallet
  first and recover the stake; the answer is still recorded on chain as contradicted. One challenge per address, not
  per person.
* **Lock-up by an unreadable source.** A challenger who cites a page that cannot be read gets nothing, but the stake
  stays held until that challenge's resolution window ends; then both bonds go back. The challenger's own bond is
  locked for the same time.
* **A page must read the same for every validator.** The fetched text is frozen by exact agreement; a page whose
  text changes from one fetch to the next (live counters, rotating content) makes validators disagree, and the round
  records nothing.
* **Pages over 20,000 characters cannot be used.** Cite the specific page that states the fact (a release note, a
  docs section), not a site's front page.
* **Nothing moves by itself.** After a deadline somebody has to send `resolve`, `settle` or `withdraw_credit`.
* **Injection resistance is unit-tested only.** No page written to manipulate validators was run against live
  validators.
* **It is not a truth oracle.** It bonds an answer against explicit contradiction by sources the operator accepted. An
  answer that is wrong but contradicted by none of those sources stands.

## If nobody decides in time

| If | Then | Who gets the money |
|---|---|---|
| nobody challenges | the stake returns at `settle` after the challenge deadline | the operator |
| a challenge gets no verdict by its resolution deadline (unreadable page, no round run, split rounds) | it lapses | its challenger gets the counter-bond back; the stake follows the other challenges |
| an earlier challenge is still open when a later one is decided contradicted | settle waits until the earlier one is decided or lapses | the earliest-filed contradicted challenge |

## Live

| | |
|---|---|
| Network | GenLayer Studio Dev / Studio Next — chain `61997` |
| Contract | [`0xB0870430D186e80148aA621CAf8F838269AbcBa9`](https://explorer-studio-dev.genlayer.com/address/0xB0870430D186e80148aA621CAf8F838269AbcBa9) — CI checks the deployed code equals [`contracts/AnswerBond.py`](contracts/AnswerBond.py) (sha-256 `ee9b3d555a2f909a227d413c8e9394b8af8364a5d8e7e826d869737002ed6883`) |
| Runner | `py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0` (GenVM v0.4, listed as latest on the [official runners page](https://sdk.genlayer.com/main/executor/v0.4.0/python-sdk/available-runners.html) on 2026-12-13) |
| Deploy record | [`STUDIO_DEV_DEPLOY.md`](STUDIO_DEV_DEPLOY.md) — 30 transactions after the deploy, 14 of them refusals; a real validator round contradicted the wrong answer with a quote found on the page |

## The console

`web/` is a Next.js static export (GitHub Pages) on `genlayer-js` + MetaMask:

* **Reads without a wallet.** Every answer (paged), its schedule and deadlines, every challenge (paged) with its
  state, every validator round with the page text they read, its sha-256, the quote and the reason, and what `settle`
  would book now (`preview_settlement`).
* **Writes through MetaMask** on chain 61997: post and stake an answer, challenge it, run a round, settle, withdraw.
* **Success is never read from the receipt status alone.** A refused bond or challenge is accepted by consensus
  but credited back. The console decides a post or a challenge from that transaction's own return value
  (`posted` / `challenged`, then the `answer_id` / `index` checked against the record at that id, or the `credited`
  amount) and says "NOT accepted" with that credit and a withdraw button. It never diffs your aggregate credit: a
  settlement of another bond between two reads would move it. A round that validators disagreed on records nothing,
  and the console says so. That logic is in [`web/src/lib/outcome.ts`](web/src/lib/outcome.ts) and
  [`web/src/lib/receipt.ts`](web/src/lib/receipt.ts), tested with vitest in CI.
* **The form checks what the contract checks** (domain list, https source on an allowed domain, windows that fit
  every round) so a typo costs no transaction; the trust assumptions and deadlines are shown before GEN is committed.

### Walk it yourself

1. Open the live console. Answers 0-2 from the deploy record load from chain; click **#0** to see challenge 1
   (contradicted, with the quote) and challenge 0 (not contradicted: the page does not mention the release).
2. **Connect MetaMask** (adds chain 61997) → **Get test GEN**.
3. **Bond an answer**: a question, the agent's answer, `python.org`, stake 1 GEN, 10 minutes, interval 2, resolution 10.
4. From a second account, **Challenge** it with a python.org page; then **Run round 1**. The card shows the
   validators' verdict, the quote and the page text.
5. After the outcome is fixed, **Settle**, then **Withdraw credit** from the winning account.

```bash
cd web && npm ci && npm run dev    # http://localhost:3032
```

`NEXT_PUBLIC_ANSWERBOND_ADDRESS` overrides the contract (defaults to the live deploy).

## Lint

`sh scripts/lint_current_sdk.sh` runs the official GenVM linter (`lint`, `check`, `typecheck`); CI runs it on every
push. Every refusal raises `gl.vm.UserError` (or, in a payable call with value attached, is returned and credited);
every method takes `self`; helpers live at module level.

## Tests

```bash
pip install -r requirements-dev.txt
python3 -m pytest -q      # 119 tests (73 test functions, some parametrized)
cd web && npm ci && npx tsc --noEmit && npm run lint && npm test && npm run build   # 45 console tests
```

[`tests/test_answerbond.py`](tests/test_answerbond.py) is grouped like the risk table above; every test it names exists
there.

## License

[MIT](LICENSE) © 2026 Valentyn Zubok
