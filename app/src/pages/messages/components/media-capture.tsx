import { useCallback, useEffect, useRef, useState } from "react";
import { Circle, Mic, RotateCcw, Square, TriangleAlert, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

/**
 * 12 §45 — recording in the composer: audio clips (voice messages), video clips and voice dictation.
 * Clips are recorded in the browser (MediaRecorder) and attached like any other file, so they follow the
 * conversation's posting rules, file policy and encryption. Dictation uses the browser's speech recognition
 * and only types text into the message field; nothing is uploaded.
 */

export type ClipMode = "audio" | "video";

/** Longest clip, as in Slack. */
const MAX_SECONDS = 5 * 60;

const MIME_CANDIDATES: Record<ClipMode, string[]> = {
    audio: ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"],
    video: ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"],
};

const pickMime = (mode: ClipMode) => MIME_CANDIDATES[mode].find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";

const extFor = (mime: string) => (mime.includes("mp4") ? (mime.startsWith("audio") ? "m4a" : "mp4") : mime.includes("ogg") ? "ogg" : "webm");

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export const canRecordClips = () => typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

const stamp = () => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`;
};

type Phase = "starting" | "ready" | "recording" | "review" | "error";

interface ClipRecorderDialogProps {
    mode: ClipMode | null;
    onClose: () => void;
    /** The finished clip, ready to attach. */
    onDone: (file: File, mode: ClipMode) => void;
}

/** Record an audio or video clip: live preview → record (up to 5 minutes) → play it back → attach or record again. */
export function ClipRecorderDialog({ mode, onClose, onDone }: ClipRecorderDialogProps) {
    const open = mode !== null;
    const [phase, setPhase] = useState<Phase>("starting");
    const [error, setError] = useState<string | null>(null);
    const [seconds, setSeconds] = useState(0);
    const [level, setLevel] = useState(0);
    const [clip, setClip] = useState<{ url: string; file: File } | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const previewRef = useRef<HTMLVideoElement>(null);
    const tickRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

    const stopStream = useCallback(() => {
        clearInterval(tickRef.current);
        if (recorderRef.current?.state === "recording") {
            recorderRef.current.ondataavailable = null;
            recorderRef.current.onstop = null;
            recorderRef.current.stop();
        }
        recorderRef.current = null;
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
    }, []);

    // Camera / microphone while the dialog is open.
    useEffect(() => {
        if (!mode) return;
        let cancelled = false;
        setPhase("starting");
        setError(null);
        setSeconds(0);
        setClip(null);
        navigator.mediaDevices
            .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: mode === "video" ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } : false })
            .then((stream) => {
                if (cancelled) return stream.getTracks().forEach((t) => t.stop());
                streamRef.current = stream;
                if (previewRef.current) previewRef.current.srcObject = stream;
                setPhase("ready");
            })
            .catch((e: DOMException) => {
                if (cancelled) return;
                setPhase("error");
                setError(
                    e?.name === "NotAllowedError"
                        ? `Allow access to your ${mode === "video" ? "camera and microphone" : "microphone"} in the browser to record a clip.`
                        : e?.name === "NotFoundError"
                            ? `No ${mode === "video" ? "camera" : "microphone"} was found.`
                            : "Recording could not start on this device.",
                );
            });
        return () => { cancelled = true; stopStream(); };
    }, [mode, stopStream]);

    // Input level for the audio meter (the stream is live in both ready and recording).
    useEffect(() => {
        const stream = streamRef.current;
        if (!stream || (phase !== "ready" && phase !== "recording") || !stream.getAudioTracks().length) return;
        const ctx = new AudioContext();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        let frame = 0;
        const loop = () => {
            analyser.getByteTimeDomainData(data);
            let peak = 0;
            for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
            setLevel(Math.min(1, peak / 64));
            frame = requestAnimationFrame(loop);
        };
        loop();
        return () => { cancelAnimationFrame(frame); void ctx.close(); };
    }, [phase]);

    // Revoke the playback URL when it is replaced or the dialog closes.
    useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

    // Show the live stream again after "Record again".
    useEffect(() => {
        if (phase === "ready" && previewRef.current && streamRef.current && previewRef.current.srcObject !== streamRef.current) previewRef.current.srcObject = streamRef.current;
    }, [phase]);

    const start = () => {
        const stream = streamRef.current;
        if (!stream || !mode) return;
        const mime = pickMime(mode);
        const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        recorder.onstop = () => {
            clearInterval(tickRef.current);
            const type = recorder.mimeType || mime || (mode === "video" ? "video/webm" : "audio/webm");
            const blob = new Blob(chunks, { type });
            const file = new File([blob], `${mode === "video" ? "Video clip" : "Audio clip"} ${stamp()}.${extFor(type)}`, { type: type.split(";")[0] });
            setClip({ url: URL.createObjectURL(blob), file });
            setPhase("review");
        };
        recorderRef.current = recorder;
        recorder.start(250);
        setSeconds(0);
        setPhase("recording");
        const began = Date.now();
        tickRef.current = setInterval(() => {
            const s = Math.floor((Date.now() - began) / 1000);
            setSeconds(s);
            if (s >= MAX_SECONDS) stop();
        }, 250);
    };

    const stop = () => {
        if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    };

    const again = () => {
        setClip(null);
        setSeconds(0);
        setPhase("ready");
    };

    const attach = () => {
        if (!clip || !mode) return;
        onDone(clip.file, mode);
        onClose();
    };

    const isVideo = mode === "video";
    const title = isVideo ? "Record a video clip" : "Record an audio clip";

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className={cn("gap-4", isVideo ? "sm:max-w-xl" : "sm:max-w-md")} dirty={phase === "recording" || phase === "review"}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>Up to {MAX_SECONDS / 60} minutes. You can play it back before adding it to your message.</DialogDescription>
                </DialogHeader>

                {phase === "error" ? (
                    <div className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger-soft p-3 text-[13px] text-danger">
                        <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {error}
                    </div>
                ) : isVideo ? (
                    <div className="relative aspect-video overflow-hidden rounded-lg border border-border bg-secondary">
                        {phase === "review" && clip ? (
                            <video src={clip.url} controls autoPlay className="size-full bg-black object-contain" />
                        ) : (
                            <video ref={previewRef} autoPlay muted playsInline className="size-full -scale-x-100 object-cover" />
                        )}
                        {phase === "starting" && <div className="absolute inset-0 grid place-items-center text-[13px] text-muted-foreground">Starting the camera…</div>}
                        {phase === "recording" && (
                            <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white tabular">
                                <Circle className="size-2.5 animate-pulse fill-danger text-danger" /> {mmss(seconds)}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="space-y-3 rounded-lg border border-border bg-secondary p-4">
                        {phase === "review" && clip ? (
                            <audio src={clip.url} controls autoPlay className="w-full" />
                        ) : (
                            <div className="flex items-center gap-3">
                                <div className={cn("grid size-10 shrink-0 place-items-center rounded-full", phase === "recording" ? "bg-danger-soft text-danger" : "bg-card text-muted-foreground")}>
                                    <Mic className="size-5" />
                                </div>
                                <div className="flex h-8 flex-1 items-center gap-[3px]" aria-hidden>
                                    {Array.from({ length: 28 }, (_, i) => {
                                        const wave = Math.abs(Math.sin((i + seconds) * 0.9));
                                        const h = phase === "starting" ? 0.08 : Math.max(0.08, level * (0.35 + 0.65 * wave));
                                        return <span key={i} className={cn("w-1 rounded-full transition-[height] duration-75", phase === "recording" ? "bg-danger" : "bg-muted-foreground/50")} style={{ height: `${h * 100}%` }} />;
                                    })}
                                </div>
                                <span className="w-12 text-right text-[13px] text-muted-foreground tabular">{mmss(seconds)}</span>
                            </div>
                        )}
                        {phase === "starting" && <p className="text-xs text-muted-foreground">Starting the microphone…</p>}
                    </div>
                )}

                <DialogFooter className="gap-2 sm:justify-between">
                    <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
                    <div className="flex flex-col-reverse gap-2 sm:flex-row">
                        {phase === "review" && <Button type="button" variant="outline" onClick={again}><RotateCcw /> Record again</Button>}
                        {phase === "recording" ? (
                            <Button type="button" variant="destructive" onClick={stop}><Square className="fill-current" /> Stop · {mmss(seconds)}</Button>
                        ) : phase === "review" ? (
                            <Button type="button" onClick={attach}>Add to message</Button>
                        ) : (
                            <Button type="button" onClick={start} disabled={phase !== "ready"}>
                                {isVideo ? <Video /> : <Mic />} Start recording
                            </Button>
                        )}
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/* ---------- Voice dictation (Web Speech API) ---------- */

interface SpeechAlternative { transcript: string }
interface SpeechResult { isFinal: boolean; 0: SpeechAlternative }
interface SpeechEvent { resultIndex: number; results: ArrayLike<SpeechResult> }
interface SpeechRecognitionLike {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((e: SpeechEvent) => void) | null;
    onerror: ((e: { error: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
}
type SpeechCtor = new () => SpeechRecognitionLike;

const speechCtor = (): SpeechCtor | undefined => {
    if (typeof window === "undefined") return undefined;
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/**
 * Dictate into the message field: finished phrases are passed to `onText`, the phrase being spoken is in `interim`.
 * Not every browser has speech recognition (e.g. Firefox): `supported` is false there and the button is hidden.
 */
export function useDictation(onText: (text: string) => void) {
    const [listening, setListening] = useState(false);
    const [interim, setInterim] = useState("");
    const recRef = useRef<SpeechRecognitionLike | null>(null);
    const onTextRef = useRef(onText);
    onTextRef.current = onText;
    const supported = !!speechCtor();

    const stop = useCallback(() => {
        recRef.current?.stop();
    }, []);

    const start = useCallback(() => {
        const Ctor = speechCtor();
        if (!Ctor || recRef.current) return;
        const rec = new Ctor();
        rec.lang = navigator.language || "en-US";
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (e) => {
            let pending = "";
            for (let i = e.resultIndex; i < e.results.length; i++) {
                const r = e.results[i];
                if (r.isFinal) onTextRef.current(r[0].transcript.trim());
                else pending += r[0].transcript;
            }
            setInterim(pending.trim());
        };
        rec.onerror = (e) => {
            if (e.error === "not-allowed" || e.error === "service-not-allowed") toast({ variant: "destructive", title: "Dictation is blocked", description: "Allow microphone access in the browser to dictate." });
            else if (e.error !== "no-speech" && e.error !== "aborted") toast({ variant: "destructive", title: "Dictation stopped", description: "Speech could not be recognized. Try again." });
        };
        rec.onend = () => {
            recRef.current = null;
            setListening(false);
            setInterim("");
        };
        recRef.current = rec;
        rec.start();
        setListening(true);
    }, []);

    useEffect(() => () => recRef.current?.stop(), []);

    return { supported, listening, interim, start, stop, toggle: () => (recRef.current ? stop() : start()) };
}
