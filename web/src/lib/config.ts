/** Live AnswerBond deploy on GenLayer Studio Dev (chain 61997). Override via env. */
export const CONTRACT_ADDRESS = (process.env.NEXT_PUBLIC_ANSWERBOND_ADDRESS ||
  "0xB0870430D186e80148aA621CAf8F838269AbcBa9") as `0x${string}`;

/** Studio Dev / Studio Next — chain ID 61997. */
export const CHAIN_ID = 61997;
export const RPC_URL =
  process.env.NEXT_PUBLIC_GENLAYER_RPC || "https://studio-dev.genlayer.com/api";
export const EXPLORER_BASE =
  process.env.NEXT_PUBLIC_GENLAYER_EXPLORER || "https://explorer-studio-dev.genlayer.com";
export const EXPLORER = `${EXPLORER_BASE}/address/${CONTRACT_ADDRESS}`;
export const txUrl = (hash: string) => `${EXPLORER_BASE}/tx/${hash}`;

export const GITHUB = "https://github.com/valentinzubok/AnswerBond";

/** Limits the contract enforces; the form checks them first so a typo costs no transaction. */
export const LIMITS = {
  question: 300,
  answer: 600,
  domains: 5,
  minSeconds: 60,
  maxSeconds: 2_592_000,
  minStakeWei: BigInt(10) ** BigInt(18),
};
