"use client";

import { useRef, type RefObject } from "react";
import { ChevronLeft, ChevronRight, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AutoKeyReport } from "@/lib/autoKey/types";

const keepSelection = (event: React.MouseEvent) => event.preventDefault();

export function summaryText(report: AutoKeyReport): string {
  const total = report.rule + report.ai;
  return `Đã gắn ${total} key (${report.rule} luật · ${report.ai} AI) · ${report.unknown} chỗ cần xem`;
}

// Chỉ số tiếp theo khi duyệt vòng tròn; count = 0 thì trả -1
export function nextMarkIndex(count: number, current: number, dir: 1 | -1): number {
  if (count <= 0) return -1;
  if (current < 0) return dir === 1 ? 0 : count - 1;
  return (current + dir + count) % count;
}

interface AutoKeyBarProps {
  report: AutoKeyReport;
  previewRef: RefObject<HTMLDivElement | null>;
  hidden: boolean;
  onToggleHidden: () => void;
}

export function AutoKeyBar({ report, previewRef, hidden, onToggleHidden }: AutoKeyBarProps) {
  const currentRef = useRef(-1);

  const goTo = (dir: 1 | -1) => {
    const root = previewRef.current;
    if (!root) return;
    const marks = root.querySelectorAll<HTMLElement>(
      '[data-autokey="ai"],[data-autokey="unknown"]'
    );
    const index = nextMarkIndex(marks.length, currentRef.current, dir);
    if (index < 0) return;
    currentRef.current = index;
    const node = marks[index];
    node.scrollIntoView({ block: "center" });
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(node);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border bg-gray-50 px-3 py-2 text-sm">
      <span className="font-medium text-gray-800">{summaryText(report)}</span>
      {report.aiStatus !== "ok" && (
        <span className="text-amber-700">
          AI không chạy: {report.aiSkipReason ?? (report.aiStatus === "disabled" ? "AI đang tắt" : "không rõ lý do")}
        </span>
      )}
      {report.aiStatus === "ok" && report.aiSkipReason && (
        <span className="text-amber-700">AI lỗi một phần: {report.aiSkipReason}</span>
      )}
      <div className="ml-auto flex items-center gap-1">
        <Button variant="outline" size="sm" onMouseDown={keepSelection} onClick={() => goTo(-1)}>
          <ChevronLeft className="h-4 w-4" />
          Trước
        </Button>
        <Button variant="outline" size="sm" onMouseDown={keepSelection} onClick={() => goTo(1)}>
          Sau
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" onMouseDown={keepSelection} onClick={onToggleHidden}>
          {hidden ? <Eye className="h-4 w-4 mr-1" /> : <EyeOff className="h-4 w-4 mr-1" />}
          {hidden ? "Hiện đánh dấu" : "Ẩn đánh dấu"}
        </Button>
      </div>
    </div>
  );
}
