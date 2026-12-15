"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import { Download, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import type { ProductInput } from "@/lib/validations/product";
import { importProductsCsvAction } from "@/server/actions/products";

const SAMPLE_ROWS = [
  {
    TITLE: "High neck Black and Off-White",
    CATEGORY: "High Neck",
    PRICE: 570,
    STOCK: 20,
    VARIANTS: "Color: Off-White, Black | Size: L, XL",
    DESCRIPTION: "শীতের পোশাকে আভিজাত্য ও আধুনিকতার সমন্বয়। স্টাইলিশ রিবড ডিজাইন এবং মিনিমাল লুক আপনার দৈনন্দিন ফ্যাশনকে করে তুলবে আরও আকর্ষণীয়।",
    IMAGES:
      "https://res.cloudinary.com/y4pxyvqi/image/upload/f_auto,q_auto,c_limit,w_256/v1796869459/RFC-Gadget/products/high_neck_black_and_off_white_5eb38796.webp",
  },
];

function parseImagesCell(raw: string, fallbackUrl: string): Array<{ url: string; variant?: string }> {
  const list: Array<{ url: string; variant?: string }> = [];
  const entries = raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const entry of entries) {
    const match = entry.match(/^(https?:\/\/\S+?)(?:\s*\(([^)]+)\))?$/i);
    if (!match) continue;
    const url = match[1].trim();
    const variant = match[2]?.trim() || undefined;
    if (!list.some((x) => x.url === url)) {
      list.push({ url, ...(variant ? { variant } : {}) });
    }
  }

  if (list.length === 0 && /^https?:\/\/\S+\.\S+$/i.test(fallbackUrl)) {
    list.push({ url: fallbackUrl });
  }
  return list;
}

function pickCell(row: Record<string, unknown>, keys: string[]): string {
  const entries = Object.entries(row);
  for (const k of keys) {
    const found = entries.find(([col]) => col.trim().toLowerCase() === k);
    if (found && found[1] !== undefined && found[1] !== null) {
      return String(found[1]).trim();
    }
  }
  return "";
}

function parseSpreadsheetRows(buffer: ArrayBuffer): ProductInput[] {
  const wb = XLSX.read(buffer, { type: "array" });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const sheet = wb.Sheets[firstSheet];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

  const parsed: ProductInput[] = [];
  for (const row of rawRows) {
    const title = pickCell(row, ["title", "name", "product", "product name", "পণ্যের নাম"]);
    if (!title) continue;
    const category = pickCell(row, ["category", "cat", "ক্যাটাগরি"]);
    const priceRaw = pickCell(row, ["price", "unit price", "দাম"]).replace(/[^\d.]/g, "");
    const stockRaw = pickCell(row, ["stock", "qty", "quantity", "স্টক"]).replace(/[^\d]/g, "");
    const variants = pickCell(row, ["variants", "variant", "variants / notes", "options", "ভ্যারিয়েন্ট"]);
    const description = pickCell(row, ["description", "details", "বিবরণ"]);
    const imageUrl = pickCell(row, ["imageurl", "image_url", "image", "photo", "ছবি"]);
    const imagesRaw = pickCell(row, ["images", "photos", "gallery", "image_list", "ছবিসমূহ", "সব ছবি"]);

    const images = parseImagesCell(imagesRaw, imageUrl);
    const effectiveImageUrl = images[0]?.url ?? imageUrl;

    parsed.push({
      title,
      category,
      price: Math.max(0, Math.round(Number(priceRaw) || 0)),
      stock: Math.max(0, Math.round(Number(stockRaw) || 0)),
      variants,
      description,
      imageUrl: effectiveImageUrl,
      ...(images.length > 0 ? { images } : {}),
      isActive: true,
    });
  }
  return parsed;
}

export function CsvImportDialog({ lang = "en" }: { lang?: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ProductInput[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function loadSpreadsheet(file: File | undefined) {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseSpreadsheetRows(buffer);
      if (parsed.length === 0) {
        toast.error(bn ? "ফাইলে কোনো বৈধ পণ্য পাওয়া যায়নি।" : "No valid product rows found in the file.");
        return;
      }
      setRows(parsed);
      setFileName(file.name);
    } catch {
      toast.error(bn ? "ফাইলটি পড়া যায়নি। অনুগ্রহ করে সঠিক Excel বা CSV ফাইল দিন।" : "Could not read file. Please upload a valid Excel or CSV file.");
    }
  }

  async function downloadSample() {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Products");

    ws.columns = [
      { header: "TITLE", key: "TITLE", width: 32 },
      { header: "CATEGORY", key: "CATEGORY", width: 18 },
      { header: "PRICE", key: "PRICE", width: 12 },
      { header: "STOCK", key: "STOCK", width: 12 },
      { header: "VARIANTS", key: "VARIANTS", width: 36 },
      { header: "DESCRIPTION", key: "DESCRIPTION", width: 52 },
      { header: "IMAGES", key: "IMAGES", width: 56 },
    ];

    const headerRow = ws.getRow(1);
    headerRow.height = 28;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        top: { style: "thin", color: { argb: "FF3730A3" } },
        bottom: { style: "thin", color: { argb: "FF3730A3" } },
        left: { style: "thin", color: { argb: "FF3730A3" } },
        right: { style: "thin", color: { argb: "FF3730A3" } },
      };
    });

    for (const row of SAMPLE_ROWS) {
      const added = ws.addRow(row);
      added.alignment = { vertical: "top", wrapText: true };
    }

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sample-products.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleImport() {
    if (rows.length === 0) {
      toast.error(bn ? "প্রথমে একটি Excel বা CSV ফাইল আপলোড করুন।" : "Upload an Excel or CSV file first.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await withTopLoader(() => importProductsCsvAction({ products: rows }));
      if (res.ok) {
        toast.success(res.message ?? (bn ? "পণ্য ইমপোর্ট হয়েছে" : "Products imported"));
        setRows([]);
        setFileName(null);
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setRows([]);
          setFileName(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Upload className="h-4 w-4" /> {bn ? "আপলোড" : "Upload"}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
          <DialogTitle>{bn ? "Excel বা CSV থেকে পণ্য ইম্পোর্ট করুন" : "Import products from Excel or CSV"}</DialogTitle>
        </DialogHeader>
        <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-white">{bn ? "ফরম্যাট বুঝতে অসুবিধা হচ্ছে?" : "Need the exact format?"}</p>
              <p className="text-[11px] text-muted-foreground">
                {bn ? "স্যাম্পল Excel ফাইল ডাউনলোড করে এডিট করে আপলোড করুন।" : "Download our sample Excel template, fill it in, and upload."}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => void downloadSample()}>
              <Download className="h-3.5 w-3.5" />
              {bn ? "স্যাম্পল Excel" : "Sample Excel"}
            </Button>
          </div>

          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void loadSpreadsheet(e.dataTransfer.files?.[0]);
            }}
            className="flex min-h-[168px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-white/15 bg-white/[0.02] px-6 py-6 text-center transition-colors hover:border-indigo-500/60 hover:bg-indigo-500/[0.04]"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-300">
              <Upload className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-white">
                {bn ? "Excel (.xlsx, .xls) বা .csv ফাইল বেছে নিন অথবা ড্রপ করুন" : "Choose or drag & drop Excel (.xlsx, .xls) or .csv file"}
              </p>
              <p className="text-xs text-muted-foreground">
                {bn ? "সর্বোচ্চ একসাথে ২০০টি পণ্য ইম্পোর্ট করা যাবে" : "Import up to 200 products at once"}
              </p>
            </div>
            <input
              type="file"
              accept=".csv,.xlsx,.xls,.xlsm,.ods,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(e) => {
                void loadSpreadsheet(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
          </label>

          {fileName && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-300" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-emerald-100">{fileName}</p>
                  <p className="text-xs text-emerald-300/80">
                    {bn
                      ? `${localDigits(rows.length, lang)}টি পণ্য পাওয়া গেছে`
                      : `${rows.length} product row(s) detected`}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-emerald-200 hover:bg-emerald-500/20 hover:text-white"
                onClick={() => {
                  setRows([]);
                  setFileName(null);
                }}
                aria-label={bn ? "ফাইল সরান" : "Remove file"}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
        <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
            {bn ? "বাতিল" : "Cancel"}
          </Button>
          <Button type="button" onClick={handleImport} disabled={submitting || rows.length === 0}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {bn ? "পণ্য ইম্পোর্ট করুন" : "Import products"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
