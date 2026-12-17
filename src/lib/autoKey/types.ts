import type { HTMLElement } from "node-html-parser";
import type { Company } from "@/lib/keyTemplate";

export type KeySource = "rule" | "ai" | "unknown";

export interface Replacement {
  lineIndex: number;
  start: number; // vị trí ký tự trong Line.text
  end: number; // end === start nghĩa là chèn thêm, không thay thế
  key: string | null; // null khi source = "unknown"
  source: KeySource;
  original: string; // chữ gốc bị thay, ví dụ "«Lương_HĐLĐ»" hoặc ""
  mode: "replace" | "append";
}

export interface AutoKeyReport {
  rule: number;
  ai: number;
  unknown: number;
  aiStatus: "ok" | "skipped" | "disabled";
  aiSkipReason?: string;
  unknowns: { lineText: string; original: string }[];
}

// Một TextNode con của el, vị trí trong Line.text
export interface Segment {
  el: HTMLElement;
  textIndex: number;
  start: number;
  end: number;
}

export interface Line {
  index: number;
  container: HTMLElement;
  text: string;
  segments: Segment[];
}

export interface Blank {
  id: string;
  lineIndex: number;
  start: number;
  end: number;
  original: string;
  context: string;
}

export interface RulesConfig {
  mergeFields: Record<string, string>;
  mergeFieldPrefixesToStrip: string[];
  labels: { pattern: string; key: string; when?: "firstLines" | "afterArticle1" }[];
  allowanceSynonyms: Record<Company, Record<string, string>>;
  contextRules: { probationLineKeywords: string[]; originalContractPatterns: string[] };
}
