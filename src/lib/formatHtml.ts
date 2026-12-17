import pretty from "pretty";

export const formatHtml = (html: string): string => pretty(html, { ocd: true });
