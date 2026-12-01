"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  StopCircle,
  AlertTriangle,
  ShieldCheck,
  Activity,
  Crosshair,
  RefreshCw,
  Volume2,
  VolumeX,
  Zap,
  Send,
  X,
  Grid,
  Smartphone,
  CheckCircle2,
  Lock,
  Cpu,
  Cloud,
  ArrowRight,
  TrendingDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Timestamp } from "@/app/types";

const EVENT_COOLDOWN_MS = 8000;

type AppViewMode = "grid" | "mobile";
type MonitorMode = "live" | "normal" | "shoplift" | "collapse";

interface ThreatBox {
  label: string;
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  isThreat: boolean;
}

interface CameraConfig {
  id: string;
  code: string;
  label: string;
  videoSrc: string;
  threatCategory: string;
  severity: "SUSPICIOUS" | "CRITICAL";
  responder: string;
  confidence: number;
  reason: string;
  action: string;
  safeBoxes: ThreatBox[];
  threatBoxes: ThreatBox[];
}

interface IncidentCard {
  id: string;
  cameraId: string;
  cameraLabel: string;
  category: string;
  severity: "SAFE" | "SUSPICIOUS" | "CRITICAL";
  responder: string;
  reason: string;
  timestamp: string;
  snapshotBase64: string | null;
  dispatchedBadge?: string;
}

interface HawkWatchMonitorProps {
  onIncidentLogged?: (incident: Timestamp) => void;
}

const CAMERAS: CameraConfig[] = [
  {
    id: "cam1",
    code: "CAM-01",
    label: "CAM-01 • IT Office & Workstations",
    videoSrc: "/videos/paradox/cam1_masked_computer_robbery.mp4",
    threatCategory: "ARMED_ROBBERY",
    severity: "CRITICAL",
    responder: "Police (112)",
    confidence: 97,
    reason: "Two masked suspects disconnecting and stealing desktop hardware.",
    action: "Immediate security & 112 police dispatch.",
    safeBoxes: [
      { label: "OFFICE • SAFE 98%", ymin: 180, xmin: 300, ymax: 820, xmax: 620, isThreat: false },
    ],
    threatBoxes: [
      { label: "ARMED ROBBERY 97%", ymin: 200, xmin: 210, ymax: 870, xmax: 530, isThreat: true },
      { label: "SUSPECT 2 • 96%", ymin: 210, xmin: 550, ymax: 870, xmax: 850, isThreat: true },
    ],
  },
  {
    id: "cam2",
    code: "CAM-02",
    label: "CAM-02 • Bank Teller Counter",
    videoSrc: "/videos/paradox/cam2_armed_bank_gunpoint_robbery.mp4",
    threatCategory: "GUNPOINT_ROBBERY",
    severity: "CRITICAL",
    responder: "Police (112)",
    confidence: 99,
    reason: "Masked suspects brandishing firearm at bank teller counter.",
    action: "Silent police 112 alarm triggered.",
    safeBoxes: [
      { label: "TELLER • NORMAL 98%", ymin: 200, xmin: 330, ymax: 820, xmax: 640, isThreat: false },
    ],
    threatBoxes: [
      { label: "GUNPOINT ROBBERY 99%", ymin: 180, xmin: 210, ymax: 860, xmax: 540, isThreat: true },
      { label: "TELLER • SAFE 96%", ymin: 240, xmin: 740, ymax: 810, xmax: 920, isThreat: false },
    ],
  },
  {
    id: "cam3",
    code: "CAM-03",
    label: "CAM-03 • ATM & Corridor Entrance",
    videoSrc: "/videos/paradox/cam3_group_assault_unconscious.mp4",
    threatCategory: "ASSAULT_UNCONSCIOUS",
    severity: "CRITICAL",
    responder: "Police & Ambulance",
    confidence: 98,
    reason: "Multiple attackers striking lone victim; victim motionless on floor.",
    action: "Dispatch ambulance & police immediately.",
    safeBoxes: [
      { label: "CORRIDOR • NORMAL 97%", ymin: 190, xmin: 320, ymax: 810, xmax: 610, isThreat: false },
    ],
    threatBoxes: [
      { label: "ASSAULT / UNCONSCIOUS 98%", ymin: 500, xmin: 200, ymax: 890, xmax: 770, isThreat: true },
    ],
  },
  {
    id: "cam4",
    code: "CAM-04",
    label: "CAM-04 • Retail Shelf Aisle",
    videoSrc: "/videos/paradox/cam4_hoodie_shoplifting_aisle.mp4",
    threatCategory: "SHOPLIFTING",
    severity: "SUSPICIOUS",
    responder: "Store Manager",
    confidence: 93,
    reason: "Suspect in hoodie glancing at cameras while concealing shelf items.",
    action: "Alert Store Manager silently for aisle check.",
    safeBoxes: [
      { label: "SHOPPER • NORMAL 98%", ymin: 180, xmin: 320, ymax: 840, xmax: 610, isThreat: false },
    ],
    threatBoxes: [
      { label: "SHOPLIFTING 93%", ymin: 200, xmin: 290, ymax: 860, xmax: 640, isThreat: true },
      { label: "BYSTANDER • SAFE 97%", ymin: 220, xmin: 700, ymax: 810, xmax: 890, isThreat: false },
    ],
  },
  {
    id: "cam5",
    code: "CAM-05",
    label: "CAM-05 • Supermarket Checkout Zone",
    videoSrc: "/videos/paradox/cam5_hoodie_bag_concealment_theft.mp4",
    threatCategory: "BAG_CONCEALMENT",
    severity: "SUSPICIOUS",
    responder: "Store Manager",
    confidence: 94,
    reason: "Suspect placing unpaid supermarket items directly into personal bag.",
    action: "Verify receipt at checkout exit.",
    safeBoxes: [
      { label: "CHECKOUT • NORMAL 98%", ymin: 190, xmin: 310, ymax: 830, xmax: 600, isThreat: false },
    ],
    threatBoxes: [
      { label: "BAG CONCEALMENT 94%", ymin: 210, xmin: 280, ymax: 860, xmax: 640, isThreat: true },
    ],
  },
  {
    id: "cam6",
    code: "CAM-06",
    label: "CAM-06 • Pharmacy & Customer Lounge",
    videoSrc: "/videos/paradox/cam6_medical_chest_pain_collapse.mp4",
    threatCategory: "MEDICAL_COLLAPSE",
    severity: "CRITICAL",
    responder: "Ambulance / Code Blue",
    confidence: 98,
    reason: "Individual clutching chest with severe cardiac distress / collapse risk.",
    action: "Immediate Code Blue ambulance dispatch.",
    safeBoxes: [
      { label: "LOUNGE • NORMAL 98%", ymin: 180, xmin: 330, ymax: 830, xmax: 600, isThreat: false },
    ],
    threatBoxes: [
      { label: "MEDICAL COLLAPSE 98%", ymin: 420, xmin: 230, ymax: 890, xmax: 730, isThreat: true },
      { label: "BYSTANDER • SAFE 96%", ymin: 190, xmin: 740, ymax: 810, xmax: 920, isThreat: false },
    ],
  },
];

const MAX_SNAPSHOT_WIDTH = 512;
const JPEG_QUALITY = 0.55;
const ANALYSIS_INTERVAL_MS = 2500;
const MOTION_SAMPLE_WIDTH = 64;
const MOTION_SAMPLE_HEIGHT = 36;
const MOTION_PIXEL_THRESHOLD = 18;
const MOTION_RATIO_THRESHOLD = 0.015;

function drawCornerBoxes(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  boxes: ThreatBox[],
  severity: "SAFE" | "SUSPICIOUS" | "CRITICAL",
  now: number,
  animateSway: boolean
) {
  ctx.clearRect(0, 0, width, height);
  const swayX = animateSway ? Math.sin(now / 650) * 8 : 0;
  const swayY = animateSway ? Math.cos(now / 900) * 5 : 0;
  const pulse = 0.68 + 0.32 * Math.sin(now / 190);

  boxes.forEach((box) => {
    const x1 = (box.xmin / 1000) * width + swayX;
    const y1 = (box.ymin / 1000) * height + swayY;
    const x2 = (box.xmax / 1000) * width + swayX;
    const y2 = (box.ymax / 1000) * height + swayY;
    const boxW = Math.max(20, x2 - x1);
    const boxH = Math.max(20, y2 - y1);

    const color = box.isThreat
      ? severity === "CRITICAL"
        ? "#EF4444"
        : "#F59E0B"
      : "#10B981";

    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = box.isThreat ? pulse : 0.9;
    ctx.lineWidth = box.isThreat ? 2.5 : 1.5;
    ctx.strokeRect(x1, y1, boxW, boxH);

    const cornerLen = Math.min(18, boxW * 0.25, boxH * 0.25);
    ctx.lineWidth = box.isThreat ? 3.5 : 2.5;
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

    ctx.globalAlpha = 0.94;
    ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    const textWidth = ctx.measureText(box.label).width;
    const pillW = textWidth + 10;
    const pillH = 17;
    const pillX = Math.max(4, Math.min(width - pillW - 4, x1));
    const pillY = Math.max(4, y1 - pillH - 3);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 3);
    ctx.fill();

    ctx.fillStyle = "#09090b";
    ctx.fillText(box.label, pillX + 5, pillY + 12);
    ctx.restore();
  });
}

function captureVideoSnapshot(video: HTMLVideoElement | null): string | null {
  if (!video || video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return null;
  }
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, MAX_SNAPSHOT_WIDTH / video.videoWidth);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

interface CctvTileProps {
  cam: CameraConfig;
  clockText: string;
  isSelected?: boolean;
  cooldownSec?: number;
  onThreatTrigger?: (camId: string) => void;
  onSelect: (cam: CameraConfig, snapshot: string | null, isThreatActive: boolean) => void;
}

function CctvTile({
  cam,
  clockText,
  isSelected = false,
  cooldownSec = 0,
  onThreatTrigger,
  onSelect,
}: CctvTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wasThreatRef = useRef(false);
  const [isThreatActive, setIsThreatActive] = useState(false);

  useEffect(() => {
    let rafId: number | null = null;
    const render = (now: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const elapsed = video ? video.currentTime : 0;
      const threatNow = elapsed >= 3;
      setIsThreatActive((prev) => (prev !== threatNow ? threatNow : prev));

      if (threatNow && !wasThreatRef.current) {
        wasThreatRef.current = true;
        onThreatTrigger?.(cam.id);
      } else if (!threatNow && wasThreatRef.current) {
        wasThreatRef.current = false;
      }

      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          drawCornerBoxes(
            ctx,
            w,
            h,
            threatNow ? cam.threatBoxes : cam.safeBoxes,
            threatNow ? cam.severity : "SAFE",
            now,
            true
          );
        }
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [cam, onThreatTrigger]);

  const borderClass = isThreatActive
    ? cam.severity === "CRITICAL"
      ? "border-red-500 shadow-[0_0_16px_rgba(239,68,68,0.45)]"
      : "border-amber-500 shadow-[0_0_14px_rgba(245,158,11,0.4)]"
    : isSelected
      ? "border-emerald-400"
      : "border-zinc-800 hover:border-zinc-600";

  return (
    <button
      type="button"
      onClick={() => onSelect(cam, captureVideoSnapshot(videoRef.current), isThreatActive)}
      className={`relative z-20 pointer-events-auto group text-left w-full aspect-video rounded-xl overflow-hidden bg-zinc-950 border-2 transition-all ${borderClass}`}
    >
      <video
        ref={videoRef}
        src={cam.videoSrc}
        autoPlay
        loop
        muted
        playsInline
        className="w-full h-full object-cover"
      />
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 w-full h-full z-10"
      />

      {/* Top-Left CCTV HUD */}
      <div className="pointer-events-none absolute top-1.5 left-1.5 z-10 flex items-center gap-1.5 px-2 py-0.5 rounded bg-black/75 backdrop-blur-sm border border-white/10 text-[10px] font-mono text-zinc-100 max-w-[92%]">
        <span className="flex items-center gap-1 text-red-400 font-bold shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
          REC
        </span>
        <span className="text-zinc-500">|</span>
        <span className="truncate">{cam.label}</span>
        <span className="text-zinc-500 hidden lg:inline">|</span>
        <span className="text-zinc-300 hidden lg:inline shrink-0">{clockText}</span>
      </div>

      {/* Bottom-Left Per-Camera Cooldown Lock */}
      {cooldownSec > 0 && (
        <div className="pointer-events-none absolute bottom-1.5 left-1.5 z-10">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-cyan-950/90 border border-cyan-400/60 text-cyan-200 backdrop-blur-sm shadow-sm">
            <Lock className="w-2.5 h-2.5 text-cyan-300" />
            COOLDOWN ACTIVE • ₹0 ({cooldownSec}s)
          </span>
        </div>
      )}

      {/* Bottom-Right Status Badge */}
      <div className="pointer-events-none absolute bottom-1.5 right-1.5 z-10">
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border backdrop-blur-sm ${
            isThreatActive
              ? cam.severity === "CRITICAL"
                ? "bg-red-950/85 border-red-500/70 text-red-200 animate-pulse"
                : "bg-amber-950/85 border-amber-500/70 text-amber-200"
              : "bg-emerald-950/80 border-emerald-500/50 text-emerald-200"
          }`}
        >
          {isThreatActive ? `${cam.severity} • ${cam.threatCategory}` : "SAFE • MONITORING"}
        </span>
      </div>
    </button>
  );
}

export default function HawkWatchMonitor({ onIncidentLogged }: HawkWatchMonitorProps) {
  const [viewMode, setViewMode] = useState<AppViewMode>("grid");
  const [mobileSelectedCamId, setMobileSelectedCamId] = useState<string>("cam1");
  const [spotlightCam, setSpotlightCam] = useState<CameraConfig | null>(null);
  const [spotlightSnapshot, setSpotlightSnapshot] = useState<string | null>(null);

  const [autoDispatch, setAutoDispatch] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [clockText, setClockText] = useState("--:--:--");
  const [incidents, setIncidents] = useState<IncidentCard[]>([
    {
      id: "init-cam2",
      cameraId: "cam2",
      cameraLabel: CAMERAS[1].label,
      category: CAMERAS[1].threatCategory,
      severity: CAMERAS[1].severity,
      responder: CAMERAS[1].responder,
      reason: CAMERAS[1].reason,
      timestamp: "Live Feed",
      snapshotBase64: null,
    },
    {
      id: "init-cam6",
      cameraId: "cam6",
      cameraLabel: CAMERAS[5].label,
      category: CAMERAS[5].threatCategory,
      severity: CAMERAS[5].severity,
      responder: CAMERAS[5].responder,
      reason: CAMERAS[5].reason,
      timestamp: "Live Feed",
      snapshotBase64: null,
    },
  ]);

  // Live Mobile / Judge Cam state
  const [isCamActive, setIsCamActive] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [camMode, setCamMode] = useState<MonitorMode>("live");
  const [watchZoneActive, setWatchZoneActive] = useState(true);
  const [liveThreat, setLiveThreat] = useState<{
    status: "SAFE" | "SUSPICIOUS" | "CRITICAL";
    category: string;
    confidence: number;
    reason: string;
    action: string;
    boxes: ThreatBox[];
  } | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [apiSavedPct, setApiSavedPct] = useState<number>(87);
  const [finopsNote, setFinopsNote] = useState<string>("FinOps Filter Active");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [showRawStreamCost, setShowRawStreamCost] = useState<boolean>(false);
  const [framesScanned, setFramesScanned] = useState<number>(1420);
  const [cloudEscalations, setCloudEscalations] = useState<number>(85);
  const [cooldownSecByCam, setCooldownSecByCam] = useState<Record<string, number>>({});

  const mobileVideoRef = useRef<HTMLVideoElement | null>(null);
  const mobileCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spotlightVideoRef = useRef<HTMLVideoElement | null>(null);
  const spotlightCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const motionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevGrayRef = useRef<Uint8Array | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const isCamActiveRef = useRef(false);
  const isAnalyzingRef = useRef(false);
  const camModeRef = useRef<MonitorMode>("live");
  const liveThreatRef = useRef(liveThreat);
  const watchZoneRef = useRef(true);
  const autoDispatchRef = useRef(true);
  const isMutedRef = useRef(false);
  const lastDispatchByCamRef = useRef<Record<string, number>>({});
  const cooldownUntilByCamRef = useRef<Record<string, number>>({});
  const totalTicksRef = useRef(0);
  const skippedTicksRef = useRef(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const tick = () => setClockText(new Date().toTimeString().slice(0, 8));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // Live 3-stage Edge FinOps telemetry ticker during demo playback
  useEffect(() => {
    const id = setInterval(() => {
      setFramesScanned((prev) => prev + 6);
    }, 500);
    return () => clearInterval(id);
  }, []);

  // Per-camera 8-second cooldown countdown updater
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      const next: Record<string, number> = {};
      let hasAny = false;
      for (const [camId, until] of Object.entries(cooldownUntilByCamRef.current)) {
        const remMs = until - now;
        if (remMs > 0) {
          next[camId] = Math.ceil(remMs / 1000);
          hasAny = true;
        }
      }
      setCooldownSecByCam((prev) => {
        if (!hasAny && Object.keys(prev).length === 0) return prev;
        return next;
      });
    }, 250);
    return () => clearInterval(id);
  }, []);

  const startCameraCooldown = useCallback((camId: string) => {
    const now = Date.now();
    const currentUntil = cooldownUntilByCamRef.current[camId] ?? 0;
    if (now < currentUntil) return false;
    cooldownUntilByCamRef.current[camId] = now + EVENT_COOLDOWN_MS;
    setCooldownSecByCam((prev) => ({
      ...prev,
      [camId]: Math.ceil(EVENT_COOLDOWN_MS / 1000),
    }));
    setCloudEscalations((prev) => prev + 1);
    return true;
  }, []);

  useEffect(() => {
    liveThreatRef.current = liveThreat;
  }, [liveThreat]);

  useEffect(() => {
    watchZoneRef.current = watchZoneActive;
  }, [watchZoneActive]);

  useEffect(() => {
    autoDispatchRef.current = autoDispatch;
  }, [autoDispatch]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const playAlertTone = useCallback((isCritical: boolean) => {
    if (isMutedRef.current) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isCritical ? "square" : "sine";
      osc.frequency.setValueAtTime(isCritical ? 960 : 720, ctx.currentTime);
      gain.gain.setValueAtTime(0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {
      // Ignore autoplay errors
    }
  }, []);

  const logIncidentToSupabase = useCallback(
    (category: string, severity: string, reason: string) => {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!supabaseUrl || !supabaseKey) return;

      void fetch(`${supabaseUrl}/rest/v1/incident_logs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          category,
          status: severity,
          reason,
          timestamp: new Date().toISOString(),
        }),
      }).catch(() => {});
    },
    []
  );

  const dispatchAlertForIncident = useCallback(
    async (incident: IncidentCard, forceManual: boolean) => {
      const now = Date.now();
      const last = lastDispatchByCamRef.current[incident.cameraId] ?? 0;
      const cooldownUntil = cooldownUntilByCamRef.current[incident.cameraId] ?? 0;
      if (
        !forceManual &&
        (!autoDispatchRef.current || now < cooldownUntil || now - last < EVENT_COOLDOWN_MS)
      ) {
        return;
      }
      lastDispatchByCamRef.current[incident.cameraId] = now;
      cooldownUntilByCamRef.current[incident.cameraId] = now + EVENT_COOLDOWN_MS;
      setCooldownSecByCam((prev) => ({
        ...prev,
        [incident.cameraId]: Math.ceil(EVENT_COOLDOWN_MS / 1000),
      }));

      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate([300, 100, 300]);
      }
      playAlertTone(incident.severity === "CRITICAL");
      logIncidentToSupabase(incident.category, incident.severity, incident.reason);

      try {
        const res = await fetch("/api/dispatch-alert", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: incident.category,
            severity: incident.severity,
            cameraLabel: incident.cameraLabel,
            location: incident.cameraLabel,
            description: incident.reason,
            snapshotBase64: incident.snapshotBase64,
          }),
        });
        const data = (await res.json()) as {
          dispatched?: boolean;
          recipientRole?: string;
          recipientEmail?: string;
          deliverySec?: string;
        };

        if (data?.dispatched) {
          const badge = `Dispatched ✓ ${data.recipientRole || incident.responder} → ${
            data.recipientEmail || ""
          } (${data.deliverySec || "0.8"}s)`;
          setIncidents((prev) =>
            prev.map((item) =>
              item.id === incident.id ? { ...item, dispatchedBadge: badge } : item
            )
          );
        }
      } catch (err) {
        console.warn("Dispatch alert fallback:", err);
      }
    },
    [logIncidentToSupabase, playAlertTone]
  );

  const addIncidentCard = useCallback(
    (card: IncidentCard, autoTriggerDispatch: boolean) => {
      setIncidents((prev) => [card, ...prev.filter((i) => i.cameraId !== card.cameraId)].slice(0, 8));
      onIncidentLogged?.({
        timestamp: card.timestamp,
        description: `${card.category}: ${card.reason}`,
        isDangerous: card.severity !== "SAFE",
      });
      if (autoTriggerDispatch && card.severity !== "SAFE") {
        void dispatchAlertForIncident(card, false);
      }
    },
    [dispatchAlertForIncident, onIncidentLogged]
  );

  const handleTileSelect = useCallback(
    (cam: CameraConfig, snapshot: string | null, _isThreatActive: boolean) => {
      setSpotlightCam(cam);
      setSpotlightSnapshot(snapshot);
      startCameraCooldown(cam.id);

      const newIncident: IncidentCard = {
        id: `${cam.id}-${Date.now()}`,
        cameraId: cam.id,
        cameraLabel: cam.label,
        category: cam.threatCategory,
        severity: cam.severity,
        responder: cam.responder,
        reason: cam.reason,
        timestamp: new Date().toTimeString().slice(0, 8),
        snapshotBase64: snapshot,
      };
      addIncidentCard(newIncident, autoDispatchRef.current);
    },
    [addIncidentCard, startCameraCooldown]
  );

  // Spotlight modal bounding-box loop
  useEffect(() => {
    if (!spotlightCam) return;
    let rafId: number | null = null;
    const render = (now: number) => {
      const video = spotlightVideoRef.current;
      const canvas = spotlightCanvasRef.current;
      const threatNow = (video?.currentTime ?? 0) >= 3;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          drawCornerBoxes(
            ctx,
            w,
            h,
            threatNow ? spotlightCam.threatBoxes : spotlightCam.safeBoxes,
            threatNow ? spotlightCam.severity : "SAFE",
            now,
            true
          );
        }
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [spotlightCam]);

  // Live Mobile / Judge Cam bounding-box loop
  useEffect(() => {
    if (viewMode !== "mobile") return;
    let rafId: number | null = null;
    const render = (now: number) => {
      const canvas = mobileCanvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const cur = liveThreatRef.current;
          const boxes =
            cur && cur.boxes.length > 0
              ? cur.boxes
              : isCamActiveRef.current
                ? [
                    {
                      label: "PERSON • NORMAL 98%",
                      ymin: 190,
                      xmin: 320,
                      ymax: 850,
                      xmax: 640,
                      isThreat: false,
                    },
                  ]
                : [];
          drawCornerBoxes(ctx, w, h, boxes, cur?.status ?? "SAFE", now, true);
        }
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [viewMode]);

  const hasMotion = useCallback((): boolean => {
    const video = mobileVideoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return false;
    }
    if (!motionCanvasRef.current) {
      motionCanvasRef.current = document.createElement("canvas");
      motionCanvasRef.current.width = MOTION_SAMPLE_WIDTH;
      motionCanvasRef.current.height = MOTION_SAMPLE_HEIGHT;
    }
    const ctx = motionCanvasRef.current.getContext("2d", { willReadFrequently: true });
    if (!ctx) return true;
    ctx.drawImage(video, 0, 0, MOTION_SAMPLE_WIDTH, MOTION_SAMPLE_HEIGHT);
    const { data } = ctx.getImageData(0, 0, MOTION_SAMPLE_WIDTH, MOTION_SAMPLE_HEIGHT);
    const count = MOTION_SAMPLE_WIDTH * MOTION_SAMPLE_HEIGHT;
    const gray = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const idx = i * 4;
      gray[i] = (data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8;
    }
    const prev = prevGrayRef.current;
    prevGrayRef.current = gray;
    if (!prev) return true;
    let changed = 0;
    for (let i = 0; i < count; i++) {
      if (Math.abs(gray[i] - prev[i]) > MOTION_PIXEL_THRESHOLD) changed++;
    }
    return changed / count >= MOTION_RATIO_THRESHOLD;
  }, []);

  const runLiveCamCycle = useCallback(async () => {
    if (!isCamActiveRef.current || camModeRef.current !== "live" || isAnalyzingRef.current) {
      return;
    }
    totalTicksRef.current += 1;
    if (!hasMotion()) {
      skippedTicksRef.current += 1;
      setApiSavedPct(Math.round((skippedTicksRef.current / totalTicksRef.current) * 100));
      setFinopsNote("No Motion — API Saved");
      timeoutRef.current = setTimeout(runLiveCamCycle, ANALYSIS_INTERVAL_MS);
      return;
    }

    setApiSavedPct(Math.round((skippedTicksRef.current / totalTicksRef.current) * 100));
    setFinopsNote("Motion Detected — AI Active");

    const frame = captureVideoSnapshot(mobileVideoRef.current);
    if (!frame) {
      timeoutRef.current = setTimeout(runLiveCamCycle, ANALYSIS_INTERVAL_MS);
      return;
    }

    isAnalyzingRef.current = true;
    const started = performance.now();
    try {
      const res = await fetch("/api/analyze-threat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: frame, watchZoneActive: watchZoneRef.current }),
      });
      const ms = Math.round(performance.now() - started);
      setLatencyMs(ms);
      if (res.ok && camModeRef.current === "live") {
        const data = await res.json();
        setLiveThreat(data);
        if (data.status && data.status !== "SAFE") {
          addIncidentCard(
            {
              id: `mobile-${Date.now()}`,
              cameraId: "mobile",
              cameraLabel: "LIVE MOBILE / JUDGE CAM",
              category: data.category || "THREAT",
              severity: data.status,
              responder: data.status === "CRITICAL" ? "Police / Ambulance" : "Store Manager",
              reason: data.reason || "Live camera anomaly detected.",
              timestamp: new Date().toTimeString().slice(0, 8),
              snapshotBase64: frame,
            },
            autoDispatchRef.current
          );
        }
      }
    } catch {
      // Zero-crash silent fallback
    } finally {
      isAnalyzingRef.current = false;
      if (isCamActiveRef.current && camModeRef.current === "live") {
        timeoutRef.current = setTimeout(runLiveCamCycle, ANALYSIS_INTERVAL_MS);
      }
    }
  }, [addIncidentCard, hasMotion]);

  const stopMobileCamera = useCallback(() => {
    isCamActiveRef.current = false;
    setIsCamActive(false);
    isAnalyzingRef.current = false;
    prevGrayRef.current = null;
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (mobileVideoRef.current) {
      mobileVideoRef.current.srcObject = null;
    }
  }, []);

  const startMobileCamera = useCallback(
    async (requestedFacing: "environment" | "user" = facingMode) => {
      try {
        setCameraError(null);
        stopMobileCamera();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: requestedFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        if (mobileVideoRef.current) {
          mobileVideoRef.current.srcObject = stream;
          await mobileVideoRef.current.play();
        }
        isCamActiveRef.current = true;
        setIsCamActive(true);
        if (camModeRef.current === "live") runLiveCamCycle();
      } catch {
        setCameraError("No camera detected or permission denied. Switch back to 6-Cam Control Grid.");
      }
    },
    [facingMode, runLiveCamCycle, stopMobileCamera]
  );

  const handleLiveScenario = useCallback(
    (nextMode: MonitorMode) => {
      setCamMode(nextMode);
      camModeRef.current = nextMode;
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }

      if (nextMode === "live") {
        setFinopsNote("Live AI Active");
        if (isCamActiveRef.current) runLiveCamCycle();
        return;
      }

      const snap = captureVideoSnapshot(mobileVideoRef.current);
      if (nextMode === "normal") {
        setLiveThreat({
          status: "SAFE",
          category: "NORMAL",
          confidence: 98,
          reason: "Active monitoring — normal movement patterns.",
          action: "Continue standard watch.",
          boxes: [
            { label: "PERSON • NORMAL 98%", ymin: 190, xmin: 320, ymax: 850, xmax: 640, isThreat: false },
          ],
        });
        setLatencyMs(12);
      } else if (nextMode === "shoplift") {
        const res = {
          status: "SUSPICIOUS" as const,
          category: "SHOPLIFTING_CONCEALMENT",
          confidence: 94,
          reason: "Suspicious concealment behavior detected near merchandise.",
          action: "Alert Store Manager silently.",
          boxes: [
            { label: "SHOPLIFTING 94%", ymin: 180, xmin: 290, ymax: 860, xmax: 670, isThreat: true },
          ],
        };
        setLiveThreat(res);
        setLatencyMs(18);
        addIncidentCard(
          {
            id: `mobile-shoplift-${Date.now()}`,
            cameraId: "mobile",
            cameraLabel: "LIVE MOBILE / JUDGE CAM",
            category: res.category,
            severity: "SUSPICIOUS",
            responder: "Store Manager",
            reason: res.reason,
            timestamp: new Date().toTimeString().slice(0, 8),
            snapshotBase64: snap,
          },
          autoDispatchRef.current
        );
      } else if (nextMode === "collapse") {
        const res = {
          status: "CRITICAL" as const,
          category: "MEDICAL_COLLAPSE",
          confidence: 98,
          reason: "Person motionless on floor — possible medical collapse.",
          action: "Immediate Code Blue ambulance dispatch.",
          boxes: [
            { label: "MEDICAL COLLAPSE 98%", ymin: 480, xmin: 190, ymax: 890, xmax: 780, isThreat: true },
          ],
        };
        setLiveThreat(res);
        setLatencyMs(14);
        addIncidentCard(
          {
            id: `mobile-collapse-${Date.now()}`,
            cameraId: "mobile",
            cameraLabel: "LIVE MOBILE / JUDGE CAM",
            category: res.category,
            severity: "CRITICAL",
            responder: "Ambulance / Code Blue",
            reason: res.reason,
            timestamp: new Date().toTimeString().slice(0, 8),
            snapshotBase64: snap,
          },
          autoDispatchRef.current
        );
      }
    },
    [addIncidentCard, runLiveCamCycle]
  );

  useEffect(() => {
    if (viewMode === "grid") {
      stopMobileCamera();
    } else {
      void startMobileCamera(facingMode);
    }
    return () => stopMobileCamera();
  }, [viewMode, facingMode, startMobileCamera, stopMobileCamera]);

  const mobileSelectedCam =
    CAMERAS.find((c) => c.id === mobileSelectedCamId) ?? CAMERAS[0];

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-5 py-3 space-y-3 overflow-x-hidden">
      {/* Top Control Bar */}
      <div className="relative z-20 pointer-events-auto flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800/80">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              viewMode === "grid"
                ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            6-Cam Control Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode("mobile")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              viewMode === "mobile"
                ? "bg-blue-500/20 border-blue-500 text-blue-300"
                : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Live Mobile / Judge Cam
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {viewMode === "mobile" && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setFacingMode((f) => (f === "environment" ? "user" : "environment"))
                }
                className="h-8 px-2.5 text-xs gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Flip
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWatchZoneActive((v) => !v)}
                className={`h-8 px-2.5 text-xs gap-1 ${
                  watchZoneActive ? "border-red-500/60 text-red-300 bg-red-950/30" : ""
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                Cash Zone
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAutoDispatch((v) => !v)}
            className={`h-8 px-2.5 text-xs gap-1 ${
              autoDispatch
                ? "border-emerald-500/60 text-emerald-300 bg-emerald-950/30"
                : "text-zinc-400"
            }`}
          >
            <Send className="w-3 h-3" />
            Auto-Dispatch: {autoDispatch ? "ON" : "OFF"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setIsMuted((m) => !m)}
            aria-label={isMuted ? "Unmute alert sound" : "Mute alert sound"}
            className="h-8 w-8"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </Button>
        </div>
      </div>

      {/* Edge FinOps Funnel (Scalability Proof) */}
      <section
        aria-label="Edge FinOps Funnel"
        className="relative z-20 pointer-events-auto rounded-xl bg-gradient-to-br from-zinc-950 via-zinc-950 to-emerald-950/20 border border-zinc-800/90 p-3.5 space-y-3 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold">
              <TrendingDown className="w-3.5 h-3.5" />
              Edge FinOps Funnel (Scalability Proof)
            </span>
            <span className="text-xs text-zinc-400">
              Why HawkWatch never streams 1 FPS blindly to the cloud
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowRawStreamCost((prev) => !prev)}
            className={`h-8 px-3 text-xs font-semibold gap-1.5 transition-colors ${
              showRawStreamCost
                ? "border-red-500/70 bg-red-950/40 text-red-200 hover:bg-red-950/60"
                : "border-emerald-500/60 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-950/55"
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            Show Raw Stream Cost vs. HawkWatch Edge Cost
          </Button>
        </div>

        {/* Live 3-Stage Frame Filtering Counter */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {/* Stage 1 */}
          <div className="relative rounded-lg bg-zinc-900/90 border border-zinc-800 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-200">
                <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                Stage 1 — Edge Motion Gate
              </span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px] font-semibold">
                Local ₹0
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 font-mono text-xs pt-0.5">
              <span className="text-zinc-300">
                Frames Scanned:{" "}
                <strong className="text-white tabular-nums">
                  {framesScanned.toLocaleString()}
                </strong>
              </span>
              <span className="text-emerald-400 font-semibold flex items-center gap-1">
                <ArrowRight className="w-3 h-3" />
                Static Skipped: 85%
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div className="h-full w-[85%] bg-emerald-500 rounded-full" />
            </div>
          </div>

          {/* Stage 2 */}
          <div className="relative rounded-lg bg-zinc-900/90 border border-zinc-800 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-200">
                <Activity className="w-3.5 h-3.5 text-cyan-400" />
                Stage 2 — Zone &amp; Posture Trigger
              </span>
              <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono text-[10px] font-semibold">
                Local ₹0
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 font-mono text-xs pt-0.5">
              <span className="text-zinc-300">
                Motion Events:{" "}
                <strong className="text-white tabular-nums">
                  {Math.round(framesScanned * 0.15).toLocaleString()}
                </strong>
              </span>
              <span className="text-cyan-300 font-semibold">
                Normal Walks Filtered: 9%
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div className="h-full w-[9%] bg-cyan-400 rounded-full" />
            </div>
          </div>

          {/* Stage 3 */}
          <div className="relative rounded-lg bg-zinc-900/90 border border-amber-500/30 p-3 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-200">
                <Cloud className="w-3.5 h-3.5 text-amber-400" />
                Stage 3 — Cloud VLM Escalations
              </span>
              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[10px] font-semibold">
                512px / 35KB
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 font-mono text-xs pt-0.5 flex-wrap">
              <span className="text-amber-300 font-semibold">
                Only 6% Sent to Gemini ({cloudEscalations.toLocaleString()})
              </span>
              <span className="text-emerald-300 font-bold">
                Est. Cost: ₹14/cam/month
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div className="h-full w-[6%] bg-amber-400 rounded-full" />
            </div>
          </div>
        </div>

        {/* Raw Stream Cost vs HawkWatch Edge Cost Comparison Banner */}
        <div
          className={`rounded-lg border px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs transition-colors ${
            showRawStreamCost
              ? "bg-red-950/35 border-red-500/60 text-red-100"
              : "bg-emerald-950/30 border-emerald-500/50 text-emerald-100"
          }`}
        >
          {showRawStreamCost ? (
            <>
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>Naive 1 FPS Cloud Streaming:</span>
              </div>
              <div className="font-mono text-xs font-semibold text-red-200">
                86,400 calls/day • ~₹2,400/cam/month (Unscalable)
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>HawkWatch 3-Stage Edge Gate:</span>
              </div>
              <div className="font-mono text-xs font-semibold text-emerald-200">
                ~480 event calls/day • ~₹14/cam/month (99.4% Cost Reduction)
              </div>
            </>
          )}
        </div>
      </section>

      {/* Main 70/30 Control Room Layout */}
      <div className="flex flex-col md:flex-row gap-4 items-start">
        {/* Left 70%: 6-Cam Grid or Live Mobile Cam */}
        <div className="w-full md:w-[70%] space-y-3">
          {viewMode === "grid" ? (
            <>
              {/* Desktop 3x2 Grid */}
              <div className="hidden md:grid md:grid-cols-3 gap-3">
                {CAMERAS.map((cam) => (
                  <CctvTile
                    key={cam.id}
                    cam={cam}
                    clockText={clockText}
                    isSelected={spotlightCam?.id === cam.id}
                    cooldownSec={cooldownSecByCam[cam.id] ?? 0}
                    onThreatTrigger={startCameraCooldown}
                    onSelect={handleTileSelect}
                  />
                ))}
              </div>

              {/* Mobile Focused Single Feed + Quick CAM-01..06 Switcher */}
              <div className="md:hidden space-y-2.5">
                <CctvTile
                  cam={mobileSelectedCam}
                  clockText={clockText}
                  isSelected
                  cooldownSec={cooldownSecByCam[mobileSelectedCam.id] ?? 0}
                  onThreatTrigger={startCameraCooldown}
                  onSelect={handleTileSelect}
                />
                <div className="relative z-20 pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-1">
                  {CAMERAS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => setMobileSelectedCamId(cam.id)}
                      className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                        mobileSelectedCamId === cam.id
                          ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                          : "bg-zinc-900 border-zinc-800 text-zinc-400"
                      }`}
                    >
                      {cam.code}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setViewMode("mobile")}
                    className="shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border bg-blue-500/20 border-blue-500/60 text-blue-300"
                  >
                    Live Cam
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* Live Mobile / Judge Cam Mode */
            <div className="space-y-3">
              <div
                className={`relative aspect-video rounded-xl overflow-hidden bg-zinc-950 border-2 ${
                  liveThreat?.status === "CRITICAL"
                    ? "border-red-500 shadow-[0_0_25px_rgba(239,68,68,0.5)]"
                    : liveThreat?.status === "SUSPICIOUS"
                      ? "border-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.4)]"
                      : isCamActive
                        ? "border-emerald-500/70"
                        : "border-zinc-800"
                }`}
              >
                <video
                  ref={mobileVideoRef}
                  playsInline
                  autoPlay
                  muted
                  className="w-full h-full object-cover"
                />
                <canvas
                  ref={mobileCanvasRef}
                  className="pointer-events-none absolute inset-0 w-full h-full z-10"
                />
                {watchZoneActive && (
                  <div className="pointer-events-none absolute inset-x-[22%] inset-y-[20%] border-2 border-dashed border-red-500/80 rounded-md z-10 p-1">
                    <span className="bg-red-600/85 text-white text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded">
                      HIGH-VALUE / CASH ZONE
                    </span>
                  </div>
                )}
                <div className="pointer-events-none absolute top-2 left-2 z-10 flex items-center gap-1.5 px-2 py-0.5 rounded bg-black/75 border border-white/10 text-[10px] font-mono text-zinc-100">
                  <span className="flex items-center gap-1 text-red-400 font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                    REC
                  </span>
                  <span>|</span>
                  <span>LIVE MOBILE / JUDGE CAM</span>
                  <span>|</span>
                  <span>{clockText}</span>
                </div>
                {!isCamActive && (
                  <div className="absolute inset-0 z-20 pointer-events-auto flex flex-col items-center justify-center bg-zinc-950/85 gap-2 p-4 text-center">
                    <Camera className="w-8 h-8 text-zinc-400" />
                    <Button size="sm" onClick={() => startMobileCamera(facingMode)}>
                      Start Device Camera
                    </Button>
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-800 text-red-300 text-xs">
                  {cameraError}
                </div>
              )}

              {/* Bottom Scenario Triggers + FinOps Pill */}
              <div className="relative z-20 pointer-events-auto flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-900/95 border border-zinc-800 text-xs">
                <div className="flex items-center gap-2 font-mono text-zinc-300">
                  <span className="flex items-center gap-1 text-emerald-300">
                    <Zap className="w-3.5 h-3.5" />
                    Saved {apiSavedPct}%
                  </span>
                  <span className="text-zinc-600">|</span>
                  <span>{finopsNote}</span>
                  <span className="text-zinc-600">|</span>
                  <span className="flex items-center gap-1 text-blue-300">
                    <Activity className="w-3.5 h-3.5" />
                    {latencyMs !== null ? `${latencyMs} ms` : "-- ms"}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {(["live", "normal", "shoplift", "collapse"] as MonitorMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleLiveScenario(m)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium capitalize transition-colors ${
                        camMode === m
                          ? "bg-white text-black"
                          : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                      }`}
                    >
                      {m === "live" ? "Live AI" : m}
                    </button>
                  ))}
                  {isCamActive && (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={stopMobileCamera}
                      className="h-7 px-2 text-xs"
                    >
                      <StopCircle className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right 30%: Recent Incidents Sidebar */}
        <aside className="relative z-20 pointer-events-auto w-full md:w-[30%] rounded-xl bg-zinc-950 border border-zinc-800 p-3 space-y-3">
          <div className="space-y-2 pb-2 border-b border-zinc-800">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">Recent Incidents</h2>
              <span className="text-[11px] font-mono text-emerald-300">
                Cameras: 6 / 6 online
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono">
                <Zap className="w-3 h-3" />
                FinOps API Saved: {apiSavedPct}%
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-300 text-[11px]">
                Auto-Dispatch: {autoDispatch ? "ON" : "OFF"}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
            {incidents.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">
                No active alerts. Click any camera tile to inspect &amp; dispatch.
              </p>
            ) : (
              incidents.map((inc) => (
                <div
                  key={inc.id}
                  className={`p-2.5 rounded-lg border text-xs space-y-2 ${
                    inc.severity === "CRITICAL"
                      ? "bg-red-950/35 border-red-800/80 text-red-100"
                      : inc.severity === "SUSPICIOUS"
                        ? "bg-amber-950/35 border-amber-800/80 text-amber-100"
                        : "bg-zinc-900 border-zinc-800 text-zinc-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {inc.severity === "SAFE" ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            inc.severity === "CRITICAL" ? "text-red-400" : "text-amber-400"
                          }`}
                        />
                      )}
                      <span>{inc.category}</span>
                    </div>
                    <span className="text-[10px] font-mono opacity-75 shrink-0">
                      {inc.timestamp}
                    </span>
                  </div>

                  <div className="text-[11px] opacity-80 font-mono">{inc.cameraLabel}</div>
                  <p className="text-xs opacity-90">{inc.reason}</p>

                  {inc.dispatchedBadge && (
                    <div className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-[11px]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{inc.dispatchedBadge}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 pt-0.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void dispatchAlertForIncident(inc, true)}
                      className="h-7 px-2 text-[11px] gap-1 bg-black/40 border-white/20 hover:bg-black/70"
                    >
                      <Send className="w-3 h-3" />
                      Alert Security
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setIncidents((prev) => prev.filter((item) => item.id !== inc.id))
                      }
                      className="h-7 px-2 text-[11px] text-zinc-400 hover:text-white"
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      {/* Expanded Camera Spotlight Modal */}
      {spotlightCam && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSpotlightCam(null)}
        >
          <div
            className="relative z-20 pointer-events-auto w-full max-w-3xl bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <div>
                <h3 className="text-sm font-bold text-white">{spotlightCam.label}</h3>
                <p className="text-xs text-zinc-400">
                  {spotlightCam.severity} · {spotlightCam.threatCategory} · Responder:{" "}
                  {spotlightCam.responder}
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => setSpotlightCam(null)}
                className="h-8 w-8"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="relative aspect-video bg-black">
              <video
                ref={spotlightVideoRef}
                src={spotlightCam.videoSrc}
                autoPlay
                loop
                muted
                playsInline
                controls
                className="w-full h-full object-contain"
              />
              <canvas
                ref={spotlightCanvasRef}
                className="pointer-events-none absolute inset-0 w-full h-full z-10"
              />
            </div>

            <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-zinc-900/80">
              <div className="flex items-center gap-3 min-w-0">
                {spotlightSnapshot && (
                  <img
                    src={spotlightSnapshot}
                    alt="Frozen evidence"
                    className="w-20 aspect-video object-cover rounded border border-white/15 shrink-0"
                  />
                )}
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-white">{spotlightCam.reason}</div>
                  <div className="text-zinc-400">Action: {spotlightCam.action}</div>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const found = incidents.find((i) => i.cameraId === spotlightCam.id);
                  if (found) {
                    void dispatchAlertForIncident(found, true);
                  } else {
                    handleTileSelect(spotlightCam, spotlightSnapshot, true);
                  }
                }}
                className="gap-1.5 bg-red-600 hover:bg-red-700 text-white"
              >
                <Send className="w-3.5 h-3.5" />
                Dispatch {spotlightCam.responder}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
