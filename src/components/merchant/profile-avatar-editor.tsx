"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Crop, Loader2, Trash2, ZoomIn } from "lucide-react";
import { toast } from "@/lib/toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { initials } from "@/lib/utils";
import type { Lang } from "@/lib/i18n";
import { updateAvatarAction } from "@/server/actions/account";

export function ProfileAvatarEditor({
  name,
  image,
  orgName,
  lang = "en",
}: {
  name: string;
  image: string | null;
  orgName: string;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saveMode, setSaveMode] = useState<"original" | "crop" | "remove" | null>(null);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const saving = saveMode !== null;
  const [cropOpen, setCropOpen] = useState(false);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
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

  const frameSize = 280;
  const baseScale = imgDims ? Math.max(frameSize / imgDims.w, frameSize / imgDims.h) : 1;

  function clampOffset(next: { x: number; y: number }, z = zoom): { x: number; y: number } {
    if (!imgDims) return { x: 0, y: 0 };
    const drawnW = imgDims.w * baseScale * z;
    const drawnH = imgDims.h * baseScale * z;
    const maxX = Math.max(0, (drawnW - frameSize) / 2);
    const maxY = Math.max(0, (drawnH - frameSize) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, next.x)),
      y: Math.min(maxY, Math.max(-maxY, next.y)),
    };
  }

  function openPicker(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error(bn ? "অনুগ্রহ করে একটি ইমেজ ফাইল সিলেক্ট করুন।" : "Please select an image file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error(bn ? "ছবির সাইজ ১০ MB-এর কম হতে হবে।" : "Image must be under 10 MB.");
      return;
    }
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setSourceFile(file);
    setSourceUrl(URL.createObjectURL(file));
    setImgDims(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setCropOpen(true);
  }

  async function uploadAndSave(blob: Blob, filename: string, mode: "original" | "crop") {
    setSaveMode(mode);
    try {
      const fd = new FormData();
      fd.append("file", blob, filename);
      fd.append("kind", "avatar");
      fd.append("nameHint", orgName);

      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "Upload failed");

      const saved = await updateAvatarAction({ image: data.url });
      if (!saved.ok) {
        // Clean up the newly uploaded image if DB save failed
        await fetch("/api/upload", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: data.url }),
        }).catch(() => {});
        throw new Error(saved.message);
      }

      toast.success(bn ? "প্রোফাইল ছবি আপডেট হয়েছে!" : "Profile photo updated!");
      setCropOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : bn ? "প্রোফাইল ছবি আপডেট করা যায়নি" : "Could not update profile photo");
    } finally {
      setSaveMode(null);
    }
  }

  async function handleCropAndUpload() {
    if (!sourceUrl || !imgDims || !sourceFile) return;
    const img = new Image();
    img.src = sourceUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not decode image"));
    });

    const effectiveScale = baseScale * zoom;
    const drawnW = imgDims.w * effectiveScale;
    const drawnH = imgDims.h * effectiveScale;
    const drawX = (frameSize - drawnW) / 2 + offset.x;
    const drawY = (frameSize - drawnH) / 2 + offset.y;

    const outSize = 512;
    const ratio = outSize / frameSize;
    const canvas = document.createElement("canvas");
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      await uploadAndSave(sourceFile, sourceFile.name, "crop");
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, drawX * ratio, drawY * ratio, drawnW * ratio, drawnH * ratio);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.92));
    if (!blob) {
      await uploadAndSave(sourceFile, sourceFile.name, "crop");
      return;
    }
    const baseName = sourceFile.name.replace(/\.[^.]+$/, "") || "avatar";
    await uploadAndSave(blob, `${baseName}.webp`, "crop");
  }

  async function handleRemove() {
    setSaveMode("remove");
    try {
      const res = await updateAvatarAction({ image: "" });
      if (res.ok) {
        toast.success(res.message ?? (bn ? "প্রোফাইল ছবি সরানো হয়েছে" : "Profile photo removed"));
        setConfirmRemoveOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } finally {
      setSaveMode(null);
    }
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) openPicker(f);
        }}
      />

      <div className="group relative shrink-0">
        <button
          type="button"
          disabled={saving}
          onClick={() => fileInputRef.current?.click()}
          title={bn ? "প্রোফাইল ছবি পরিবর্তন করুন" : "Change profile photo"}
          className="relative block rounded-full bg-gradient-to-br from-[#0a7cff] to-[#0b35c8] p-[2px] transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <Avatar className="h-16 w-16 border-4 border-[#0b0d14]">
            {image && <AvatarImage src={image} alt={name} referrerPolicy="no-referrer" />}
            <AvatarFallback className="bg-[#151826] text-lg text-white">{initials(name)}</AvatarFallback>
          </Avatar>
          <span
            className={`absolute inset-[2px] keep-white flex items-center justify-center rounded-full bg-black/60 transition-opacity ${
              saving ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            }`}
          >
            {saving ? <Loader2 className="h-5 w-5 animate-spin text-white" /> : <Camera className="h-5 w-5 text-white" />}
          </span>
        </button>

        {image && !saving && (
          <button
            type="button"
            onClick={() => setConfirmRemoveOpen(true)}
            title={bn ? "প্রোফাইল ছবি মুছুন" : "Remove profile photo"}
            className="absolute -bottom-0.5 -right-0.5 hidden h-6 w-6 items-center justify-center rounded-full border-2 border-[#0b0d14] bg-rose-600 text-white shadow group-hover:flex"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>

      <Dialog open={cropOpen} onOpenChange={(o) => !saving && setCropOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crop className="h-4 w-4 text-indigo-400" /> {bn ? "ছবি আপলোড করুন" : "Upload Photo"}
            </DialogTitle>
            <DialogDescription>
              {bn
                ? "ছবিটি টেনে ঠিক জায়গায় বসান এবং প্রয়োজনমতো জুম বা ক্রপ করুন।"
                : "Drag to adjust, zoom, and crop your photo before saving."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-4">
            <div
              style={{ width: frameSize, height: frameSize }}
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
              className="relative cursor-grab overflow-hidden rounded-full border-2 border-indigo-500/70 bg-black/60 active:cursor-grabbing select-none touch-none"
            >
              {sourceUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sourceUrl}
                  alt="Avatar preview"
                  draggable={false}
                  onLoad={(e) => setImgDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                  style={
                    imgDims
                      ? {
                          width: imgDims.w * baseScale * zoom,
                          height: imgDims.h * baseScale * zoom,
                          left: (frameSize - imgDims.w * baseScale * zoom) / 2 + offset.x,
                          top: (frameSize - imgDims.h * baseScale * zoom) / 2 + offset.y,
                          position: "absolute",
                          maxWidth: "none",
                        }
                      : { width: "100%", height: "100%", objectFit: "cover" }
                  }
                />
              )}
            </div>

            <div className="flex w-full max-w-[280px] items-center gap-3">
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
            <Button
              type="button"
              variant="outline"
              disabled={saving || !sourceFile}
              onClick={() => sourceFile && void uploadAndSave(sourceFile, sourceFile.name, "original")}
            >
              {saveMode === "original" && <Loader2 className="h-4 w-4 animate-spin" />}
              {bn ? "মূল ছবি সেভ" : "Use Original"}
            </Button>
            <Button type="button" onClick={() => void handleCropAndUpload()} disabled={saving || !imgDims}>
              {saveMode === "crop" && <Loader2 className="h-4 w-4 animate-spin" />}
              {bn ? "ক্রপ ও সেভ করুন" : "Crop & Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmRemoveOpen} onOpenChange={(o) => !saving && setConfirmRemoveOpen(o)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "প্রোফাইল ছবি মুছে ফেলবেন?" : "Remove profile photo?"}</DialogTitle>
            <DialogDescription>
              {bn
                ? "আপনি কি নিশ্চিত যে আপনার প্রোফাইল ছবিটি মুছে ফেলতে চান?"
                : "Are you sure you want to remove your profile photo?"}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setConfirmRemoveOpen(false)}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="button" variant="destructive" disabled={saving} onClick={() => void handleRemove()}>
              {saveMode === "remove" && <Loader2 className="h-4 w-4 animate-spin" />}
              {bn ? "হ্যাঁ, মুছুন" : "Yes, remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
