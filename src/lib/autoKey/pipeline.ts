import { autoKey } from "@/lib/autoKey";
import type { AutoKeyReport } from "@/lib/autoKey/types";
import type { Company } from "@/lib/keyTemplate";
import { formatHtml } from "@/lib/formatHtml";
import { modifyHtml } from "@/lib/modifyHtml";

/**
 * Luồng xử lý HTML dùng chung cho các route: modifyHtml -> autoKey -> formatHtml.
 * autoKey lỗi thì không làm hỏng convert: dùng HTML của modifyHtml, report là null.
 * Chỉ dùng phía server (modifyHtml dùng node-html-parser).
 */
export async function processHtml(
  raw: string,
  opts: { isAppendix: boolean; company: Company },
): Promise<{ htmlContent: string; autoKeyReport: AutoKeyReport | null }> {
  const modified = modifyHtml(raw);
  try {
    const { html, report } = await autoKey(modified, { isAppendix: opts.isAppendix, company: opts.company });
    return { htmlContent: formatHtml(html), autoKeyReport: report };
  } catch (error) {
    console.error("autoKey error:", error);
    return { htmlContent: formatHtml(modified), autoKeyReport: null };
  }
}
