import { describe, expect, it } from "vitest";
import {
  actionsFor,
  challengeOutcome,
  creditOutcome,
  domainsProblem,
  fmtGen,
  postOutcome,
  roundOutcome,
  settleOutcome,
  sourceProblem,
  untilText,
} from "./outcome";

const ME = "0xAbC0000000000000000000000000000000000001";
const OTHER = "0x0000000000000000000000000000000000000002";
const GEN = BigInt(10) ** BigInt(18);
const Z = BigInt(0);

describe("a refused payable call is never shown as success", () => {
  it("post_answer: credit grew by what was sent -> NOT bonded, credit shown", () => {
    const o = postOutcome([], ME, Z, GEN / BigInt(2), GEN / BigInt(2));
    expect(o.verdict).toBe("refused");
    expect(o.title).toMatch(/NOT/);
    expect(o.credit).toBe((GEN / BigInt(2)).toString());
  });

  it("post_answer: a new answer by me with my stake -> bonded, id taken from chain", () => {
    const fresh = [
      { answer_id: 4, operator: OTHER, stake: (BigInt(2) * GEN).toString() },
      { answer_id: 5, operator: ME.toLowerCase(), stake: (BigInt(2) * GEN).toString() },
    ];
    const o = postOutcome(fresh, ME, Z, Z, BigInt(2) * GEN);
    expect(o.verdict).toBe("done");
    expect(o.title).toContain("#5");
  });

  it("post_answer: someone else's new answer is not mine -> waiting", () => {
    expect(postOutcome([{ answer_id: 4, operator: OTHER, stake: GEN.toString() }], ME, Z, Z, GEN).verdict).toBe("pending");
  });

  it("challenge: refused with credit (self-challenge, wrong bond, disallowed domain) -> NOT accepted", () => {
    const o = challengeOutcome([], ME, GEN, BigInt(3) * GEN, BigInt(2) * GEN);
    expect(o.verdict).toBe("refused");
    expect(o.credit).toBe((BigInt(2) * GEN).toString());
  });

  it("challenge: my new challenge on chain -> filed", () => {
    const o = challengeOutcome([{ index: 1, challenger: ME, bond: GEN.toString() }], ME, Z, Z, GEN);
    expect(o.verdict).toBe("done");
    expect(o.title).toBe("Challenge 1 filed");
  });

  it("challenge: nothing visible yet -> waiting, never success", () => {
    expect(challengeOutcome([], ME, Z, Z, GEN).verdict).toBe("pending");
  });
});

describe("rounds are read from chain, not from the receipt", () => {
  const r = (over: Partial<NonNullable<Parameters<typeof roundOutcome>[1]>>) => ({ round: 1, finding: "judged", outcome: "final_contradicted", reason: "", fetch_status: "ok", ...over });

  it("no new round -> not recorded (validators disagreed)", () => {
    expect(roundOutcome(1, r({ round: 1 })).title).toBe("No round recorded");
    expect(roundOutcome(0, null).verdict).toBe("pending");
  });

  it("final verdicts", () => {
    expect(roundOutcome(0, r({})).title).toBe("CONTRADICTED");
    expect(roundOutcome(0, r({ outcome: "final_not_contradicted" })).title).toBe("NOT contradicted");
    expect(roundOutcome(0, r({ outcome: "vote_contradicted" })).title).toBe("Round counted");
  });

  it("an unreadable page decides nothing", () => {
    const o = roundOutcome(0, r({ finding: "unreadable", outcome: "no_vote", fetch_status: "error" }));
    expect(o.verdict).toBe("refused");
    expect(o.detail).toMatch(/counts for neither side/);
  });

  it("a malformed answer is a round without a vote", () => {
    const o = roundOutcome(0, r({ finding: "unclear", outcome: "no_vote", reason: "quote_not_on_page" }));
    expect(o.title).toBe("The round produced no vote");
    expect(o.detail).toContain("quote_not_on_page");
  });
});

describe("settle and withdraw", () => {
  it("settled shows my booked share", () => {
    const o = settleOutcome(true, { [ME.toLowerCase()]: (BigInt(4) * GEN).toString() }, ME);
    expect(o.verdict).toBe("done");
    expect(o.detail).toContain("4 GEN");
  });
  it("not settled is not success", () => {
    expect(settleOutcome(false, {}, ME).verdict).toBe("pending");
  });
  it("withdraw done only when the credit is gone", () => {
    expect(creditOutcome(GEN, Z).verdict).toBe("done");
    expect(creditOutcome(GEN, GEN).verdict).toBe("pending");
    expect(creditOutcome(Z, Z).verdict).toBe("pending");
  });
});

describe("the form checks what the contract checks", () => {
  it("domains", () => {
    expect(domainsProblem("python.org, docs.python.org").problem).toBe("");
    expect(domainsProblem("python.org").domains).toEqual(["python.org"]);
    expect(domainsProblem("").problem).toMatch(/1 to 5/);
    expect(domainsProblem("a.org b.org c.org d.org e.org f.org").problem).toMatch(/1 to 5/);
    expect(domainsProblem("https://python.org").problem).toMatch(/bare host/);
    expect(domainsProblem("python.org PYTHON.org").problem).toMatch(/distinct/);
  });

  it("source URLs", () => {
    const d = ["python.org"];
    expect(sourceProblem("https://www.python.org/download/releases/3.0/", d)).toBe("");
    expect(sourceProblem("https://python.org/x", d)).toBe("");
    expect(sourceProblem("http://python.org/x", d)).toMatch(/https/);
    expect(sourceProblem("https://evilpython.org/x", d)).toMatch(/must be on/);
    expect(sourceProblem("https://python.org.evil.example/x", d)).toMatch(/must be on/);
    expect(sourceProblem("https://python.org@evil.example/x", d)).toMatch(/user@host/);
    expect(sourceProblem("https://python.org/a/../b", d)).toMatch(/\.\./);
    expect(sourceProblem("https://python.org/a b", d)).toMatch(/spaces/);
  });
});

describe("buttons follow the contract's schedule", () => {
  const s = { can_challenge: true, can_resolve: [0], can_settle: false, settled: false };
  it("the operator gets no challenge button", () => {
    const a = actionsFor(s, { operator: ME }, ME, false);
    expect(a.challenge).toBe(false);
    expect(a.whyNoChallenge).toMatch(/operator/);
  });
  it("one challenge per address", () => {
    expect(actionsFor(s, { operator: OTHER }, ME, true).challenge).toBe(false);
    expect(actionsFor(s, { operator: OTHER }, ME, false).challenge).toBe(true);
  });
  it("nothing to resolve or settle after settlement", () => {
    const a = actionsFor({ ...s, can_settle: true, settled: true }, { operator: OTHER }, ME, false);
    expect(a.resolve).toEqual([]);
    expect(a.settle).toBe(false);
  });
});

describe("formatting", () => {
  it("GEN amounts", () => {
    expect(fmtGen(BigInt(2) * GEN)).toBe("2");
    expect(fmtGen(GEN / BigInt(2))).toBe("0.5");
    expect(fmtGen(-GEN)).toBe("-1");
  });
  it("time left", () => {
    expect(untilText(100, 100)).toBe("passed");
    expect(untilText(190, 100)).toBe("1m 30s left");
    expect(untilText(100 + 2 * 86400 + 3600, 100)).toBe("2d 1h left");
  });
});
