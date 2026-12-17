import { basename, join } from "path";
import { readFile, writeFile } from "fs/promises";
import { NextRequest, NextResponse } from "next/server";
import {
  Configuration,
  ConvertApi,
  ConvertDocumentRequest,
  ConvertSettings,
  DeleteFileRequest,
  DownloadFileRequest,
  FileApi,
  UploadFileRequest,
} from "groupdocs-conversion-cloud";
import { isCompany } from "@/lib/keyTemplate";
import { processHtml } from "@/lib/autoKey/pipeline";

export async function POST(request: NextRequest) {
  try {
    const { filename, isAppendix, company } = await request.json();

    if (!filename) {
      return NextResponse.json(
        { error: "No filename provided" },
        { status: 400 }
      );
    }

    if (!isCompany(company)) {
      return NextResponse.json(
        { error: "Vui lòng chọn công ty (acacy | spiral)" },
        { status: 400 }
      );
    }

    const inputPath = join(process.cwd(), "uploads", filename);
    const outputFilename = filename.replace(/\.(docx?|DOC(X)?)$/i, ".html");

    // Kiểm tra file input có tồn tại không
    try {
      await readFile(inputPath);
    } catch {
      return NextResponse.json(
        { error: "Input file not found" },
        { status: 404 }
      );
    }

    // Cấu hình GroupDocs Cloud API
    // Lưu ý: Trong production, đặt API credentials trong environment variables
    const clientId = process.env.GROUPDOCS_CLIENT_ID || "your-client-id";
    const clientSecret =
      process.env.GROUPDOCS_CLIENT_SECRET || "your-client-secret";

    if (
      clientId === "your-client-id" ||
      clientSecret === "your-client-secret"
    ) {
      return NextResponse.json(
        {
          error:
            "GroupDocs API credentials not configured. Please set GROUPDOCS_CLIENT_ID and GROUPDOCS_CLIENT_SECRET environment variables.",
          details:
            "Visit https://dashboard.groupdocs.cloud to get your API credentials",
        },
        { status: 500 }
      );
    }

    // Khởi tạo API instances
    const config = new Configuration(clientId, clientSecret);
    config.apiBaseUrl = "https://api.groupdocs.cloud";

    const fileApi = FileApi.fromConfig(config);
    const convertApi = ConvertApi.fromConfig(config);

    // Upload file lên GroupDocs Cloud Storage
    const fileBuffer = await readFile(inputPath);
    const uploadRequest = new UploadFileRequest(filename, fileBuffer);
    await fileApi.uploadFile(uploadRequest);

    // Cấu hình conversion settings
    const settings = new ConvertSettings();
    settings.filePath = filename;
    settings.format = "html";
    settings.outputPath = outputFilename;

    // Thực hiện conversion
    const convertRequest = new ConvertDocumentRequest(settings);
    await convertApi.convertDocument(convertRequest);

    // Download file đã convert từ cloud
    const downloadRequest = new DownloadFileRequest(outputFilename);
    const downloadResponse = await fileApi.downloadFile(downloadRequest);

    // Chuyển đổi buffer thành string
    const htmlContent = downloadResponse.toString("utf-8");

    // Lưu file HTML locally (optional)
    const outputPath = join(process.cwd(), "uploads", outputFilename);
    await writeFile(outputPath, htmlContent, "utf-8");

    // Cleanup: Xóa files trên cloud storage
    try {
      const deleteInputRequest = new DeleteFileRequest(filename);
      const deleteOutputRequest = new DeleteFileRequest(outputFilename);
      await fileApi.deleteFile(deleteInputRequest);
      await fileApi.deleteFile(deleteOutputRequest);
    } catch (error) {
      console.warn("Failed to cleanup cloud files:", error);
    }

    const processed = await processHtml(htmlContent, {
      isAppendix: isAppendix === true,
      company,
    });

    return NextResponse.json({
      message: "Conversion successful",
      outputFilename,
      htmlContent: processed.htmlContent,
      // Tên file HTML thô đã lưu ở uploads/ (trước processHtml): nút "Lưu làm mẫu chấm điểm" gửi lại tên này.
      rawFile: basename(outputFilename),
      autoKeyReport: processed.autoKeyReport,
      inputFilename: filename,
    });
  } catch (error) {
    console.error("Conversion error:", error);

    // Provide more specific error messages
    let errorMessage = "Failed to convert file";
    let details = error instanceof Error ? error.message : "Unknown error";

    if (details.includes("401") || details.includes("Unauthorized")) {
      errorMessage = "Invalid API credentials";
      details = "Please check your GroupDocs API credentials";
    } else if (details.includes("403") || details.includes("Forbidden")) {
      errorMessage = "API access forbidden";
      details = "Please check your GroupDocs subscription and permissions";
    } else if (
      details.includes("429") ||
      details.includes("Too Many Requests")
    ) {
      errorMessage = "API rate limit exceeded";
      details = "Please try again later";
    }

    return NextResponse.json(
      {
        error: errorMessage,
        details,
      },
      { status: 500 }
    );
  }
}
