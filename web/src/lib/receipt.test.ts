import { describe, expect, it } from "vitest";
import { txFailure, txReturn } from "./receipt";

// Shapes read from real Studio Dev (61997) transactions on 2026-11-28, trimmed to the used fields.
const leader = (execution_result: string, result: unknown) => ({
  statusName: "FINALIZED",
  consensus_data: { leader_receipt: [{ execution_result, result }] },
});

describe("txFailure", () => {
  it("is empty for a call that ran", () => {
    expect(txFailure(leader("SUCCESS", { status: "return", payload: { readable: '"{}"' } }))).toBe("");
  });

  it("carries the UserError of a refused call", () => {
    const refused = leader("ERROR", { status: "rollback", payload: "the operator cannot challenge their own answer" });
    expect(txFailure(refused)).toBe("The contract refused the call: the operator cannot challenge their own answer");
  });

  it("accepts a leader receipt that is not wrapped in a list", () => {
    const one = { statusName: "ACCEPTED", consensus_data: { leader_receipt: { execution_result: "ERROR", result: { payload: "no" } } } };
    expect(txFailure(one)).toBe("The contract refused the call: no");
  });

  it("reports a transaction the validators never agreed on", () => {
    expect(txFailure({ statusName: "UNDETERMINED" })).toContain("did not reach agreement");
    expect(txFailure({ status_name: "CANCELED" })).toContain("CANCELED");
  });

  it("does not invent a failure from a shape it does not know", () => {
    expect(txFailure(undefined)).toBe("");
    expect(txFailure({ statusName: "ACCEPTED" })).toBe("");
  });
});

describe("txReturn", () => {
  // payload.readable copied from Studio Dev post_answer transactions 0x8c4e6e76…6c9a74 (posted)
  // and 0xeae6fed8…435bb1 (refused, 0.5 GEN credited), read on 2026-12-15.
  const posted = '"{\\"answer_id\\":0,\\"challenge_deadline\\":1797188747,\\"posted\\":true}"';
  const refused = '"{\\"credited\\":\\"500000000000000000\\",\\"posted\\":false,\\"reason\\":\\"the stake is below the minimum of 1000000000000000000 wei\\"}"';

  it("reads posted + answer_id of a successful post", () => {
    expect(txReturn(leader("SUCCESS", { status: "return", payload: { readable: posted } }))).toEqual({ answer_id: 0, challenge_deadline: 1797188747, posted: true });
  });

  it("reads posted=false + credited of a refused post", () => {
    const v = txReturn(leader("SUCCESS", { status: "return", payload: { readable: refused } })) as { posted: boolean; credited: string };
    expect(v.posted).toBe(false);
    expect(v.credited).toBe("500000000000000000");
  });

  it("is undefined when there is nothing to read", () => {
    expect(txReturn(undefined)).toBeUndefined();
    expect(txReturn(leader("ERROR", { payload: "no" }))).toBeUndefined();
    expect(txReturn(leader("SUCCESS", { payload: { readable: "not json" } }))).toBeUndefined();
  });
});
