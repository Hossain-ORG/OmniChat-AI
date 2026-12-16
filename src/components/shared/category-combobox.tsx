"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";

/** Free-text category field with suggestions from the existing categories (products and services). */
export function CategoryCombobox({
  value,
  onChange,
  suggestions,
  bn,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  suggestions: string[];
  bn: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const query = value.trim().toLowerCase();
  const filtered = suggestions.filter((s) => !query || s.toLowerCase().includes(query));
  const exactExists = suggestions.some((s) => s.toLowerCase() === query);

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <Input
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder ?? (bn ? "যেমন: Hoodie, Kurti, Gadget (বা নিচে থেকে বেছে নিন)" : "e.g. Hoodie, Kurti, Gadget (or pick)")}
          className="pr-9"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((o) => !o)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white"
          aria-label={bn ? "ক্যাটাগরি তালিকা" : "Toggle category suggestions"}
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {open && (filtered.length > 0 || (query && !exactExists)) && (
        <div className="scrollbar-thin absolute z-50 mt-1.5 max-h-48 w-full overflow-y-auto rounded-xl border border-white/10 bg-[#0f1322] p-1 shadow-elevated">
          {filtered.map((item) => (
            <button
              key={item}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(item);
                setOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-slate-200 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <span>{item}</span>
              {item.toLowerCase() === query && <span className="text-[10px] text-indigo-300">✓</span>}
            </button>
          ))}
          {query && !exactExists && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(value.trim());
                setOpen(false);
              }}
              className="flex w-full items-center gap-1.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-indigo-300 transition-colors hover:bg-indigo-500/15"
            >
              <Plus className="h-3.5 w-3.5" />
              {bn ? `নতুন ক্যাটাগরি যোগ করুন: “${value.trim()}”` : `Use new category: “${value.trim()}”`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
