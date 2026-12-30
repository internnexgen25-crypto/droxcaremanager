"use client";

import * as React from "react";
import { Download, Mic, Pause, Play, Send, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/components/chat/chat-types";
import { Button } from "@/components/ui/button";

export function VoiceMessageRecorder({
  onRecordingStateChange,
  onSendVoice,
  onCancel,
}: {
  onRecordingStateChange?: (recording: boolean) => void;
  onSendVoice: (file: File, durationSeconds: number) => Promise<void>;
  onCancel: () => void;
}) {
  const [phase, setPhase] = React.useState<"recording" | "paused" | "preview" | "error">("recording");
  const [seconds, setSeconds] = React.useState(0);
  const [bars, setBars] = React.useState<number[]>(() => Array(24).fill(18));
  const [audioBlob, setAudioBlob] = React.useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [playing, setPlaying] = React.useState(false);
  const [sending, setSending] = React.useState(false);

  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const rafRef = React.useRef<number | null>(null);
  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const chunksRef = React.useRef<BlobPart[]>([]);
  const audioElRef = React.useRef<HTMLAudioElement | null>(null);
  const pausedRef = React.useRef<boolean>(false);

  const cleanupMedia = React.useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;

    async function beginRecording() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Microphone recording is not supported in this browser.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;

        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";

        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        recorderRef.current = recorder;
        chunksRef.current = [];
        pausedRef.current = false;
        onRecordingStateChange?.(true);

        // Live waveform visualizer via Web Audio AnalyserNode
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteFrequencyData(data);
            const nextBars = Array.from({ length: 24 }, (_, idx) => {
              const v = data[idx % data.length] ?? 0;
              return Math.max(12, Math.min(100, Math.round((v / 255) * 100)));
            });
            setBars(nextBars);
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };

        recorder.onstop = () => {
          onRecordingStateChange?.(false);
          cleanupMedia();
          const finalType = recorder.mimeType || "audio/webm";
          const blob = new Blob(chunksRef.current, { type: finalType });
          setAudioBlob(blob);
          setPreviewUrl(URL.createObjectURL(blob));
          setPhase("preview");
        };

        recorder.start(250);
      } catch (err) {
        onRecordingStateChange?.(false);
        setPhase("error");
        toast.error(
          err instanceof Error
            ? err.message
            : "Microphone access denied. Enable mic permission in browser settings."
        );
      }
    }

    void beginRecording();

    const interval = setInterval(() => {
      if (!pausedRef.current && recorderRef.current?.state === "recording") {
        setSeconds((s) => s + 1);
      }
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(interval);
      onRecordingStateChange?.(false);
      if (
        recorderRef.current &&
        (recorderRef.current.state === "recording" || recorderRef.current.state === "paused")
      ) {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupMedia();
    };
  }, [cleanupMedia, onRecordingStateChange]);

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handlePauseResume() {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === "recording") {
      rec.pause();
      pausedRef.current = true;
      setPhase("paused");
    } else if (rec.state === "paused") {
      rec.resume();
      pausedRef.current = false;
      setPhase("recording");
    }
  }

  function handleStop() {
    if (
      recorderRef.current &&
      (recorderRef.current.state === "recording" || recorderRef.current.state === "paused")
    ) {
      recorderRef.current.stop();
    }
  }

  function handleCancel() {
    if (
      recorderRef.current &&
      (recorderRef.current.state === "recording" || recorderRef.current.state === "paused")
    ) {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    onRecordingStateChange?.(false);
    cleanupMedia();
    onCancel();
  }

  async function handleSend() {
    if (!audioBlob || sending) return;
    setSending(true);
    const ext = audioBlob.type.includes("mp4") ? "m4a" : "webm";
    const file = new File([audioBlob], `voice-note-${Date.now()}.${ext}`, {
      type: audioBlob.type || "audio/webm",
    });
    await onSendVoice(file, Math.max(1, seconds));
    setSending(false);
  }

  if (phase === "error") {
    return (
      <div className="flex flex-1 items-center justify-between gap-3 rounded-full border border-rose-300 bg-rose-50 px-4 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
        <span>Microphone permission unavailable.</span>
        <Button type="button" size="sm" variant="ghost" onClick={handleCancel}>
          Dismiss
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center gap-3 rounded-2xl border border-[#FF5800]/40 bg-[#FFF2EA]/80 px-3.5 py-2 dark:bg-[#FF5800]/15">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        onClick={handleCancel}
        aria-label="Discard recording"
        className="h-8 w-8 shrink-0 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/50"
      >
        <Trash2 className="h-4 w-4" />
      </Button>

      {phase === "recording" || phase === "paused" ? (
        <>
          <span
            className={cn(
              "flex h-2.5 w-2.5 shrink-0 rounded-full",
              phase === "recording" ? "animate-pulse bg-rose-600" : "bg-amber-500"
            )}
          />
          <span className="w-11 shrink-0 font-mono text-xs font-bold tabular-nums text-foreground">
            {formatDuration(seconds)}
          </span>
          <div className="flex h-7 flex-1 items-center gap-0.5 overflow-hidden">
            {bars.map((h, i) => (
              <span
                key={i}
                className={cn(
                  "flex-1 rounded-full transition-all duration-75",
                  phase === "paused" ? "bg-muted-foreground/40" : "bg-[#FF5800]"
                )}
                style={{ height: phase === "paused" ? "24%" : `${h}%` }}
              />
            ))}
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={handlePauseResume}
            aria-label={phase === "paused" ? "Resume recording" : "Pause recording"}
            title={phase === "paused" ? "Resume" : "Pause"}
            className="h-8 w-8 shrink-0 rounded-full"
          >
            {phase === "paused" ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={handleStop}
            className="h-8 gap-1.5 rounded-full"
          >
            <Square className="h-3 w-3 fill-current" />
            Preview
          </Button>
        </>
      ) : (
        <>
          {previewUrl && (
            <audio
              ref={audioElRef}
              src={previewUrl}
              onEnded={() => setPlaying(false)}
              className="hidden"
            />
          )}
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="h-8 w-8 shrink-0 rounded-full"
            onClick={() => {
              const el = audioElRef.current;
              if (!el) return;
              if (playing) {
                el.pause();
                setPlaying(false);
              } else {
                void el.play();
                setPlaying(true);
              }
            }}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </Button>
          <span className="flex-1 text-xs font-medium text-foreground">
            Voice Note Preview ({formatDuration(seconds)})
          </span>
          <Button
            type="button"
            size="sm"
            disabled={sending}
            onClick={() => void handleSend()}
            className="h-8 gap-1.5 rounded-full bg-[#FF5800] text-white hover:bg-[#E04D00]"
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? "Sending..." : "Send Voice"}
          </Button>
        </>
      )}
    </div>
  );
}

export function VoiceMessagePlayer({
  src,
  fileName,
  durationSeconds,
  mine,
  allowDownload = true,
}: {
  src?: string | null;
  fileName: string;
  durationSeconds?: number | null;
  mine: boolean;
  allowDownload?: boolean;
}) {
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(durationSeconds ?? 0);
  const [speed, setSpeed] = React.useState<1 | 1.5 | 2>(1);

  const staticHeights = React.useMemo(
    () => [38, 65, 48, 82, 92, 54, 74, 42, 88, 66, 52, 95, 72, 44, 68, 86, 56, 40],
    []
  );

  function togglePlay() {
    const el = audioRef.current;
    if (!el || !src) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.playbackRate = speed;
      void el.play();
      setPlaying(true);
    }
  }

  function cycleSpeed() {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  return (
    <div className="flex min-w-[230px] max-w-[290px] items-center gap-2.5 py-0.5">
      {src && (
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(Math.round(d));
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            setCurrentTime(el.currentTime);
            const total = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration || 1;
            setProgress(Math.min(100, (el.currentTime / total) * 100));
          }}
          onEnded={() => {
            setPlaying(false);
            setProgress(0);
            setCurrentTime(0);
          }}
        />
      )}

      <button
        type="button"
        onClick={togglePlay}
        disabled={!src}
        aria-label={playing ? "Pause voice message" : "Play voice message"}
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95",
          mine
            ? "bg-white/20 text-white hover:bg-white/30"
            : "bg-[#FF5800] text-white hover:bg-[#E04D00]"
        )}
      >
        {playing ? (
          <Pause className="h-4 w-4" />
        ) : src ? (
          <Play className="h-4 w-4 translate-x-0.5" />
        ) : (
          <Mic className="h-4 w-4 animate-pulse" />
        )}
      </button>

      <div className="flex-1 space-y-1">
        <div
          className="flex h-6 cursor-pointer items-center gap-0.5"
          onClick={(e) => {
            const el = audioRef.current;
            if (!el || !duration) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            el.currentTime = ratio * duration;
          }}
        >
          {staticHeights.map((h, i) => {
            const filled = (i / staticHeights.length) * 100 <= progress;
            return (
              <span
                key={i}
                className={cn(
                  "flex-1 rounded-full transition-colors",
                  filled
                    ? mine
                      ? "bg-white"
                      : "bg-[#FF5800]"
                    : mine
                      ? "bg-white/35"
                      : "bg-muted-foreground/30"
                )}
                style={{ height: `${h}%` }}
              />
            );
          })}
        </div>
        <div className={cn("flex items-center justify-between text-[10px] tabular-nums", mine ? "text-white/80" : "text-muted-foreground")}>
          <span>{playing ? formatDuration(currentTime) : formatDuration(duration)}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={cycleSpeed}
              className={cn(
                "rounded px-1.5 py-0.5 font-bold",
                mine ? "bg-white/20 text-white" : "bg-muted text-foreground"
              )}
            >
              {speed}x
            </button>
            {allowDownload && src && (
              <a
                href={src}
                download={fileName}
                target="_blank"
                rel="noreferrer"
                aria-label="Download voice note"
                className="opacity-80 hover:opacity-100"
              >
                <Download className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
