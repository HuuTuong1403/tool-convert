import { lineSkeleton } from "./skeleton";

type Prepared = {
  skeleton: string;
  /** Bigram ký tự (multiset) mã hoá thành số, đã sắp xếp để giao nhau bằng merge. */
  grams: Uint32Array;
  hasKey: boolean;
};

function prepare(text: string): Prepared {
  const skeleton = lineSkeleton(text);
  const grams = new Uint32Array(Math.max(0, skeleton.length - 1));
  for (let i = 0; i < grams.length; i++) {
    grams[i] = skeleton.charCodeAt(i) * 65536 + skeleton.charCodeAt(i + 1);
  }
  grams.sort();
  return { skeleton, grams, hasKey: /\{\{\w+\}\}/.test(text) };
}

/** Độ giống giữa hai dòng đã chuẩn bị; 0 nếu không ghép được. */
function similarity(a: Prepared, b: Prepared, threshold: number): number {
  if (a.skeleton === "" || b.skeleton === "") {
    // Khung rỗng: chỉ ghép khi cả hai dòng đều có key
    return a.skeleton === b.skeleton && a.hasKey && b.hasKey ? 1 : 0;
  }
  if (a.skeleton === b.skeleton) return 1;
  const la = a.skeleton.length - 1;
  const lb = b.skeleton.length - 1;
  if (la < 1 || lb < 1) return 0;
  // Cận trên của Dice theo độ dài: bỏ qua sớm các cặp lệch quá nhiều
  if ((2 * Math.min(la, lb)) / (la + lb) < threshold) return 0;
  const ga = a.grams;
  const gb = b.grams;
  let inter = 0;
  let x = 0;
  let y = 0;
  while (x < ga.length && y < gb.length) {
    if (ga[x] === gb[y]) {
      inter++;
      x++;
      y++;
    } else if (ga[x] < gb[y]) x++;
    else y++;
  }
  const score = (2 * inter) / (la + lb);
  return score >= threshold ? score : 0;
}

/**
 * Gióng dòng giữa output auto-key và template hoàn chỉnh. Trả các cặp
 * [iOut, iFinal] tăng dần theo cả hai chỉ số, tối đa hoá tổng độ giống (DP O(n·m)).
 */
export function alignLines(outTexts: string[], finalTexts: string[], threshold = 0.8): [number, number][] {
  const n = outTexts.length;
  const m = finalTexts.length;
  const A = outTexts.map(prepare);
  const B = finalTexts.map(prepare);
  const w = m + 1;
  const dp = new Float64Array((n + 1) * w);
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const s = similarity(A[i - 1], B[j - 1], threshold);
      let best = Math.max(dp[(i - 1) * w + j], dp[i * w + j - 1]);
      if (s > 0) best = Math.max(best, dp[(i - 1) * w + j - 1] + s);
      dp[i * w + j] = best;
    }
  }
  const pairs: [number, number][] = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const cur = dp[i * w + j];
    const s = similarity(A[i - 1], B[j - 1], threshold);
    if (s > 0 && cur === dp[(i - 1) * w + j - 1] + s) {
      pairs.push([i - 1, j - 1]);
      i--;
      j--;
    } else if (dp[(i - 1) * w + j] >= dp[i * w + j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  return pairs.reverse();
}
