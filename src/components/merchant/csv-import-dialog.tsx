"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { importProductsCsvAction } from "@/server/actions/products";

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

export function CsvImportDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRaw(text);
  }

  async function handleImport() {
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      toast.error("Paste CSV rows or upload a .csv file first.");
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
      toast.error("No product rows found after header.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await importProductsCsvAction({ products });
      if (res.ok) {
        toast.success(res.message ?? "Products imported");
        setRaw("");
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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <FileSpreadsheet className="h-4 w-4" /> Import CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import products from CSV</DialogTitle>
          <DialogDescription>
            Columns: <code>title, price, stock, variants, description, imageUrl</code>. Only title, price, and stock are required.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 bg-white/[0.02] px-4 py-3 text-sm text-slate-300 transition-colors hover:border-indigo-500/50 hover:bg-white/[0.04]">
            <Upload className="h-4 w-4 text-indigo-400" />
            <span>Upload a .csv file</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
          </label>
          <Textarea
            rows={7}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder={"title,price,stock,variants,description\nWireless Neckband Pro,1850,40,Black | Navy Blue,Bluetooth 5.3 40h battery\nCotton Kurti,990,25,M | L | XL,Pure cotton block print"}
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button type="button" onClick={handleImport} disabled={submitting || !raw.trim()}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Import products
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
