"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, Loader2, Mic, Send, Smile, Square, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { withTopLoader } from "@/components/shared/top-loader";
import { useInboxOptimistic } from "@/components/merchant/inbox-optimistic-context";
import type { Lang } from "@/lib/i18n";
import { agentReplySchema, type AgentReplyInput } from "@/lib/validations/inbox";
import { agentTypingAction, sendAgentReplyAction } from "@/server/actions/inbox";
import { TypingIndicator } from "@/components/team/typing-indicator";

const ENABLE_VOICE_RECORDING = false;

const QUICK_EMOJIS = [
  // Faces & expressions
  "😊", "😄", "😁", "🥰", "😍", "🤩", "😘", "🤗",
  "😉", "😌", "😇", "🥳", "😎", "🤔", "😅", "😂",
  "🥹", "😢", "😔", "🙏", "🤝", "👋", "👏", "🙌",
  // Gestures & hearts
  "👍", "👌", "✌️", "🤞", "💪", "❤️", "💖", "💕",
  "💜", "💙", "💚", "🧡", "🤍", "🖤", "💯", "🔥",
  // Shopping, fashion & products
  "🛍️", "🛒", "📦", "🚚", "✈️", "🎁", "🎀", "🏷️",
  "👕", "👗", "👚", "👖", "🧥", "👟", "👠", "👜",
  "⌚", "📱", "💻", "🎧", "💄", "💍", "🕶️", "🧢",
  // Business, payment & status
  "💰", "💵", "💳", "🧾", "📍", "📞", "💬", "⏰",
  "✅", "☑️", "❌", "⚠️", "⭐", "🌟", "✨", "🎉",
  "🎊", "🚀", "⚡", "💎", "👑", "🏆", "🫶", "🫡",
];

export function ReplyBox({ conversationId, lang = "en" }: { conversationId: string; lang?: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const opt = useInboxOptimistic();
  const [showEmoji, setShowEmoji] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const imageInputRef = useRef<HTMLInputElement>(null);
  // Tell teammates we're typing, at most every 3 s.
  const lastTypingPing = useRef(0);
  const pingTyping = () => {
    const now = Date.now();
    if (now - lastTypingPing.current < 3000) return;
    lastTypingPing.current = now;
    void agentTypingAction({ conversationId }).catch(() => undefined);
  };
  const emojiWrapRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const form = useForm<AgentReplyInput>({
    resolver: zodResolver(agentReplySchema),
    defaultValues: { conversationId, text: "", imageUrls: [], audioUrls: [] },
  });

  const imageUrls = form.watch("imageUrls");
  const audioUrls = form.watch("audioUrls");

  useEffect(() => {
    form.setValue("conversationId", conversationId);
  }, [conversationId, form]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (emojiWrapRef.current && !emojiWrapRef.current.contains(e.target as Node)) {
        setShowEmoji(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  async function uploadMedia(file: Blob, filename: string, kind: "chat_image" | "chat_audio"): Promise<string | null> {
    const fd = new FormData();
    fd.append("file", file, filename);
    fd.append("kind", kind);
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error ?? (bn ? "আপলোড ব্যর্থ হয়েছে" : "Upload failed"));
    }
    return data.url;
  }

  async function handleImageFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const current = form.getValues("imageUrls");
    const slots = Math.max(0, 3 - current.length);
    if (slots === 0) {
      toast.error(bn ? "একসাথে সর্বোচ্চ ৩টি ছবি পাঠানো যাবে" : "You can send up to 3 images at once");
      return;
    }
    if (files.length > slots) {
      toast.error(bn ? "একসাথে সর্বোচ্চ ৩টি ছবি পাঠানো যাবে" : "You can send up to 3 images at once");
    }

    setUploadingImage(true);
    try {
      const nextUrls = [...current];
      for (const file of Array.from(files).slice(0, slots)) {
        const url = await uploadMedia(file, file.name || "image.jpg", "chat_image");
        if (url) nextUrls.push(url);
      }
      form.setValue("imageUrls", nextUrls, { shouldValidate: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : bn ? "ছবি আপলোড করা যায়নি" : "Failed to upload image");
    } finally {
      setUploadingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  }

  async function toggleRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      return;
    }

    if (audioUrls.length >= 2) {
      toast.error(bn ? "সর্বোচ্চ ২টি ভয়েস মেসেজ যুক্ত করা যাবে" : "You can attach up to 2 voice notes");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error(bn ? "আপনার ব্রাউজারে ভয়েস রেকর্ডিং সাপোর্ট নেই" : "Voice recording is not supported in this browser");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorderOptions: MediaRecorderOptions = {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 32000,
      };
      const recorder = new MediaRecorder(stream, recorderOptions);
      recordChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        if (recordTimerRef.current) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setRecording(false);
        setRecordSeconds(0);
        stream.getTracks().forEach((t) => t.stop());

        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size < 200) return;
        setUploadingAudio(true);
        try {
          const url = await uploadMedia(blob, "voice-note.webm", "chat_audio");
          if (url) {
            form.setValue("audioUrls", [...form.getValues("audioUrls"), url], { shouldValidate: true });
          }
        } catch (err) {
          toast.error(err instanceof Error ? err.message : bn ? "ভয়েস আপলোড করা যায়নি" : "Failed to upload voice note");
        } finally {
          setUploadingAudio(false);
        }
      };

      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      toast.error(bn ? "মাইক্রোফোন পারমিশন পাওয়া যায়নি" : "Microphone permission denied");
    }
  }

  function insertEmoji(emoji: string) {
    const current = form.getValues("text") ?? "";
    form.setValue("text", `${current}${emoji}`, { shouldValidate: true });
    setShowEmoji(false);
  }

  const onSubmit = form.handleSubmit(async (values) => {
    const tempId = `opt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    opt?.addPending({
      tempId,
      text: values.text,
      imageUrls: values.imageUrls,
      audioUrls: values.audioUrls,
    });
    form.reset({ conversationId, text: "", imageUrls: [], audioUrls: [] });
    setShowEmoji(false);

    const result = await withTopLoader(() => sendAgentReplyAction(values));
    if (result.ok) {
      opt?.resolvePending(tempId, result.data);
      startRefresh(() => {
        router.refresh();
      });
    } else {
      opt?.markFailed(tempId, result.message);
      toast.error(result.message);
    }
  });

  const busy = form.formState.isSubmitting || uploadingImage || uploadingAudio || recording;

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="relative border-t bg-card p-3" noValidate>
        <TypingIndicator conversationId={conversationId} lang={lang} />
        {(imageUrls.length > 0 || audioUrls.length > 0) && (
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            {imageUrls.map((url, idx) => (
              <div key={`${url}-${idx}`} className="group relative h-14 w-14 overflow-hidden rounded-xl border border-white/15 bg-white/[0.04]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="Attachment" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    form.setValue(
                      "imageUrls",
                      imageUrls.filter((_, i) => i !== idx),
                      { shouldValidate: true },
                    );
                    void fetch("/api/upload", {
                      method: "DELETE",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ url }),
                    }).catch(() => undefined);
                  }}
                  className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white hover:bg-red-500"
                  aria-label={bn ? "ছবি সরান" : "Remove image"}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {audioUrls.map((url, idx) => (
              <div key={`${url}-${idx}`} className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-2 py-1">
                <audio controls preload="metadata" src={url} className="h-7 w-44" />
                <button
                  type="button"
                  onClick={() => {
                    form.setValue(
                      "audioUrls",
                      audioUrls.filter((_, i) => i !== idx),
                      { shouldValidate: true },
                    );
                    void fetch("/api/upload", {
                      method: "DELETE",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ url }),
                    }).catch(() => undefined);
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded-full text-slate-300 hover:bg-red-500/20 hover:text-red-300"
                  aria-label={bn ? "ভয়েস সরান" : "Remove voice note"}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <FormField
          control={form.control}
          name="text"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-end gap-2">
                <div className="flex shrink-0 items-center gap-1 pb-1">
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleImageFiles(e.target.files)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={uploadingImage || recording || imageUrls.length >= 3}
                    onClick={() => imageInputRef.current?.click()}
                    className="h-9 w-9 rounded-xl text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    title={bn ? "ছবি পাঠান" : "Attach image"}
                    aria-label={bn ? "ছবি পাঠান" : "Attach image"}
                  >
                    {uploadingImage ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                  </Button>

                  {ENABLE_VOICE_RECORDING && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={uploadingAudio}
                      onClick={() => void toggleRecording()}
                      className={
                        recording
                          ? "h-9 w-9 rounded-xl bg-red-500/20 text-red-400 hover:bg-red-500/30"
                          : "h-9 w-9 rounded-xl text-slate-300 hover:bg-white/[0.06] hover:text-white"
                      }
                      title={recording ? (bn ? "রেকর্ডিং থামান" : "Stop recording") : bn ? "ভয়েস রেকর্ড করুন" : "Record voice"}
                      aria-label={recording ? (bn ? "রেকর্ডিং থামান" : "Stop recording") : bn ? "ভয়েস রেকর্ড করুন" : "Record voice"}
                    >
                      {uploadingAudio ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : recording ? (
                        <Square className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </Button>
                  )}

                  <DropdownMenu open={showEmoji} onOpenChange={setShowEmoji}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 rounded-xl text-slate-300 hover:bg-white/[0.06] hover:text-white"
                        title={bn ? "ইমোজি যোগ করুন" : "Add emoji"}
                        aria-label={bn ? "ইমোজি যোগ করুন" : "Add emoji"}
                      >
                        <Smile className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="top" align="start" className="w-72 rounded-2xl p-2">
                      <div className="scrollbar-thin grid max-h-56 grid-cols-8 gap-1 overflow-y-auto pr-0.5">
                        {QUICK_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => insertEmoji(em)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-base transition hover:bg-white/[0.1]"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <FormControl>
                  <Textarea
                    rows={1}
                    markdown={false}
                    maxLength={2000}
                    showCount={false}
                    className="min-h-[44px] max-h-32 flex-1 resize-none rounded-xl border-white/10 bg-white/[0.04] text-sm text-slate-100 placeholder:text-slate-400"
                    placeholder={
                      recording
                        ? bn
                          ? `ভয়েস রেকর্ড হচ্ছে… (${Math.floor(recordSeconds / 60)}:${String(recordSeconds % 60).padStart(2, "0")}) — থামাতে স্টপ বাটনে ক্লিক করুন`
                          : `Recording voice… (${Math.floor(recordSeconds / 60)}:${String(recordSeconds % 60).padStart(2, "0")}) — click Stop when done`
                        : bn
                          ? "মার্চেন্ট হিসেবে উত্তর লিখুন… (মেসেজ পাঠালে AI থেমে যাবে)"
                          : "Reply as merchant… (sending pauses the AI)"
                    }
                    {...field}
                    onChange={(e) => {
                      field.onChange(e);
                      if (e.target.value.trim()) pingTyping();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void onSubmit();
                      }
                    }}
                  />
                </FormControl>

                <Button
                  type="submit"
                  className="h-[44px] shrink-0 gap-2 rounded-xl px-4 font-semibold sm:px-5"
                  disabled={busy}
                  aria-label={bn ? "উত্তর পাঠান" : "Send reply"}
                >
                  {form.formState.isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  <span className="hidden sm:inline">{bn ? "পাঠান" : "Send"}</span>
                </Button>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      </form>
    </Form>
  );
}
