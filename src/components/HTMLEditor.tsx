"use client";

import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import {
  Eye,
  EyeOff,
  Download,
  FlaskConical,
  Trash2,
  Save,
  Copy,
  Edit,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Bold,
  Italic,
  Minus,
  Plus,
  Maximize2,
  Merge,
  Upload,
  Code,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { HoldButton } from "@/components/HoldButton";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { KeyContextMenu } from "@/components/KeyContextMenu";
import {
  caretRangeFromPoint,
  clampFontSizePt,
  getFontSizeTargets,
  readFontSizePt,
  stepFontSizes,
  findTargetElement,
  findTemplateSpan,
  mergeWidthPlan,
  findTokenRangeAtCaret,
  deleteAcrossSpans,
  deleteSelectionAcrossSpans,
  getSelectedLineNodes,
  getTextNodes,
  mergeSpanTexts,
  normalizeEditedLine,
  pxToPt,
} from "@/lib/editorDom";
import { AutoKeyBar } from "@/components/AutoKeyBar";
import { stripAutoKeyMarks } from "@/lib/autoKey/strip";
import type { AutoKeyReport } from "@/lib/autoKey/types";
import type { Company } from "@/lib/keyTemplate";

interface HTMLEditorProps {
  htmlData: {
    htmlContent: string;
    outputFilename: string;
    autoKeyReport?: AutoKeyReport | null;
    company?: Company | null;
    // HTML thô để lưu mẫu: rawHtml (luồng dán HTML) hoặc rawFile (tên file convert trong uploads/)
    rawHtml?: string;
    rawFile?: string;
    isAppendix?: boolean;
    sourceName?: string;
  } | null;
  onDelete: () => void;
  onSave: (newContent: string) => void;
}

// Thông báo khi lưu mẫu thất bại: kèm lỗi chi tiết từ server (error / details) nếu có.
function saveCaseErrorMessage(data: { error?: unknown; details?: unknown }): string {
  const parts = ["Không lưu được mẫu"];
  for (const v of [data.error, data.details]) {
    if (typeof v === "string" && v && !parts.includes(v)) parts.push(v);
  }
  return parts.join(": ");
}

const AUTOKEY_CSS = `
.autokey-preview [data-autokey="rule"]{background:#dcfce7}
.autokey-preview [data-autokey="ai"]{background:#fef9c3}
.autokey-preview [data-autokey="unknown"]{outline:1px dashed #dc2626}
.autokey-hidden [data-autokey]{background:none;outline:none}
`;

// Ngăn nút trên toolbar lấy focus để vùng bôi đen trong preview không bị mất
const keepSelection = (event: React.MouseEvent) => event.preventDefault();

export function HTMLEditor({ htmlData, onDelete, onSave }: HTMLEditorProps) {
  const [viewMode, setViewMode] = useState<"preview" | "source">("preview");
  const [marksHidden, setMarksHidden] = useState(false);
  const [editedContent, setEditedContent] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [isPreviewEditing, setIsPreviewEditing] = useState(false);
  const [customWidth, setCustomWidth] = useState("400");
  const [fontSize, setFontSize] = useState("13");
  const [borderWidth, setBorderWidth] = useState("1");
  const [showHtmlInput, setShowHtmlInput] = useState(false);
  const [keyMenu, setKeyMenu] = useState<{ x: number; y: number } | null>(null);
  // Công ty dùng cho menu key: lấy từ lúc convert, không theo ô chọn hiện tại ở trang
  const [menuCompany, setMenuCompany] = useState<Company | null>(
    htmlData?.company ?? null,
  );
  const [htmlInput, setHtmlInput] = useState("");
  const [debouncedHtmlInput, setDebouncedHtmlInput] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  // Đang gửi "Lưu làm mẫu chấm điểm": khoá nút để bấm đôi không lưu hai mẫu.
  const [isSavingCase, setIsSavingCase] = useState(false);
  const savingCaseRef = useRef(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastRangeRef = useRef<Range | null>(null);

  const { htmlContent, outputFilename } = htmlData || {
    htmlContent: "",
    outputFilename: "",
  };
  const currentContent = isEditing ? editedContent : htmlContent;

  // Có kết quả convert mới (công ty khác) thì đồng bộ lại công ty của menu
  const dataCompany = htmlData?.company ?? null;
  useEffect(() => {
    setMenuCompany(dataCompany);
  }, [dataCompany, outputFilename]);

  // Đồng bộ nội dung vào preview bằng tay thay vì dangerouslySetInnerHTML.
  // React 19 so sánh prop dangerouslySetInnerHTML theo reference nên mọi
  // re-render sẽ ghi đè lại DOM, làm mất phần đang chỉnh sửa trực tiếp.
  useEffect(() => {
    const element = previewRef.current;
    if (!element || viewMode !== "preview" || isPreviewEditing) return;
    if (element.innerHTML !== currentContent) {
      element.innerHTML = currentContent;
    }
  }, [currentContent, viewMode, isPreviewEditing]);

  // Lưu lại selection cuối cùng nằm trong preview để các nút trên toolbar
  // vẫn áp dụng đúng vị trí sau khi mất focus.
  useEffect(() => {
    const handleSelectionChange = () => {
      const root = previewRef.current;
      if (!root) return;

      const selection = document.getSelection();
      if (!selection || selection.rangeCount === 0) return;

      const range = selection.getRangeAt(0);
      if (root.contains(range.commonAncestorContainer)) {
        lastRangeRef.current = range.cloneRange();
      }
    };

    document.addEventListener("selectionchange", handleSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", handleSelectionChange);
  }, []);

  const getActiveRange = useCallback((): Range | null => {
    const root = previewRef.current;
    if (!root) return null;

    const selection = document.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      if (root.contains(range.commonAncestorContainer)) return range;
    }

    const saved = lastRangeRef.current;
    if (saved && root.contains(saved.commonAncestorContainer)) return saved;

    return null;
  }, []);

  const applyRange = useCallback((range: Range) => {
    lastRangeRef.current = range.cloneRange();

    const selection = document.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    selection.addRange(range);
  }, []);

  // Trong lúc chỉnh sửa trực tiếp, DOM của preview mới là nội dung mới nhất
  const getLatestHtml = useCallback(() => {
    if (isPreviewEditing && previewRef.current) {
      return previewRef.current.innerHTML;
    }
    return currentContent;
  }, [isPreviewEditing, currentContent]);

  // Dọn dòng vừa sửa: gỡ span thừa trình duyệt tự bọc, bỏ <br> cuối span
  const handlePreviewInput = useCallback(() => {
    const root = previewRef.current;
    const selection = document.getSelection();
    if (!root || !selection || !selection.rangeCount) return;

    const node = selection.getRangeAt(0).startContainer;
    const element =
      node.nodeType === Node.ELEMENT_NODE
        ? (node as HTMLElement)
        : node.parentElement;
    const line =
      element?.closest<HTMLElement>(".awdiv") ??
      findTargetElement(element, root, []);
    if (!line || line === root || !root.contains(line)) return;

    // normalizeEditedLine tự giữ caret; đồng bộ lại lastRangeRef nếu có đổi DOM
    if (normalizeEditedLine(line) && selection.rangeCount) {
      lastRangeRef.current = selection.getRangeAt(0).cloneRange();
    }
  }, []);

  // Backspace/Delete qua ranh giới span: tự xoá để trình duyệt không bọc chữ
  // vào span mới làm dòng rớt xuống. React onBeforeInput không bắt được sự
  // kiện này nên dùng listener native.
  useEffect(() => {
    const root = previewRef.current;
    if (!root || !isPreviewEditing || viewMode !== "preview") return;

    const onBeforeInput = (event: Event) => {
      const { inputType } = event as InputEvent;
      const backward = inputType === "deleteContentBackward";
      const forward = inputType === "deleteContentForward";
      if (!backward && !forward) return;

      const selection = document.getSelection();
      if (!selection || !selection.rangeCount) return;
      const range = selection.getRangeAt(0);

      const next = range.collapsed
        ? deleteAcrossSpans(root, range, backward ? "backward" : "forward")
        : deleteSelectionAcrossSpans(root, range);
      if (!next) return;

      event.preventDefault();
      applyRange(next);
    };

    root.addEventListener("beforeinput", onBeforeInput);
    return () => root.removeEventListener("beforeinput", onBeforeInput);
  }, [isPreviewEditing, viewMode, applyRange]);

  // Click vào text dạng {{Key}} sẽ bôi đen trọn token
  const handlePreviewClick = useCallback(() => {
    const root = previewRef.current;
    if (!root) return;

    // Chờ trình duyệt đặt caret xong rồi mới mở rộng selection
    requestAnimationFrame(() => {
      const selection = document.getSelection();
      if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) {
        return;
      }

      const range = selection.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer)) return;

      const tokenRange = findTokenRangeAtCaret(
        root,
        range.startContainer,
        range.startOffset,
      );
      if (tokenRange) applyRange(tokenRange);
    });
  }, [applyRange]);

  // Chuột phải trong lúc chỉnh sửa trực tiếp sẽ mở danh sách key
  const handlePreviewContextMenu = useCallback(
    (event: React.MouseEvent) => {
      if (!isPreviewEditing) return;
      event.preventDefault();

      const root = previewRef.current;
      const caretRange = caretRangeFromPoint(event.clientX, event.clientY);
      const current = getActiveRange();

      // Nếu chuột phải ngay trên vùng đang bôi đen thì giữ nguyên vùng đó
      // để key được chèn thay thế cho phần đã chọn
      let insideSelection = false;
      if (current && !current.collapsed && caretRange) {
        try {
          insideSelection =
            current.comparePoint(
              caretRange.startContainer,
              caretRange.startOffset,
            ) === 0;
        } catch {
          insideSelection = false;
        }
      }

      if (
        !insideSelection &&
        caretRange &&
        root?.contains(caretRange.startContainer)
      ) {
        applyRange(caretRange);
      }

      setKeyMenu({ x: event.clientX, y: event.clientY });
    },
    [isPreviewEditing, applyRange, getActiveRange],
  );

  // Chèn {{key}} vào vị trí caret. Nếu vị trí đó chưa có element thì tạo
  // element mới dựa trên cấu trúc của span.awspan trước đó.
  const handleInsertKey = useCallback(
    (code: string) => {
      setKeyMenu(null);

      const root = previewRef.current;
      if (!root) return;

      const range = getActiveRange();
      if (!range) {
        alert("Vui lòng đặt con trỏ vào vị trí cần chèn key");
        return;
      }

      const token = `{{${code}}}`;
      const container = range.startContainer;
      const nextRange = document.createRange();

      // Chỗ autoKey chưa nhận diện (data-autokey="unknown"): thay cả span bằng key
      const unknownEl = (
        container.nodeType === Node.ELEMENT_NODE
          ? (container as Element)
          : container.parentElement
      )?.closest('[data-autokey="unknown"]');
      if (unknownEl && root.contains(unknownEl)) {
        const textNode = document.createTextNode(token);
        unknownEl.replaceWith(textNode);
        nextRange.setStartAfter(textNode);
        nextRange.collapse(true);
        applyRange(nextRange);
        return;
      }

      if (container.nodeType === Node.TEXT_NODE) {
        range.deleteContents();
        const textNode = document.createTextNode(token);
        range.insertNode(textNode);

        nextRange.setStartAfter(textNode);
        nextRange.collapse(true);
        applyRange(nextRange);
        return;
      }

      const block = container as HTMLElement;

      // Span đã có sẵn nhưng đang rỗng thì ghi thẳng vào span đó
      if (block.classList.contains("awspan") && !block.textContent) {
        block.textContent = token;

        nextRange.selectNodeContents(block);
        nextRange.collapse(false);
        applyRange(nextRange);
        return;
      }

      const template = findTemplateSpan(block, range.startOffset, root);

      const element = template
        ? (template.span.cloneNode(false) as HTMLElement)
        : document.createElement("span");

      if (!template) {
        element.className = "awspan";
      }

      element.textContent = token;

      if (template?.sameBlock) {
        // Đặt key ngay sau span mẫu trên cùng dòng
        const templateLeft = parseFloat(template.span.style.left) || 0;
        const templateWidth = pxToPt(
          template.span.getBoundingClientRect().width,
        );
        element.style.left = `${Math.round(templateLeft + templateWidth)}pt`;
      }

      block.insertBefore(element, block.childNodes[range.startOffset] ?? null);

      nextRange.selectNodeContents(element);
      nextRange.collapse(false);
      applyRange(nextRange);
    },
    [getActiveRange, applyRange],
  );

  // Debounce HTML input to improve performance
  useEffect(() => {
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    debounceTimeoutRef.current = setTimeout(() => {
      setDebouncedHtmlInput(htmlInput);
      setIsProcessing(false);
    }, 300); // 300ms debounce

    if (htmlInput !== debouncedHtmlInput) {
      setIsProcessing(true);
    }

    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [htmlInput, debouncedHtmlInput]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, []);

  const handleStartEdit = useCallback(() => {
    setEditedContent(htmlContent);
    setIsEditing(true);
    setViewMode("source");
  }, [htmlContent]);

  const handleStartPreviewEdit = useCallback(() => {
    setIsPreviewEditing(true);
  }, []);

  const handleSaveEdit = useCallback(() => {
    onSave(editedContent);
    setIsEditing(false);
  }, [editedContent, onSave]);

  const handleSavePreviewEdit = useCallback(() => {
    if (previewRef.current) {
      const newContent = stripAutoKeyMarks(previewRef.current.innerHTML);
      onSave(newContent);
    }
    setIsPreviewEditing(false);
  }, [onSave]);

  const handleCancelEdit = useCallback(() => {
    setEditedContent("");
    setIsEditing(false);
  }, []);

  const handleCancelPreviewEdit = useCallback(() => {
    if (previewRef.current) {
      previewRef.current.innerHTML = currentContent;
    }
    setIsPreviewEditing(false);
  }, [currentContent]);

  // HTML xuất ra: bỏ dấu autoKey rồi format lại phía server (không chạy modifyHtml/autoKey)
  const getExportHtml = async () => {
    const clean = stripAutoKeyMarks(getLatestHtml());
    try {
      const res = await fetch("/api/format-html", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ htmlContent: clean, formatOnly: true }),
      });
      return res.ok ? ((await res.json()).htmlContent as string) : clean;
    } catch {
      return clean;
    }
  };

  const handleDownload = async () => {
    const blob = new Blob([await getExportHtml()], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = outputFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Lưu HTML gốc + HTML đã sửa làm mẫu chấm điểm (eval case)
  const handleSaveEvalCase = async () => {
    if ((!htmlData?.rawHtml && !htmlData?.rawFile) || !htmlData.company) return;
    if (savingCaseRef.current) return;
    const html = getLatestHtml();
    const unknownCount = (html.match(/data-autokey="unknown"/g) ?? []).length;
    if (
      unknownCount > 0 &&
      !confirm(`Còn ${unknownCount} chỗ chưa gắn key, vẫn lưu?`)
    ) {
      return;
    }
    savingCaseRef.current = true;
    setIsSavingCase(true);
    try {
      const res = await fetch("/api/eval-case", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(htmlData.rawHtml ? { rawHtml: htmlData.rawHtml } : { rawFile: htmlData.rawFile }),
          finalHtml: stripAutoKeyMarks(html),
          company: htmlData.company,
          isAppendix: htmlData.isAppendix ?? false,
          sourceName: htmlData.sourceName ?? htmlData.outputFilename,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        alert(`Đã lưu mẫu: ${data.dir}`);
      } else {
        alert(saveCaseErrorMessage(data));
      }
    } catch (error) {
      alert(saveCaseErrorMessage({ details: error instanceof Error ? error.message : undefined }));
    } finally {
      savingCaseRef.current = false;
      setIsSavingCase(false);
    }
  };

  const handleCopyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(await getExportHtml());
      // Có thể thêm toast notification ở đây
    } catch (error) {
      console.error("Failed to copy to clipboard:", error);
    }
  };

  const handleTextAlign = (alignment: "left" | "center" | "right") => {
    const range = getActiveRange();
    if (!range) return;

    const targetElement = findTargetElement(
      range.commonAncestorContainer,
      previewRef.current,
    );

    if (targetElement) {
      targetElement.style.textAlign = alignment;
      targetElement.style.width = "240pt";
      if (targetElement.tagName === "SPAN") {
        targetElement.style.display = "inline-block";
      }
    }
  };

  // Di chuyển phần đang chọn theo trục left/top.
  // Khi selection trải qua nhiều dòng, các dòng đó được bọc vào một
  // div.awdiv để dịch chuyển cùng nhau thay vì làm lệch cả thẻ cha.
  const handleMove = (
    axis: "left" | "top",
    direction: "increase" | "decrease",
  ) => {
    const root = previewRef.current;
    if (!root) return false;

    const range = getActiveRange();
    if (!range) return false;

    const step = 5; // Bước tăng giảm 5pt mỗi lần
    const delta = direction === "increase" ? step : -step;

    const moveBy = (element: HTMLElement) => {
      const current = parseFloat(element.style.getPropertyValue(axis)) || 0;
      element.style.setProperty(axis, `${current + delta}pt`);
    };

    const lines = getSelectedLineNodes(range, root);

    if (lines) {
      const { parent, nodes } = lines;
      let wrapper: HTMLElement;

      if (
        parent.dataset.awwrap === "1" &&
        nodes.length === parent.childNodes.length
      ) {
        // Đã bọc ở lần nhấn trước, chỉ cộng dồn thêm offset
        wrapper = parent;
      } else {
        wrapper = document.createElement("div");
        wrapper.className = "awdiv";
        wrapper.dataset.awwrap = "1";
        wrapper.style.left = "0pt";
        wrapper.style.top = "0pt";

        parent.insertBefore(wrapper, nodes[0]);
        nodes.forEach((node) => wrapper.appendChild(node));
      }

      moveBy(wrapper);

      // Giữ lại vùng chọn để có thể nhấn di chuyển tiếp
      if (wrapper.firstChild && wrapper.lastChild) {
        const next = document.createRange();
        next.setStartBefore(wrapper.firstChild);
        next.setEndAfter(wrapper.lastChild);
        applyRange(next);
      }
      return;
    }

    const targetElement = findTargetElement(
      range.commonAncestorContainer,
      root,
    );
    if (!targetElement) return false;
    moveBy(targetElement);
  };

  const handleLeftPosition = (direction: "increase" | "decrease") =>
    handleMove("left", direction);

  const handleTopPosition = (direction: "increase" | "decrease") =>
    handleMove("top", direction);

  const handleBold = () => {
    const range = getActiveRange();
    if (!range) return;

    // Kiểm tra xem có text được chọn không
    if (range.collapsed) {
      // Nếu không có text được chọn, chỉ thông báo
      alert("Vui lòng chọn text để in đậm");
      return;
    }

    try {
      // Kiểm tra xem text đã được bao bởi thẻ <b> chưa
      const selectedContent = range.extractContents();
      const tempDiv = document.createElement("div");
      tempDiv.appendChild(selectedContent.cloneNode(true));

      // Kiểm tra xem nội dung đã có thẻ <b> chưa
      const hasBoldTag = tempDiv.querySelector("b") !== null;

      if (hasBoldTag) {
        // Nếu đã có thẻ <b>, loại bỏ nó
        const boldElements = tempDiv.querySelectorAll("b");
        boldElements.forEach((boldEl) => {
          const parent = boldEl.parentNode;
          if (parent) {
            while (boldEl.firstChild) {
              parent.insertBefore(boldEl.firstChild, boldEl);
            }
            parent.removeChild(boldEl);
          }
        });

        // Chèn nội dung đã loại bỏ thẻ <b>
        range.insertNode(
          tempDiv.firstChild ||
            document.createTextNode(tempDiv.textContent || ""),
        );
      } else {
        // Nếu chưa có thẻ <b>, tạo thẻ <b> mới
        const boldElement = document.createElement("b");

        // Chèn nội dung đã chọn vào thẻ <b>
        boldElement.appendChild(selectedContent);

        // Chèn thẻ <b> vào vị trí đã chọn
        range.insertNode(boldElement);
      }

      // Xóa selection sau khi xử lý
      document.getSelection()?.removeAllRanges();
      lastRangeRef.current = null;
    } catch (error) {
      console.error("Error applying bold formatting:", error);
      alert("Có lỗi khi áp dụng định dạng in đậm");
    }
  };

  const handleItalic = () => {
    const range = getActiveRange();
    if (!range) return;

    const targetElement = findTargetElement(
      range.commonAncestorContainer,
      previewRef.current,
      ["EM", "I"],
    );

    if (targetElement) {
      // Toggle italic
      const currentStyle = targetElement.style.fontStyle;
      targetElement.style.fontStyle =
        currentStyle === "italic" ? "normal" : "italic";
    }
  };

  const handleWidth = () => {
    const range = getActiveRange();
    if (!range) return;

    const targetElement = findTargetElement(
      range.commonAncestorContainer,
      previewRef.current,
    );

    if (targetElement) {
      // Lưu background cũ
      const originalBackground = "transparent";

      // Set default width and styles
      targetElement.style.width = "400pt";
      targetElement.style.whiteSpace = "pre-line";
      targetElement.style.lineHeight = "1.2";
      if (targetElement.tagName === "SPAN") {
        targetElement.style.display = "inline-block";
      }

      // Thêm background mờ tạm thời
      targetElement.style.backgroundColor = "rgba(59, 130, 246, 0.1)";
      targetElement.style.transition = "background-color 0.3s ease";

      // Xóa background sau 1.5 giây
      setTimeout(() => {
        targetElement.style.backgroundColor = originalBackground;
        // Xóa transition sau khi hoàn thành
        setTimeout(() => {
          targetElement.style.transition = "";
        }, 300);
      }, 1500);
    }
  };

  const handleCustomWidth = () => {
    const range = getActiveRange();
    if (!range) return;

    const widthValue = parseInt(customWidth);
    if (isNaN(widthValue) || widthValue <= 0) {
      alert("Vui lòng nhập giá trị độ rộng hợp lệ (số dương)");
      return;
    }

    const targetElement = findTargetElement(
      range.commonAncestorContainer,
      previewRef.current,
    );

    if (targetElement) {
      // Lưu background cũ
      const originalBackground = "transparent";

      // Set custom width and styles
      targetElement.style.width = `${widthValue}pt`;
      targetElement.style.whiteSpace = "pre-line";
      targetElement.style.lineHeight = "1.2";
      if (targetElement.tagName === "SPAN") {
        targetElement.style.display = "inline-block";
      }

      // Thêm background mờ tạm thời với màu khác để phân biệt
      targetElement.style.backgroundColor = "rgba(168, 85, 247, 0.15)"; // Màu tím nhạt
      targetElement.style.transition = "background-color 0.3s ease";

      // Xóa background sau 1.5 giây
      setTimeout(() => {
        targetElement.style.backgroundColor = originalBackground;
        // Xóa transition sau khi hoàn thành
        setTimeout(() => {
          targetElement.style.transition = "";
        }, 300);
      }, 1500);
    }
  };

  const handleWidthAdjust = (direction: "increase" | "decrease") => {
    const range = getActiveRange();
    if (!range) return false;

    const step = 2; // Bước tăng giảm 2pt mỗi lần

    const targetElement = findTargetElement(
      range.commonAncestorContainer,
      previewRef.current,
    );

    if (!targetElement) return false;

    // Lưu background cũ
    const originalBackground = "transparent";

    // Lấy giá trị width hiện tại, nếu chưa set thì đo từ chính thẻ đó
    const currentWidth =
      parseFloat(targetElement.style.width) ||
      Math.round(targetElement.getBoundingClientRect().width * 0.75);

    const newWidth =
      direction === "increase"
        ? currentWidth + step
        : Math.max(50, currentWidth - step); // Minimum width 50pt

    targetElement.style.width = `${newWidth}pt`;
    targetElement.style.whiteSpace = "pre-line";
    targetElement.style.lineHeight = "1.2";
    if (targetElement.tagName === "SPAN") {
      targetElement.style.display = "inline-block";
    }

    // Thêm background mờ tạm thời với màu khác nhau tùy theo hướng
    const backgroundColor =
      direction === "increase"
        ? "rgba(34, 197, 94, 0.15)" // Xanh lá nhạt cho tăng
        : "rgba(239, 68, 68, 0.15)"; // Đỏ nhạt cho giảm

    targetElement.style.backgroundColor = backgroundColor;
    targetElement.style.transition = "background-color 0.2s ease";

    // Xóa background sau 1 giây
    setTimeout(() => {
      targetElement.style.backgroundColor = originalBackground;
      // Xóa transition sau khi hoàn thành
      setTimeout(() => {
        targetElement.style.transition = "";
      }, 200);
    }, 1000);
  };

  const handleMergeSpans = () => {
    const range = getActiveRange();
    if (!range) {
      alert("Vui lòng đặt con trỏ chuột vào vị trí span cần gộp");
      return;
    }

    let currentElement: Node | null = range.startContainer;

    // Tìm thẻ span hiện tại
    if (currentElement.nodeType === Node.TEXT_NODE) {
      currentElement = currentElement.parentElement as Node;
    }

    // Đảm bảo đang ở trong một thẻ span
    while (currentElement && currentElement !== previewRef.current) {
      if ((currentElement as Element).tagName === "SPAN") {
        break;
      }
      currentElement = currentElement.parentElement as Node;
    }

    if (!currentElement || (currentElement as Element).tagName !== "SPAN") {
      alert("Vui lòng đặt con trỏ chuột trong một thẻ span");
      return;
    }

    const currentSpan = currentElement as HTMLElement;
    const parentDiv = currentSpan.parentElement;

    if (!parentDiv) {
      alert("Không tìm thấy thẻ cha chứa span");
      return;
    }

    // Lấy tất cả các thẻ span con của div cha
    const allSpans = Array.from(parentDiv.children).filter(
      (child) => child.tagName === "SPAN",
    ) as HTMLElement[];

    // Tìm vị trí của span hiện tại
    const currentIndex = allSpans.indexOf(currentSpan);
    if (currentIndex === -1) {
      alert("Không tìm thấy vị trí của span hiện tại");
      return;
    }

    // Lấy các span từ vị trí hiện tại trở đi
    const spansToMerge = allSpans.slice(currentIndex);

    if (spansToMerge.length <= 1) {
      alert("Không có span nào để gộp từ vị trí này");
      return;
    }

    try {
      // Gộp nội dung của tất cả các span
      const mergedStyles: { [key: string]: string } = {};

      spansToMerge.forEach((span, index) => {
        // Lấy style từ span đầu tiên làm style chính
        if (index === 0) {
          const inlineStyle = span.style;

          // Lưu các style quan trọng
          if (inlineStyle.width) mergedStyles.width = inlineStyle.width;
          if (inlineStyle.height) mergedStyles.height = inlineStyle.height;
          if (inlineStyle.left) mergedStyles.left = inlineStyle.left;
          if (inlineStyle.top) mergedStyles.top = inlineStyle.top;
          if (inlineStyle.position)
            mergedStyles.position = inlineStyle.position;
          if (inlineStyle.textAlign)
            mergedStyles.textAlign = inlineStyle.textAlign;
          if (inlineStyle.fontWeight)
            mergedStyles.fontWeight = inlineStyle.fontWeight;
          if (inlineStyle.fontStyle)
            mergedStyles.fontStyle = inlineStyle.fontStyle;
          if (inlineStyle.fontSize)
            mergedStyles.fontSize = inlineStyle.fontSize;
          if (inlineStyle.color) mergedStyles.color = inlineStyle.color;
          if (inlineStyle.backgroundColor)
            mergedStyles.backgroundColor = inlineStyle.backgroundColor;
          if (inlineStyle.whiteSpace)
            mergedStyles.whiteSpace = inlineStyle.whiteSpace;
          if (inlineStyle.lineHeight)
            mergedStyles.lineHeight = inlineStyle.lineHeight;
          if (inlineStyle.display) mergedStyles.display = inlineStyle.display;
        }
      });

      // Cập nhật nội dung cho span đầu tiên, mỗi chỗ nối chỉ còn một khoảng trắng
      const onlyText = spansToMerge.every((span) => span.children.length === 0);
      if (onlyText) {
        currentSpan.textContent = mergeSpanTexts(
          spansToMerge.map((span) => span.textContent ?? ""),
        );
      } else {
        for (let i = 1; i < spansToMerge.length; i++) {
          const prevTexts = getTextNodes(currentSpan);
          const nextTexts = getTextNodes(spansToMerge[i]);
          const prev = prevTexts[prevTexts.length - 1];
          const next = nextTexts[0];
          // Chuẩn hoá khoảng trắng hai bên chỗ nối, rồi chèn đúng một dấu cách
          if (prev) prev.data = prev.data.replace(/\s+$/, "");
          if (next) next.data = next.data.replace(/^\s+/, "");
          currentSpan.append(" ", ...Array.from(spansToMerge[i].childNodes));
        }
        const texts = getTextNodes(currentSpan);
        const tail = texts[texts.length - 1];
        if (tail) tail.data = tail.data.replace(/\s+$/, "");
        currentSpan.normalize();
      }

      // Áp dụng các style đã lưu
      Object.keys(mergedStyles).forEach((property) => {
        currentSpan.style.setProperty(property, mergedStyles[property]);
      });

      // Xóa các span còn lại
      for (let i = 1; i < spansToMerge.length; i++) {
        spansToMerge[i].remove();
      }

      // Đo độ rộng nội dung (không xuống dòng) rồi set width (pt) cho div cha.
      // Chỗ trống = mép phải awpage − mép trái thẻ span bắt đầu gộp; nội dung dài hơn
      // thì width = chỗ trống + white-space: pre-line.
      const prevWS = parentDiv.style.whiteSpace;
      parentDiv.style.whiteSpace = "nowrap";
      let measuredPx = 0;
      let startLeftPx = 0;
      try {
        const measureRange = document.createRange();
        measureRange.selectNodeContents(parentDiv);
        measuredPx = measureRange.getBoundingClientRect().width;
        // Đo khi chưa xuống dòng: span nhiều dòng có khung bao bắt đầu từ mép div
        startLeftPx = currentSpan.getBoundingClientRect().left;
      } finally {
        parentDiv.style.whiteSpace = prevWS;
      }
      if (measuredPx > 0) {
        const page = parentDiv.closest(".awpage");
        const maxPt = page
          ? pxToPt(
              page.getBoundingClientRect().right - startLeftPx,
            )
          : Infinity;
        const plan = mergeWidthPlan(measuredPx, parentDiv.style.width, maxPt);
        if (plan.width !== null) {
          parentDiv.style.width = `${plan.width}pt`;
          setCustomWidth(String(plan.width));
        }
        if (plan.wrap) parentDiv.style.whiteSpace = "pre-line";
      }

      // Đặt con trỏ chuột vào cuối span đã gộp
      const newRange = document.createRange();
      newRange.selectNodeContents(currentSpan);
      newRange.collapse(false); // Đặt con trỏ ở cuối
      applyRange(newRange);
    } catch (error) {
      console.error("Error merging spans:", error);
      alert("Có lỗi khi gộp các thẻ span, vui lòng thử lại");
    }
  };

  // Handle border toggle
  const handleToggleBorder = useCallback(() => {
    const range = getActiveRange();
    if (!range) return;

    const targetElement = findTargetElement(
      range.commonAncestorContainer,
      previewRef.current,
    );

    if (targetElement) {
      const currentBorder = targetElement.style.border;
      const borderWidthValue = parseInt(borderWidth) || 1;

      if (currentBorder) {
        // Remove border
        targetElement.style.border = "";
        targetElement.style.backgroundColor = "";
      } else {
        // Add border
        targetElement.style.border = `${borderWidthValue}px solid #333`;
        targetElement.style.backgroundColor = "rgba(59, 130, 246, 0.05)";
      }
    }
  }, [borderWidth, getActiveRange]);

  // Đặt cỡ chữ (pt) cho các span trong vùng chọn; trả false khi không làm gì để HoldButton dừng lặp
  const applyFontSize = useCallback(
    (pt: number): boolean => {
      const root = previewRef.current;
      const range = getActiveRange();
      if (!root || !range) return false;

      const targets = getFontSizeTargets(range, root);
      if (!targets.length) return false;

      // Giữ lại range cũ rồi chọn lại sau khi đổi style
      const saved = range.cloneRange();
      targets.forEach((el) => {
        el.style.fontSize = `${pt}pt`;
      });
      applyRange(saved);
      return true;
    },
    [getActiveRange, applyRange],
  );

  const handleCustomFontSize = useCallback(() => {
    const pt = clampFontSizePt(parseFloat(fontSize));
    if (pt === null) {
      alert("Vui lòng nhập cỡ chữ hợp lệ (4–72pt)");
      return;
    }
    if (applyFontSize(pt)) setFontSize(pt.toString());
  }, [fontSize, applyFontSize]);

  // Tăng/giảm 0.5pt cho từng phần tử đích theo cỡ riêng; ô số lấy theo đích đầu tiên
  const handleFontSizeStep = useCallback(
    (direction: "increase" | "decrease"): boolean => {
      const root = previewRef.current;
      const range = getActiveRange();
      if (!root || !range) return false;

      const targets = getFontSizeTargets(range, root);
      if (!targets.length) return false;

      const saved = range.cloneRange();
      const changed = stepFontSizes(targets, direction === "increase" ? 0.5 : -0.5);
      applyRange(saved);
      setFontSize(readFontSizePt(targets[0]).toString());
      return changed;
    },
    [getActiveRange, applyRange],
  );

  const handleHtmlInputSave = useCallback(() => {
    const trimmedInput = debouncedHtmlInput.trim();
    if (!trimmedInput) {
      alert("Vui lòng nhập nội dung HTML");
      return;
    }

    // Show processing state for large content
    if (trimmedInput.length > 10000) {
      setIsProcessing(true);
    }

    // Use requestAnimationFrame for better performance with large HTML
    requestAnimationFrame(() => {
      try {
        onSave(trimmedInput);
        setHtmlInput("");
        setDebouncedHtmlInput("");
        setShowHtmlInput(false);
        setIsProcessing(false);
      } catch (error) {
        console.error("Error processing HTML:", error);
        alert("Có lỗi khi xử lý HTML. Vui lòng thử lại.");
        setIsProcessing(false);
      }
    });
  }, [debouncedHtmlInput, onSave]);

  const handleFileUpload = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      setIsProcessing(true);

      try {
        if (file.type === "text/html" || file.name.endsWith(".html")) {
          // Đọc file HTML
          const text = await file.text();

          // Use requestAnimationFrame for large files
          if (text.length > 50000) {
            requestAnimationFrame(() => {
              onSave(text);
              setIsProcessing(false);
            });
          } else {
            onSave(text);
            setIsProcessing(false);
          }
        } else if (file.name.endsWith(".docx")) {
          // Gửi file DOCX để convert
          const formData = new FormData();
          formData.append("file", file);

          const response = await fetch("/api/convert", {
            method: "POST",
            body: formData,
          });

          if (response.ok) {
            const data = await response.json();
            onSave(data.htmlContent);
          } else {
            throw new Error("Conversion failed");
          }
          setIsProcessing(false);
        } else {
          alert("Chỉ hỗ trợ file HTML (.html) và Word (.docx)");
          setIsProcessing(false);
        }
      } catch (error) {
        console.error("Error processing file:", error);
        alert("Có lỗi khi xử lý file. Vui lòng thử lại.");
        setIsProcessing(false);
      }

      // Reset input
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    [onSave],
  );

  // Memoize content length check for performance indicators
  const contentStats = useMemo(() => {
    const content = currentContent || "";
    const length = content.length;
    const isLarge = length > 50000;
    const isVeryLarge = length > 200000;

    return {
      length,
      isLarge,
      isVeryLarge,
      formattedSize:
        length > 1000 ? `${Math.round(length / 1000)}KB` : `${length} chars`,
    };
  }, [currentContent]);

  // Optimize HTML input change handler
  const handleHtmlInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const value = e.target.value;
      setHtmlInput(value);
    },
    [],
  );

  if (!htmlData) {
    return null;
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            {viewMode === "preview" ? (
              <Eye className="h-5 w-5" />
            ) : (
              <EyeOff className="h-5 w-5" />
            )}
            HTML Result: {outputFilename}
            {contentStats.isLarge && (
              <span className="text-xs text-orange-600 ml-2">
                ({contentStats.formattedSize})
              </span>
            )}
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowHtmlInput(!showHtmlInput)}
              disabled={isEditing || isPreviewEditing}
            >
              <Code className="h-4 w-4 mr-1" />
              Nhập HTML
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isEditing || isPreviewEditing}
            >
              <Upload className="h-4 w-4 mr-1" />
              Tải file
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setViewMode(viewMode === "preview" ? "source" : "preview")
              }
              disabled={isEditing || isPreviewEditing}
            >
              {viewMode === "preview" ? (
                <>
                  <EyeOff className="h-4 w-4 mr-1" />
                  Source
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4 mr-1" />
                  Preview
                </>
              )}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".html,.docx"
          onChange={handleFileUpload}
          className="hidden"
        />

        {/* HTML Input Section */}
        {showHtmlInput && (
          <div className="space-y-2 p-4 bg-gray-50 rounded-lg border">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">
                Nhập HTML trực tiếp:
              </label>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowHtmlInput(false)}
              >
                ✕
              </Button>
            </div>
            <div className="relative">
              <Textarea
                value={htmlInput}
                onChange={handleHtmlInputChange}
                className="font-mono text-sm min-h-[200px]"
                placeholder="Nhập mã HTML của bạn vào đây..."
                disabled={isProcessing}
              />
              {isProcessing && (
                <div className="absolute inset-0 bg-white/50 flex items-center justify-center rounded">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <div className="animate-spin h-4 w-4 border-2 border-blue-500 border-t-transparent rounded-full"></div>
                    Đang xử lý...
                  </div>
                </div>
              )}
              {htmlInput.length > 10000 && (
                <div className="absolute top-2 right-2 text-xs text-orange-600 bg-white px-2 py-1 rounded shadow">
                  {Math.round(htmlInput.length / 1000)}KB
                </div>
              )}
            </div>
            {htmlInput.length > 100000 && (
              <div className="text-xs text-amber-600 bg-amber-50 p-2 rounded border border-amber-200">
                ⚠️ <strong>Nội dung lớn:</strong> HTML có kích thước lớn (
                {Math.round(htmlInput.length / 1000)}KB) có thể làm chậm trình
                duyệt. Khuyến nghị chia nhỏ nội dung hoặc sử dụng chế độ Source
                để chỉnh sửa.
              </div>
            )}
            <div className="flex gap-2">
              <Button
                onClick={handleHtmlInputSave}
                size="sm"
                disabled={isProcessing || !debouncedHtmlInput.trim()}
              >
                <Save className="h-4 w-4 mr-1" />
                {isProcessing ? "Đang xử lý..." : "Áp dụng HTML"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setHtmlInput("");
                  setDebouncedHtmlInput("");
                  setShowHtmlInput(false);
                }}
                disabled={isProcessing}
              >
                Hủy
              </Button>
            </div>
          </div>
        )}

        {viewMode === "preview" ? (
          <div className="space-y-2">
            {contentStats.isVeryLarge && (
              <div className="text-xs text-red-600 bg-red-50 p-2 rounded border border-red-200">
                ⚠️ <strong>Cảnh báo:</strong> Nội dung rất lớn (
                {contentStats.formattedSize}). Chế độ Preview có thể chậm.
                Khuyến nghị sử dụng chế độ Source để chỉnh sửa.
              </div>
            )}
            {isPreviewEditing && (
              <>
                <div className="flex items-center justify-between p-2 bg-blue-50 rounded border border-blue-200">
                  <span className="text-sm text-blue-700 font-medium">
                    🖊️ Đang chỉnh sửa trực tiếp - Nhấp vào nội dung để chỉnh sửa
                  </span>
                </div>

                {/* Formatting Toolbar */}
                <div className="flex items-center gap-1 p-2 bg-gray-50 rounded border flex-wrap">
                  <span className="text-xs text-gray-600 mr-2">Căn lề:</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onMouseDown={keepSelection}
                    onClick={() => handleTextAlign("left")}
                    className="h-8 w-8 p-0"
                    title="Căn trái"
                  >
                    <AlignLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onMouseDown={keepSelection}
                    onClick={() => handleTextAlign("center")}
                    className="h-8 w-8 p-0"
                    title="Căn giữa"
                  >
                    <AlignCenter className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onMouseDown={keepSelection}
                    onClick={() => handleTextAlign("right")}
                    className="h-8 w-8 p-0"
                    title="Căn phải"
                  >
                    <AlignRight className="h-4 w-4" />
                  </Button>

                  {/* Separator */}
                  <div className="h-6 w-px bg-gray-300 mx-1"></div>

                  <span className="text-xs text-gray-600 mr-2">Vị trí:</span>
                  <HoldButton
                    variant="ghost"
                    size="sm"
                    action={() => handleLeftPosition("decrease")}
                    className="h-8 w-8 p-0"
                    title="Di chuyển trái (-5pt)"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </HoldButton>
                  <HoldButton
                    variant="ghost"
                    size="sm"
                    action={() => handleLeftPosition("increase")}
                    className="h-8 w-8 p-0"
                    title="Di chuyển phải (+5pt)"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </HoldButton>
                  <HoldButton
                    variant="ghost"
                    size="sm"
                    action={() => handleTopPosition("decrease")}
                    className="h-8 w-8 p-0"
                    title="Di chuyển lên (-5pt)"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </HoldButton>
                  <HoldButton
                    variant="ghost"
                    size="sm"
                    action={() => handleTopPosition("increase")}
                    className="h-8 w-8 p-0"
                    title="Di chuyển xuống (+5pt)"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </HoldButton>

                  {/* Separator */}
                  <div className="h-6 w-px bg-gray-300 mx-1"></div>

                  <span className="text-xs text-gray-600 mr-2">Định dạng:</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onMouseDown={keepSelection}
                    onClick={handleBold}
                    className="h-8 w-8 p-0"
                    title="In đậm (Bold)"
                  >
                    <Bold className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onMouseDown={keepSelection}
                    onClick={handleItalic}
                    className="h-8 w-8 p-0"
                    title="In nghiêng (Italic)"
                  >
                    <Italic className="h-4 w-4" />
                  </Button>

                  {/* Separator */}
                  <div className="h-6 w-px bg-gray-300 mx-1"></div>

                  <span className="text-xs text-gray-600 mr-2">Cỡ chữ:</span>
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      step="0.5"
                      min="4"
                      max="72"
                      value={fontSize}
                      onChange={(e) => setFontSize(e.target.value)}
                      className="h-8 w-16 text-xs"
                      placeholder="13"
                      title="Nhập cỡ chữ (pt)"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onMouseDown={keepSelection}
                      onClick={handleCustomFontSize}
                      className="h-8 px-2"
                      title="Áp dụng cỡ chữ"
                    >
                      Áp dụng
                    </Button>
                  </div>
                  <HoldButton
                    variant="ghost"
                    size="sm"
                    action={() =>
                      handleFontSizeStep("decrease") ? undefined : false
                    }
                    className="h-8 w-8 p-0"
                    title="Giảm cỡ chữ (-0.5pt)"
                  >
                    <Minus className="h-4 w-4" />
                  </HoldButton>
                  <HoldButton
                    variant="ghost"
                    size="sm"
                    action={() =>
                      handleFontSizeStep("increase") ? undefined : false
                    }
                    className="h-8 w-8 p-0"
                    title="Tăng cỡ chữ (+0.5pt)"
                  >
                    <Plus className="h-4 w-4" />
                  </HoldButton>

                  {/* Separator */}
                  <div className="h-6 w-px bg-gray-300 mx-1"></div>

                  <span className="text-xs text-gray-600 mr-2">Độ rộng:</span>
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      value={customWidth}
                      onChange={(e) => setCustomWidth(e.target.value)}
                      className="h-8 w-16 text-xs"
                      placeholder="400"
                      min="1"
                      title="Nhập độ rộng (pt)"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onMouseDown={keepSelection}
                      onClick={handleCustomWidth}
                      className="h-8 px-2"
                      title="Áp dụng độ rộng tùy chỉnh"
                    >
                      Áp dụng
                    </Button>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onMouseDown={keepSelection}
                    onClick={handleWidth}
                    className="h-8 px-2"
                    title="Đặt độ rộng mặc định (400pt)"
                  >
                    <Maximize2 className="h-4 w-4 mr-1" />
                    400pt
                  </Button>
                  <HoldButton
                    variant="ghost"
                    size="sm"
                    action={() => handleWidthAdjust("decrease")}
                    className="h-8 w-8 p-0"
                    title="Giảm độ rộng (-2pt)"
                  >
                    <Minus className="h-4 w-4" />
                  </HoldButton>
                  <HoldButton
                    variant="ghost"
                    size="sm"
                    action={() => handleWidthAdjust("increase")}
                    className="h-8 w-8 p-0"
                    title="Tăng độ rộng (+2pt)"
                  >
                    <Plus className="h-4 w-4" />
                  </HoldButton>

                  {/* Separator */}
                  <div className="h-6 w-px bg-gray-300 mx-1"></div>

                  <span className="text-xs text-gray-600 mr-2">Border:</span>
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      value={borderWidth}
                      onChange={(e) => setBorderWidth(e.target.value)}
                      className="h-8 w-12 text-xs"
                      placeholder="1"
                      min="1"
                      max="10"
                      title="Độ dày border (px)"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onMouseDown={keepSelection}
                      onClick={handleToggleBorder}
                      className="h-8 px-2"
                      title="Bật/tắt border cho thẻ được chọn"
                    >
                      <Square className="h-4 w-4 mr-1" />
                      Border
                    </Button>
                  </div>

                  {/* Separator */}
                  <div className="h-6 w-px bg-gray-300 mx-1"></div>

                  <span className="text-xs text-gray-600 mr-2">Gộp:</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onMouseDown={keepSelection}
                    onClick={handleMergeSpans}
                    className="h-8 px-2"
                    title="Gộp các thẻ span từ vị trí hiện tại trở đi"
                  >
                    <Merge className="h-4 w-4 mr-1" />
                    Gộp span
                  </Button>
                </div>
              </>
            )}
            {htmlData?.autoKeyReport && (
              <AutoKeyBar
                report={htmlData.autoKeyReport}
                previewRef={previewRef}
                hidden={marksHidden}
                onToggleHidden={() => setMarksHidden((v) => !v)}
              />
            )}
            <style>{AUTOKEY_CSS}</style>
            <div
              ref={previewRef}
              className={`autokey-preview ${
                marksHidden ? "autokey-hidden" : ""
              } border rounded-lg p-4 bg-white min-h-[400px] max-h-[900px] overflow-auto ${
                isPreviewEditing
                  ? "outline-2 outline-blue-300 outline-dashed"
                  : ""
              }`}
              contentEditable={isPreviewEditing}
              suppressContentEditableWarning={true}
              onClick={handlePreviewClick}
              onContextMenu={handlePreviewContextMenu}
              onInput={handlePreviewInput}
              style={{
                cursor: isPreviewEditing ? "text" : "default",
              }}
            />
            {keyMenu && (
              <KeyContextMenu
                x={keyMenu.x}
                y={keyMenu.y}
                company={menuCompany}
                onCompanyChange={setMenuCompany}
                onSelect={handleInsertKey}
                onClose={() => setKeyMenu(null)}
              />
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">HTML Source Code:</label>
              {!!htmlContent && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCopyToClipboard}
                >
                  <Copy className="h-4 w-4 mr-1" />
                  Copy
                </Button>
              )}
            </div>
            <Textarea
              value={isEditing ? editedContent : htmlContent}
              onChange={(e) => setEditedContent(e.target.value)}
              className="font-mono text-sm min-h-[400px] max-h-[600px]"
              placeholder="HTML content..."
              readOnly={!isEditing}
            />
          </div>
        )}
      </CardContent>

      <CardFooter className="flex justify-between">
        <div className="flex gap-2">
          {!isEditing && !isPreviewEditing ? (
            <>
              {viewMode === "preview" && (
                <Button variant="outline" onClick={handleStartPreviewEdit}>
                  <Edit className="h-4 w-4 mr-1" />
                  Chỉnh sửa trực tiếp
                </Button>
              )}
              <Button variant="outline" onClick={handleStartEdit}>
                Chỉnh sửa code
              </Button>
              <Button variant="outline" onClick={handleDownload}>
                <Download className="h-4 w-4 mr-1" />
                Download
              </Button>
              <Button
                variant="outline"
                onClick={handleSaveEvalCase}
                disabled={
                  isSavingCase ||
                  (!htmlData?.rawHtml && !htmlData?.rawFile) ||
                  !htmlData?.company
                }
                title={
                  (!htmlData?.rawHtml && !htmlData?.rawFile) || !htmlData?.company
                    ? "Chỉ lưu được mẫu vừa convert hoặc vừa nhập HTML"
                    : undefined
                }
              >
                <FlaskConical className="h-4 w-4 mr-1" />
                {isSavingCase ? "Đang lưu mẫu..." : "Lưu làm mẫu chấm điểm"}
              </Button>
            </>
          ) : isPreviewEditing ? (
            <>
              <Button onClick={handleSavePreviewEdit}>
                <Save className="h-4 w-4 mr-1" />
                Lưu
              </Button>
              <Button variant="outline" onClick={handleCancelPreviewEdit}>
                Hủy
              </Button>
            </>
          ) : (
            <>
              <Button onClick={handleSaveEdit}>
                <Save className="h-4 w-4 mr-1" />
                Lưu
              </Button>
              <Button variant="outline" onClick={handleCancelEdit}>
                Hủy
              </Button>
            </>
          )}
        </div>

        <Button
          variant="destructive"
          onClick={onDelete}
          disabled={isEditing || isPreviewEditing}
        >
          <Trash2 className="h-4 w-4 mr-1" />
          Xóa
        </Button>
      </CardFooter>
    </Card>
  );
}
