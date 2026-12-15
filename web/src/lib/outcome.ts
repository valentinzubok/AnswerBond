/**
 * A transaction can be accepted by consensus and still not do what the user asked: the
 * contract refuses a bond or a challenge in its return value and books the money as a credit
 * (a refused payable call must not revert, or the value would be lost), a round can produce no
 * vote, and a round on which validators disagree records nothing. The console therefore never
 * reports success from the receipt status alone. A payable call is decided from that
 * transaction's own return value (posted/challenged, the id or the credited amount), checked
 * against the record at that id; never from a difference of two aggregate credit reads, which
 * other transactions move. Other calls are decided from a chain read after the call. The
 * functions are pure so they are tested.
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

const DIGITS = /^\d+$/;
const asObj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const asId = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);

function unreadable(what: string): Outcome {
  return {
    verdict: "pending",
    title: "Result not readable",
    detail: `The transaction is decided but its return value could not be read here, so the console does not guess whether the ${what} was accepted. Open the explorer link: the return value says posted/challenged true or false. Your credit balance alone does not tell, because other transactions (a settlement of another bond) also credit you.`,
  };
}

function refusedFromReturn(what: string, ret: Record<string, unknown>, sent: bigint): Outcome {
  // The amount the contract says THIS call credited; never a difference of two balance reads.
  const credited = typeof ret.credited === "string" && DIGITS.test(ret.credited) ? BigInt(ret.credited) : sent;
  const why = typeof ret.reason === "string" && ret.reason ? ` Reason: ${ret.reason}.` : "";
  return {
    verdict: "refused",
    title: `${what} was NOT accepted`,
    detail: `The contract refused it and credited your ${fmtGen(credited)} GEN back to you instead of holding it.${why} Take the GEN back with "Withdraw credit".`,
    credit: credited.toString(),
  };
}

/** The answer record read from chain by the id the transaction returned. */
export type PostedRecord = { answer_id: number; operator: string; stake: string } | null;

/**
 * After post_answer. Decided from THIS transaction's return value (`posted`, then `answer_id`
 * or `credited`), read from its receipt, and checked against the answer record at that id.
 * The operator's aggregate credit is deliberately not an input: anyone can settle an older
 * bond of the same operator between two reads and credit it at least the new stake, which a
 * before/after credit diff would misread as this bond being refused.
 */
export function postOutcome(returned: unknown, me: string, sent: bigint, record: PostedRecord): Outcome {
  const ret = asObj(returned);
  if (!ret || typeof ret.posted !== "boolean") return unreadable("bond");
  if (ret.posted === false) return refusedFromReturn("The bond", ret, sent);
  const id = asId(ret.answer_id);
  if (id === null) return unreadable("bond");
  if (!record || record.answer_id !== id) {
    return { verdict: "pending", title: `Answer #${id} posted, not readable yet`, detail: `This transaction returned posted = true for answer #${id}; the record is not visible from the read node yet. Refresh in a moment.` };
  }
  if (!same(record.operator, me) || BigInt(record.stake) !== sent) {
    return { verdict: "pending", title: `Answer #${id} does not match`, detail: `The transaction returned answer #${id}, but the record on chain shows a different operator or stake. Check the explorer link before relying on it.` };
  }
  return {
    verdict: "done",
    title: `Answer #${id} is bonded`,
    detail: `${fmtGen(sent)} GEN is staked behind it. It can only go to a challenger whose source validators find contradicts the answer, or back to you after the challenge window.`,
  };
}

/** The challenge record read from chain by the index the transaction returned. */
export type FiledRecord = { index: number; challenger: string; bond: string } | null;

/** After challenge: same rule as post_answer, from `challenged`, `index` / `credited`. */
export function challengeOutcome(returned: unknown, me: string, sent: bigint, record: FiledRecord): Outcome {
  const ret = asObj(returned);
  if (!ret || typeof ret.challenged !== "boolean") return unreadable("challenge");
  if (ret.challenged === false) return refusedFromReturn("The challenge", ret, sent);
  const index = asId(ret.index);
  if (index === null) return unreadable("challenge");
  if (!record || record.index !== index) {
    return { verdict: "pending", title: `Challenge ${index} filed, not readable yet`, detail: `This transaction returned challenged = true for challenge ${index}; the record is not visible from the read node yet. Refresh in a moment.` };
  }
  if (!same(record.challenger, me) || BigInt(record.bond) !== sent) {
    return { verdict: "pending", title: `Challenge ${index} does not match`, detail: "The record on chain shows a different challenger or bond. Check the explorer link before relying on it." };
  }
  return {
    verdict: "done",
    title: `Challenge ${index} filed`,
    detail: "Your counter-bond is held. Anyone can now run a round: validators read your source and must agree whether it clearly contradicts the answer.",
  };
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
