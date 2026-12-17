import { NextRequest, NextResponse } from "next/server";
import { writeFile } from "fs/promises";
import { join } from "path";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    // Kiểm tra file type
    if (!file.name.endsWith(".docx") && !file.name.endsWith(".doc")) {
      return NextResponse.json(
        { error: "Only .docx and .doc files are allowed" },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Tạo tên file unique
    const filename = `${Date.now()}-${file.name}`;
    const uploadDir = join(process.cwd(), "uploads");

    // Tạo thư mục uploads nếu chưa tồn tại
    const { mkdir } = await import("fs/promises");
    try {
      await mkdir(uploadDir, { recursive: true });
    } catch (error) {
      // Thư mục đã tồn tại
    }

    const filepath = join(uploadDir, filename);
    await writeFile(filepath, buffer);

    return NextResponse.json({
      message: "File uploaded successfully",
      filename,
      originalName: file.name,
      filepath,
    });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload file" },
      { status: 500 }
    );
  }
}
