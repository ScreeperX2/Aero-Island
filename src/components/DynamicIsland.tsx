import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BatteryCharging,
  Bell,
  Bluetooth,
  Clock,
  Command as CommandIcon,
  Copy,
  Disc3,
  EyeOff,
  FileArchive,
  FileCode2,
  FileImage,
  FileText,
  Film,
  Folder,
  FolderOpen,
  Headphones,
  Music,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  Send,
  Settings,
  Share2,
  SkipBack,
  SkipForward,
  StickyNote,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type {
  ActiveTab,
  AppSettings,
  BatteryState,
  BluetoothEvent,
  BrightnessState,
  ClipboardEntry,
  HitRect,
  MediaState,
  MirroredNotification,
  PickedColor,
  PrivacyState,
  ShareSession,
  ShelfFile,
  SystemStats,
  TransientPopup,
  VolumeState,
} from '../types';
import { EMPTY_MEDIA } from '../types';
import { api, safeListen } from '../lib/tauri';
import { ProgressRing } from './ProgressRing';
import { Waveform } from './Waveform';
import { GlassSlider } from './GlassSlider';
import { AudioVisualizer } from './AudioVisualizer';
import { ClipboardTab } from './ClipboardTab';
import { SysMonitorTab } from './SysMonitorTab';
import { ScratchpadTab } from './ScratchpadTab';
import { CommandBarTab, UtilsTab } from './UtilsAndCommandsTab';
import { QrCodeSvg } from './QrCodeSvg';
import { getGlowClassName, getGlowCssVars, IdleGlowPill } from './IdleGlowPill';

interface DynamicIslandProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

const SPRING_CONFIG = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.9,
};

function formatClock(date: Date, showSeconds: boolean): string {
  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    ...(showSeconds ? { second: '2-digit' } : {}),
    hour12: true,
  });
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
}

function formatRelative(tsSeconds: number): string {
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - tsSeconds);
  if (diff < 60) return 'now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function renderShelfIcon(kind: ShelfFile['kind']) {
  const base = 'w-6.5 h-6.5';
  switch (kind) {
    case 'pdf':
      return <FileText className={base} style={{ color: '#f87171' }} />;
    case 'image':
      return <FileImage className={base} style={{ color: '#38bdf8' }} />;
    case 'code':
      return <FileCode2 className={base} style={{ color: '#a78bfa' }} />;
    case 'folder':
      return <Folder className={base} style={{ color: '#fbbf24' }} />;
    case 'archive':
      return <FileArchive className={base} style={{ color: '#fb923c' }} />;
    case 'audio':
      return <Music className={base} style={{ color: '#34d399' }} />;
    case 'video':
      return <Film className={base} style={{ color: '#f472b6' }} />;
    case 'doc':
      return <FileText className={base} style={{ color: '#60a5fa' }} />;
    default:
      return <FileText className={base} style={{ color: 'var(--text-secondary)' }} />;
  }
}

export const DynamicIsland: React.FC<DynamicIslandProps> = ({ settings, onUpdateSettings }) => {
  const [now, setNow] = useState(() => new Date());
  const [hovered, setHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('media');
  const [fullscreenHidden, setFullscreenHidden] = useState(false);
  const [windowMaximized, setWindowMaximized] = useState(false);

  // Dodge / Ctrl+Drag Horizontal Reposition
  const [altHeld, setAltHeld] = useState(false);
  const [manualDodge, setManualDodge] = useState(false);
  const [slideSide, setSlideSide] = useState<number>(0); // 0, -180, +180
  const ctrlDragRef = useRef<{ startScreenX: number; startOffset: number } | null>(null);
  const lastRightClickRef = useRef<number>(0);

  // Native Windows States
  const [media, setMedia] = useState<MediaState>(EMPTY_MEDIA);
  const [mediaView, setMediaView] = useState<'waveform' | 'visualizer' | 'lyrics'>('waveform');
  const [scrubOverrideMs, setScrubOverrideMs] = useState<number | null>(null);
  const [, setVolume] = useState<VolumeState>({ level: 64, muted: false });
  const [, setBrightness] = useState<BrightnessState>({ level: 75, supported: false });
  const [battery, setBattery] = useState<BatteryState>({
    hasBattery: false,
    percentage: 100,
    isCharging: false,
    acPlugged: true,
    batterySaver: false,
    remainingSeconds: null,
  });
  const [btDevices, setBtDevices] = useState<string[]>([]);
  const [privacy, setPrivacy] = useState<PrivacyState>({
    micActive: false,
    cameraActive: false,
    micApps: [],
    cameraApps: [],
  });
  const [stats, setStats] = useState<SystemStats>({
    cpuPercent: 0,
    ramPercent: 0,
    ramUsedGb: 0,
    ramTotalGb: 0,
    gpuPercent: 0,
    netDownKbps: 0,
    netUpKbps: 0,
  });
  const [clipboardEntries, setClipboardEntries] = useState<ClipboardEntry[]>([]);
  const [notifications, setNotifications] = useState<MirroredNotification[]>([]);
  const [replyDraft, setReplyDraft] = useState('');
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState<string | null>(null);

  // Eyedropper & Command Bar states
  const [lastColor, setLastColor] = useState<PickedColor | null>(null);
  const [eyedropperRunning, setEyedropperRunning] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [dimmerActive, setDimmerActive] = useState(false);

  // Dual Drop-Zone: File Shelf + Quick Share
  const [shelfFiles, setShelfFiles] = useState<ShelfFile[]>([]);
  const [dragHover, setDragHover] = useState(false);
  const [dragZone, setDragZone] = useState<'share' | 'shelf' | ''>('');
  const [shareSession, setShareSession] = useState<{ path: string; session: ShareSession } | null>(null);

  // Pomodoro / Timer
  const [timerMode, setTimerMode] = useState<'focus' | 'break'>('focus');
  const [timerTotalSec, setTimerTotalSec] = useState(settings.pomodoroMinutes * 60);
  const [timerRemainingSec, setTimerRemainingSec] = useState(settings.pomodoroMinutes * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Transient HUD popup
  const [popup, setPopup] = useState<TransientPopup | null>(null);
  const popupTimerRef = useRef<number | null>(null);

  // Hit-region refs for true click-through
  const primaryRef = useRef<HTMLDivElement | null>(null);
  const secondaryRef = useRef<HTMLDivElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const lastDragStartRef = useRef<{ x: number; y: number; path: string } | null>(null);

  const spring = settings.fluidAnimations
    ? SPRING_CONFIG
    : { duration: 0.14, ease: 'easeOut' as const };

  const glowClass = getGlowClassName(settings);
  const idleGlowVars = useMemo(() => getGlowCssVars(settings, 10), [settings]);
  const pillGlowVars = useMemo(() => getGlowCssVars(settings, 14), [settings]);
  const cardGlowVars = useMemo(() => getGlowCssVars(settings, 24), [settings]);

  const showTransient = useCallback((next: TransientPopup, durationMs = 3200) => {
    if (popupTimerRef.current) {
      window.clearTimeout(popupTimerRef.current);
    }
    setPopup(next);
    popupTimerRef.current = window.setTimeout(() => {
      setPopup(null);
      setShowReplyBox(false);
      popupTimerRef.current = null;
    }, durationMs);
  }, []);

  // Keep backend aware when CPU/RAM/GPU/Net tab or Audio Visualizer is active
  useEffect(() => {
    const monActive = expanded && activeTab === 'stats' && settings.modules.systemMonitor;
    api.setSystemMonitorActive(monActive).catch(() => {});
  }, [expanded, activeTab, settings.modules.systemMonitor]);

  useEffect(() => {
    const visActive = expanded && activeTab === 'media' && mediaView === 'visualizer' && media.isPlaying;
    api.setVisualizerActive(visActive).catch(() => {});
  }, [expanded, activeTab, mediaView, media.isPlaying]);

  // Apply ghost pass-through to Win32 when Alt held (ghost mode) or manual dodge
  const isGhostDodging = (altHeld && settings.dodgeMode === 'ghost') || manualDodge;
  useEffect(() => {
    api.setDodgePassThrough(isGhostDodging).catch(() => {});
  }, [isGhostDodging]);

  useEffect(() => {
    if (altHeld && settings.dodgeMode === 'slide') {
      setSlideSide(settings.horizontalOffset >= 0 ? -180 : 180);
    } else {
      setSlideSide(0);
    }
  }, [altHeld, settings.dodgeMode, settings.horizontalOffset]);

  // Clock ticker
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), settings.showSeconds ? 1000 : 15000);
    return () => window.clearInterval(id);
  }, [settings.showSeconds]);

  // Keep Pomodoro total aligned when stopped
  useEffect(() => {
    if (!timerRunning) {
      const target = (timerMode === 'focus' ? settings.pomodoroMinutes : settings.breakMinutes) * 60;
      setTimerTotalSec(target);
      setTimerRemainingSec(target);
    }
  }, [settings.pomodoroMinutes, settings.breakMinutes, timerMode, timerRunning]);

  // Pomodoro countdown tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          const nextMode = timerMode === 'focus' ? 'break' : 'focus';
          setTimerMode(nextMode);
          const nextTotal =
            (nextMode === 'focus' ? settings.pomodoroMinutes : settings.breakMinutes) * 60;
          setTimerTotalSec(nextTotal);
          return nextTotal;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerMode, settings.pomodoroMinutes, settings.breakMinutes]);

  // Local smooth elapsed media timer while playing
  useEffect(() => {
    if (!media.isPlaying || !media.available) return;
    const id = window.setInterval(() => {
      setMedia((prev) => {
        if (!prev.isPlaying) return prev;
        const nextPos = prev.positionMs + 500;
        return {
          ...prev,
          positionMs: prev.durationMs > 0 ? Math.min(prev.durationMs, nextPos) : nextPos,
        };
      });
    }, 500);
    return () => window.clearInterval(id);
  }, [media.isPlaying, media.available]);

  // Live refs so event listeners attach ONCE without re-subscribing or re-running PowerShell on tab changes
  const settingsRef = useRef(settings);
  const activeTabRef = useRef(activeTab);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Initial load & native Tauri event listeners (runs once on mount)
  useEffect(() => {
    let mounted = true;
    const unlisteners: Array<() => void> = [];

    (async () => {
      const [m, v, b, bat, bt, sf, priv, clip, mm] = await Promise.all([
        api.getMediaState(),
        api.getVolume(),
        api.getBrightness(),
        api.getBattery(),
        api.getBluetoothDevices(),
        api.getShelfFiles(),
        api.getPrivacyIndicators(),
        api.getClipboardHistory(),
        api.getMicMuteState(),
      ]);
      if (!mounted) return;
      setMedia(m);
      setVolume(v);
      setBrightness(b);
      setBattery(bat);
      setBtDevices(bt);
      setShelfFiles(sf);
      setPrivacy(priv);
      setClipboardEntries(clip);
      setMicMuted(mm);

      unlisteners.push(await safeListen<MediaState>('media-changed', setMedia));
      unlisteners.push(await safeListen<PrivacyState>('privacy-changed', setPrivacy));
      unlisteners.push(await safeListen<SystemStats>('system-stats', setStats));
      unlisteners.push(await safeListen<ClipboardEntry[]>('clipboard-updated', setClipboardEntries));
      unlisteners.push(await safeListen<boolean>('alt-hold-changed', setAltHeld));
      unlisteners.push(await safeListen<boolean>('maximized-changed', setWindowMaximized));

      unlisteners.push(
        await safeListen<VolumeState>('volume-changed', (data) => {
          setVolume(data);
          if (settingsRef.current.modules.volumeBrightness) {
            showTransient({ kind: 'volume', level: data.level, muted: data.muted }, 2400);
          }
        }),
      );
      unlisteners.push(
        await safeListen<BrightnessState>('brightness-changed', (data) => {
          setBrightness(data);
          if (settingsRef.current.modules.volumeBrightness) {
            showTransient({ kind: 'brightness', level: data.level }, 2400);
          }
        }),
      );
      unlisteners.push(await safeListen<BatteryState>('battery-changed', setBattery));
      unlisteners.push(
        await safeListen<BatteryState>('battery-popup', (data) => {
          setBattery(data);
          if (settingsRef.current.modules.batteryBluetooth) {
            showTransient({ kind: 'battery', battery: data }, 3600);
          }
        }),
      );
      unlisteners.push(
        await safeListen<BluetoothEvent>('bluetooth-event', (evt) => {
          api.getBluetoothDevices().then(setBtDevices).catch(() => {});
          if (settingsRef.current.modules.batteryBluetooth) {
            showTransient(
              { kind: 'bluetooth', deviceName: evt.deviceName, connected: evt.connected },
              3600,
            );
          }
        }),
      );
      unlisteners.push(
        await safeListen<MirroredNotification>('notification-received', (notif) => {
          setNotifications((prev) => [notif, ...prev.slice(0, 14)]);
          if (settingsRef.current.modules.notifications) {
            showTransient({ kind: 'notification', notification: notif }, 5200);
          }
        }),
      );
      unlisteners.push(await safeListen<ShelfFile[]>('shelf-updated', setShelfFiles));
      unlisteners.push(
        await safeListen<boolean>('shelf-drag-hover', (isHovering) => {
          setDragHover(isHovering);
          if (!isHovering) setDragZone('');
        }),
      );
      unlisteners.push(
        await safeListen<'share' | 'shelf' | ''>('shelf-drag-zone', (zone) => {
          setDragZone(zone);
        }),
      );
      unlisteners.push(
        await safeListen<{ path: string; session: ShareSession }>('quick-share-ready', (payload) => {
          setShareSession(payload);
          setActiveTab('shelf');
          setExpanded(true);
        }),
      );
      unlisteners.push(
        await safeListen<boolean>('shelf-open-request', () => {
          if (settingsRef.current.modules.fileShelf) {
            setShareSession(null);
            setActiveTab('shelf');
            setExpanded(true);
          }
        }),
      );
      unlisteners.push(
        await safeListen<boolean>('fullscreen-changed', (isFs) => {
          setFullscreenHidden(isFs && settingsRef.current.autoHideFullscreen);
        }),
      );
      unlisteners.push(
        await safeListen<boolean>('command-bar-toggle', () => {
          setPopup(null);
          setExpanded((prev) => {
            if (prev && activeTabRef.current === 'commands') return false;
            setActiveTab('commands');
            return true;
          });
        }),
      );
      unlisteners.push(
        await safeListen<PickedColor>('eyedropper-color', (c) => {
          setLastColor(c);
          if (c.committed) {
            setEyedropperRunning(false);
            showTransient({ kind: 'color', color: c }, 3200);
          } else {
            setPopup({ kind: 'color', color: c });
          }
        }),
      );
      unlisteners.push(
        await safeListen<boolean>('eyedropper-cancelled', () => {
          setEyedropperRunning(false);
          setPopup(null);
        }),
      );
      unlisteners.push(
        await safeListen<TransientPopup>('preview-popup', (preview) => {
          showTransient(preview, 3800);
        }),
      );
    })();

    return () => {
      mounted = false;
      unlisteners.forEach((u) => u());
    };
  }, [showTransient]);

  // Sync bounding rects to Rust for true click-through hit-testing
  const syncHitRegions = useCallback(() => {
    const rects: HitRect[] = [];
    for (const el of [primaryRef.current, secondaryRef.current, popupRef.current]) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 1 && r.height > 1) {
        rects.push({ x: r.left, y: r.top, width: r.width, height: r.height });
      }
    }
    api.updateHitRegions(rects).catch(() => {});
  }, []);

  useEffect(() => {
    syncHitRegions();
    const id = window.setInterval(syncHitRegions, 140);
    window.addEventListener('resize', syncHitRegions);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', syncHitRegions);
    };
  }, [
    syncHitRegions,
    expanded,
    hovered,
    popup,
    activeTab,
    fullscreenHidden,
    timerRunning,
    media.available,
    dragHover,
    windowMaximized,
    slideSide,
  ]);

  // Escape collapses expanded card
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && expanded) setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const timerProgressPct = useMemo(() => {
    if (timerTotalSec <= 0) return 0;
    return ((timerTotalSec - timerRemainingSec) / timerTotalSec) * 100;
  }, [timerTotalSec, timerRemainingSec]);

  const hasActiveMedia = settings.modules.media && media.available;
  const hasActiveTimer = settings.modules.timer && (timerRunning || timerRemainingSec < timerTotalSec);
  const showSplitDual = !expanded && !popup && !dragHover && hasActiveMedia && hasActiveTimer;

  // Smart Idle Glow Pill: whenever truly idle, show pure text-free matte-black glowing pill
  const isIdle = !expanded && !hovered && !popup && !dragHover && !hasActiveMedia && !hasActiveTimer;
  const shouldRazorLine =
    isIdle &&
    (settings.razorLineMode === 'always' ||
      (settings.razorLineMode === 'auto' && windowMaximized));

  const displayPosMs = scrubOverrideMs ?? media.positionMs;
  const remainingMs = Math.max(0, media.durationMs - displayPosMs);

  const openCard = (tab: ActiveTab) => {
    setPopup(null);
    setActiveTab(tab);
    setExpanded(true);
  };

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyDraft.trim()) return;
    api.copyTextToClipboard(replyDraft.trim()).catch(() => {
      navigator.clipboard?.writeText(replyDraft.trim()).catch(() => {});
    });
    setReplyFeedback('Reply copied — paste in app');
    setReplyDraft('');
    setShowReplyBox(false);
    window.setTimeout(() => setReplyFeedback(null), 2400);
  };

  // Ctrl + Drag horizontal repositioning + file drag-out
  const handlePillPointerDown = (e: React.PointerEvent) => {
    if (e.ctrlKey && e.button === 0) {
      e.preventDefault();
      e.stopPropagation();
      ctrlDragRef.current = {
        startScreenX: e.screenX,
        startOffset: settings.horizontalOffset,
      };
    }
  };

  const handleGlobalPointerMove = (e: React.PointerEvent) => {
    if (ctrlDragRef.current) {
      const dx = e.screenX - ctrlDragRef.current.startScreenX;
      const nextOffset = Math.max(-700, Math.min(700, Math.round(ctrlDragRef.current.startOffset + dx)));
      if (nextOffset !== settings.horizontalOffset) {
        onUpdateSettings({ ...settings, horizontalOffset: nextOffset });
      }
      return;
    }
    const start = lastDragStartRef.current;
    if (!start) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
      const path = start.path;
      lastDragStartRef.current = null;
      api.startNativeFileDrag(path).catch(() => {});
    }
  };

  const handleGlobalPointerUp = () => {
    ctrlDragRef.current = null;
    lastDragStartRef.current = null;
  };

  const handleContextMenuDodge = (e: React.MouseEvent) => {
    e.preventDefault();
    const nowMs = Date.now();
    if (nowMs - lastRightClickRef.current < 420) {
      setManualDodge(true);
      window.setTimeout(() => setManualDodge(false), 3500);
    }
    lastRightClickRef.current = nowMs;
  };

  const PrivacyDots = () => {
    if (!settings.modules.privacyDots || (!privacy.micActive && !privacy.cameraActive)) {
      return null;
    }
    return (
      <div className="flex items-center gap-1.5 shrink-0">
        {privacy.micActive && (
          <span
            title={`Mic in use: ${privacy.micApps.join(', ')}`}
            className="w-2 h-2 rounded-full"
            style={{
              backgroundColor: '#f97316',
              boxShadow: '0 0 8px rgba(249,115,22,0.95)',
            }}
          />
        )}
        {privacy.cameraActive && (
          <span
            title={`Camera in use: ${privacy.cameraApps.join(', ')}`}
            className="w-2 h-2 rounded-full"
            style={{
              backgroundColor: '#22c55e',
              boxShadow: '0 0 8px rgba(34,197,94,0.95)',
            }}
          />
        )}
      </div>
    );
  };

  return (
    <div
      className="w-full h-full flex flex-col items-center pt-1 select-none pointer-events-none"
      onPointerMove={handleGlobalPointerMove}
      onPointerUp={handleGlobalPointerUp}
    >
      <AnimatePresence mode="wait">
        {!fullscreenHidden && (
          <motion.div
            key="island-root"
            initial={{ opacity: 0, y: -18, scale: 0.92 }}
            animate={{
              opacity: isGhostDodging ? 0.22 : 1,
              y: 0,
              x: slideSide,
              scale: 1,
            }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            transition={spring}
            className="flex flex-col items-center gap-2"
            onContextMenu={handleContextMenuDodge}
          >
            {/* DUAL DROP-ZONE OVERLAY (when dragging any file/folder onto the Island) */}
            {dragHover ? (
              <motion.div
                ref={primaryRef}
                layout
                transition={spring}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="pointer-events-auto flex items-stretch gap-3"
              >
                {/* Left Zone: Quick Share */}
                <motion.div
                  animate={{ scale: dragZone === 'share' ? 1.05 : 1 }}
                  transition={spring}
                  className="aero-glass w-[210px] rounded-[24px] p-4 flex flex-col items-center justify-center gap-2 text-center"
                  style={{
                    borderColor: dragZone === 'share' ? '#38bdf8' : 'var(--glass-border)',
                    boxShadow:
                      dragZone === 'share'
                        ? '0 0 28px rgba(56,189,248,0.45), var(--glass-shadow)'
                        : 'var(--glass-shadow)',
                  }}
                >
                  <div className="w-10 h-10 rounded-2xl bg-sky-500/20 grid place-items-center">
                    <QrCode className="w-5 h-5 text-sky-400" />
                  </div>
                  <div className="text-[13px] font-semibold">Quick Share</div>
                  <div className="text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    Drop left for instant Wi-Fi QR link & Windows Share
                  </div>
                </motion.div>

                {/* Right Zone: File Shelf */}
                <motion.div
                  animate={{ scale: dragZone === 'shelf' ? 1.05 : 1 }}
                  transition={spring}
                  className="aero-glass w-[210px] rounded-[24px] p-4 flex flex-col items-center justify-center gap-2 text-center"
                  style={{
                    borderColor: dragZone === 'shelf' ? '#a78bfa' : 'var(--glass-border)',
                    boxShadow:
                      dragZone === 'shelf'
                        ? '0 0 28px rgba(167,139,250,0.45), var(--glass-shadow)'
                        : 'var(--glass-shadow)',
                  }}
                >
                  <div className="w-10 h-10 rounded-2xl bg-violet-500/20 grid place-items-center">
                    <Upload className="w-5 h-5 text-violet-400" />
                  </div>
                  <div className="text-[13px] font-semibold">File Shelf</div>
                  <div className="text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    Drop right to park files & drag them out anytime
                  </div>
                </motion.div>
              </motion.div>
            ) : !expanded ? (
              <div className="flex items-center gap-2.5">
                {showSplitDual ? (
                  <>
                    {/* Left Dual Pill: Media */}
                    <motion.div
                      ref={primaryRef}
                      layout
                      transition={spring}
                      whileHover={settings.fluidAnimations ? { scale: 1.03 } : undefined}
                      onPointerDown={handlePillPointerDown}
                      onClick={() => openCard('media')}
                      className={`aero-glass ${glowClass} pointer-events-auto cursor-pointer flex items-center gap-2.5 px-2.5 h-[42px] rounded-[14px]`}
                      style={pillGlowVars}
                    >
                      {media.artworkDataUrl ? (
                        <img
                          src={media.artworkDataUrl}
                          alt="Album art"
                          className="w-7 h-7 rounded-[9px] object-cover shadow-sm"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-[9px] bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 grid place-items-center">
                          <Disc3 className="w-4 h-4 text-white" />
                        </div>
                      )}
                      <Waveform playing={media.isPlaying} compact barCount={8} />
                    </motion.div>

                    {/* Right Dual Pill: Pomodoro Timer + Privacy Dots */}
                    <motion.div
                      ref={secondaryRef}
                      layout
                      transition={spring}
                      whileHover={settings.fluidAnimations ? { scale: 1.03 } : undefined}
                      onClick={() => openCard('timer')}
                      className={`aero-glass ${glowClass} pointer-events-auto cursor-pointer flex items-center gap-2.5 px-3.5 h-[42px] rounded-[14px]`}
                      style={pillGlowVars}
                    >
                      <ProgressRing
                        value={timerProgressPct}
                        size={24}
                        thickness={3.2}
                        color={timerMode === 'focus' ? '#3b82f6' : '#22c55e'}
                        label="Focus timer progress"
                      />
                      <span className="text-[13.5px] font-semibold tabular-nums tracking-tight">
                        {formatTimer(timerRemainingSec)}
                      </span>
                      <PrivacyDots />
                    </motion.div>
                  </>
                ) : shouldRazorLine ? (
                  /* IDLE STATE: Pure matte-black glowing pill (#0b0c10), zero text/icons/timestamps */
                  <motion.div
                    ref={primaryRef}
                    layout
                    transition={spring}
                    onPointerDown={handlePillPointerDown}
                    onMouseEnter={() => setHovered(true)}
                    onMouseLeave={() => setHovered(false)}
                    onClick={() => openCard('commands')}
                    title="Hover or click to expand · Hold Alt to dodge · Ctrl+Drag to move"
                    className="pointer-events-auto cursor-pointer flex items-center justify-center"
                    style={{ padding: 4 }}
                  >
                    <IdleGlowPill settings={settings} width={148} height={22} radius={10}>
                      <PrivacyDots />
                    </IdleGlowPill>
                  </motion.div>
                ) : (
                  /* Single Compact Idle / Active / Hover-Peek Pill */
                  <motion.div
                    ref={primaryRef}
                    layout
                    transition={spring}
                    onPointerDown={handlePillPointerDown}
                    onMouseEnter={() => setHovered(true)}
                    onMouseLeave={() => setHovered(false)}
                    onClick={() => {
                      if (hasActiveMedia) openCard('media');
                      else if (hasActiveTimer) openCard('timer');
                      else if (shelfFiles.length > 0 && settings.modules.fileShelf) openCard('shelf');
                      else openCard(settings.modules.timer ? 'timer' : 'commands');
                    }}
                    className={`aero-glass ${glowClass} pointer-events-auto cursor-pointer flex items-center justify-center rounded-[14px]`}
                    style={{
                      ...pillGlowVars,
                      height: hovered ? 42 : 36,
                      paddingLeft: hovered ? 14 : 16,
                      paddingRight: hovered ? 14 : 16,
                      gap: hovered ? 10 : 10,
                    }}
                  >
                    {hasActiveMedia ? (
                      <>
                        {media.artworkDataUrl ? (
                          <img
                            src={media.artworkDataUrl}
                            alt=""
                            className="w-5.5 h-5.5 rounded-md object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-5.5 h-5.5 rounded-md bg-gradient-to-br from-indigo-500 to-pink-500 grid place-items-center shrink-0">
                            <Music className="w-3 h-3 text-white" />
                          </div>
                        )}
                        <span className="text-[12.5px] font-medium max-w-[115px] truncate">
                          {media.title || 'Now Playing'}
                        </span>
                        <Waveform playing={media.isPlaying} compact barCount={5} />
                        <PrivacyDots />
                      </>
                    ) : hasActiveTimer ? (
                      <>
                        <ProgressRing
                          value={timerProgressPct}
                          size={20}
                          thickness={2.6}
                          color={timerMode === 'focus' ? '#3b82f6' : '#22c55e'}
                          label="Timer progress"
                        />
                        <span className="text-[13px] font-semibold tabular-nums">
                          {formatTimer(timerRemainingSec)}
                        </span>
                        <PrivacyDots />
                      </>
                    ) : (
                      <>
                        <span className="text-[13px] font-semibold tracking-tight tabular-nums whitespace-nowrap">
                          {formatClock(now, settings.showSeconds)}
                        </span>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: battery.isCharging && battery.hasBattery ? '#22c55e' : '#3b82f6',
                            boxShadow:
                              battery.isCharging && battery.hasBattery
                                ? '0 0 10px rgba(34, 197, 94, 0.9), 0 0 3px #86efac'
                                : '0 0 10px rgba(59, 130, 246, 0.95), 0 0 3px #93c5fd',
                          }}
                        />
                        <PrivacyDots />
                      </>
                    )}

                    {/* Hover Peek Quick Action Strip */}
                    <AnimatePresence>
                      {hovered && (
                        <motion.div
                          initial={{ opacity: 0, width: 0 }}
                          animate={{ opacity: 1, width: 'auto' }}
                          exit={{ opacity: 0, width: 0 }}
                          transition={{ duration: 0.16 }}
                          className="flex items-center gap-1 pl-2 ml-1 overflow-hidden"
                          style={{ borderLeft: '1px solid var(--glass-border)' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {settings.modules.media && (
                            <QuickIconBtn title="Media" onClick={() => openCard('media')}>
                              <Music className="w-3.5 h-3.5" />
                            </QuickIconBtn>
                          )}
                          {settings.modules.timer && (
                            <QuickIconBtn title="Focus Timer" onClick={() => openCard('timer')}>
                              <Clock className="w-3.5 h-3.5" />
                            </QuickIconBtn>
                          )}
                          {settings.modules.systemMonitor && (
                            <QuickIconBtn title="System Monitor" onClick={() => openCard('stats')}>
                              <Activity className="w-3.5 h-3.5" />
                            </QuickIconBtn>
                          )}
                          {settings.modules.clipboard && (
                            <QuickIconBtn title="Clipboard History" onClick={() => openCard('clipboard')}>
                              <Copy className="w-3.5 h-3.5" />
                            </QuickIconBtn>
                          )}
                          {settings.modules.utilities && (
                            <QuickIconBtn title="Tools (Color & Math)" onClick={() => openCard('utils')}>
                              <Wrench className="w-3.5 h-3.5" />
                            </QuickIconBtn>
                          )}
                          <QuickIconBtn title="Command Bar (Alt+Space)" onClick={() => openCard('commands')}>
                            <CommandIcon className="w-3.5 h-3.5" />
                          </QuickIconBtn>
                          <QuickIconBtn
                            title="Pass-through Dodge (3.5s)"
                            onClick={() => {
                              setManualDodge(true);
                              window.setTimeout(() => setManualDodge(false), 3500);
                            }}
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </QuickIconBtn>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </div>
            ) : (
              /* EXPANDED INTERACTIVE CARD */
              <motion.div
                ref={primaryRef}
                layout
                transition={spring}
                initial={{ opacity: 0.9, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                className={`aero-glass ${glowClass} pointer-events-auto w-[436px] rounded-[24px] p-4 flex flex-col gap-3`}
                style={cardGlowVars}
              >
                {/* Header Icon Navigation Bar */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-0.5 p-0.5 rounded-full overflow-x-auto"
                    style={{
                      background: 'var(--surface-subtle)',
                      border: '1px solid var(--glass-border)',
                    }}
                    onPointerDown={handlePillPointerDown}
                  >
                    {settings.modules.media && (
                      <IconTab active={activeTab === 'media'} onClick={() => setActiveTab('media')} title="Media">
                        <Music className="w-3.5 h-3.5" />
                      </IconTab>
                    )}
                    {settings.modules.timer && (
                      <IconTab active={activeTab === 'timer'} onClick={() => setActiveTab('timer')} title="Focus Timer">
                        <Clock className="w-3.5 h-3.5" />
                      </IconTab>
                    )}
                    {settings.modules.fileShelf && (
                      <IconTab active={activeTab === 'shelf'} onClick={() => setActiveTab('shelf')} title="File Shelf & Quick Share">
                        <FolderOpen className="w-3.5 h-3.5" />
                      </IconTab>
                    )}
                    {settings.modules.systemMonitor && (
                      <IconTab active={activeTab === 'stats'} onClick={() => setActiveTab('stats')} title="System Monitor">
                        <Activity className="w-3.5 h-3.5" />
                      </IconTab>
                    )}
                    {settings.modules.clipboard && (
                      <IconTab active={activeTab === 'clipboard'} onClick={() => setActiveTab('clipboard')} title="Clipboard History">
                        <Copy className="w-3.5 h-3.5" />
                      </IconTab>
                    )}
                    {settings.modules.scratchpad && (
                      <IconTab active={activeTab === 'notes'} onClick={() => setActiveTab('notes')} title="Scratchpad">
                        <StickyNote className="w-3.5 h-3.5" />
                      </IconTab>
                    )}
                    {settings.modules.utilities && (
                      <IconTab active={activeTab === 'utils'} onClick={() => setActiveTab('utils')} title="Eyedropper & Math">
                        <Wrench className="w-3.5 h-3.5" />
                      </IconTab>
                    )}
                    {settings.modules.notifications && (
                      <IconTab active={activeTab === 'notification'} onClick={() => setActiveTab('notification')} title="Alerts">
                        <Bell className="w-3.5 h-3.5" />
                      </IconTab>
                    )}
                    <IconTab active={activeTab === 'commands'} onClick={() => setActiveTab('commands')} title="Quick Actions">
                      <CommandIcon className="w-3.5 h-3.5" />
                    </IconTab>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <PrivacyDots />
                    <QuickIconBtn title="Open Settings" onClick={() => api.openSettingsWindow()}>
                      <Settings className="w-3.5 h-3.5" />
                    </QuickIconBtn>
                    <QuickIconBtn title="Collapse (Esc)" onClick={() => setExpanded(false)}>
                      <X className="w-3.5 h-3.5" />
                    </QuickIconBtn>
                  </div>
                </div>

                {/* Tab Body */}
                <AnimatePresence mode="wait">
                  {activeTab === 'media' && (
                    <motion.div
                      key="tab-media"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="flex flex-col gap-3"
                    >
                      <div className="flex items-center gap-3.5">
                        {media.artworkDataUrl ? (
                          <img
                            src={media.artworkDataUrl}
                            alt="Album artwork"
                            className="w-[66px] h-[66px] rounded-[16px] object-cover shadow-lg shrink-0"
                            style={{ border: '1px solid var(--glass-border)' }}
                          />
                        ) : (
                          <div className="w-[66px] h-[66px] rounded-[16px] bg-gradient-to-br from-indigo-500 via-purple-600 to-pink-500 grid place-items-center shadow-lg shrink-0">
                            <Disc3 className="w-8 h-8 text-white/90" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[15px] font-semibold leading-tight truncate">
                                {media.available ? media.title || 'Unknown Track' : 'Nothing Playing'}
                              </div>
                              <div
                                className="text-[12px] truncate mt-0.5"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {media.available
                                  ? media.artist || media.appId || 'Windows Media'
                                  : 'Play music in Spotify, YouTube, or VLC'}
                              </div>
                            </div>
                            {/* Waveform / Live Visualizer / Lyrics Toggle */}
                            <div
                              className="flex items-center gap-0.5 p-0.5 rounded-full shrink-0"
                              style={{ background: 'var(--surface-subtle)' }}
                            >
                              {(['waveform', 'visualizer', 'lyrics'] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setMediaView(m)}
                                  className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold capitalize cursor-pointer transition-colors"
                                  style={{
                                    background: mediaView === m ? 'var(--surface-hover)' : 'transparent',
                                    color: mediaView === m ? 'var(--text-primary)' : 'var(--text-muted)',
                                  }}
                                >
                                  {m === 'waveform' ? 'Wave' : m === 'visualizer' ? 'Viz' : 'Lyrics'}
                                </button>
                              ))}
                            </div>
                          </div>

                          {mediaView === 'waveform' ? (
                            <Waveform playing={media.isPlaying} gradient barCount={22} className="justify-start" />
                          ) : (
                            <AudioVisualizer playing={media.isPlaying} mode={mediaView} media={media} />
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <GlassSlider
                          label="Playback position"
                          min={0}
                          max={Math.max(1000, media.durationMs || 1000)}
                          value={displayPosMs}
                          onChange={(val) => setScrubOverrideMs(val)}
                          onCommit={(val) => {
                            setScrubOverrideMs(null);
                            if (media.canSeek) {
                              api.mediaSeek(Math.round(val)).catch(() => {});
                              setMedia((prev) => ({ ...prev, positionMs: Math.round(val) }));
                            }
                          }}
                        />
                        <div
                          className="flex items-center justify-between text-[11px] tabular-nums -mt-1"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span>{formatDuration(displayPosMs)}</span>
                          <span>-{formatDuration(remainingMs)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-center gap-5 pt-0.5">
                        <button
                          type="button"
                          aria-label="Previous track"
                          onClick={() => api.mediaPrevious().catch(() => {})}
                          className="aero-glass-btn w-9 h-9 rounded-full grid place-items-center cursor-pointer"
                        >
                          <SkipBack className="w-4.5 h-4.5" fill="currentColor" />
                        </button>
                        <button
                          type="button"
                          aria-label={media.isPlaying ? 'Pause' : 'Play'}
                          onClick={() => {
                            api.mediaTogglePlayPause().catch(() => {});
                            setMedia((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
                          }}
                          className="w-11 h-11 rounded-full grid place-items-center cursor-pointer transition-transform active:scale-95 shadow-lg"
                          style={{
                            backgroundColor: 'var(--text-primary)',
                            color: settings.theme === 'frosted-white' ? '#ffffff' : '#09090b',
                          }}
                        >
                          {media.isPlaying ? (
                            <Pause className="w-5 h-5" fill="currentColor" />
                          ) : (
                            <Play className="w-5 h-5 ml-0.5" fill="currentColor" />
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label="Next track"
                          onClick={() => api.mediaNext().catch(() => {})}
                          className="aero-glass-btn w-9 h-9 rounded-full grid place-items-center cursor-pointer"
                        >
                          <SkipForward className="w-4.5 h-4.5" fill="currentColor" />
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'timer' && (
                    <motion.div
                      key="tab-timer"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="flex items-center justify-between gap-4 py-1"
                    >
                      <button
                        type="button"
                        aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
                        onClick={() => setTimerRunning((r) => !r)}
                        className="cursor-pointer transition-transform active:scale-95"
                      >
                        <ProgressRing
                          value={timerProgressPct}
                          size={76}
                          thickness={7}
                          color={timerMode === 'focus' ? '#3b82f6' : '#22c55e'}
                          glowColor={
                            timerRunning
                              ? timerMode === 'focus'
                                ? 'rgba(59,130,246,0.45)'
                                : 'rgba(34,197,94,0.45)'
                              : undefined
                          }
                          label="Pomodoro session progress"
                        >
                          <div
                            className="w-10 h-10 rounded-full grid place-items-center"
                            style={{ background: 'var(--surface-subtle)' }}
                          >
                            {timerRunning ? (
                              <Pause className="w-5 h-5" fill="currentColor" />
                            ) : (
                              <Play className="w-5 h-5 ml-0.5" fill="currentColor" />
                            )}
                          </div>
                        </ProgressRing>
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          {timerMode === 'focus' ? 'Focus Session:' : 'Break Time:'}
                        </div>
                        <div className="text-[28px] font-bold tabular-nums leading-tight tracking-tight">
                          {formatTimer(timerRemainingSec)}
                        </div>
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => {
                              const nextMode = timerMode === 'focus' ? 'break' : 'focus';
                              setTimerMode(nextMode);
                              setTimerRunning(false);
                              const total =
                                (nextMode === 'focus'
                                  ? settings.pomodoroMinutes
                                  : settings.breakMinutes) * 60;
                              setTimerTotalSec(total);
                              setTimerRemainingSec(total);
                            }}
                            className="aero-glass-btn px-3 py-1 rounded-full text-[11.5px] font-medium cursor-pointer"
                          >
                            {timerMode === 'focus' ? 'Take a Break' : 'Start Focus'}
                          </button>
                          <button
                            type="button"
                            title="Reset timer"
                            onClick={() => {
                              setTimerRunning(false);
                              const total =
                                (timerMode === 'focus'
                                  ? settings.pomodoroMinutes
                                  : settings.breakMinutes) * 60;
                              setTimerTotalSec(total);
                              setTimerRemainingSec(total);
                            }}
                            className="aero-glass-btn w-7 h-7 rounded-full grid place-items-center cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'shelf' && (
                    <motion.div
                      key="tab-shelf"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="flex flex-col gap-2"
                    >
                      {shareSession ? (
                        <div
                          className="rounded-[18px] p-3 flex items-center gap-3.5"
                          style={{ background: 'var(--surface-subtle)', border: '1px solid rgba(56,189,248,0.4)' }}
                        >
                          <QrCodeSvg value={shareSession.session.url} size={96} />
                          <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                            <div className="text-[12.5px] font-semibold flex items-center gap-1.5">
                              <Share2 className="w-3.5 h-3.5 text-sky-400" />
                              Scan to Download on Phone
                            </div>
                            <div className="text-[11.5px] truncate font-medium">
                              {shareSession.session.fileName} · {formatBytes(shareSession.session.fileSize)}
                            </div>
                            <div className="text-[10px] truncate opacity-60 font-mono">
                              {shareSession.session.url}
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => api.quickShareWindows(shareSession.path).catch(() => {})}
                                className="aero-glass-btn px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer"
                              >
                                Windows Share
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  api.stopQuickShare().catch(() => {});
                                  setShareSession(null);
                                }}
                                className="aero-glass-btn px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer"
                              >
                                Done
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div
                          className="rounded-[18px] p-3"
                          style={{
                            border: '1.5px dashed var(--dropzone-border)',
                            background: 'var(--surface-subtle)',
                          }}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-[12px] font-semibold flex items-center gap-1.5">
                              <Upload className="w-3.5 h-3.5 text-blue-400" />
                              File Shelf (drag left to Share, right to Shelf)
                            </span>
                            {shelfFiles.length > 0 && (
                              <button
                                type="button"
                                onClick={() => api.clearShelfFiles().catch(() => {})}
                                className="text-[11px] flex items-center gap-1 opacity-70 hover:opacity-100 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" /> Clear
                              </button>
                            )}
                          </div>

                          {shelfFiles.length === 0 ? (
                            <div className="py-5 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
                              Drag files onto the Island to split into <strong>Quick Share (QR)</strong> &{' '}
                              <strong>File Shelf</strong>.
                            </div>
                          ) : (
                            <div className="grid grid-cols-3 gap-2 max-h-[140px] overflow-y-auto aero-scroll">
                              {shelfFiles.map((file) => (
                                <div
                                  key={file.id}
                                  onPointerDown={(e) => {
                                    if (e.button === 0) {
                                      lastDragStartRef.current = { x: e.clientX, y: e.clientY, path: file.path };
                                    }
                                  }}
                                  onDoubleClick={() => api.openShelfFile(file.path).catch(() => {})}
                                  title={`${file.name} — Drag out, double-click open`}
                                  className="group relative flex flex-col items-center gap-1 p-2 rounded-xl cursor-grab active:cursor-grabbing"
                                  style={{ background: 'var(--surface-subtle)' }}
                                >
                                  <button
                                    type="button"
                                    title="Remove"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      api.removeShelfFile(file.id).catch(() => {});
                                    }}
                                    className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 w-4 h-4 rounded-full bg-black/60 text-white grid place-items-center cursor-pointer"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Share via Wi-Fi QR"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      api
                                        .quickShareLanQr(file.path)
                                        .then((session) => setShareSession({ path: file.path, session }))
                                        .catch(() => api.quickShareWindows(file.path).catch(() => {}));
                                    }}
                                    className="absolute top-1 left-1 opacity-0 group-hover:opacity-100 w-4 h-4 rounded-full bg-sky-600/90 text-white grid place-items-center cursor-pointer"
                                  >
                                    <QrCode className="w-2.5 h-2.5" />
                                  </button>
                                  {renderShelfIcon(file.kind)}
                                  <span className="text-[10.5px] font-medium truncate max-w-full">
                                    {file.name}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {activeTab === 'stats' && (
                    <motion.div
                      key="tab-stats"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                    >
                      <SysMonitorTab stats={stats} />
                    </motion.div>
                  )}

                  {activeTab === 'clipboard' && (
                    <motion.div
                      key="tab-clip"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                    >
                      <ClipboardTab entries={clipboardEntries} onChange={setClipboardEntries} />
                    </motion.div>
                  )}

                  {activeTab === 'notes' && (
                    <motion.div
                      key="tab-notes"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                    >
                      <ScratchpadTab />
                    </motion.div>
                  )}

                  {activeTab === 'utils' && (
                    <motion.div
                      key="tab-utils"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                    >
                      <UtilsTab
                        lastColor={lastColor}
                        onStartEyedropper={() => {
                          setEyedropperRunning(true);
                          setExpanded(false);
                          api.startColorEyedropper().catch(() => setEyedropperRunning(false));
                        }}
                      />
                    </motion.div>
                  )}

                  {activeTab === 'commands' && (
                    <motion.div
                      key="tab-commands"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                    >
                      <CommandBarTab
                        settings={settings}
                        micMuted={micMuted}
                        dimmerActive={dimmerActive}
                        onToggleMic={() => {
                          api.toggleMicMute().then(setMicMuted).catch(() => {});
                        }}
                        onToggleDimmer={() => {
                          const next = !dimmerActive;
                          setDimmerActive(next);
                          api.setBrightness(next ? 25 : 75).catch(() => {});
                        }}
                        onUpdateSettings={onUpdateSettings}
                        onClose={() => setExpanded(false)}
                      />
                    </motion.div>
                  )}

                  {activeTab === 'notification' && (
                    <motion.div
                      key="tab-notif"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="flex flex-col gap-2 max-h-[180px] overflow-y-auto aero-scroll"
                    >
                      {notifications.length === 0 ? (
                        <div className="py-5 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
                          No recent notifications. Incoming Windows toast notifications will mirror here automatically.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className="p-2.5 rounded-2xl flex items-start gap-2.5"
                            style={{ background: 'var(--surface-subtle)' }}
                          >
                            <div className="w-8 h-8 rounded-xl bg-indigo-500/85 grid place-items-center text-[11px] font-bold text-white shrink-0">
                              {(n.appName || 'W').slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[12.5px] font-semibold truncate">
                                  {n.title || n.appName}
                                </span>
                                <span className="text-[10.5px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                                  {formatRelative(n.timestamp)}
                                </span>
                              </div>
                              <div className="text-[12px] leading-snug line-clamp-2 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                                {n.body}
                              </div>
                            </div>
                            <button
                              type="button"
                              title="Dismiss"
                              onClick={() => {
                                setNotifications((prev) => prev.filter((item) => item.id !== n.id));
                                api.dismissNotification(n.id).catch(() => {});
                              }}
                              className="aero-glass-btn w-6 h-6 rounded-full grid place-items-center shrink-0 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}

            {/* TRANSIENT HUD POPUPS */}
            <AnimatePresence>
              {popup && (
                <motion.div
                  ref={popupRef}
                  key={`popup-${popup.kind}`}
                  initial={{ opacity: 0, y: -12, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.92 }}
                  transition={spring}
                  className={`aero-glass ${glowClass} pointer-events-auto rounded-[20px]`}
                  style={idleGlowVars}
                >
                  {popup.kind === 'volume' && (
                    <div className="w-[330px] px-4 py-2.5 flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="Toggle mute"
                        onClick={() => {
                          api.toggleMute().then((v) => {
                            setVolume(v);
                            showTransient({ kind: 'volume', level: v.level, muted: v.muted }, 2400);
                          });
                        }}
                        className="cursor-pointer opacity-85 hover:opacity-100"
                      >
                        {popup.muted || popup.level === 0 ? (
                          <VolumeX className="w-4.5 h-4.5 text-rose-400" />
                        ) : (
                          <Volume2 className="w-4.5 h-4.5" />
                        )}
                      </button>
                      <span className="text-[12.5px] font-medium whitespace-nowrap tabular-nums w-[82px]">
                        {popup.muted ? 'Muted' : `Volume ${popup.level}%`}
                      </span>
                      <div className="flex-1">
                        <GlassSlider
                          label="Volume"
                          min={0}
                          max={100}
                          value={popup.muted ? 0 : popup.level}
                          onChange={(val) => {
                            setVolume({ level: val, muted: val === 0 });
                            showTransient({ kind: 'volume', level: val, muted: val === 0 }, 2400);
                          }}
                          onCommit={(val) => api.setVolume(val).catch(() => {})}
                        />
                      </div>
                    </div>
                  )}

                  {popup.kind === 'brightness' && (
                    <div className="w-[330px] px-4 py-2.5 flex items-center gap-3">
                      <Sun className="w-4.5 h-4.5 text-amber-300 shrink-0" />
                      <span className="text-[12.5px] font-medium whitespace-nowrap tabular-nums w-[92px]">
                        Bright {popup.level}%
                      </span>
                      <div className="flex-1">
                        <GlassSlider
                          label="Brightness"
                          min={0}
                          max={100}
                          value={popup.level}
                          onChange={(val) => {
                            setBrightness((prev) => ({ ...prev, level: val }));
                            showTransient({ kind: 'brightness', level: val }, 2400);
                          }}
                          onCommit={(val) => api.setBrightness(val).catch(() => {})}
                        />
                      </div>
                    </div>
                  )}

                  {popup.kind === 'battery' && (
                    <div className="px-4 py-2.5 flex items-center gap-3.5 min-w-[300px]">
                      <ProgressRing
                        value={popup.battery.percentage}
                        size={40}
                        thickness={4.5}
                        color={popup.battery.isCharging ? '#22c55e' : popup.battery.percentage < 20 ? '#ef4444' : '#38bdf8'}
                        glowColor={popup.battery.isCharging ? 'rgba(34,197,94,0.55)' : undefined}
                        label="Battery level"
                      >
                        {popup.battery.isCharging ? (
                          <Zap className="w-4 h-4 text-green-400" fill="currentColor" />
                        ) : (
                          <BatteryCharging className="w-4 h-4" />
                        )}
                      </ProgressRing>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold" style={{ color: popup.battery.isCharging ? '#4ade80' : 'var(--text-primary)' }}>
                          {popup.battery.isCharging
                            ? `Charging · ${popup.battery.percentage}%`
                            : `Battery · ${popup.battery.percentage}%`}
                        </div>
                        <div className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                          {popup.battery.acPlugged ? 'Power adapter connected' : 'Running on battery'}
                        </div>
                      </div>
                      {btDevices[0] && (
                        <div className="px-2.5 py-1 rounded-full flex items-center gap-1.5 text-[11px] font-medium" style={{ background: 'var(--surface-subtle)' }}>
                          <Headphones className="w-3.5 h-3.5" />
                          <span className="max-w-[90px] truncate">{btDevices[0]}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {popup.kind === 'bluetooth' && (
                    <div className="px-4 py-2.5 flex items-center gap-3 min-w-[260px]">
                      <div
                        className="w-9 h-9 rounded-full grid place-items-center"
                        style={{
                          background: popup.connected ? 'rgba(59, 130, 246, 0.22)' : 'rgba(148, 163, 184, 0.2)',
                        }}
                      >
                        <Bluetooth className="w-4.5 h-4.5" style={{ color: popup.connected ? '#60a5fa' : 'var(--text-muted)' }} />
                      </div>
                      <div>
                        <div className="text-[13.5px] font-semibold">{popup.deviceName}</div>
                        <div className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                          {popup.connected ? 'Bluetooth Connected' : 'Disconnected'}
                        </div>
                      </div>
                    </div>
                  )}

                  {popup.kind === 'color' && (
                    <div className="px-4 py-2.5 flex items-center gap-3 min-w-[240px]">
                      <span
                        className="w-7 h-7 rounded-lg border border-white/30 shadow-inner shrink-0"
                        style={{ backgroundColor: popup.color.hex }}
                      />
                      <div>
                        <div className="text-[13px] font-bold font-mono">{popup.color.hex}</div>
                        <div className="text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                          {popup.color.committed
                            ? 'Copied to clipboard!'
                            : eyedropperRunning
                              ? 'Click anywhere to pick · Esc cancels'
                              : `rgb(${popup.color.r}, ${popup.color.g}, ${popup.color.b})`}
                        </div>
                      </div>
                    </div>
                  )}

                  {popup.kind === 'notification' && (
                    <div className="w-[360px] p-3.5 flex flex-col gap-2.5">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500 grid place-items-center text-[13px] font-bold text-white shrink-0 shadow-md">
                          {(popup.notification.appName || 'W').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-semibold truncate">
                              {popup.notification.title || popup.notification.appName}{' '}
                              <span className="text-[11px] font-normal ml-1" style={{ color: 'var(--text-muted)' }}>
                                · {formatRelative(popup.notification.timestamp)}
                              </span>
                            </span>
                            <button
                              type="button"
                              title="Dismiss"
                              onClick={() => {
                                api.dismissNotification(popup.notification.id).catch(() => {});
                                setPopup(null);
                              }}
                              className="opacity-65 hover:opacity-100 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-[12.5px] leading-snug mt-0.5 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                            {popup.notification.body}
                          </div>
                        </div>
                      </div>

                      {replyFeedback ? (
                        <div className="text-[11.5px] text-center text-emerald-400 font-medium py-1">
                          {replyFeedback}
                        </div>
                      ) : showReplyBox ? (
                        <form onSubmit={handleReplySubmit} className="flex items-center gap-2">
                          <input
                            type="text"
                            autoFocus
                            value={replyDraft}
                            onChange={(e) => setReplyDraft(e.target.value)}
                            placeholder="Write a quick reply…"
                            className="flex-1 rounded-full px-3 py-1.5 text-[12px] outline-none"
                            style={{
                              background: 'var(--surface-subtle)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--glass-border)',
                            }}
                          />
                          <button type="submit" className="aero-glass-btn w-7.5 h-7.5 rounded-full grid place-items-center cursor-pointer">
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
                            setShowReplyBox(true);
                          }}
                          className="aero-glass-btn w-full py-1.5 rounded-xl text-[12.5px] font-semibold cursor-pointer"
                        >
                          Reply
                        </button>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const QuickIconBtn: React.FC<{ title: string; onClick: () => void; children: React.ReactNode }> = ({
  title,
  onClick,
  children,
}) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className="aero-glass-btn w-6.5 h-6.5 rounded-full grid place-items-center cursor-pointer shrink-0"
  >
    {children}
  </button>
);

const IconTab: React.FC<{
  active: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ active, onClick, title, children }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    data-active={active ? 'true' : 'false'}
    className="aero-icon-tab w-7.5 h-7 rounded-full grid place-items-center cursor-pointer shrink-0"
  >
    {children}
  </button>
);
