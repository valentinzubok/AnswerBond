/**
 * A transaction can be accepted by consensus and still not do what the user asked: the
 * contract refuses a bond or a challenge in its return value and books the money as a credit
 * (a refused payable call must not revert, or the value would be lost), a round can produce no
 * vote, and a round on which validators disagree records nothing. The console therefore never
 * reports success from the receipt alone. It reads the chain after the call and decides with
 * these functions, which are pure so they are tested.
 */
import { LIMITS } from "./config";

export type Verdict = "done" | "refused" | "pending";

export type Outcome = {
  verdict: Verdict;
  title: string;
  detail: string;
  /** Wei the user can take back with withdraw_credit, when the call was refused. */
  credit?: string;
};

const ONE = BigInt(10) ** BigInt(18);
const ZERO = BigInt(0);
export const fmtGen = (wei: bigint) => {
  const neg = wei < ZERO;
  const v = neg ? -wei : wei;
  const whole = v / ONE;
  const frac = (v % ONE).toString().padStart(18, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${frac ? `${whole}.${frac.slice(0, 6)}` : `${whole}`}`;
};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const WAIT: Outcome = {
  verdict: "pending",
  title: "Waiting for the chain",
  detail: "The transaction is accepted but its effect is not visible yet. Refresh in a moment.",
};

function refusedWithCredit(what: string, gained: bigint): Outcome {
  return {
    verdict: "refused",
    title: `${what} was NOT accepted`,
    detail: `The contract refused it and credited your ${fmtGen(gained)} GEN back to you instead of holding it. The reason is in the transaction's return value (explorer link). Take the GEN back with "Withdraw credit".`,
    credit: gained.toString(),
  };
}

export type NewAnswer = { answer_id: number; operator: string; stake: string };

/**
 * After post_answer. `fresh` are the answers whose id is at or above the count read BEFORE the
 * call (another operator may have posted at the same moment, so the id is not assumed).
 */
export function postOutcome(fresh: NewAnswer[], me: string, creditBefore: bigint, creditAfter: bigint, sent: bigint): Outcome {
  const gained = creditAfter - creditBefore;
  if (sent > ZERO && gained >= sent) return refusedWithCredit("The bond", gained);
  const mine = fresh.filter((a) => same(a.operator, me) && BigInt(a.stake) === sent);
  if (mine.length) {
    const a = mine[mine.length - 1];
    return {
      verdict: "done",
      title: `Answer #${a.answer_id} is bonded`,
      detail: `${fmtGen(sent)} GEN is staked behind it. It can only go to a challenger whose source validators find contradicts the answer, or back to you after the challenge window.`,
    };
  }
  return WAIT;
}

export type NewChallenge = { index: number; challenger: string; bond: string };

/** After challenge. `fresh` are the challenges at or above the count read before the call. */
export function challengeOutcome(fresh: NewChallenge[], me: string, creditBefore: bigint, creditAfter: bigint, sent: bigint): Outcome {
  const gained = creditAfter - creditBefore;
  if (sent > ZERO && gained >= sent) return refusedWithCredit("The challenge", gained);
  const mine = fresh.filter((c) => same(c.challenger, me));
  if (mine.length) {
    return {
      verdict: "done",
      title: `Challenge ${mine[0].index} filed`,
      detail: "Your counter-bond is held. Anyone can now run a round: validators read your source and must agree whether it clearly contradicts the answer.",
    };
  }
  return WAIT;
}

export type RoundSeen = { round: number; finding: string; outcome: string; reason: string; fetch_status: string } | null;

/** After resolve: did a round land, and what did it do? */
export function roundOutcome(roundsBefore: number, round: RoundSeen): Outcome {
  if (!round || round.round <= roundsBefore) {
    return {
      verdict: "pending",
      title: "No round recorded",
      detail: "The chain shows no new round. Validators that disagree on `contradicted` record nothing; run the round again.",
    };
  }
  if (round.outcome === "final_contradicted") {
    return { verdict: "done", title: "CONTRADICTED", detail: "Validators agreed the source clearly contradicts the answer, and the quote they cite is on the page." };
  }
  if (round.outcome === "final_not_contradicted") {
    return { verdict: "done", title: "NOT contradicted", detail: "Validators agreed the source does not clearly contradict the answer (silence or a page about something else is not a contradiction)." };
  }
  if (round.outcome === "vote_contradicted" || round.outcome === "vote_not_contradicted") {
    return { verdict: "done", title: "Round counted", detail: `This round voted ${round.outcome === "vote_contradicted" ? "contradicted" : "not contradicted"}; more rounds are needed for a majority.` };
  }
  if (round.finding === "unreadable") {
    return {
      verdict: "refused",
      title: "The page could not be read",
      detail: `Fetch status: ${round.fetch_status}. Nothing was decided; the round is kept as evidence and counts for neither side. Without a verdict by its deadline the challenge lapses and both bonds go back.`,
    };
  }
  return {
    verdict: "refused",
    title: "The round produced no vote",
    detail: `Validators could not give a valid answer${round.reason ? ` (${round.reason})` : ""}. The round is kept as evidence and counts for nothing.`,
  };
}

/** After settle: is the answer settled, and what does it owe me? */
export function settleOutcome(settled: boolean, paid: Record<string, string> | undefined, me: string | null): Outcome {
  if (!settled) return { verdict: "pending", title: "NOT settled", detail: "The answer is not marked settled. The explorer link shows why (a challenge still open, or the window still running)." };
  const mine = me ? BigInt((paid || {})[me.toLowerCase()] || "0") : ZERO;
  return {
    verdict: "done",
    title: "Settled",
    detail: mine > ZERO ? `${fmtGen(mine)} GEN is booked for you. Take it with "Withdraw credit".` : "Every party's share is booked as a credit they can withdraw.",
  };
}

/** After withdraw_credit: did the credit go to zero? */
export function creditOutcome(creditBefore: bigint, creditAfter: bigint): Outcome {
  if (creditBefore > ZERO && creditAfter === ZERO) {
    return { verdict: "done", title: "Credit withdrawn", detail: `${fmtGen(creditBefore)} GEN is on its way to your wallet; it lands when the transaction is finalized.` };
  }
  return { verdict: "pending", title: "Waiting for the chain", detail: "The credit is still shown. Refresh after finalization." };
}

/** Words for the state the contract computes per challenge. */
export const STATE_WORDS: Record<string, string> = {
  pending: "open · waiting for a round",
  contradicted: "CONTRADICTED by validators",
  not_contradicted: "not contradicted",
  lapsed: "lapsed · no verdict in time, bond goes back",
};

const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/** The same domain list rules the contract applies; "" when the list is acceptable. */
export function domainsProblem(raw: string): { domains: string[]; problem: string } {
  const domains = raw
    .split(/[\s,]+/)
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  if (domains.length < 1 || domains.length > LIMITS.domains) return { domains, problem: `List 1 to ${LIMITS.domains} source domains.` };
  for (const d of domains) if (!HOST_RE.test(d) || d.length > 100) return { domains, problem: `"${d}" is not a bare host name such as example.org.` };
  if (new Set(domains).size !== domains.length) return { domains, problem: "Domains must be distinct." };
  return { domains, problem: "" };
}

/** The same source URL rules the contract applies, so a typo costs no counter-bond credit round trip. */
export function sourceProblem(url: string, domains: string[]): string {
  const u = url.trim();
  if (!/^https:\/\/[^\s<>"']+$/i.test(u)) return "The source must be an https:// URL with no spaces.";
  if (u.length > 2048) return "The source URL is longer than 2048 characters.";
  const rest = u.slice("https://".length);
  if (rest.split(/[?#]/)[0].split("/").includes("..")) return "The source URL must not contain .. path segments.";
  const authority = rest.split(/[/?#]/)[0];
  if (authority.includes("@")) return "The source URL must not contain user@host.";
  const host = authority.split(":")[0].toLowerCase().replace(/\.$/, "");
  if (!domains.some((d) => host === d || host.endsWith(`.${d}`))) return `The source must be on ${domains.join(", ")} (or a subdomain).`;
  return "";
}

/** Which buttons may show for an answer right now, derived from the contract's own schedule. */
export function actionsFor(
  s: { can_challenge: boolean; can_resolve: number[]; can_settle: boolean; settled: boolean },
  a: { operator: string },
  me: string | null,
  myChallenge: boolean,
) {
  const isOperator = !!me && same(me, a.operator);
  return {
    challenge: s.can_challenge && !isOperator && !myChallenge,
    whyNoChallenge: !s.can_challenge ? "The challenge window is closed or the answer is already contradicted." : isOperator ? "The operator cannot challenge their own answer." : myChallenge ? "You already filed a challenge on this answer." : "",
    resolve: s.settled ? [] : s.can_resolve,
    settle: s.can_settle && !s.settled,
  };
}

/** Seconds left until `t`, as text; "now" at or after it. */
export function untilText(t: number, now: number): string {
  const left = t - now;
  if (left <= 0) return "passed";
  const d = Math.floor(left / 86400);
  const h = Math.floor((left % 86400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  if (d) return `${d}d ${h}h left`;
  if (h) return `${h}h ${m}m left`;
  if (m) return `${m}m ${s}s left`;
  return `${s}s left`;
}
