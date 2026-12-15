/**
 * What a decided Studio Dev transaction says about itself. "Decided" is not "done": the SDK
 * also hands back a transaction the validators never agreed on, and one whose call the
 * contract refused with a UserError. Pure, so it is tested without a network.
 */

const NOT_AGREED = new Set(["UNDETERMINED", "CANCELED", "LEADER_TIMEOUT", "VALIDATORS_TIMEOUT"]);

type Leader = { execution_result?: string; error?: string | null; result?: { payload?: unknown } };
type Receipt = {
  statusName?: string;
  status_name?: string;
  consensus_data?: { leader_receipt?: Leader | Leader[] };
};

/**
 * Why the call did not take effect, or "" when nothing in the receipt says it failed. An
 * unknown shape is not reported as a failure: the console still decides from a chain read.
 */
export function txFailure(receipt: unknown): string {
  const r = (receipt ?? {}) as Receipt;
  const status = String(r.statusName ?? r.status_name ?? "").toUpperCase();
  if (NOT_AGREED.has(status)) {
    return `The validators did not reach agreement (${status}), so nothing was recorded. You can run it again.`;
  }
  const leader = [r.consensus_data?.leader_receipt ?? []].flat()[0];
  if (String(leader?.execution_result ?? "").toUpperCase() !== "ERROR") return "";
  const payload = leader?.result?.payload;
  const reason = typeof payload === "string" && payload ? payload : leader?.error || "the contract raised an error";
  return `The contract refused the call: ${reason}`;
}

type Returned = { consensus_data?: { leader_receipt?: { result?: { payload?: { readable?: unknown } } } | { result?: { payload?: { readable?: unknown } } }[] } };

/**
 * The value this transaction's call returned, or undefined when the receipt does not carry
 * one that can be read. A contract method that returns a JSON string shows up in the leader
 * receipt as `payload.readable`: the Python repr of that string, i.e. a JSON-quoted string
 * holding the JSON. Both layers are parsed. This is the transaction's own result, so it is
 * not disturbed by anything another transaction did between two chain reads.
 */
export function txReturn(receipt: unknown): unknown {
  const r = (receipt ?? {}) as Returned;
  const leader = [r.consensus_data?.leader_receipt ?? []].flat()[0];
  const readable = leader?.result?.payload?.readable;
  if (typeof readable !== "string" || !readable) return undefined;
  try {
    let v: unknown = JSON.parse(readable);
    if (typeof v === "string") v = JSON.parse(v);
    return v;
  } catch {
    return undefined;
  }
}
