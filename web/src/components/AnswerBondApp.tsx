"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useWallet } from "@/components/WalletProvider";
import { CONTRACT_ADDRESS, EXPLORER, GITHUB, LIMITS, txUrl } from "@/lib/config";
import { fundWithTestGen, type TxStage } from "@/lib/genlayer";
import { toWei } from "@/lib/amount";
import { isTransportError } from "@/lib/readError";
import { clampOffset, pageLabel, pageOffsets, PER_PAGE } from "@/lib/paging";
import {
  type Answer,
  type AnswerRow,
  type Challenge,
  type Preview,
  type RoundRecord,
  type Schedule,
  fileChallenge,
  getAnswer,
  getCredit,
  getRound,
  getSchedule,
  listAnswers,
  listChallenges,
  postAnswer,
  previewSettlement,
  resolveRound,
  settleAnswer,
  withdrawCredit,
} from "@/lib/contracts";
import {
  type Outcome,
  actionsFor,
  challengeOutcome,
  creditOutcome,
  domainsProblem,
  fmtGen,
  postOutcome,
  roundOutcome,
  settleOutcome,
  sourceProblem,
  STATE_WORDS,
  untilText,
} from "@/lib/outcome";

type Busy = { label: string; stage: "sending" | TxStage; hash?: string } | null;

const short = (a: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
const utc = (t: number) => (t ? new Date(t * 1000).toISOString().replace("T", " ").replace(".000Z", " UTC") : "");
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function OutcomeBox({ o, hash }: { o: Outcome; hash?: string }) {
  return (
    <div className={`outcome ${o.verdict}`} role="status">
      <strong>{o.title}</strong>
      <p>{o.detail}</p>
      {hash ? (
        <a href={txUrl(hash)} target="_blank" rel="noreferrer">
          transaction {short(hash)}
        </a>
      ) : null}
    </div>
  );
}

function RoundView({ r }: { r: RoundRecord }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="round">
      <div className="row">
        <span className="tag">round {r.round}</span>
        <span className={`tag ${r.finding}`}>{r.finding}</span>
        {r.finding === "judged" ? <span className={`tag ${r.contradicted ? "bad" : "good"}`}>{r.contradicted ? "contradicted" : "not contradicted"}</span> : null}
        <span className="muted">
          {r.at_text} · fetch {r.fetch_status} · {r.total_chars} chars
        </span>
      </div>
      {r.quote ? <blockquote>“{r.quote}”</blockquote> : null}
      {r.reason ? <p className="muted">Reason: {r.reason}</p> : null}
      {r.injection_flags?.length ? <p className="warn">Injection phrasing flagged: {r.injection_flags.join(", ")}</p> : null}
      {r.content_hash ? <p className="mono small">sha256 {r.content_hash}</p> : null}
      {r.page_text ? (
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "hide" : "show"} the page text validators read
        </button>
      ) : null}
      {open ? <pre className="page">{r.page_text}</pre> : null}
    </div>
  );
}

export function AnswerBondApp() {
  const { address: me, provider, ready, error: walletError, connect } = useWallet();
  const [answers, setAnswers] = useState<AnswerRow[]>([]);
  const [answerTotal, setAnswerTotal] = useState(0);
  const [answersLoaded, setAnswersLoaded] = useState(false);
  const [answerOffset, setAnswerOffset] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [chOffset, setChOffset] = useState(0);
  const [rounds, setRounds] = useState<Record<string, RoundRecord[]>>({});
  const [credit, setCredit] = useState<bigint>(BigInt(0));
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [result, setResult] = useState<{ o: Outcome; hash?: string } | null>(null);

  // post form
  const [q, setQ] = useState("");
  const [ans, setAns] = useState("");
  const [domains, setDomains] = useState("");
  const [stake, setStake] = useState("1");
  const [windowMin, setWindowMin] = useState("60");
  const [rounds3, setRounds3] = useState(false);
  const [intervalMin, setIntervalMin] = useState("2");
  const [resolveMin, setResolveMin] = useState("30");
  // challenge form
  const [source, setSource] = useState("");

  const loadAnswers = useCallback(async (offset: number) => {
    const page = await listAnswers(offset, PER_PAGE);
    setAnswers(page.items);
    setAnswerTotal(page.total);
    setAnswersLoaded(true);
    return page;
  }, []);

  const loadAnswer = useCallback(async (id: number, offset: number) => {
    const [a, s, p, page] = [await getAnswer(id), await getSchedule(id), await previewSettlement(id), await listChallenges(id, offset, PER_PAGE)];
    setAnswer(a);
    setSchedule(s);
    setPreview(p);
    setChallenges(page.items);
    const next: Record<string, RoundRecord[]> = {};
    for (const c of page.items) {
      const list: RoundRecord[] = [];
      for (let r = 1; r <= c.rounds; r += 1) {
        const rec = await getRound(id, c.index, r);
        if (rec) list.push(rec);
      }
      next[`${id}:${c.index}`] = list;
    }
    setRounds(next);
    return { a, page };
  }, []);

  const refresh = useCallback(async () => {
    try {
      setLoadError("");
      await loadAnswers(answerOffset);
      if (selected !== null) await loadAnswer(selected, chOffset);
      if (me) setCredit(await getCredit(me));
    } catch (e) {
      setLoadError(isTransportError(e) ? "Studio Dev did not answer (rate limit or network). The data below may be stale; refresh in a minute." : errText(e));
    }
  }, [answerOffset, chOffset, loadAnswer, loadAnswers, me, selected]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the chain on load and when the view changes
    void refresh();
  }, [refresh]);

  const run = useCallback(
    async (label: string, send: (onStage: (s: TxStage, h: string) => void) => Promise<string>, decide: (hash: string) => Promise<Outcome>) => {
      setBusy({ label, stage: "sending" });
      setResult(null);
      let hash = "";
      try {
        hash = await send((stage, h) => setBusy((b) => (b ? { ...b, stage, hash: h } : b)));
        setResult({ o: await decide(hash), hash });
      } catch (e) {
        setResult({ o: { verdict: "refused", title: `${label}: not done`, detail: errText(e) }, hash: hash || undefined });
      } finally {
        setBusy(null);
        void refresh();
      }
    },
    [refresh],
  );

  const doms = useMemo(() => domainsProblem(domains), [domains]);
  const stakeWei = toWei(stake);
  const postProblem = useMemo(() => {
    const qq = q.trim();
    const aa = ans.trim();
    if (!qq || qq.length > LIMITS.question) return `Question: 1 to ${LIMITS.question} characters.`;
    if (!aa || aa.length > LIMITS.answer) return `Answer: 1 to ${LIMITS.answer} characters.`;
    if (doms.problem) return doms.problem;
    if (!stakeWei || BigInt(stakeWei) < LIMITS.minStakeWei) return "Stake: at least 1 GEN.";
    const w = Number(windowMin) * 60;
    const i = Number(intervalMin) * 60;
    const r = Number(resolveMin) * 60;
    for (const [name, v] of [["Challenge window", w], ["Round interval", i], ["Resolution window", r]] as const) {
      if (!Number.isInteger(v) || v < LIMITS.minSeconds || v > LIMITS.maxSeconds) return `${name}: 1 minute to 30 days, whole minutes.`;
    }
    if (r < (rounds3 ? 3 : 1) * i + 60) return "Resolution window must fit every round plus a minute.";
    return "";
  }, [q, ans, doms.problem, stakeWei, windowMin, intervalMin, resolveMin, rounds3]);

  const submitPost = () => {
    if (!me || !provider || postProblem) return;
    const sent = BigInt(stakeWei);
    void run(
      "Post answer",
      async (onStage) => {
        const countBefore = answerTotal;
        const creditBefore = await getCredit(me);
        const hash = await postAnswer(
          me,
          provider,
          { question: q.trim(), answer: ans.trim(), domains: doms.domains, challengeWindow: Number(windowMin) * 60, rounds: rounds3 ? 3 : 1, interval: Number(intervalMin) * 60, resolveWindow: Number(resolveMin) * 60 },
          sent,
          onStage,
        );
        sessionStorage.setItem(`ab:post:${hash}`, JSON.stringify({ countBefore: countBefore.toString(), creditBefore: creditBefore.toString() }));
        return hash;
      },
      async (hash) => {
        const saved = JSON.parse(sessionStorage.getItem(`ab:post:${hash}`) || "{}");
        const page = await listAnswers(Number(saved.countBefore || 0), PER_PAGE);
        const o = postOutcome(page.items, me, BigInt(saved.creditBefore || "0"), await getCredit(me), sent);
        const mine = page.items.filter((x) => x.operator.toLowerCase() === me.toLowerCase());
        if (o.verdict === "done" && mine.length) setSelected(mine[mine.length - 1].answer_id);
        return o;
      },
    );
  };

  const myChallenge = !!me && challenges.some((c) => c.challenger.toLowerCase() === me.toLowerCase());
  const acts = schedule && answer ? actionsFor(schedule, answer, me, myChallenge) : null;
  const srcProblem = answer ? sourceProblem(source, answer.domains) : "";

  const submitChallenge = () => {
    if (!me || !provider || !answer || srcProblem) return;
    const id = answer.answer_id;
    const sent = BigInt(answer.stake);
    void run(
      "Challenge",
      async (onStage) => {
        const before = { count: answer.challenge_count, credit: await getCredit(me) };
        sessionStorage.setItem("ab:ch", JSON.stringify({ count: before.count, credit: before.credit.toString() }));
        return fileChallenge(me, provider, id, source.trim(), sent, onStage);
      },
      async () => {
        const saved = JSON.parse(sessionStorage.getItem("ab:ch") || "{}");
        const page = await listChallenges(id, Number(saved.count || 0), PER_PAGE);
        return challengeOutcome(page.items, me, BigInt(saved.credit || "0"), await getCredit(me), sent);
      },
    );
  };

  const doResolve = (c: Challenge) => {
    if (!me || !provider || !answer) return;
    const id = answer.answer_id;
    void run(
      `Round for challenge ${c.index}`,
      (onStage) => resolveRound(me, provider, id, c.index, onStage),
      async () => {
        const after = (await listChallenges(id, c.index, 1)).items[0];
        const rec = after && after.rounds > c.rounds ? await getRound(id, c.index, after.rounds) : null;
        return roundOutcome(c.rounds, rec);
      },
    );
  };

  const doSettle = () => {
    if (!me || !provider || !answer) return;
    const id = answer.answer_id;
    void run(
      "Settle",
      (onStage) => settleAnswer(me, provider, id, onStage),
      async () => {
        const a = await getAnswer(id);
        return settleOutcome(!!a?.settled, a?.paid, me);
      },
    );
  };

  const doWithdraw = () => {
    if (!me || !provider) return;
    const before = credit;
    void run(
      "Withdraw credit",
      (onStage) => withdrawCredit(me, provider, onStage),
      async () => creditOutcome(before, await getCredit(me)),
    );
  };

  const canWrite = !!me && ready && !busy;
  const now = schedule?.now ?? 0;

  return (
    <main className="wrap">
      <header className="hero">
        <div>
          <h1>AnswerBond</h1>
          <p className="lede">
            A bond on an AI agent&apos;s factual answer. The operator stakes GEN behind an answer and names the sources that may
            be cited against it. Anyone can put up an equal counter-bond with one page from those sources. GenLayer validators
            read the page and must agree on one thing: <strong>does it clearly contradict the answer?</strong> A page that does not
            mention the claim is not a contradiction.
          </p>
          <p className="muted small">
            Contract <a href={EXPLORER} target="_blank" rel="noreferrer" className="mono">{CONTRACT_ADDRESS}</a> on GenLayer Studio Dev (chain 61997) ·{" "}
            <a href={GITHUB} target="_blank" rel="noreferrer">source and deploy record</a> · no owner, no setters
          </p>
        </div>
        <div className="wallet">
          {me ? (
            <>
              <span className="mono">{short(me)}</span>
              <span className="muted small">credit {fmtGen(credit)} GEN</span>
              <button type="button" disabled={!canWrite || credit === BigInt(0)} onClick={doWithdraw}>
                Withdraw credit
              </button>
              <button type="button" className="ghost" disabled={!canWrite} onClick={() => void fundWithTestGen(me).then(refresh)}>
                Get test GEN
              </button>
            </>
          ) : (
            <button type="button" onClick={() => void connect()}>
              Connect MetaMask
            </button>
          )}
          {walletError ? <p className="warn small">{walletError}</p> : null}
        </div>
      </header>

      <section className="card trust">
        <h2>What you trust, before money moves</h2>
        <ul>
          <li>Question, answer, allowed source domains, stake, windows and rounds are fixed when the answer is posted. Nobody can change them.</li>
          <li>The counter-bond equals the stake. A challenge decided <em>contradicted</em> takes both; <em>not contradicted</em> gives the counter-bond to the operator.</li>
          <li>The page is read whole (up to 20,000 characters) or not at all. An unreadable page decides nothing; a challenge with no verdict by its deadline lapses and both bonds go back.</li>
          <li>The earliest-filed contradicted challenge wins the stake; a failed challenge never blocks a later one.</li>
          <li>The allowed domains are trusted, subdomains included: an operator who allows an open wiki or a domain where anyone can claim a subdomain lets challengers write their own evidence.</li>
        </ul>
      </section>

      {loadError ? <p className="warn">{loadError}</p> : null}
      {busy ? (
        <div className="outcome pending" role="status">
          <strong>{busy.label}</strong>
          <p>{busy.stage === "sending" ? "Waiting for the wallet and for consensus…" : busy.stage === "accepted" ? "Accepted; reading the result from chain…" : "Finalized."}</p>
          {busy.hash ? <a href={txUrl(busy.hash)} target="_blank" rel="noreferrer">transaction {short(busy.hash)}</a> : null}
        </div>
      ) : null}
      {result ? <OutcomeBox o={result.o} hash={result.hash} /> : null}

      <div className="grid2">
        <section className="card">
          <h2>Answers</h2>
          <p className="muted small">{answersLoaded ? pageLabel(answerOffset, answerTotal, "answers") : loadError ? "could not read the answers" : "reading the chain…"}</p>
          <ul className="list">
            {answers.map((a) => (
              <li key={a.answer_id}>
                <button type="button" className={`item ${selected === a.answer_id ? "on" : ""}`} onClick={() => { setSelected(a.answer_id); setChOffset(0); }}>
                  <span className="tag">#{a.answer_id}</span> {a.answer}
                  <span className="muted small">
                    {" "}
                    · {fmtGen(BigInt(a.stake))} GEN · {a.challenge_count} challenge{a.challenge_count === 1 ? "" : "s"} ·{" "}
                    {a.settled ? (a.outcome === "contradicted" ? "settled: contradicted" : "settled: stood") : "open"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {answerTotal > PER_PAGE ? (
            <div className="row">
              {pageOffsets(answerTotal).map((o) => (
                <button key={o} type="button" className={`ghost ${o === answerOffset ? "on" : ""}`} onClick={() => setAnswerOffset(clampOffset(o, answerTotal))}>
                  {o}–{Math.min(answerTotal, o + PER_PAGE) - 1}
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <section className="card">
          <h2>Bond an answer</h2>
          <label>Question<textarea value={q} maxLength={LIMITS.question} onChange={(e) => setQ(e.target.value)} rows={2} /></label>
          <label>The agent&apos;s answer<textarea value={ans} maxLength={LIMITS.answer} onChange={(e) => setAns(e.target.value)} rows={2} /></label>
          <label>Sources a challenge may cite (1–5 domains, subdomains included)<input value={domains} placeholder="python.org docs.python.org" onChange={(e) => setDomains(e.target.value)} /></label>
          <div className="row">
            <label>Stake, GEN<input value={stake} inputMode="decimal" onChange={(e) => setStake(e.target.value)} /></label>
            <label>Challenge window, min<input value={windowMin} inputMode="numeric" onChange={(e) => setWindowMin(e.target.value)} /></label>
          </div>
          <div className="row">
            <label>Round interval, min<input value={intervalMin} inputMode="numeric" onChange={(e) => setIntervalMin(e.target.value)} /></label>
            <label>Resolution window per challenge, min<input value={resolveMin} inputMode="numeric" onChange={(e) => setResolveMin(e.target.value)} /></label>
          </div>
          <label className="check"><input type="checkbox" checked={rounds3} onChange={(e) => setRounds3(e.target.checked)} /> 3 rounds per challenge (majority) instead of 1</label>
          {postProblem ? <p className="muted small">{postProblem}</p> : <p className="muted small">Everything above is fixed for good once posted.</p>}
          <button type="button" disabled={!canWrite || !!postProblem} onClick={submitPost}>
            Post and stake {stakeWei ? fmtGen(BigInt(stakeWei)) : "?"} GEN
          </button>
        </section>
      </div>

      {answer ? (
        <section className="card">
          <h2>
            Answer #{answer.answer_id} <span className="muted small">by {short(answer.operator)}</span>
          </h2>
          <p className="muted">Q: {answer.question}</p>
          <p className="answer">{answer.answer}</p>
          <div className="chips">
            <span className="chip">stake {fmtGen(BigInt(answer.stake))} GEN</span>
            <span className="chip">sources: {answer.domains.join(", ")}</span>
            <span className="chip">{answer.rounds_required} round{answer.rounds_required === 1 ? "" : "s"} · {answer.round_interval}s apart</span>
            <span className="chip">challenges close {utc(answer.challenge_deadline)} {answer.settled ? "" : ` (${untilText(answer.challenge_deadline, now)})`}</span>
            {answer.injection_flags.length ? <span className="chip warn">flagged: {answer.injection_flags.join(", ")}</span> : null}
          </div>

          {answer.settled ? (
            <div className={`outcome ${answer.outcome === "contradicted" ? "refused" : "done"}`}>
              <strong>{answer.outcome === "contradicted" ? `Contradicted by challenge ${answer.winner}` : "The answer stood"}</strong>
              <p>
                Booked:{" "}
                {Object.entries(answer.paid).map(([who, amt]) => `${short(who)} ${fmtGen(BigInt(amt))} GEN`).join(" · ")}
              </p>
            </div>
          ) : preview ? (
            <p className="muted small">
              {preview.final
                ? `Ready to settle: ${preview.outcome === "contradicted" ? `challenge ${preview.winner} takes the stake` : "the operator keeps the stake"}.`
                : preview.reason === "challenge_window_open"
                  ? "Not final: the challenge window is open."
                  : `Not final: waiting for challenge ${preview.waiting_for} (filed earlier) to be decided or to lapse.`}
            </p>
          ) : null}
          {acts?.settle ? (
            <button type="button" disabled={!canWrite} onClick={doSettle}>
              Settle (anyone may; money goes only to the parties)
            </button>
          ) : null}

          <h3>Challenges <span className="muted small">{pageLabel(chOffset, answer.challenge_count)}</span></h3>
          {challenges.map((c) => (
            <div key={c.index} className={`challenge ${c.state}`}>
              <div className="row">
                <span className="tag">#{c.index}</span>
                <span>{STATE_WORDS[c.state] || c.state}</span>
                <span className="muted small">
                  by {short(c.challenger)} · bond {fmtGen(BigInt(c.bond))} GEN · filed {utc(c.filed_at)}
                  {c.state === "pending" ? ` · resolve by ${utc(c.resolve_deadline)} (${untilText(c.resolve_deadline, now)})` : ""}
                </span>
              </div>
              <a href={c.url} target="_blank" rel="noreferrer noopener" className="mono small">{c.url}</a>
              {(rounds[`${answer.answer_id}:${c.index}`] || []).map((r) => <RoundView key={r.round} r={r} />)}
              {acts?.resolve.includes(c.index) ? (
                <button type="button" disabled={!canWrite} onClick={() => doResolve(c)}>
                  Run round {c.rounds + 1} (validators read the page)
                </button>
              ) : null}
            </div>
          ))}
          {answer.challenge_count > PER_PAGE ? (
            <div className="row">
              {pageOffsets(answer.challenge_count).map((o) => (
                <button key={o} type="button" className={`ghost ${o === chOffset ? "on" : ""}`} onClick={() => setChOffset(o)}>
                  {o}–{Math.min(answer.challenge_count, o + PER_PAGE) - 1}
                </button>
              ))}
            </div>
          ) : null}

          <h3>Challenge this answer</h3>
          {acts?.challenge ? (
            <>
              <label>
                One source URL on {answer.domains.join(", ")}
                <input value={source} placeholder={`https://${answer.domains[0]}/…`} onChange={(e) => setSource(e.target.value)} />
              </label>
              {source && srcProblem ? <p className="warn small">{srcProblem}</p> : null}
              <p className="muted small">
                Your counter-bond is exactly the stake: {fmtGen(BigInt(answer.stake))} GEN. If validators agree the page clearly
                contradicts the answer you take both bonds; if they agree it does not, the operator takes yours. Pick a page
                under 20,000 characters that states the opposite in plain words.
              </p>
              <button type="button" disabled={!canWrite || !source || !!srcProblem} onClick={submitChallenge}>
                Challenge with {fmtGen(BigInt(answer.stake))} GEN
              </button>
            </>
          ) : (
            <p className="muted small">{acts?.whyNoChallenge || "Connect a wallet to challenge."}</p>
          )}
        </section>
      ) : (
        <p className="muted">Pick an answer to see its challenges, every validator round and the page text they read.</p>
      )}
    </main>
  );
}
