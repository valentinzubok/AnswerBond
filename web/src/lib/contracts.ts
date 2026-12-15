import { once } from "./once";
import { CONTRACT_ADDRESS } from "./config";
import { type Address, type TxResult, type TxStage, parseJson, readContract, writeAndWait } from "./genlayer";

export type Answer = {
  answer_id: number;
  operator: string;
  question: string;
  answer: string;
  domains: string[];
  stake: string;
  created_at: number;
  challenge_deadline: number;
  rounds_required: number;
  round_interval: number;
  resolve_window: number;
  challenge_count: number;
  first_contradicted: number;
  settled: boolean;
  outcome: "" | "contradicted" | "not_contradicted";
  winner: number;
  paid: Record<string, string>;
  injection_flags: string[];
};

export type ChallengeState = "pending" | "contradicted" | "not_contradicted" | "lapsed";

export type Challenge = {
  index: number;
  challenger: string;
  url: string;
  host: string;
  bond: string;
  filed_at: number;
  resolve_deadline: number;
  rounds: number;
  last_round_at: number;
  contradicted_votes: number;
  upheld_votes: number;
  void_rounds: number;
  verdict: "" | "contradicted" | "not_contradicted";
  decided_at: number;
  state: ChallengeState;
};

export type RoundRecord = {
  answer_id: number;
  challenge: number;
  round: number;
  at: number;
  at_text: string;
  by: string;
  url: string;
  fetch_status: "ok" | "empty" | "error" | "too_long";
  content_hash: string;
  total_chars: number;
  page_text: string;
  finding: "judged" | "unclear" | "unreadable";
  contradicted: boolean | null;
  quote: string;
  reason: string;
  outcome: string;
  verdict: string;
  injection_flags: string[];
};

export type Schedule = {
  answer_id: number;
  now: number;
  challenge_deadline: number;
  can_challenge: boolean;
  can_resolve: number[];
  can_settle: boolean;
  waiting_for: number;
  settled: boolean;
  outcome: string;
};

export type Preview = {
  final: boolean;
  reason?: string;
  waiting_for?: number;
  outcome?: string;
  winner?: number;
  pay?: Record<string, string>;
};

export type AnswerRow = {
  answer_id: number;
  operator: string;
  question: string;
  answer: string;
  stake: string;
  challenge_deadline: number;
  challenge_count: number;
  settled: boolean;
  outcome: string;
};

type Page<T> = { total: number; offset: number; items: T[]; error?: string };

const A = CONTRACT_ADDRESS;
const str = (raw: unknown) => String(raw ?? "");

function orNull<T extends object>(raw: unknown): T | null {
  const v = parseJson<T & { error?: string }>(str(raw), { error: "bad json" } as T & { error?: string });
  return "error" in v && v.error ? null : (v as T);
}

export async function listAnswers(offset: number, limit: number): Promise<Page<AnswerRow>> {
  return parseJson(str(await readContract(A, "list_answers", [offset, limit])), { total: 0, offset, items: [] });
}

export async function getAnswer(id: number): Promise<Answer | null> {
  return orNull<Answer>(await readContract(A, "get_answer", [id]));
}

export async function listChallenges(id: number, offset: number, limit: number): Promise<Page<Challenge>> {
  return parseJson(str(await readContract(A, "list_challenges", [id, offset, limit])), { total: 0, offset, items: [] });
}

export async function getChallenge(id: number, index: number): Promise<Challenge | null> {
  return orNull<Challenge>(await readContract(A, "get_challenge", [id, index]));
}

/** A round record never changes once written: read it once per page load. */
export async function getRound(id: number, index: number, round: number): Promise<RoundRecord | null> {
  return once(`r:${id}:${index}:${round}`, async () => orNull<RoundRecord>(await readContract(A, "get_round", [id, index, round])));
}

export async function getSchedule(id: number): Promise<Schedule | null> {
  return orNull<Schedule>(await readContract(A, "get_schedule", [id]));
}

export async function previewSettlement(id: number): Promise<Preview | null> {
  return orNull<Preview>(await readContract(A, "preview_settlement", [id]));
}

export async function getCredit(who: string): Promise<bigint> {
  return BigInt(str(await readContract(A, "get_credit", [who])) || "0");
}

export async function countAnswers(): Promise<number> {
  return Number(await readContract(A, "count_answers", []));
}

type Stage = (stage: TxStage, hash: string) => void;

export function postAnswer(
  me: Address,
  provider: unknown,
  f: { question: string; answer: string; domains: string[]; challengeWindow: number; rounds: number; interval: number; resolveWindow: number },
  stakeWei: bigint,
  onStage?: Stage,
): Promise<TxResult> {
  const args = [f.question, f.answer, JSON.stringify(f.domains), String(f.challengeWindow), String(f.rounds), String(f.interval), String(f.resolveWindow)];
  return writeAndWait(me, provider, A, "post_answer", args, onStage, stakeWei);
}

export function fileChallenge(me: Address, provider: unknown, id: number, url: string, bondWei: bigint, onStage?: Stage): Promise<TxResult> {
  return writeAndWait(me, provider, A, "challenge", [id, url], onStage, bondWei);
}

export function resolveRound(me: Address, provider: unknown, id: number, index: number, onStage?: Stage) {
  return writeAndWait(me, provider, A, "resolve", [id, index], onStage).then((r) => r.hash);
}

export function settleAnswer(me: Address, provider: unknown, id: number, onStage?: Stage) {
  return writeAndWait(me, provider, A, "settle", [id], onStage).then((r) => r.hash);
}

export function withdrawCredit(me: Address, provider: unknown, onStage?: Stage) {
  return writeAndWait(me, provider, A, "withdraw_credit", [], onStage).then((r) => r.hash);
}
