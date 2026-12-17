import type { Line, Replacement, RulesConfig } from "@/lib/autoKey/types";
import { findKeyByName, findKeyByStrippedName, rulesConfig, stripAllowanceNoise } from "@/lib/autoKey/config";
import { takenRanges } from "@/lib/autoKey/lines";
import { labelName, normalize } from "@/lib/autoKey/normalize";
import type { Company } from "@/lib/keyTemplate";

type Range = [number, number];

// Ngữ cảnh dùng chung cho các lớp trên một dòng: kiểm tra vùng đã bị chiếm.
interface LayerContext {
  line: Line;
  config: RulesConfig;
  company: Company;
  // Kết quả các lớp trước trên dòng này.
  previous: Replacement[];
  // Vùng [start, end) còn trống: không nằm trong {{…}}, data-autokey hay kết quả lớp trước.
  isFree(start: number, end: number): boolean;
  // Thông tin toàn văn bản (tính một lần).
  doc: DocContext;
  // Kết quả cuối cùng của dòng ngay trước (rỗng nếu là dòng đầu).
  priorLine: Replacement[];
}

interface DocContext {
  // Dòng đầu tiên chứa "và một bên"; các dòng trước nó là phần người sử dụng lao động. -1: không có.
  partyLineIndex: number;
  // Dòng "Điều 1" đầu tiên; Infinity: không có.
  article1Index: number;
}

interface Layer {
  name: string;
  // true: lớp này được ghi đè lên các Replacement unknown của lớp trước.
  supersedesUnknown?: boolean;
  run(ctx: LayerContext): Replacement[];
}

const overlaps = (a: Range, b: Range) => a[0] < b[1] && b[0] < a[1];

function tokenRanges(text: string): Range[] {
  return [...text.matchAll(/\{\{[^}]*\}\}/g)].map((m) => [m.index!, m.index! + m[0].length] as Range);
}

// ---------- Lớp 1: merge field (§4.1) ----------

function resolveMergeField(name: string, config: RulesConfig, company: Company): string | null {
  const n = normalize(name);
  const direct = config.mergeFields[n];
  if (direct) return direct;
  for (const prefix of config.mergeFieldPrefixesToStrip) {
    if (n.startsWith(prefix)) return findKeyByName(n.slice(prefix.length), company);
  }
  return findKeyByName(n, company);
}

// Field không có trong mergeFields / tên key: ưu tiên nhãn đứng ngay trước dấu ':' liền trước field
// ("Địa chỉ cư trú: «Địa_chỉ_tạm_trú»" theo nhãn → Emp_PerAddress), rồi tới chính tên field như một nhãn.
function mergeFieldByLabel(name: string, start: number, ctx: LayerContext): string | null {
  const before = ctx.line.text.slice(0, start).trimEnd();
  if (before.endsWith(":")) {
    const head = before.slice(0, -1);
    const cut = Math.max(head.lastIndexOf(":"), head.lastIndexOf("»"), head.lastIndexOf("}}"));
    const rawLabel = head.slice(cut + 1).trim();
    const byLabel = rawLabel ? resolveLabel(rawLabel, ctx, [])?.key : null;
    if (byLabel) return byLabel;
  }
  return matchConfigLabel(labelName(name), name, ctx, false);
}

const mergeFieldLayer: Layer = {
  name: "mergeField",
  run(ctx) {
    const { line, config, company, isFree } = ctx;
    const out: Replacement[] = [];
    for (const m of line.text.matchAll(/«\s*([^«»]+?)\s*»/g)) {
      const start = m.index!;
      const end = start + m[0].length;
      if (!isFree(start, end)) continue;
      const key = resolveMergeField(m[1], config, company) ?? mergeFieldByLabel(m[1], start, ctx);
      out.push({
        lineIndex: line.index,
        start,
        end,
        key,
        source: key ? "rule" : "unknown",
        original: m[0],
        mode: "replace",
      });
    }
    return out;
  },
};

// ---------- Lớp 2: nhãn + chỗ trống (§4.2) ----------

const BLANK_TOKEN = String.raw`(?:[….]+|\[[\s….]*\])`;
const LEADING = new RegExp(String.raw`^(\s*)(${BLANK_TOKEN})?`);
const TAI_WITH_BLANK = new RegExp(String.raw`^tại\s*(${BLANK_TOKEN})\s*$`, "i");
const DONG_UNIT = /^\s*[đĐ]ồng\s*\//;
const SECTION_1X = /^\s*[•\-–]?\s*1\.\d/;

interface LabelHit {
  key: string | null; // null: unknown
}

function isAfterArticle1(rawLabel: string, ctx: LayerContext): boolean {
  return ctx.line.index > ctx.doc.article1Index || SECTION_1X.test(rawLabel);
}

// Biên dịch regex của nhãn một lần cho mỗi pattern (trước đây dựng lại theo từng nhãn, từng dòng).
// Có thêm bản "dính liền" (bỏ khoảng trắng) vì convert Word đôi khi làm mất khoảng trắng giữa các từ.
const labelRegexCache = new Map<string, { exact: RegExp; compact: RegExp }>();
function labelRegex(pattern: string): { exact: RegExp; compact: RegExp } {
  let v = labelRegexCache.get(pattern);
  if (!v) {
    v = { exact: new RegExp(pattern), compact: new RegExp(pattern.replace(/ /g, "")) };
    labelRegexCache.set(pattern, v);
  }
  return v;
}

const compactName = (name: string) => name.replace(/ /g, "");

function matchConfigLabel(name: string, rawLabel: string, ctx: LayerContext, ignoreWhen: boolean): string | null {
  const compact = compactName(name);
  for (const l of ctx.config.labels) {
    if (!ignoreWhen && l.when === "firstLines" && ctx.line.index >= 10) continue;
    if (!ignoreWhen && l.when === "afterArticle1" && !isAfterArticle1(rawLabel, ctx)) continue;
    const re = labelRegex(l.pattern);
    if (re.exact.test(name) || re.compact.test(compact)) return l.key;
  }
  return null;
}

// Luật theo ngữ cảnh (không nằm trong JSON): tai, chuc vu. undefined = nhãn không thuộc luật nào.
function resolveContextLabel(
  name: string,
  rawLabel: string,
  ctx: LayerContext,
  emitted: Replacement[],
): LabelHit | null | undefined {
  if (name === "tai") {
    const hasIdentity = (rs: Replacement[]) =>
      rs.some((r) => r.key === "Emp_Indentity_No" || r.key === "Emp_Indentity_Date");
    if (hasIdentity(emitted) || hasIdentity(ctx.priorLine)) return { key: "Emp_Indentity_Place" };
    if (normalize(ctx.line.text).includes("dia diem lam viec")) return { key: "Insal_WorkingLocation" };
    return { key: null };
  }
  if (compactName(name) === "chucvu") {
    // Chức vụ của người đại diện công ty (phần trước "Và một bên"): bỏ qua.
    if (ctx.line.index < ctx.doc.partyLineIndex) return null;
    return isAfterArticle1(rawLabel, ctx) ? { key: "Insal_Position" } : null;
  }
  return undefined;
}

function resolveLabel(rawLabel: string, ctx: LayerContext, emitted: Replacement[]): LabelHit | null {
  const name = labelName(rawLabel);
  if (!name) return null;
  const contextual = resolveContextLabel(name, rawLabel, ctx, emitted);
  if (contextual !== undefined) return contextual;
  const key = matchConfigLabel(name, rawLabel, ctx, false);
  return key ? { key } : null;
}

function isKnownLabel(rawLabel: string, ctx: LayerContext): boolean {
  const name = labelName(rawLabel);
  return name === "tai" || compactName(name) === "chucvu" || matchConfigLabel(name, rawLabel, ctx, true) !== null;
}

interface Slot {
  start: number;
  end: number;
  original: string;
}

// Các `unknown` do lớp này sinh ra (chỉ `Tại`) nằm ở chỗ trống không có ngữ cảnh phụ cấp,
// nên lớp phụ cấp (supersedesUnknown) vẫn có thể ghi đè nếu chồng lấn.
const labelLayer: Layer = {
  name: "label",
  run(ctx) {
    const { line, isFree } = ctx;
    const text = line.text;
    const out: Replacement[] = [];

    const emit = (hit: LabelHit | null, slot: Slot | null) => {
      if (!hit || !slot) return;
      if (DONG_UNIT.test(text.slice(slot.end))) return; // chỗ này thuộc lớp phụ cấp
      if (!isFree(slot.start, slot.end)) return;
      out.push({
        lineIndex: line.index,
        start: slot.start,
        end: slot.end,
        key: hit.key,
        source: hit.key ? "rule" : "unknown",
        original: slot.original,
        mode: slot.start === slot.end ? "append" : "replace",
      });
    };

    const colons: number[] = [];
    for (let i = text.indexOf(":"); i >= 0; i = text.indexOf(":", i + 1)) colons.push(i);

    const segmentStarts = new Set(line.segments.map((s) => s.start));
    let pending: { label: string; colon: number } | null = colons.length
      ? { label: text.slice(0, colons[0]), colon: colons[0] }
      : null;

    // Chỗ trống của nhãn đang chờ: chuỗi chấm/[…] ở đầu đoạn, hoặc rỗng (chèn ngay sau ':').
    const slotOf = (colon: number, from: number, lead: RegExpExecArray): Slot => {
      const token = lead[2];
      if (token) {
        const start = from + lead[1].length;
        return { start, end: start + token.length, original: token };
      }
      return { start: colon + 1, end: colon + 1, original: "" };
    };

    const handleTail = (from: number) => {
      const region = text.slice(from);
      const lead = LEADING.exec(region)!;
      const rest = region.slice(lead[0].length);
      if (rest.trim() === "") {
        if (pending) emit(resolveLabel(pending.label, ctx, out), slotOf(pending.colon, from, lead));
        return;
      }
      // "Tại" + chấm/[…] không có dấu ':' vẫn là nhãn kế tiếp.
      const tai = TAI_WITH_BLANK.exec(rest.trimStart());
      if (!tai) {
        // "Nhãn: ……. hoặc …": có chuỗi chấm thì đó vẫn là chỗ trống, phần chữ sau là chú thích.
        // Chỉ gắn khi nhãn ra key cụ thể để không sinh unknown cho các câu văn có dấu ':'.
        if (pending && lead[2]) {
          const hit = resolveLabel(pending.label, ctx, out);
          if (hit?.key) emit(hit, slotOf(pending.colon, from, lead));
        }
        return;
      }
      if (pending) emit(resolveLabel(pending.label, ctx, out), slotOf(pending.colon, from, lead));
      const restStart = from + lead[0].length + (rest.length - rest.trimStart().length);
      const blankStart = restStart + tai[0].indexOf(tai[1]);
      emit(resolveLabel("Tại", ctx, out), {
        start: blankStart,
        end: blankStart + tai[1].length,
        original: tai[1],
      });
    };

    for (let i = 0; i < colons.length; i++) {
      const from = colons[i] + 1;
      const next = colons[i + 1];
      if (next === undefined) {
        handleTail(from);
        break;
      }
      const region = text.slice(from, next);
      const lead = LEADING.exec(region)!;
      const remainder = region.slice(lead[0].length);
      const remainderStart = from + lead[0].length + (remainder.length - remainder.trimStart().length);
      const label = remainder.trim();
      if (label) {
        // Nhãn kế tiếp phải bắt đầu đúng ở ranh giới span và là span cuối của vùng
        // (nếu có ranh giới span nằm giữa vùng thì phần đầu là giá trị đã có), hoặc là nhãn đã biết.
        const inner = [...segmentStarts].filter((s) => s > remainderStart && s < next);
        const startsAtBoundary = segmentStarts.has(remainderStart) && inner.length === 0;
        const known = isKnownLabel(label, ctx);
        const valid = Boolean(lead[2]) || startsAtBoundary || known;
        if (pending && valid) emit(resolveLabel(pending.label, ctx, out), slotOf(pending.colon, from, lead));
        // Nhãn thật là span cuối của vùng khi phần đầu là giá trị nằm trong span riêng.
        if (!known && inner.length > 0) {
          pending = { label: text.slice(inner[inner.length - 1], next).trim(), colon: next };
          continue;
        }
      }
      pending = { label, colon: next };
    }
    if (colons.length === 0) handleTail(0);
    return out;
  },
};

// ---------- Lớp 3: ngày tháng (§4.3) ----------

// Chuẩn hoá từng ký tự để chỉ số của chuỗi chuẩn hoá map ngược về Line.text (không lệch khi NFD đổi độ dài).
function normalizeWithMap(text: string): { norm: string; map: number[] } {
  let norm = "";
  const map: number[] = [];
  let i = 0;
  for (const ch of text) {
    const n = ch.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "d").toLowerCase();
    for (const c of n) {
      norm += c;
      map.push(i);
    }
    i += ch.length;
  }
  map.push(i);
  return { norm, map };
}

const DATE_BLANK = String.raw`(?:[….]+|\[[\s….]*\])`;
// Cụm chữ thay cho giá trị: ngắn hơn 25 ký tự, không chữ số, không ký tự phân tách.
const DATE_PHRASE = String.raw`[^\d«»\[\]…,.;:]{1,24}?`;
const DATE_FIELD = String.raw`«[^«»]*»`;

// Cả ba giá trị đều là chỗ trống: chấp nhận mất khoảng trắng (GroupDocs có thể dính "ngày[…]tháng[…]năm[…]").
const DMY_BLANK_RE = new RegExp(
  String.raw`ngay\s*(${DATE_BLANK})\s*thang\s*(${DATE_BLANK})\s*nam\s*(${DATE_BLANK})(?=\s*(?:[,.;]|$))`,
  "gd",
);
const DMY_RE = new RegExp(
  String.raw`\bngay\s+(${DATE_BLANK}|${DATE_PHRASE})\s+thang\s+(${DATE_BLANK}|${DATE_PHRASE})\s+nam\s+(${DATE_BLANK}|${DATE_PHRASE})(?=\s*(?:[,.;]|$))`,
  "gd",
);
const RANGE_RE = new RegExp(
  String.raw`\btu\s*ngay\s*:?\s*(${DATE_BLANK}|${DATE_FIELD})\s*den\s*ngay\s*:?\s*(${DATE_BLANK}|${DATE_FIELD})`,
  "gd",
);

const dateLayer: Layer = {
  name: "date",
  run({ line, config, isFree }) {
    const text = line.text;
    const { norm, map } = normalizeWithMap(text);
    const out: Replacement[] = [];

    // Gom các nhóm bắt được của một match thành Replacement theo vị trí trong Line.text.
    const emit = (m: RegExpExecArray, keys: string[]) => {
      const spans: Range[] = [];
      for (let g = 1; g <= keys.length; g++) {
        const [s, e] = m.indices![g];
        spans.push([map[s], map[e]]);
      }
      // isFree không thấy `out` của chính lớp này nên phải tự kiểm tra chồng lấn với nó.
      if (spans.some(([s, e]) => !isFree(s, e) || out.some((r) => overlaps([s, e], [r.start, r.end])))) return;
      spans.forEach(([start, end], g) =>
        out.push({
          lineIndex: line.index,
          start,
          end,
          key: keys[g],
          source: "rule",
          original: text.slice(start, end),
          mode: "replace",
        }),
      );
    };

    for (const m of norm.matchAll(DMY_BLANK_RE)) emit(m as RegExpExecArray, ["Insal_Date_Day", "Insal_Date_Month", "Insal_Date_Year"]);
    for (const m of norm.matchAll(DMY_RE)) emit(m as RegExpExecArray, ["Insal_Date_Day", "Insal_Date_Month", "Insal_Date_Year"]);

    const probation = config.contextRules.probationLineKeywords.some((k) => norm.includes(k));
    const range = probation
      ? ["Insal_Begin_Probation", "Insal_End_Probation"]
      : ["Insal_Apply_Date", "Insal_End_Date"];
    for (const m of norm.matchAll(RANGE_RE)) emit(m as RegExpExecArray, range);
    return out;
  },
};

// ---------- Lớp 4: phụ cấp (§4.4) ----------

function resolveAllowance(rawName: string, config: RulesConfig, company: Company): string | null {
  const n = normalize(rawName);
  if (/,|;|\bva\b|\//.test(n)) return null; // nhiều phụ cấp
  const name = stripAllowanceNoise(n).replace(/\s+/g, " ").trim();
  const synonym = config.allowanceSynonyms[company]?.[name];
  if (synonym) return findKeyByName(synonym, company);
  return findKeyByStrippedName(name, company);
}

const BLANK_SLOT = /^(?:[….]+|\[\s*[….]*\s*\])$/;

const allowanceLayer: Layer = {
  name: "allowance",
  supersedesUnknown: true,
  run(ctx) {
    const { line, config, company, isFree } = ctx;
    const text = line.text;
    const unit = /[đĐ]ồng\s*\//i.exec(text);
    const colon = text.indexOf(":");
    if (!unit || colon < 0 || colon >= unit.index) return [];

    const rawSlot = text.slice(colon + 1, unit.index);
    const slot = rawSlot.trim();
    const isField = /^«[^«»]*»$/.test(slot);
    if (slot !== "" && !BLANK_SLOT.test(slot) && !isField) return [];

    const start = colon + 1 + (rawSlot.length - rawSlot.trimStart().length);
    const end = slot === "" ? start : start + slot.length;
    if (!isFree(start, end)) return [];

    // Nhãn lương (Mức lương chính, Lương cơ bản…) trên dòng có "đồng/" vẫn là key của nhãn,
    // trừ Emp_Phone (nhãn "Điện thoại" của phụ cấp "Tiền điện thoại" không phải số điện thoại).
    const rawLabel = text.slice(0, colon);
    const labelKey = matchConfigLabel(labelName(rawLabel), rawLabel, ctx, false);
    const key = labelKey && labelKey !== "Emp_Phone" ? labelKey : resolveAllowance(rawLabel, config, company);
    return [
      {
        lineIndex: line.index,
        start,
        end,
        key,
        source: key ? "rule" : "unknown",
        original: slot,
        mode: slot === "" ? "append" : "replace",
      },
    ];
  },
};

// Thứ tự lớp: merge field -> nhãn -> ngày tháng -> phụ cấp.
const LAYERS: Layer[] = [mergeFieldLayer, labelLayer, dateLayer, allowanceLayer];

function documentContext(lines: Line[]): DocContext {
  const partyLineIndex = lines.findIndex((l) => normalize(l.text).includes("va mot ben"));
  const article1 = lines.find((l) => /^dieu 1(?!\d)/.test(normalize(l.text)));
  return { partyLineIndex, article1Index: article1 ? article1.index : Infinity };
}

export function runRules(lines: Line[], company: Company, config: RulesConfig = rulesConfig): Replacement[] {
  const all: Replacement[] = [];
  const doc = documentContext(lines);
  let priorLine: Replacement[] = [];
  for (const line of lines) {
    let results: Replacement[] = [];
    const base: Range[] = [...takenRanges(line), ...tokenRanges(line.text)];
    for (const layer of LAYERS) {
      const conflicts = (start: number, end: number, c: Range) =>
        end === start ? c[0] < start && start < c[1] : overlaps([start, end], c);
      const ctx: LayerContext = {
        line,
        config,
        company,
        previous: results,
        doc,
        priorLine,
        isFree(start, end) {
          if (base.some((c) => conflicts(start, end, c))) return false;
          return !results.some((r) => {
            // Lớp ghi đè được phép chiếm chỗ của unknown trước đó (mọi vùng chồng lấn).
            if (layer.supersedesUnknown && r.source === "unknown") return false;
            return conflicts(start, end, [r.start, r.end]);
          });
        },
      };
      const added = layer.run(ctx);
      if (layer.supersedesUnknown) {
        results = results.filter(
          (r) => !(r.source === "unknown" && added.some((a) => overlaps([a.start, a.end], [r.start, r.end]))),
        );
      }
      results = [...results, ...added];
    }
    results.sort((a, b) => a.start - b.start);
    priorLine = results;
    all.push(...results);
  }
  return all;
}
