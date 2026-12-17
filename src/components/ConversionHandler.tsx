"use client";

import { useState } from "react";
import { FileText, Download, Eye, EyeOff } from "lucide-react";
import type { AutoKeyReport } from "@/lib/autoKey/types";
import type { Company } from "@/lib/keyTemplate";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";

interface ConversionHandlerProps {
  uploadedFile: { filename: string; originalName: string } | null;
  isAppendix?: boolean;
  company: Company | null;
  onConversionSuccess: (data: {
    htmlContent: string;
    outputFilename: string;
    autoKeyReport?: AutoKeyReport | null;
    company: Company;
    rawHtml?: string;
  }) => void;
  onConversionError: (error: string) => void;
}

export function ConversionHandler({
  uploadedFile,
  isAppendix = false,
  company,
  onConversionSuccess,
  onConversionError,
}: ConversionHandlerProps) {
  const [isConverting, setIsConverting] = useState(false);

  const handleConvert = async () => {
    if (!uploadedFile || !company) return;

    setIsConverting(true);
    try {
      const response = await fetch("/api/convert", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          filename: uploadedFile.filename,
          isAppendix,
          company,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        onConversionSuccess({ ...data, company });
      } else {
        onConversionError(data.error || "Conversion failed");
      }
    } catch (error) {
      onConversionError("Network error occurred during conversion");
    } finally {
      setIsConverting(false);
    }
  };

  if (!uploadedFile) {
    return null;
  }

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Chuyển đổi sang HTML
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="p-4 bg-blue-50 rounded-lg">
            <p className="text-sm text-blue-700">
              <span className="font-medium">File đã upload:</span>{" "}
              {uploadedFile.originalName}
            </p>
          </div>

          <div className="text-center">
            <Button
              onClick={handleConvert}
              disabled={isConverting || !company}
              size="lg"
              className="w-full"
            >
              {isConverting ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Đang chuyển đổi...
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4 mr-2" />
                  Chuyển đổi sang HTML
                </>
              )}
            </Button>
          </div>

          {!company && (
            <div className="text-sm text-amber-600 text-center">
              Vui lòng chọn công ty trước khi chuyển đổi
            </div>
          )}

          <div className="text-sm text-gray-500 text-center">
            Quá trình chuyển đổi có thể mất vài giây tùy thuộc vào kích thước
            file
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
