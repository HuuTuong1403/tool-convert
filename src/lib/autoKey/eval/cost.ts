// Ước tính chi phí gọi AI cho một lượt eval (giá Sonnet 5.5: 2 USD / 10 USD mỗi triệu token).
const BATCH_SIZE = 30; // khớp BATCH_SIZE trong aiSuggest.ts
const CHARS_PER_TOKEN = 3.5;
const OUTPUT_TOKENS_PER_BLANK = 15;

export function estimateAiCost(
  cases: { blanks: number; blankJsonChars: number }[],
  systemChars: number,
): { blanks: number; calls: number; inputTokens: number; outputTokens: number; usd: number } {
  let blanks = 0;
  let calls = 0;
  let jsonChars = 0;
  for (const c of cases) {
    blanks += c.blanks;
    calls += Math.ceil(c.blanks / BATCH_SIZE);
    jsonChars += c.blankJsonChars;
  }
  const inputTokens = Math.round((calls * systemChars + jsonChars) / CHARS_PER_TOKEN);
  const outputTokens = OUTPUT_TOKENS_PER_BLANK * blanks;
  const usd = (inputTokens * 2) / 1e6 + (outputTokens * 10) / 1e6;
  return { blanks, calls, inputTokens, outputTokens, usd };
}
