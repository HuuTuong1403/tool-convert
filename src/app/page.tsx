"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Code,
  Upload,
} from "lucide-react";
import { FileUpload } from "@/components/FileUpload";
import { ConversionHandler } from "@/components/ConversionHandler";
import { HTMLEditor } from "@/components/HTMLEditor";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { CompanySelect } from "@/components/CompanySelect";
import type { Company } from "@/lib/keyTemplate";
import { isAppendixFilename } from "@/lib/autoKey/normalize";
import type { AutoKeyReport } from "@/lib/autoKey/types";

type AlertType = "success" | "error" | "info";

interface Alert {
  type: AlertType;
  message: string;
}

export default function Home() {
  const [inputMode, setInputMode] = useState<"file" | "html">("file");
  const [uploadedFile, setUploadedFile] = useState<{
    filename: string;
    originalName: string;
  } | null>(null);
  const [htmlData, setHtmlData] = useState<{
    htmlContent: string;
    outputFilename: string;
    autoKeyReport?: AutoKeyReport | null;
    company?: Company | null;
    // HTML thô để lưu mẫu chấm điểm: rawHtml (luồng dán HTML) hoặc rawFile (file convert đã lưu trong uploads/)
    rawHtml?: string;
    rawFile?: string;
    isAppendix?: boolean;
    sourceName?: string;
  } | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [isAppendix, setIsAppendix] = useState(false);
  const [htmlInput, setHtmlInput] = useState("");
  const [isFormattingHtml, setIsFormattingHtml] = useState(false);
  const [alert, setAlert] = useState<Alert | null>(null);

  const showAlert = (type: AlertType, message: string) => {
    setAlert({ type, message });
    setTimeout(() => setAlert(null), 5000);
  };

  const handleUploadSuccess = (data: {
    filename: string;
    originalName: string;
  }) => {
    setUploadedFile(data);
    setIsAppendix(isAppendixFilename(data.originalName));
    setHtmlData(null); // Reset HTML data when new file is uploaded
    showAlert("success", "File upload thành công!");
  };

  const handleUploadError = (error: string) => {
    showAlert("error", `Upload failed: ${error}`);
  };

  const handleConversionSuccess = (data: {
    htmlContent: string;
    outputFilename: string;
    autoKeyReport?: AutoKeyReport | null;
    company: Company;
    rawFile?: string;
  }) => {
    setHtmlData({
      htmlContent: data.htmlContent,
      outputFilename: data.outputFilename,
      autoKeyReport: data.autoKeyReport ?? null,
      company: data.company,
      rawFile: data.rawFile,
      isAppendix,
      sourceName: uploadedFile?.originalName,
    });
    showAlert("success", "Chuyển đổi thành công!");
  };

  const handleConversionError = (error: string) => {
    showAlert("error", `Conversion failed: ${error}`);
  };

  const handleHtmlSave = (newContent: string) => {
    if (htmlData) {
      setHtmlData({ ...htmlData, htmlContent: newContent });
      showAlert("success", "HTML đã được cập nhật!");
    }
  };

  const handleHtmlDelete = () => {
    setHtmlData(null);
    showAlert("info", "HTML đã được xóa");
  };

  const handleReset = () => {
    setUploadedFile(null);
    setHtmlData(null);
    setHtmlInput("");
    setIsAppendix(false);
    setCompany(null);
    setAlert(null);
  };

  const handleHtmlInputSubmit = async () => {
    if (!company) {
      showAlert("error", "Vui lòng chọn công ty");
      return;
    }
    if (!htmlInput.trim()) {
      showAlert("error", "Vui lòng nhập nội dung HTML");
      return;
    }

    const submitCompany = company;
    const submitHtml = htmlInput;
    setIsFormattingHtml(true);
    try {
      const response = await fetch("/api/format-html", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          htmlContent: submitHtml,
          isAppendix,
          company: submitCompany,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        showAlert("error", data.error || "Định dạng HTML thất bại");
        return;
      }

      const outputFilename = `custom-${Date.now()}.html`;
      setHtmlData({
        htmlContent: data.htmlContent,
        outputFilename,
        autoKeyReport: data.autoKeyReport ?? null,
        company: submitCompany,
        rawHtml: submitHtml, // server không trả lại HTML thô: dùng đúng HTML đã gửi lên
        isAppendix,
        sourceName: "html-input",
      });
      showAlert("success", "HTML đã được tải và định dạng thành công!");
    } catch {
      showAlert("error", "Lỗi mạng khi định dạng HTML");
    } finally {
      setIsFormattingHtml(false);
    }
  };

  const handleInputModeChange = (mode: "file" | "html") => {
    setInputMode(mode);
    // Reset data when switching modes
    setUploadedFile(null);
    setHtmlData(null);
    setHtmlInput("");
    setIsAppendix(false);
    setCompany(null);
    setAlert(null);
  };

  const appendixCheckbox = (
    <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
      <input
        type="checkbox"
        className="mt-1"
        checked={isAppendix}
        onChange={(e) => setIsAppendix(e.target.checked)}
      />
      <span>
        Đây là mẫu Phụ lục hợp đồng (thêm _New cho lương, phụ cấp, nơi làm việc,
        chức danh, ngày)
      </span>
    </label>
  );

  const getAlertIcon = (type: AlertType) => {
    switch (type) {
      case "success":
        return <CheckCircle2 className="h-4 w-4" />;
      case "error":
        return <AlertCircle className="h-4 w-4" />;
      case "info":
        return <AlertCircle className="h-4 w-4" />;
      default:
        return null;
    }
  };

  const getAlertColor = (type: AlertType) => {
    switch (type) {
      case "success":
        return "bg-green-50 text-green-700 border-green-200";
      case "error":
        return "bg-red-50 text-red-700 border-red-200";
      case "info":
        return "bg-blue-50 text-blue-700 border-blue-200";
      default:
        return "";
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="container mx-auto px-4 space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <h1 className="text-4xl font-bold text-gray-900">
            DOCX to HTML Converter
          </h1>
          <p className="text-lg text-gray-600">
            Chuyển đổi file Word (.docx) sang HTML hoặc nhập HTML trực tiếp với
            khả năng xem, chỉnh sửa và tải xuống
          </p>

          {/* Input Mode Toggle */}
          <div className="flex justify-center gap-2">
            <Button
              variant={inputMode === "file" ? "default" : "outline"}
              onClick={() => handleInputModeChange("file")}
            >
              <Upload className="h-4 w-4 mr-2" />
              Upload File
            </Button>
            <Button
              variant={inputMode === "html" ? "default" : "outline"}
              onClick={() => handleInputModeChange("html")}
            >
              <Code className="h-4 w-4 mr-2" />
              Nhập HTML
            </Button>
          </div>

          {(uploadedFile || htmlData || htmlInput) && (
            <Button variant="outline" onClick={handleReset}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Bắt đầu lại
            </Button>
          )}
        </div>

        {/* Alert */}
        {alert && (
          <Card className={`border ${getAlertColor(alert.type)}`}>
            <CardContent className="p-4">
              <div className="flex items-center gap-2">
                {getAlertIcon(alert.type)}
                <span className="font-medium">{alert.message}</span>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Steps */}
        <div className="space-y-8">
          {inputMode === "file" ? (
            <>
              {/* Step 1: File Upload */}
              <div className="space-y-4">
                <h2 className="text-2xl font-semibold text-gray-800">
                  Bước 1: Upload File DOCX
                </h2>
                <FileUpload
                  onUploadSuccess={handleUploadSuccess}
                  onUploadError={handleUploadError}
                />
              </div>

              {/* Step 2: Conversion */}
              {uploadedFile && (
                <div className="space-y-4">
                  <h2 className="text-2xl font-semibold text-gray-800">
                    Bước 2: Chuyển đổi sang HTML
                  </h2>
                  <CompanySelect value={company} onChange={setCompany} />
                  {appendixCheckbox}
                  <ConversionHandler
                    uploadedFile={uploadedFile}
                    isAppendix={isAppendix}
                    company={company}
                    onConversionSuccess={handleConversionSuccess}
                    onConversionError={handleConversionError}
                  />
                </div>
              )}
            </>
          ) : (
            <>
              {/* HTML Input Mode */}
              <div className="space-y-4">
                <h2 className="text-2xl font-semibold text-gray-800">
                  Bước 1: Nhập HTML trực tiếp
                </h2>
                <Card>
                  <CardContent className="p-6 space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-gray-700">
                        Nhập mã HTML của bạn:
                      </label>
                      <Textarea
                        value={htmlInput}
                        onChange={(e) => setHtmlInput(e.target.value)}
                        className="font-mono text-sm min-h-[300px]"
                        placeholder="Nhập mã HTML của bạn vào đây...&#10;&#10;Ví dụ:&#10;<html>&#10;<head><title>Tài liệu của tôi</title></head>&#10;<body>&#10;<h1>Tiêu đề</h1>&#10;<p>Đoạn văn bản...</p>&#10;</body>&#10;</html>"
                      />
                    </div>
                    <CompanySelect value={company} onChange={setCompany} />
                    {appendixCheckbox}
                    <Button
                      onClick={handleHtmlInputSubmit}
                      disabled={!company || isFormattingHtml}
                      className="w-full"
                    >
                      {isFormattingHtml ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                          Đang định dạng HTML...
                        </>
                      ) : (
                        <>
                          <Code className="h-4 w-4 mr-2" />
                          Tải HTML
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </>
          )}

          {/* HTML Editor - appears for both modes */}
          {htmlData && (
            <div className="space-y-4">
              <h2 className="text-2xl font-semibold text-gray-800">
                {inputMode === "file"
                  ? "Bước 3: Xem và chỉnh sửa HTML"
                  : "Bước 2: Xem và chỉnh sửa HTML"}
              </h2>
              <HTMLEditor
                htmlData={htmlData}
                onSave={handleHtmlSave}
                onDelete={handleHtmlDelete}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="text-center text-gray-500 text-sm pt-8 border-t">
          <p>Powered by GroupDocs.Conversion & ShadcnUI</p>
        </div>
      </div>
    </div>
  );
}
