"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { importProductsCsvAction } from "@/server/actions/products";

const SAMPLE_CSV = [
  "title,price,stock,variants,description,imageUrl",
  '"Wireless Neckband Pro",1850,40,"Black | Navy Blue","Bluetooth 5.3 with 40h battery backup & ENC mic",""',
  '"Pure Cotton Kurti",990,25,"M | L | XL","Soft breathable cotton block print kurti",""',
].join("\n");

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function countProductRows(csvText: string): number {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return 0;
  const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const startIdx = firstCols[0] === "title" || firstCols[0] === "name" ? 1 : 0;
  return Math.max(0, lines.length - startIdx);
}

export function CsvImportDialog({ lang = "en" }: { lang?: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function loadCsvFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    setRaw(text);
    setFileName(file.name);
  }

  function downloadSample() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sample-products.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleImport() {
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      toast.error(bn ? "প্রথমে একটি .csv ফাইল আপলোড করুন।" : "Upload a .csv file first.");
      return;
    }

    const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
    const startIdx = firstCols[0] === "title" || firstCols[0] === "name" ? 1 : 0;

    const products = lines.slice(startIdx).map((line) => {
      const [title = "", priceStr = "0", stockStr = "10", variants = "", description = "", imageUrl = ""] = parseCsvLine(line);
      return {
        title,
        price: Number(priceStr) || 0,
        stock: Number(stockStr) || 0,
        variants,
        description,
        imageUrl,
        isActive: true,
      };
    });

    if (products.length === 0) {
      toast.error(bn ? "হেডারের পর কোনো প্রোডাক্ট পাওয়া যায়নি।" : "No product rows found after header.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await withTopLoader(() => importProductsCsvAction({ products }));
      if (res.ok) {
        toast.success(res.message ?? (bn ? "প্রোডাক্ট ইমপোর্ট হয়েছে" : "Products imported"));
        setRaw("");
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

  const detectedCount = countProductRows(raw);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setRaw("");
          setFileName(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <FileSpreadsheet className="h-4 w-4" /> {bn ? "CSV ইম্পোর্ট" : "Import CSV"}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
          <DialogTitle>{bn ? "CSV থেকে পণ্য ইম্পোর্ট করুন" : "Import products from CSV"}</DialogTitle>
          <DialogDescription>
            {bn ? (
              <>
                কলাম: <code>title, price, stock, variants, description, imageUrl</code>। শুধু নাম, দাম ও স্টক দিলেই চলবে।
              </>
            ) : (
              <>
                Columns: <code>title, price, stock, variants, description, imageUrl</code>. Only title, price, and stock are required.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-white">{bn ? "ফরম্যাট বুঝতে অসুবিধা হচ্ছে?" : "Need the exact CSV format?"}</p>
              <p className="text-[11px] text-muted-foreground">
                {bn ? "স্যাম্পল ফাইল ডাউনলোড করে এডিট করে আপলোড করুন।" : "Download our sample CSV template, fill it in, and upload."}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={downloadSample}>
              <Download className="h-3.5 w-3.5" />
              {bn ? "স্যাম্পল CSV" : "Sample CSV"}
            </Button>
          </div>

          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void loadCsvFile(e.dataTransfer.files?.[0]);
            }}
            className="flex min-h-[168px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-white/15 bg-white/[0.02] px-6 py-6 text-center transition-colors hover:border-indigo-500/60 hover:bg-indigo-500/[0.04]"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-300">
              <Upload className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-white">
                {bn ? ".csv ফাইল বেছে নিন বা এখানে ড্রপ করুন" : "Click to choose a .csv file or drag & drop"}
              </p>
              <p className="text-xs text-muted-foreground">
                {bn ? "সর্বোচ্চ একসাথে ২০০টি পণ্য ইম্পোর্ট করা যাবে" : "Import up to 200 products at once"}
              </p>
            </div>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                void loadCsvFile(e.target.files?.[0]);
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
                      ? `${localDigits(detectedCount, lang)}টি পণ্য পাওয়া গেছে`
                      : `${detectedCount} product row(s) detected`}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-emerald-200 hover:bg-emerald-500/20 hover:text-white"
                onClick={() => {
                  setRaw("");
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
          <Button type="button" onClick={handleImport} disabled={submitting || !raw.trim()}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {bn ? "পণ্য ইম্পোর্ট করুন" : "Import products"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
