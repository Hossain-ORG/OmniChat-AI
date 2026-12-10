"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function ImageLightbox({
  src,
  alt,
  closeLabel = "Close",
  openOriginalLabel = "Open original",
  compact = false,
}: {
  src: string;
  alt: string;
  closeLabel?: string;
  openOriginalLabel?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          compact
            ? "inline-flex items-center justify-center rounded-lg p-1 transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-ring"
            : "block h-full w-full overflow-hidden rounded-xl border border-white/10 text-left focus:outline-none focus:ring-2 focus:ring-ring"
        }
        aria-label={alt}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          className={
            compact
              ? "h-12 w-12 object-contain"
              : "h-full max-h-60 w-full object-cover transition-transform hover:scale-[1.02]"
          }
          loading="lazy"
        />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>{alt}</DialogTitle>
            <DialogDescription className="sr-only">{alt}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-1 items-center justify-center overflow-auto bg-black/40 p-4 sm:p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              referrerPolicy="no-referrer"
              className="max-h-[65vh] w-auto max-w-full rounded-xl object-contain"
            />
          </div>
          <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-card px-6 py-3.5">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {closeLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
