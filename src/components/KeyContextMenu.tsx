"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { CompanySelect } from "@/components/CompanySelect";
import { getTemplateKeys } from "@/lib/keyTemplate";
import type { Company } from "@/lib/keyTemplate";

const MENU_WIDTH = 320;
const MENU_HEIGHT = 360;

interface KeyContextMenuProps {
  x: number;
  y: number;
  company: Company | null;
  onCompanyChange: (company: Company) => void;
  onSelect: (code: string) => void;
  onClose: () => void;
}

export function KeyContextMenu({
  x,
  y,
  company,
  onCompanyChange,
  onSelect,
  onClose,
}: KeyContextMenuProps) {
  const [query, setQuery] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const filteredKeys = useMemo(() => {
    if (!company) return [];
    const templateKeys = getTemplateKeys(company);
    const keyword = query.trim().toLowerCase();
    if (!keyword) return templateKeys;

    return templateKeys.filter(
      (item) =>
        item.code.toLowerCase().includes(keyword) ||
        item.name.toLowerCase().includes(keyword)
    );
  }, [query, company]);

  // Không để menu tràn ra ngoài viewport
  const left = Math.max(8, Math.min(x, window.innerWidth - MENU_WIDTH - 8));
  const top = Math.max(8, Math.min(y, window.innerHeight - MENU_HEIGHT - 8));

  return (
    <div
      ref={menuRef}
      className="fixed z-50 flex flex-col rounded-md border bg-white shadow-lg"
      style={{ left, top, width: MENU_WIDTH, maxHeight: MENU_HEIGHT }}
    >
      {!company && (
        <div className="p-2 border-b">
          <CompanySelect
            id="key-menu-company"
            value={company}
            onChange={(c) => {
              if (c) onCompanyChange(c);
            }}
          />
        </div>
      )}
      <div className="p-2 border-b">
        <Input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-8 text-xs"
          placeholder="Tìm key theo mã hoặc tên..."
          disabled={!company}
        />
      </div>

      <div className="overflow-auto py-1">
        {!company ? (
          <div className="px-3 py-2 text-xs text-gray-500">
            Vui lòng chọn công ty để xem danh sách key
          </div>
        ) : filteredKeys.length === 0 ? (
          <div className="px-3 py-2 text-xs text-gray-500">
            Không tìm thấy key phù hợp
          </div>
        ) : (
          filteredKeys.map((item) => (
            <button
              key={item.code}
              type="button"
              // Giữ caret trong preview khi bấm chọn key
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelect(item.code)}
              className="w-full px-3 py-1.5 text-left hover:bg-blue-50"
            >
              <div className="text-xs font-medium text-gray-800">
                {item.name}
              </div>
              <div className="text-[11px] font-mono text-gray-500">
                {`{{${item.code}}}`}
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
