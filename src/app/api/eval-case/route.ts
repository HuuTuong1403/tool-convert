import { NextRequest, NextResponse } from "next/server";
import { isCompany } from "@/lib/keyTemplate";
import { readUploadedRaw, saveCase } from "@/lib/autoKey/eval/cases";

// HTML thô lấy từ `rawHtml` (luồng dán HTML) hoặc `rawFile` (tên file HTML thô /api/convert đã lưu trong uploads/).
export async function POST(request: NextRequest) {
  try {
    const { rawHtml: rawInput, rawFile, finalHtml, company, isAppendix, sourceName } = await request.json();

    if (!isCompany(company)) {
      return NextResponse.json(
        { error: "Vui lòng chọn công ty (acacy | spiral)" },
        { status: 400 }
      );
    }

    let rawHtml: string | null = typeof rawInput === "string" && rawInput ? rawInput : null;
    if (!rawHtml && rawFile !== undefined) {
      rawHtml = typeof rawFile === "string" ? readUploadedRaw(rawFile) : null;
      if (rawHtml === null) {
        return NextResponse.json(
          { error: "File HTML gốc không hợp lệ hoặc không còn trong uploads/" },
          { status: 400 }
        );
      }
    }
    if (!rawHtml || typeof finalHtml !== "string" || !finalHtml) {
      return NextResponse.json({ error: "Thiếu HTML để lưu mẫu" }, { status: 400 });
    }

    try {
      const dir = saveCase({
        rawHtml,
        finalHtml,
        company,
        isAppendix: isAppendix === true,
        sourceName: typeof sourceName === "string" ? sourceName : "",
      });
      return NextResponse.json({ dir });
    } catch (error) {
      return NextResponse.json(
        {
          error: "Không lưu được mẫu",
          details: error instanceof Error ? error.message : "Unknown error",
        },
        { status: 500 }
      );
    }
  } catch (error) {
    return NextResponse.json(
      {
        error: "Dữ liệu gửi lên không hợp lệ",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 400 }
    );
  }
}
