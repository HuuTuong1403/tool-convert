import { NextRequest, NextResponse } from "next/server";
import { modifyHtml } from "@/lib/modifyHtml";
import { formatHtml } from "@/lib/formatHtml";

export async function POST(request: NextRequest) {
  try {
    const { htmlContent } = await request.json();

    if (!htmlContent || typeof htmlContent !== "string") {
      return NextResponse.json(
        { error: "No HTML content provided" },
        { status: 400 }
      );
    }

    const formattedHtml = formatHtml(modifyHtml(htmlContent));

    return NextResponse.json({
      message: "HTML formatted successfully",
      htmlContent: formattedHtml,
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
