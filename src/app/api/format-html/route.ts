import { NextRequest, NextResponse } from "next/server";
import { formatHtml } from "@/lib/formatHtml";
import { processHtml } from "@/lib/autoKey/pipeline";

export async function POST(request: NextRequest) {
  try {
    const { htmlContent, isAppendix, formatOnly } = await request.json();

    if (!htmlContent || typeof htmlContent !== "string") {
      return NextResponse.json(
        { error: "No HTML content provided" },
        { status: 400 }
      );
    }

    // formatOnly: chỉ format lại HTML (dùng cho HTML lấy từ preview), không chạy modifyHtml/autoKey
    if (formatOnly === true) {
      return NextResponse.json({ htmlContent: formatHtml(htmlContent) });
    }

    const { htmlContent: formattedHtml, autoKeyReport } = await processHtml(
      htmlContent,
      { isAppendix: isAppendix === true }
    );

    return NextResponse.json({
      message: "HTML formatted successfully",
      htmlContent: formattedHtml,
      autoKeyReport,
    });
  } catch (error) {
    console.error("Format HTML error:", error);
    return NextResponse.json(
      {
        error: "Failed to format HTML",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
