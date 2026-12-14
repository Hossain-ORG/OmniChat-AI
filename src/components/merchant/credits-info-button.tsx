"use client";

import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** "How credits work" button that opens the explanation in a modal. */
export function CreditsInfoButton({ title, body, hint }: { title: string; body: string; hint: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5">
          <Info className="h-4 w-4 text-[#7db4ff]" />
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Info className="h-4 w-4 text-[#7db4ff]" /> {title}
          </DialogTitle>
          <DialogDescription className="sr-only">{title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm leading-relaxed text-slate-300">
          <p>{body}</p>
          <p>{hint}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
