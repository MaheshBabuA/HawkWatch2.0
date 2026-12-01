"use client";

import type React from "react";
import { useState, useRef, useEffect, useCallback } from "react";
import { Upload, Save, Clock, AlertTriangle, ShieldCheck } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Timestamp } from "@/app/types";
import { detectEvents, type VideoEvent } from "./actions";
import Link from "next/link";

interface SavedVideo {
  id: string;
  name: string;
  url: string;
  thumbnailUrl: string;
  timestamps: Timestamp[];
}

const MAX_FRAME_WIDTH = 512;
const FRAME_JPEG_QUALITY = 0.5;

const QUICK_SAMPLES = [
  {
    label: "Sample 1: Office Robbery",
    filename: "cam1_masked_computer_robbery.mp4",
    url: "/videos/paradox/cam1_masked_computer_robbery.mp4",
  },
  {
    label: "Sample 2: Bank Gunpoint",
    filename: "cam2_armed_bank_gunpoint_robbery.mp4",
    url: "/videos/paradox/cam2_armed_bank_gunpoint_robbery.mp4",
  },
  {
    label: "Sample 3: Assault Collapse",
    filename: "cam3_group_assault_unconscious.mp4",
    url: "/videos/paradox/cam3_group_assault_unconscious.mp4",
  },
  {
    label: "Sample 4: Hoodie Shoplift",
    filename: "cam4_hoodie_shoplifting_aisle.mp4",
    url: "/videos/paradox/cam4_hoodie_shoplifting_aisle.mp4",
  },
  {
    label: "Sample 5: Bag Concealment",
    filename: "cam5_hoodie_bag_concealment_theft.mp4",
    url: "/videos/paradox/cam5_hoodie_bag_concealment_theft.mp4",
  },
  {
    label: "Sample 6: Chest Pain Emergency",
    filename: "cam6_medical_chest_pain_collapse.mp4",
    url: "/videos/paradox/cam6_medical_chest_pain_collapse.mp4",
  },
];

export default function UploadPage() {
  const [videoUrl, setVideoUrl] = useState<string>("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [events, setEvents] = useState<VideoEvent[]>([]);
  const [selectedEventIdx, setSelectedEventIdx] = useState<number | null>(null);
  const [analysisSource, setAnalysisSource] = useState<"vision" | "fallback" | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [videoName, setVideoName] = useState("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);

  const getActiveEvent = useCallback(
    (currentTime: number): VideoEvent | null => {
      if (events.length === 0) return null;

      let closest: VideoEvent | null = null;
      let minDiff = Infinity;
      for (const ev of events) {
        const diff = Math.abs(currentTime - ev.seconds);
        if (diff <= 4 && diff < minDiff) {
          minDiff = diff;
          closest = ev;
        }
      }

      if (closest) return closest;
      if (selectedEventIdx !== null && events[selectedEventIdx]) {
        return events[selectedEventIdx];
      }
      return null;
    },
    [events, selectedEventIdx]
  );

  const drawOverlayBoxes = useCallback(
    (now: number = performance.now()) => {
      const canvas = overlayCanvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      const activeEvent = getActiveEvent(video.currentTime || 0);
      if (!activeEvent || !activeEvent.boxes || activeEvent.boxes.length === 0) {
        return;
      }

      const pulse = 0.65 + 0.35 * Math.sin(now / 180);

      activeEvent.boxes.forEach((box) => {
        const x1 = (box.xmin / 1000) * width;
        const y1 = (box.ymin / 1000) * height;
        const x2 = (box.xmax / 1000) * width;
        const y2 = (box.ymax / 1000) * height;
        const boxW = Math.max(24, x2 - x1);
        const boxH = Math.max(24, y2 - y1);

        const isCritical = activeEvent.severity === "CRITICAL";
        const color = box.isThreat
          ? isCritical
            ? "#EF4444"
            : "#F59E0B"
          : "#10B981";
        const fill = box.isThreat
          ? isCritical
            ? "rgba(239, 68, 68, 0.10)"
            : "rgba(245, 158, 11, 0.10)"
          : "rgba(16, 185, 129, 0.08)";

        ctx.save();
        ctx.fillStyle = fill;
        ctx.fillRect(x1, y1, boxW, boxH);

        ctx.strokeStyle = color;
        ctx.globalAlpha = box.isThreat ? pulse : 0.9;
        ctx.lineWidth = box.isThreat ? 2.5 : 2;
        ctx.strokeRect(x1, y1, boxW, boxH);

        // Corner brackets
        const cornerLen = Math.min(20, boxW * 0.25, boxH * 0.25);
        ctx.lineWidth = box.isThreat ? 4 : 3;
        ctx.beginPath();
        ctx.moveTo(x1, y1 + cornerLen);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x1 + cornerLen, y1);
        ctx.moveTo(x1 + boxW - cornerLen, y1);
        ctx.lineTo(x1 + boxW, y1);
        ctx.lineTo(x1 + boxW, y1 + cornerLen);
        ctx.moveTo(x1 + boxW, y1 + boxH - cornerLen);
        ctx.lineTo(x1 + boxW, y1 + boxH);
        ctx.lineTo(x1 + boxW - cornerLen, y1 + boxH);
        ctx.moveTo(x1 + cornerLen, y1 + boxH);
        ctx.lineTo(x1, y1 + boxH);
        ctx.lineTo(x1, y1 + boxH - cornerLen);
        ctx.stroke();

        // Top alert / status badge
        ctx.globalAlpha = 0.95;
        ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
        const textWidth = ctx.measureText(box.label).width;
        const pillW = textWidth + 14;
        const pillH = 20;
        const pillX = Math.max(4, Math.min(width - pillW - 4, x1));
        const pillY = Math.max(4, y1 - pillH - 4);

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 4);
        ctx.fill();

        ctx.fillStyle = "#09090b";
        ctx.fillText(box.label, pillX + 7, pillY + 14);
        ctx.restore();
      });
    },
    [getActiveEvent]
  );

  // Synced requestAnimationFrame loop while video plays + immediate redraw on selection
  useEffect(() => {
    const loop = (now: number) => {
      drawOverlayBoxes(now);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [drawOverlayBoxes]);

  const extractKeyframes = (
    localUrl: string
  ): Promise<{ duration: number; frames: string[] }> => {
    return new Promise((resolve) => {
      const probe = document.createElement("video");
      probe.preload = "auto";
      probe.muted = true;
      probe.playsInline = true;

      let settled = false;
      const finish = (duration: number, frames: string[]) => {
        if (settled) return;
        settled = true;
        probe.removeAttribute("src");
        probe.load();
        resolve({ duration, frames });
      };

      const hardTimeout = setTimeout(() => {
        finish(30, []);
      }, 3500);

      const captureAt = (targetSec: number): Promise<string | null> => {
        return new Promise((res) => {
          const seekTimer = setTimeout(() => res(null), 1000);
          probe.onseeked = () => {
            clearTimeout(seekTimer);
            if (
              probe.readyState < 2 ||
              probe.videoWidth <= 0 ||
              probe.videoHeight <= 0
            ) {
              res(null);
              return;
            }
            const canvas = document.createElement("canvas");
            const scale = Math.min(1, MAX_FRAME_WIDTH / probe.videoWidth);
            canvas.width = Math.round(probe.videoWidth * scale);
            canvas.height = Math.round(probe.videoHeight * scale);
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              res(null);
              return;
            }
            ctx.drawImage(probe, 0, 0, canvas.width, canvas.height);
            res(canvas.toDataURL("image/jpeg", FRAME_JPEG_QUALITY));
          };
          try {
            probe.currentTime = targetSec;
          } catch {
            clearTimeout(seekTimer);
            res(null);
          }
        });
      };

      probe.onloadeddata = async () => {
        const dur =
          Number.isFinite(probe.duration) && probe.duration > 0
            ? Math.round(probe.duration)
            : 30;
        const frames: string[] = [];
        const f1 = await captureAt(Math.max(0.2, dur * 0.18));
        if (f1) frames.push(f1);
        const f2 = await captureAt(Math.max(0.4, dur * 0.5));
        if (f2) frames.push(f2);
        const f3 = await captureAt(Math.max(0.6, dur * 0.82));
        if (f3) frames.push(f3);
        clearTimeout(hardTimeout);
        finish(dur, frames);
      };

      probe.onerror = () => {
        clearTimeout(hardTimeout);
        finish(30, []);
      };

      probe.src = localUrl;
    });
  };

  const analyzeVideoSource = async (
    sourceUrl: string,
    filename: string,
    fileSize: number
  ) => {
    setVideoUrl(sourceUrl);
    setVideoName(filename);
    setEvents([]);
    setSelectedEventIdx(null);
    setAnalysisSource(null);
    setIsAnalyzing(true);
    setUploadProgress(25);

    const { duration, frames } = await extractKeyframes(sourceUrl);
    setUploadProgress(65);

    const result = await detectEvents({
      filename,
      fileSize,
      duration,
      frames,
    });

    setEvents(result.events);
    setSelectedEventIdx(result.events.length > 0 ? 0 : null);
    setAnalysisSource(result.source);
    setUploadProgress(100);
    setIsAnalyzing(false);
  };

  const handleFileUpload = async (e: { target: { files: FileList | null } }) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const localUrl = URL.createObjectURL(file);
    await analyzeVideoSource(localUrl, file.name, file.size);
  };

  const handleQuickSample = async (sample: (typeof QUICK_SAMPLES)[number]) => {
    if (isAnalyzing) return;
    await analyzeVideoSource(sample.url, sample.filename, 1024 * 1024);
  };

  const handleEventClick = (seconds: number, idx: number) => {
    setSelectedEventIdx(idx);
    if (!videoRef.current) return;
    videoRef.current.currentTime = seconds;
    drawOverlayBoxes(performance.now());
    videoRef.current.play().catch(() => {});
  };

  const handleSaveVideo = () => {
    if (!videoUrl || !videoName) return;

    const timestamps: Timestamp[] = events.map((ev) => ({
      timestamp: ev.timestamp,
      description: ev.description,
      isDangerous: ev.isDangerous,
    }));

    const savedVideos: SavedVideo[] = JSON.parse(
      localStorage.getItem("savedVideos") || "[]"
    );
    const newVideo: SavedVideo = {
      id: Date.now().toString(),
      name: videoName,
      url: videoUrl,
      thumbnailUrl: videoUrl,
      timestamps,
    };
    savedVideos.push(newVideo);
    localStorage.setItem("savedVideos", JSON.stringify(savedVideos));
    alert("Video saved successfully!");
  };

  return (
    <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
      <div className="w-full max-w-4xl relative">
        <div className="relative z-10 p-4 sm:p-8">
          <div className="space-y-6">
            <div className="text-center">
              <h1 className="text-3xl font-bold mb-2 text-white">
                Video Incident Analyzer
              </h1>
              <p className="text-zinc-400 text-sm">
                Upload any CCTV clip for AI tracking boxes &amp; clickable incident timestamps
              </p>
            </div>

            {/* Quick-Load Sample Pills */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {QUICK_SAMPLES.map((sample) => (
                <button
                  key={sample.url}
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => handleQuickSample(sample)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    videoUrl === sample.url
                      ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                      : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800 hover:border-zinc-700"
                  } disabled:opacity-50`}
                >
                  {sample.label}
                </button>
              ))}
            </div>

            {!videoUrl && (
              <div className="flex justify-center">
                <div className="w-full max-w-md">
                  <label
                    htmlFor="video-upload"
                    className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer border-zinc-700 hover:bg-zinc-800/50 transition-colors"
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.currentTarget.classList.add("border-purple-500");
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.currentTarget.classList.remove("border-purple-500");
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.currentTarget.classList.remove("border-purple-500");

                      const file = e.dataTransfer.files[0];
                      if (file && file.type.startsWith("video/")) {
                        const dataTransfer = new DataTransfer();
                        dataTransfer.items.add(file);
                        handleFileUpload({ target: { files: dataTransfer.files } });
                      }
                    }}
                  >
                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                      <Upload className="h-8 w-8 mb-2 text-zinc-400" />
                      <p className="mb-2 text-sm text-zinc-400">
                        <span className="font-semibold">Click to upload</span> or drag and drop
                      </p>
                    </div>
                    <input
                      id="video-upload"
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={handleFileUpload}
                      disabled={isAnalyzing}
                    />
                  </label>
                </div>
              </div>
            )}

            {isAnalyzing && (
              <div className="space-y-2">
                <Progress value={uploadProgress} className="w-full" />
                <p className="text-center text-sm text-zinc-400">
                  Extracting keyframes &amp; running incident vision analysis...
                </p>
              </div>
            )}

            {videoUrl && (
              <div className="space-y-4">
                {/* Video Player with Synced Bounding-Box Canvas Overlay */}
                <div className="relative inline-block w-full aspect-video rounded-lg overflow-hidden bg-zinc-950 border border-zinc-800">
                  <video
                    ref={videoRef}
                    src={videoUrl}
                    controls
                    playsInline
                    onTimeUpdate={() => drawOverlayBoxes(performance.now())}
                    className="w-full h-full object-contain bg-black"
                  />
                  <canvas
                    ref={overlayCanvasRef}
                    className="absolute inset-0 w-full h-full pointer-events-none z-10"
                  />
                </div>

                {events.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-zinc-300">
                        Detected Timeline Events (click to jump &amp; view tracking boxes)
                      </h2>
                      {analysisSource && (
                        <span className="text-[11px] font-mono text-zinc-400">
                          {analysisSource === "vision"
                            ? "Gemini 2.5 Flash Vision"
                            : "Deterministic Scenario Match"}
                        </span>
                      )}
                    </div>
                    <div className="grid gap-2">
                      {events.map((ev, idx) => (
                        <button
                          key={`${ev.timestamp}-${idx}`}
                          type="button"
                          onClick={() => handleEventClick(ev.seconds, idx)}
                          className={`w-full text-left p-3 rounded-lg border transition-colors flex items-start justify-between gap-3 ${
                            selectedEventIdx === idx ? "ring-1 ring-white/50 " : ""
                          }${
                            ev.severity === "CRITICAL"
                              ? "bg-red-950/35 border-red-800/80 hover:bg-red-950/55 text-red-100"
                              : ev.severity === "SUSPICIOUS"
                                ? "bg-amber-950/35 border-amber-800/80 hover:bg-amber-950/55 text-amber-100"
                                : "bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-zinc-200"
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-xs font-semibold flex-wrap">
                              {ev.severity === "SAFE" ? (
                                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                              ) : (
                                <AlertTriangle
                                  className={`w-4 h-4 ${
                                    ev.severity === "CRITICAL"
                                      ? "text-red-400"
                                      : "text-amber-400"
                                  }`}
                                />
                              )}
                              <span>{ev.severity}</span>
                              <span className="text-zinc-500">·</span>
                              <span>{ev.category}</span>
                              <span className="text-zinc-500">·</span>
                              <span>{ev.confidence}%</span>
                            </div>
                            <p className="text-sm">{ev.description}</p>
                          </div>
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-black/50 font-mono text-xs shrink-0">
                            <Clock className="w-3 h-3" />
                            {ev.timestamp}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center space-x-2">
                  <Input
                    type="text"
                    placeholder="Video name"
                    value={videoName}
                    onChange={(e) => setVideoName(e.target.value)}
                    className="bg-zinc-800 border-zinc-700 text-white"
                  />
                  <Button
                    type="button"
                    onClick={handleSaveVideo}
                    className="bg-white text-black hover:bg-gray-200"
                  >
                    <Save className="w-4 h-4 mr-2" />
                    Save Video
                  </Button>
                </div>
              </div>
            )}

            <div className="text-center">
              <Link href="/pages/saved-videos" className="text-white hover:text-gray-300 text-sm">
                View Saved Videos
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
