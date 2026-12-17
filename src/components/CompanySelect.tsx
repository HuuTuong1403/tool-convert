"use client";

import { COMPANIES, COMPANY_LABELS, isCompany } from "@/lib/keyTemplate";
import type { Company } from "@/lib/keyTemplate";

interface CompanySelectProps {
  value: Company | null;
  onChange: (value: Company | null) => void;
  id?: string;
}

// Ô chọn công ty (bắt buộc chọn, không có giá trị mặc định)
export function CompanySelect({
  value,
  onChange,
  id = "company-select",
}: CompanySelectProps) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm font-medium text-gray-700">
        Công ty:
      </label>
      <select
        id={id}
        value={value ?? ""}
        onChange={(e) =>
          onChange(isCompany(e.target.value) ? e.target.value : null)
        }
        className="h-9 rounded-md border border-input bg-white px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <option value="">-- Chọn công ty --</option>
        {COMPANIES.map((c) => (
          <option key={c} value={c}>
            {COMPANY_LABELS[c]}
          </option>
        ))}
      </select>
    </div>
  );
}
