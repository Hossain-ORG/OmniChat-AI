"use client";

import { useEffect, useRef, useState } from "react";
import { Crop, ImagePlus, Loader2, RefreshCw, Trash2, ZoomIn } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type ImageUploaderKind = "product" | "workspace" | "avatar";

interface ImageUploaderProps {
  value: string;
  onChange: (url: string) => void;
  onMultiChange?: (urls: string[]) => void;
  multiple?: boolean;
  kind: ImageUploaderKind;
  /** The original URL saved in DB so we don't delete it until the form is actually saved. */
  savedUrl?: string | null;
  lockSquare?: boolean;
  nameHint?: string;
  label?: string;
  lang?: Lang;
  className?: string;
}

type AspectPreset = "1:1" | "4:3" | "16:9";
const ASPECT_RATIO: Record<AspectPreset, number> = {
  "1:1": 1,
  "4:3": 4 / 3,
  "16:9": 16 / 9,
};

export function ImageUploader({
  value,
  onChange,
  onMultiChange,
  multiple = false,
  kind,
  savedUrl,
  lockSquare = false,
  nameHint,
  label,
  lang = "en",
  className,
}: ImageUploaderProps) {
  const bn = lang === "bn";
  const resolvedLabel = label ?? (bn ? "ছবি আপলোড করুন" : "Upload image");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const unsavedUploadsRef = useRef<Set<string>>(new Set());

  const [uploadMode, setUploadMode] = useState<"original" | "crop" | null>(null);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const uploading = uploadMode !== null;
  const [cropOpen, setCropOpen] = useState(false);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const [aspect, setAspect] = useState<AspectPreset>("1:1");
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  const frameWidth = 300;
  const frameHeight = Math.round(frameWidth / ASPECT_RATIO[lockSquare ? "1:1" : aspect]);
  const previewBaseScale = imgDims ? Math.max(frameWidth / imgDims.w, frameHeight / imgDims.h) : 1;

  function clampOffset(next: { x: number; y: number }, z = zoom, fH = frameHeight): { x: number; y: number } {
    if (!imgDims) return { x: 0, y: 0 };
    const base = Math.max(frameWidth / imgDims.w, fH / imgDims.h);
    const drawnW = imgDims.w * base * z;
    const drawnH = imgDims.h * base * z;
    const maxX = Math.max(0, (drawnW - frameWidth) / 2);
    const maxY = Math.max(0, (drawnH - fH) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, next.x)),
      y: Math.min(maxY, Math.max(-maxY, next.y)),
    };
  }

  function openCropper(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error(bn ? "অনুগ্রহ করে একটি ইমেজ ফাইল সিলেক্ট করুন।" : "Please select an image file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error(bn ? "ছবির সাইজ ১০ MB-এর কম হতে হবে।" : "Image must be under 10 MB.");
      return;
    }
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    const objUrl = URL.createObjectURL(file);
    setSourceFile(file);
    setSourceUrl(objUrl);
    setImgDims(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setAspect("1:1");
    setCropOpen(true);
  }

  async function uploadBlob(blob: Blob, filename: string, mode: "original" | "crop") {
    setUploadMode(mode);
    try {
      const fd = new FormData();
      fd.append("file", blob, filename);
      fd.append("kind", kind);
      if (nameHint?.trim()) {
        fd.append("nameHint", nameHint.trim());
      }
      // If replacing an image that was uploaded in this form session (not saved yet), delete it immediately.
      if (value && unsavedUploadsRef.current.has(value)) {
        fd.append("replaceUrl", value);
      }

      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error ?? "Upload failed");
      }
      if (value && unsavedUploadsRef.current.has(value)) {
        unsavedUploadsRef.current.delete(value);
      }
      unsavedUploadsRef.current.add(data.url);
      onChange(data.url);
      setCropOpen(false);
      toast.success(bn ? "ছবি আপলোড হয়েছে!" : "Photo uploaded!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : bn ? "ছবি আপলোড করা যায়নি" : "Could not upload image");
    } finally {
      setUploadMode(null);
    }
  }

  async function uploadMultipleFiles(files: File[]) {
    const valid = files.filter((f) => {
      if (!f.type.startsWith("image/")) {
        toast.error(bn ? `${f.name}: অনুগ্রহ করে একটি ইমেজ ফাইল সিলেক্ট করুন।` : `${f.name}: Please select an image file.`);
        return false;
      }
      if (f.size > 10 * 1024 * 1024) {
        toast.error(bn ? `${f.name}: ছবির সাইজ ১০ MB-এর কম হতে হবে।` : `${f.name}: Image must be under 10 MB.`);
        return false;
      }
      return true;
    });
    if (valid.length === 0) return;

    setUploadMode("original");
    try {
      const results = await Promise.allSettled(
        valid.map(async (file) => {
          const fd = new FormData();
          fd.append("file", file, file.name);
          fd.append("kind", kind);
          if (nameHint?.trim()) {
            fd.append("nameHint", nameHint.trim());
          }
          const res = await fetch("/api/upload", { method: "POST", body: fd });
          const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
          if (!res.ok || !data.url) {
            throw new Error(data.error ?? "Upload failed");
          }
          unsavedUploadsRef.current.add(data.url);
          return data.url;
        }),
      );

      const urls = results
        .filter((r): r is PromiseFulfilledResult<string> => r.status === "fulfilled")
        .map((r) => r.value);
      const failedCount = results.length - urls.length;

      if (urls.length > 0) {
        if (onMultiChange) {
          onMultiChange(urls);
        } else {
          urls.forEach((u) => onChange(u));
        }
        toast.success(
          bn ? `${urls.length}টি ছবি আপলোড হয়েছে!` : `${urls.length} photo${urls.length > 1 ? "s" : ""} uploaded!`,
        );
      }
      if (failedCount > 0) {
        toast.error(
          bn
            ? `${failedCount}টি ছবি আপলোড করা যায়নি।`
            : `Could not upload ${failedCount} image${failedCount > 1 ? "s" : ""}.`,
        );
      }
    } finally {
      setUploadMode(null);
    }
  }

  function handleSelectedFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    if (multiple && files.length > 1) {
      void uploadMultipleFiles(files);
      return;
    }
    openCropper(files[0]);
  }

  async function handleCropAndUpload() {
    if (!sourceUrl || !imgDims || !sourceFile) return;
    const img = new Image();
    img.src = sourceUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not decode image"));
    });

    // Compute scale matching the preview container
    const baseScale = Math.max(frameWidth / imgDims.w, frameHeight / imgDims.h);
    const effectiveScale = baseScale * zoom;
    const drawnW = imgDims.w * effectiveScale;
    const drawnH = imgDims.h * effectiveScale;
    const drawX = (frameWidth - drawnW) / 2 + offset.x;
    const drawY = (frameHeight - drawnH) / 2 + offset.y;

    const outScale = Math.min(3, Math.max(2, Math.round(1080 / frameWidth)));
    const canvas = document.createElement("canvas");
    canvas.width = frameWidth * outScale;
    canvas.height = frameHeight * outScale;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      await uploadBlob(sourceFile, sourceFile.name, "crop");
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, drawX * outScale, drawY * outScale, drawnW * outScale, drawnH * outScale);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.92));
    if (!blob) {
      await uploadBlob(sourceFile, sourceFile.name, "crop");
      return;
    }
    const baseName = sourceFile.name.replace(/\.[^.]+$/, "") || "image";
    await uploadBlob(blob, `${baseName}.webp`, "crop");
  }

  async function handleSkipCropUpload() {
    if (!sourceFile) return;
    await uploadBlob(sourceFile, sourceFile.name, "original");
  }

  async function handleRemove() {
    const current = value;
    onChange("");
    setConfirmRemoveOpen(false);
    if (current && current !== savedUrl && unsavedUploadsRef.current.has(current)) {
      unsavedUploadsRef.current.delete(current);
      await fetch("/api/upload", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: current }),
      }).catch(() => {});
    }
    toast.success(bn ? "ছবি সরানো হয়েছে" : "Image removed");
  }

  return (
    <div className={cn("space-y-2", className)}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          handleSelectedFiles(files);
          e.target.value = "";
        }}
      />

      {value ? (
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt="Uploaded preview"
            className="h-16 w-16 shrink-0 rounded-lg border border-white/10 object-cover"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 px-3 text-xs"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <RefreshCw className="h-3.5 w-3.5" /> {bn ? "পরিবর্তন" : "Replace"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-3 text-xs text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
              disabled={uploading}
              onClick={() => setConfirmRemoveOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" /> {bn ? "মুছুন" : "Remove"}
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleSelectedFiles(e.dataTransfer.files);
          }}
          className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-white/[0.02] px-4 py-5 text-center transition-colors hover:border-indigo-500/50 hover:bg-white/[0.04] disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
          ) : (
            <ImagePlus className="h-5 w-5 text-indigo-400" />
          )}
          <span className="text-sm font-medium text-slate-200">{resolvedLabel}</span>
          <span className="text-[11px] text-muted-foreground">
            {bn ? "যেকোনো ছবি (JPG, PNG, HEIC, WebP)" : "Any image format (JPG, PNG, HEIC, WebP)"}
          </span>
        </button>
      )}

      <Dialog open={cropOpen} onOpenChange={(o) => !uploading && setCropOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crop className="h-4 w-4 text-indigo-400" /> {bn ? "ছবি আপলোড করুন" : "Upload Photo"}
            </DialogTitle>
            <DialogDescription>
              {bn
                ? "ছবিটি টেনে ঠিক জায়গায় বসান এবং প্রয়োজনমতো জুম বা ক্রপ করুন।"
                : "Drag to adjust, zoom, and crop your photo before uploading."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-4">
            {!lockSquare && (
              <div className="flex gap-1.5 rounded-lg bg-white/[0.05] p-1 text-xs">
                {(["1:1", "4:3", "16:9"] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAspect(preset);
                      const nextH = Math.round(frameWidth / ASPECT_RATIO[preset]);
                      setOffset((prev) => clampOffset(prev, zoom, nextH));
                    }}
                    className={cn(
                      "rounded-md px-3 py-1 font-medium transition-colors",
                      aspect === preset ? "bg-indigo-600 text-white" : "text-slate-300 hover:text-white",
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}

            <div
              style={{ width: frameWidth, height: frameHeight }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                dragRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: offset.x,
                  origY: offset.y,
                };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                setOffset(
                  clampOffset({
                    x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
                    y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
                  }),
                );
              }}
              onPointerUp={() => {
                dragRef.current.active = false;
              }}
              className="relative cursor-grab overflow-hidden rounded-xl border-2 border-indigo-500/70 bg-black/60 active:cursor-grabbing select-none touch-none"
            >
              {sourceUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sourceUrl}
                  alt="Crop preview"
                  draggable={false}
                  onLoad={(e) => {
                    setImgDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight });
                  }}
                  style={
                    imgDims
                      ? {
                          width: imgDims.w * previewBaseScale * zoom,
                          height: imgDims.h * previewBaseScale * zoom,
                          left: (frameWidth - imgDims.w * previewBaseScale * zoom) / 2 + offset.x,
                          top: (frameHeight - imgDims.h * previewBaseScale * zoom) / 2 + offset.y,
                          position: "absolute",
                          maxWidth: "none",
                        }
                      : { width: "100%", height: "100%", objectFit: "cover" }
                  }
                />
              )}
            </div>

            <div className="flex w-full max-w-[300px] items-center gap-3">
              <ZoomIn className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => {
                  const nextZoom = Number(e.target.value);
                  setZoom(nextZoom);
                  setOffset((prev) => clampOffset(prev, nextZoom));
                }}
                className="w-full accent-indigo-500"
                aria-label="Zoom"
              />
              <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{zoom.toFixed(1)}×</span>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button type="button" variant="outline" onClick={() => void handleSkipCropUpload()} disabled={uploading}>
              {uploadMode === "original" && <Loader2 className="h-4 w-4 animate-spin" />}
              {bn ? "মূল ছবি আপলোড" : "Use Original"}
            </Button>
            <Button type="button" onClick={() => void handleCropAndUpload()} disabled={uploading || !imgDims}>
              {uploadMode === "crop" && <Loader2 className="h-4 w-4 animate-spin" />}
              {bn ? "ক্রপ ও আপলোড করুন" : "Crop & Upload"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmRemoveOpen} onOpenChange={setConfirmRemoveOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "ছবিটি মুছে ফেলবেন?" : "Remove this image?"}</DialogTitle>
            <DialogDescription>
              {bn
                ? "আপনি কি নিশ্চিত যে এই ছবিটি মুছে ফেলতে চান?"
                : "Are you sure you want to remove this image?"}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmRemoveOpen(false)}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" variant="destructive" onClick={() => void handleRemove()}>
              {bn ? "হ্যাঁ, মুছুন" : "Yes, remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
