import rawKeys from "../../key_template.json";
import acacyKeys from "../../keys/acacy.json";
import spiralKeys from "../../keys/spiral.json";

export interface TemplateKey {
  code: string;
  name: string;
}

export const COMPANIES = ["acacy", "spiral"] as const;
export type Company = (typeof COMPANIES)[number];

export const COMPANY_LABELS: Record<Company, string> = {
  acacy: "Acacy",
  spiral: "Spiral",
};

export function isCompany(v: unknown): v is Company {
  return typeof v === "string" && (COMPANIES as readonly string[]).includes(v);
}

const KEYS_BY_COMPANY: Record<Company, TemplateKey[]> = {
  acacy: acacyKeys as TemplateKey[],
  spiral: spiralKeys as TemplateKey[],
};

export function getTemplateKeys(company: Company): TemplateKey[] {
  return KEYS_BY_COMPANY[company];
}

// Tạm giữ cho code cũ, sẽ bỏ ở Task 4
export const templateKeys = rawKeys as TemplateKey[];
