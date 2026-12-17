import rawKeys from "../../key_template.json";

export interface TemplateKey {
  code: string;
  name: string;
}

export const templateKeys = rawKeys as TemplateKey[];
