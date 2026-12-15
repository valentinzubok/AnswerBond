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

describe("a payable call is decided from its own transaction result", () => {
  const rec = (answer_id: number, operator: string, stake: bigint) => ({ answer_id, operator, stake: stake.toString() });

  it("post_answer: posted=false -> NOT bonded, credit is the amount this tx returned", () => {
    const o = postOutcome({ posted: false, credited: (GEN / BigInt(2)).toString(), reason: "the stake is below the minimum" }, ME, GEN / BigInt(2), null);
    expect(o.verdict).toBe("refused");
    expect(o.title).toMatch(/NOT/);
    expect(o.credit).toBe((GEN / BigInt(2)).toString());
    expect(o.detail).toContain("the stake is below the minimum");
  });

  it("post_answer: posted=true + answer_id, record matches -> bonded with that id", () => {
    const o = postOutcome({ posted: true, answer_id: 5, challenge_deadline: 1 }, ME, BigInt(2) * GEN, rec(5, ME.toLowerCase(), BigInt(2) * GEN));
    expect(o.verdict).toBe("done");
    expect(o.title).toContain("#5");
  });

  it("post_answer: posted=true but the record at that id is someone else's -> not reported as mine", () => {
    expect(postOutcome({ posted: true, answer_id: 4 }, ME, GEN, rec(4, OTHER, GEN)).verdict).toBe("pending");
  });

  it("post_answer: posted=true, record not readable yet -> waiting, never refused", () => {
    const o = postOutcome({ posted: true, answer_id: 9 }, ME, GEN, null);
    expect(o.verdict).toBe("pending");
    expect(o.title).toContain("#9 posted");
  });

  it("post_answer: no readable return value -> waiting, never a guess", () => {
    for (const r of [undefined, null, "{}", {}, { posted: "true", answer_id: 1 }, { posted: true }, { posted: true, answer_id: "1" }]) {
      expect(postOutcome(r, ME, GEN, rec(1, ME, GEN)).verdict).toBe("pending");
    }
  });

  it("challenge: challenged=false -> NOT accepted, credit from the return value", () => {
    const o = challengeOutcome({ challenged: false, credited: (BigInt(2) * GEN).toString(), reason: "one challenge per address" }, ME, BigInt(2) * GEN, null);
    expect(o.verdict).toBe("refused");
    expect(o.credit).toBe((BigInt(2) * GEN).toString());
  });

  it("challenge: challenged=true + index, record matches -> filed", () => {
    const o = challengeOutcome({ challenged: true, answer_id: 0, index: 1, resolve_deadline: 1 }, ME, GEN, { index: 1, challenger: ME, bond: GEN.toString() });
    expect(o.verdict).toBe("done");
    expect(o.title).toBe("Challenge 1 filed");
  });

  it("challenge: nothing readable -> waiting, never success", () => {
    expect(challengeOutcome(undefined, ME, GEN, null).verdict).toBe("pending");
  });
});

/**
 * Steward request: anyone settles an OLDER bond of the operator between the console's credit
 * reads for a successful post, crediting the operator at least the new stake. The old console
 * diffed aggregate credit and said the new bond was refused. This replays that interleaving on
 * a tiny fake chain and runs the console's decision on what it would read.
 */
describe("race: a concurrent settle credits the operator between the reads", () => {
  type Row = { answer_id: number; operator: string; stake: string; settled: boolean };
  function fakeChain() {
    const credit = new Map<string, bigint>();
    const answers: Row[] = [];
    const add = (who: string, wei: bigint) => credit.set(who.toLowerCase(), (credit.get(who.toLowerCase()) ?? Z) + wei);
    return {
      getCredit: (who: string) => credit.get(who.toLowerCase()) ?? Z,
      getAnswer: (id: number) => answers[id] ?? null,
      post(sender: string, value: bigint) {
        if (value < GEN) {
          add(sender, value);
          return { posted: false, credited: value.toString(), reason: "the stake is below the minimum" };
        }
        const id = answers.length;
        answers.push({ answer_id: id, operator: sender, stake: value.toString(), settled: false });
        return { posted: true, answer_id: id, challenge_deadline: 0 };
      },
      settle(id: number) {
        const a = answers[id];
        a.settled = true;
        add(a.operator, BigInt(a.stake)); // the answer stood: the stake goes back to the operator as credit
      },
      withdraw(who: string) {
        credit.set(who.toLowerCase(), Z);
      },
    };
  }

  it("posted bond is reported as posted although credit rose by >= the new stake", () => {
    const chain = fakeChain();
    const older = chain.post(ME, BigInt(3) * GEN) as { answer_id: number };
    const creditBefore = chain.getCredit(ME); // the console's first credit read
    const stake = BigInt(2) * GEN;
    const returned = chain.post(ME, stake); // this transaction: posted
    chain.settle(older.answer_id); // someone else settles the older bond: +3 GEN credit to the operator
    const creditAfter = chain.getCredit(ME); // the console's second credit read
    expect(creditAfter - creditBefore >= stake).toBe(true); // exactly what fooled the aggregate diff

    const o = postOutcome(returned, ME, stake, chain.getAnswer((returned as { answer_id: number }).answer_id));
    expect(o.verdict).toBe("done");
    expect(o.title).toBe("Answer #1 is bonded");
    expect(o.credit).toBeUndefined();
    expect(o.title).not.toMatch(/NOT/);
  });

  it("a refused bond is still refused when a withdrawal empties the credit between the reads", () => {
    const chain = fakeChain();
    const sent = GEN / BigInt(2);
    const returned = chain.post(ME, sent); // refused, 0.5 GEN credited
    chain.withdraw(ME); // the operator withdraws in another tab: aggregate credit back to 0
    expect(chain.getCredit(ME)).toBe(Z);

    const o = postOutcome(returned, ME, sent, null);
    expect(o.verdict).toBe("refused");
    expect(o.credit).toBe(sent.toString());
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
