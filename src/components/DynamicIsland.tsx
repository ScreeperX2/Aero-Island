import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BatteryCharging,
  Bell,
  Bluetooth,
  Calculator,
  Clock,
  Command as CommandIcon,
  Copy,
  Disc3,
  Download,
  EyeOff,
  FileArchive,
  FileCode2,
  FileCog,
  FileImage,
  FileText,
  Film,
  Flame,
  Folder,
  FolderOpen,
  CloudRain,
  Wind,
  Headphones,
  ListMusic,
  MessageCircle,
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
  ConverterInfo,
  HitRect,
  MediaState,
  MirroredNotification,
  PrivacyState,
  QuickReplyThread,
  ShareSession,
  ShelfFile,
  SystemStats,
  TransientPopup,
  UpdateInfo,
  VolumeState,
} from '../types';
import { EMPTY_MEDIA } from '../types';
import { api, safeListen } from '../lib/tauri';
import { triggerMotionBlurPulse } from '../lib/motionBlur';
import { usePlaylistPlayer } from '../hooks/usePlaylistPlayer';
import { useAmbientAudio } from '../hooks/useAmbientAudio';
import { ProgressRing } from './ProgressRing';
import { Waveform } from './Waveform';
import { GlassSlider } from './GlassSlider';
import { AudioVisualizer } from './AudioVisualizer';
import { CommandBarTab } from './UtilsAndCommandsTab';
import { QrCodeSvg } from './QrCodeSvg';
import { getAccentColor, getGlowClassName, getGlowCssVars, IdleGlowPill } from './IdleGlowPill';
import { NightSkyMeteors, PeekingCreeper } from './ThemeCharacter';

// Lazy-load secondary heavy panels so idle WebView2 RAM stays as lean as possible
const LazyPlaylistSidebar = React.lazy(() =>
  import('./PlaylistSidebar').then((m) => ({ default: m.PlaylistSidebar })),
);
const LazyConverterTab = React.lazy(() =>
  import('./ConverterTab').then((m) => ({ default: m.ConverterTab })),
);
const LazySysMonitorTab = React.lazy(() =>
  import('./SysMonitorTab').then((m) => ({ default: m.SysMonitorTab })),
);
const LazyClipboardTab = React.lazy(() =>
  import('./ClipboardTab').then((m) => ({ default: m.ClipboardTab })),
);
const LazyScratchpadTab = React.lazy(() =>
  import('./ScratchpadTab').then((m) => ({ default: m.ScratchpadTab })),
);
const LazyKeypadCalculator = React.lazy(() =>
  import('./KeypadCalculator').then((m) => ({ default: m.KeypadCalculator })),
);

interface DynamicIslandProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

const SPRING_EXPAND = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 32,
  mass: 0.75,
};

const SPRING_COLLAPSE = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 36,
  mass: 0.85,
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

function weatherEmoji(code: number): string {
  if (code === 0) return '☀️';
  if (code <= 3) return '⛅';
  if (code <= 48) return '🌫️';
  if (code <= 67) return '🌧️';
  if (code <= 77) return '❄️';
  return '⛈️';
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
  const [weatherText, setWeatherText] = useState<string | null>(null);
  // Random brief theme animation peek while music plays for a while
  const [themePeek, setThemePeek] = useState(false);
  // Persistent audio players — live at DynamicIsland root so music & ambient sounds NEVER stop!
  const playlistPlayer = usePlaylistPlayer();
  const ambientAudio = useAmbientAudio();

  // Direct on-pill GitHub update prompt state
  const [availableUpdate, setAvailableUpdate] = useState<UpdateInfo | null>(null);
  const [updatingNow, setUpdatingNow] = useState(false);

  // Dodge / Ctrl+Drag Horizontal Reposition
  const [altHeld, setAltHeld] = useState(false);
  const [manualDodge, setManualDodge] = useState(false);
  const [slideSide, setSlideSide] = useState<number>(0);
  const ctrlDragRef = useRef<{ startScreenX: number; startOffset: number } | null>(null);
  const lastRightClickRef = useRef<number>(0);

  // Native Windows States
  const [media, setMedia] = useState<MediaState>(EMPTY_MEDIA);
  const [mediaView, setMediaView] = useState<'waveform' | 'visualizer' | 'lyrics'>('waveform');
  const [scrubOverrideMs, setScrubOverrideMs] = useState<number | null>(null);
  const [volume, setVolume] = useState<VolumeState>({ level: 64, muted: false });
  const [brightness, setBrightness] = useState<BrightnessState>({ level: 75, supported: false });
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
  const [recentReplies, setRecentReplies] = useState<QuickReplyThread[]>([]);
  const [replyDraft, setReplyDraft] = useState('');
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState<string | null>(null);

  // Command Bar states
  const [micMuted, setMicMuted] = useState(false);
  const [dimmerActive, setDimmerActive] = useState(false);

  // Triple Drop-Zone: Quick Share | File Shelf | Extension Converter
  const [shelfFiles, setShelfFiles] = useState<ShelfFile[]>([]);
  const [dragHover, setDragHover] = useState(false);
  const [dragZone, setDragZone] = useState<'share' | 'shelf' | 'convert' | ''>('');
  const [shareSession, setShareSession] = useState<{ path: string; session: ShareSession } | null>(null);
  const [converterInfo, setConverterInfo] = useState<ConverterInfo | null>(null);

  // Pomodoro / Timer
  const [timerMode, setTimerMode] = useState<'focus' | 'break'>('focus');
  const [timerTotalSec, setTimerTotalSec] = useState(settings.pomodoroMinutes * 60);
  const [timerRemainingSec, setTimerRemainingSec] = useState(settings.pomodoroMinutes * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Transient HUD popup
  const [popup, setPopup] = useState<TransientPopup | null>(null);
  const popupTimerRef = useRef<number | null>(null);

  // Hit-region refs for true click-through + GPU shell ref for zero-re-render SVG motion blur
  const primaryRef = useRef<HTMLDivElement | null>(null);
  const secondaryRef = useRef<HTMLDivElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const lastDragStartRef = useRef<{ x: number; y: number; path: string } | null>(null);
  const isFirstMountRef = useRef(true);

  // Trigger subtle directional SVG motion blur ONLY during fast mid-flight transitions (zero React re-renders)
  useEffect(() => {
    if (isFirstMountRef.current) return;
    if (!settings.fluidAnimations) return;
    triggerMotionBlurPulse(
      shellRef.current,
      hovered ? 1.2 : 0.8,
      hovered ? 0.25 : 0.2,
      hovered ? 115 : 95,
    );
  }, [hovered, settings.fluidAnimations]);

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    if (!settings.fluidAnimations) return;
    triggerMotionBlurPulse(
      shellRef.current,
      expanded ? 0.6 : 0.4,
      expanded ? 1.2 : 0.8,
      expanded ? 130 : 110,
    );
  }, [expanded, settings.fluidAnimations]);

  // Adaptive album-art colors ONLY apply when whitelisted (Spotify/VLC/WMP)
  const activeAdaptiveColors = settings.modules.media && media.available ? media.adaptiveColors : null;

  const spring = settings.fluidAnimations
    ? expanded
      ? SPRING_EXPAND
      : SPRING_COLLAPSE
    : { duration: 0.14, ease: 'easeOut' as const };

  const glowClass = getGlowClassName(settings);
  const pillGlowVars = useMemo(
    () => getGlowCssVars(settings, 14, activeAdaptiveColors),
    [settings, activeAdaptiveColors],
  );
  const cardGlowVars = useMemo(
    () => getGlowCssVars(settings, 24, activeAdaptiveColors),
    [settings, activeAdaptiveColors],
  );

  // Sync dynamic accent color to documentElement when adaptive colors change
  useEffect(() => {
    document.documentElement.style.setProperty(
      '--aero-accent',
      getAccentColor(settings, activeAdaptiveColors),
    );
  }, [settings, activeAdaptiveColors]);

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

  // Optional lightweight weather fetch via Open-Meteo (silently hidden when offline)
  useEffect(() => {
    if (!settings.livingIdleMode || !settings.showWeather) {
      setWeatherText(null);
      return;
    }
    let cancelled = false;
    const fetchWeather = async () => {
      if (!navigator.onLine) {
        if (!cancelled) setWeatherText(null);
        return;
      }
      try {
        const ipResp = await fetch('https://get.geojs.io/v1/ip/geo.json');
        if (!ipResp.ok) return;
        const geo = await ipResp.json();
        const lat = parseFloat(geo.latitude);
        const lon = parseFloat(geo.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        const wResp = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`,
        );
        if (!wResp.ok) return;
        const w = await wResp.json();
        const temp = Math.round(w?.current_weather?.temperature);
        const code = Number(w?.current_weather?.weathercode ?? 0);
        if (!cancelled && Number.isFinite(temp)) {
          setWeatherText(`${weatherEmoji(code)} ${temp}°`);
        }
      } catch {
        if (!cancelled) setWeatherText(null);
      }
    };
    fetchWeather();
    const id = window.setInterval(fetchWeather, 30 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [settings.livingIdleMode, settings.showWeather]);

  // Keep backend aware when CPU/RAM/GPU/Net tab or Audio Visualizer is active
  useEffect(() => {
    const monActive = expanded && activeTab === 'stats' && settings.modules.systemMonitor;
    api.setSystemMonitorActive(monActive).catch(() => {});
  }, [expanded, activeTab, settings.modules.systemMonitor]);

  useEffect(() => {
    const visActive = expanded && activeTab === 'media' && mediaView === 'visualizer' && media.isPlaying;
    api.setVisualizerActive(visActive).catch(() => {});
  }, [expanded, activeTab, mediaView, media.isPlaying]);

  // Apply ghost pass-through when Alt held (ghost mode) or manual dodge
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

  // Sync eco / fullscreen paused flags to <html> so sprites & CSS animations pause cleanly
  useEffect(() => {
    document.documentElement.dataset.eco = settings.ecoMode ? 'true' : 'false';
    document.documentElement.dataset.paused = fullscreenHidden ? 'true' : 'false';
  }, [settings.ecoMode, fullscreenHidden]);

  // Local smooth elapsed media timer — ONLY ticks while the expanded Media tab is actually visible!
  useEffect(() => {
    if (!media.isPlaying || !media.available || !expanded || activeTab !== 'media') return;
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
  }, [media.isPlaying, media.available, expanded, activeTab]);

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
          // Silently store in the Notifications tab — NO duplicate floating toast popup!
          // (Windows already displays native notifications in the bottom-right corner.)
          setNotifications((prev) => [notif, ...prev.slice(0, 14)]);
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
        await safeListen<'share' | 'shelf' | 'convert' | ''>('shelf-drag-zone', (zone) => {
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
        await safeListen<ConverterInfo>('converter-open-request', (info) => {
          setConverterInfo(info);
          setActiveTab('converter');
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
        await safeListen<UpdateInfo>('update-available', (info) => {
          if (info?.hasUpdate) setAvailableUpdate(info);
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
        await safeListen<TransientPopup>('preview-popup', (preview) => {
          showTransient(preview, 4500);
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

  // Event-driven hit-region sync (ZERO continuous 160ms polling when idle!)
  useEffect(() => {
    syncHitRegions();
    const t1 = window.setTimeout(syncHitRegions, 80);
    const t2 = window.setTimeout(syncHitRegions, 260);
    const ro = new ResizeObserver(() => syncHitRegions());
    for (const el of [primaryRef.current, secondaryRef.current, popupRef.current]) {
      if (el) ro.observe(el);
    }
    window.addEventListener('resize', syncHitRegions);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ro.disconnect();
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
    settings.livingIdleMode,
    settings.theme,
  ]);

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

  const smtcPlaying = settings.modules.media && media.available && media.isPlaying;
  const playlistPlaying =
    settings.modules.playlists && playlistPlayer.isPlaying && Boolean(playlistPlayer.currentTrack);
  const anyMusicPlaying = smtcPlaying || playlistPlaying;

  // Randomly peek the theme character animation for ~4.5s every 14–22s while music plays
  useEffect(() => {
    if (!anyMusicPlaying || expanded || !settings.livingIdleMode) {
      setThemePeek(false);
      return;
    }
    let showTimer = 0;
    let hideTimer = 0;
    const schedule = () => {
      const waitMs = 14000 + Math.random() * 8000;
      showTimer = window.setTimeout(() => {
        setThemePeek(true);
        hideTimer = window.setTimeout(() => {
          setThemePeek(false);
          schedule();
        }, 4500);
      }, waitMs);
    };
    schedule();
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [anyMusicPlaying, expanded, settings.livingIdleMode]);

  // Show song pill ONLY when actively playing & not peeking the theme animation.
  // When paused or stopped, fall right back to the Living Idle Pill animation!
  const hasActiveMedia = anyMusicPlaying && !themePeek;
  const hasActiveTimer = settings.modules.timer && (timerRunning || timerRemainingSec < timerTotalSec);
  const showSplitDual = !expanded && !popup && !dragHover && hasActiveMedia && hasActiveTimer;

  const hasWalker =
    settings.livingIdleMode &&
    settings.theme !== 'liquid-glass' &&
    settings.theme !== 'frosted-white' &&
    settings.theme !== 'obsidian-black' &&
    settings.theme !== 'night-sky';
  const isIdle = !expanded && !popup && !dragHover && !hasActiveMedia && !hasActiveTimer;
  const shouldRazorLine =
    isIdle &&
    (settings.razorLineMode === 'always' ||
      (settings.razorLineMode === 'auto' && windowMaximized));

  const displayPosMs = scrubOverrideMs ?? media.positionMs;

  // When playing local Playlists, WebView2 registers itself in SMTC as "AeroIsland / msedgewebview2.exe" —
  // always show the REAL playlist track name & folder instead!
  const isSelfSmtc =
    media.title.trim().toLowerCase() === 'aeroisland' ||
    media.appId.toLowerCase().includes('msedgewebview2') ||
    media.artist.toLowerCase().includes('msedgewebview2');
  const useLocalPlaylist = Boolean(playlistPlayer.currentTrack) && (playlistPlaying || isSelfSmtc || !media.available);
  const shownAvailable = useLocalPlaylist || (media.available && !isSelfSmtc);
  const shownPlaying = useLocalPlaylist ? playlistPlayer.isPlaying : media.isPlaying && !isSelfSmtc;
  const shownTitle = useLocalPlaylist
    ? playlistPlayer.currentTrack?.name || 'Playlist Track'
    : shownAvailable
      ? media.title || 'Unknown Track'
      : 'Nothing Playing';
  const cleanAppLabel = (raw: string) =>
    raw && !raw.toLowerCase().includes('.exe') && !raw.toLowerCase().includes('msedgewebview2') ? raw : '';
  const shownSubtitle = useLocalPlaylist
    ? playlistPlayer.activePlaylist?.name || 'Local Playlist'
    : shownAvailable
      ? cleanAppLabel(media.artist) || cleanAppLabel(media.appId) || 'Now Playing'
      : 'Play music in Spotify, YouTube, or VLC';
  const shownPosMs = useLocalPlaylist
    ? scrubOverrideMs ?? Math.round(playlistPlayer.currentTime * 1000)
    : displayPosMs;
  const shownDurMs = useLocalPlaylist
    ? Math.max(1000, Math.round(playlistPlayer.duration * 1000))
    : Math.max(1000, media.durationMs || 1000);
  const shownRemainingMs = Math.max(0, shownDurMs - shownPosMs);
  const themeDiscBg =
    'linear-gradient(135deg, color-mix(in srgb, var(--aero-accent) 95%, #000000 18%), color-mix(in srgb, var(--aero-accent) 62%, #ffffff 28%))';

  const openCard = (tab: ActiveTab) => {
    setPopup(null);
    setActiveTab(tab);
    setExpanded(true);
  };

  const handleReplySubmit = (e: React.FormEvent, notif?: MirroredNotification) => {
    e.preventDefault();
    const txt = replyDraft.trim();
    if (!txt) return;
    api.copyTextToClipboard(txt).catch(() => navigator.clipboard?.writeText(txt).catch(() => {}));
    if (notif) {
      setRecentReplies((prev) => [
        {
          id: notif.id,
          sender: notif.title || notif.appName,
          lastMessage: notif.body,
          repliedText: txt,
          timestamp: Math.floor(Date.now() / 1000),
        },
        ...prev.slice(0, 4),
      ]);
    }
    setReplyFeedback(notif?.isWhatsapp ? 'Reply copied — open WhatsApp to send' : 'Reply copied');
    setReplyDraft('');
    setShowReplyBox(false);
    window.setTimeout(() => setReplyFeedback(null), 2600);
  };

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

  const lastWheelRef = useRef<number>(0);
  const handlePillWheel = (e: React.WheelEvent) => {
    const nowMs = Date.now();
    if (nowMs - lastWheelRef.current < 45) return;
    lastWheelRef.current = nowMs;
    const dir = e.deltaY < 0 ? 1 : -1;
    if (e.shiftKey) {
      const next = Math.max(0, Math.min(100, brightness.level + dir * 5));
      setBrightness((prev) => ({ ...prev, level: next }));
      api.setBrightness(next).catch(() => {});
      showTransient({ kind: 'brightness', level: next }, 2100);
    } else {
      const next = Math.max(0, Math.min(100, volume.level + dir * 4));
      setVolume({ level: next, muted: next === 0 });
      api.setVolume(next).catch(() => {});
      showTransient({ kind: 'volume', level: next, muted: next === 0 }, 2100);
    }
  };

  const handleTriggerUpdate = () => {
    if (!availableUpdate || updatingNow) return;
    setUpdatingNow(true);
    api
      .installUpdate(
        availableUpdate.exeDownloadUrl,
        availableUpdate.dllDownloadUrl,
        availableUpdate.releaseUrl,
      )
      .catch(() => setUpdatingNow(false));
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
            style={{ backgroundColor: '#f97316', boxShadow: '0 0 8px rgba(249,115,22,0.95)' }}
          />
        )}
        {privacy.cameraActive && (
          <span
            title={`Camera in use: ${privacy.cameraApps.join(', ')}`}
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: '#22c55e', boxShadow: '0 0 8px rgba(34,197,94,0.95)' }}
          />
        )}
      </div>
    );
  };

  return (
    /* Top padding matches win32_window::GLOW_TOP_PADDING (48px) so wide feathered glow never clips! */
    <div
      className={`w-full h-full flex flex-col items-center select-none pointer-events-none ${fullscreenHidden ? 'aero-paused' : ''}`}
      style={{ paddingTop: 48 }}
      onPointerMove={handleGlobalPointerMove}
      onPointerUp={handleGlobalPointerUp}
    >
      {/* Permanently mounted <audio> element so playlist songs NEVER stop when switching tabs or closing */}
      {playlistPlayer.audioElement}
      <AnimatePresence mode="wait">
        {!fullscreenHidden && (
          <motion.div
            ref={shellRef}
            key="island-root"
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: isGhostDodging ? 0.22 : 1, y: 0, x: slideSide, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.92 }}
            transition={spring}
            className="aero-gpu-layer flex flex-col items-center gap-2.5"
            style={{ transformOrigin: 'top center' }}
            onContextMenu={handleContextMenuDodge}
          >
            {/* TRIPLE DROP-ZONE OVERLAY: Quick Share | File Shelf | Extension Converter */}
            {dragHover ? (
              <motion.div
                ref={primaryRef}
                layout
                transition={spring}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="pointer-events-auto flex items-stretch gap-2.5"
              >
                <DropZoneCard
                  active={dragZone === 'share'}
                  color="#38bdf8"
                  icon={<QrCode className="w-5 h-5 text-sky-400" />}
                  title="Quick Share"
                  desc="LAN QR & Windows Share"
                />
                <DropZoneCard
                  active={dragZone === 'shelf'}
                  color="#a78bfa"
                  icon={<Upload className="w-5 h-5 text-violet-400" />}
                  title="File Shelf"
                  desc="Park & drag out later"
                />
                <DropZoneCard
                  active={dragZone === 'convert'}
                  color="#34d399"
                  icon={<FileCog className="w-5 h-5 text-emerald-400" />}
                  title="Converter"
                  desc="Video, Audio, Image & Doc"
                />
              </motion.div>
            ) : !expanded ? (
              <div className="flex items-center gap-2.5">
                {showSplitDual ? (
                  <>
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
                      {media.artworkDataUrl && !useLocalPlaylist ? (
                        <img src={media.artworkDataUrl} alt="Album art" className="w-7 h-7 rounded-[9px] object-cover shadow-sm" />
                      ) : (
                        <div className="w-7 h-7 rounded-[9px] grid place-items-center" style={{ background: themeDiscBg }}>
                          <Disc3 className="w-4 h-4 text-white" />
                        </div>
                      )}
                      <Waveform playing={shownPlaying} compact barCount={8} />
                    </motion.div>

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
                  /* IDLE STATE: Overlapping CSS Grid stack guarantees ZERO displacement or side-by-side jump on hover-in/out */
                  <div
                    ref={primaryRef}
                    onPointerDown={handlePillPointerDown}
                    onMouseEnter={() => setHovered(true)}
                    onMouseLeave={() => setHovered(false)}
                    onWheel={handlePillWheel}
                    onClick={() => openCard('commands')}
                    title="Scroll: Volume · Shift+Scroll: Brightness · Hover to peek · Ctrl+Drag to move"
                    className="aero-gpu-layer pointer-events-auto cursor-pointer grid place-items-center"
                    style={{ padding: 4, transformOrigin: 'top center' }}
                  >
                    <AnimatePresence initial={false}>
                      {hovered ? (
                        <motion.div
                          key="hover-strip"
                          initial={{ opacity: 0, scaleX: 0.9, scaleY: 0.92 }}
                          animate={{ opacity: 1, scaleX: 1, scaleY: 1 }}
                          exit={{ opacity: 0, scaleX: 0.92, scaleY: 0.94 }}
                          transition={SPRING_EXPAND}
                          className={`col-start-1 row-start-1 aero-glass aero-gpu-layer ${glowClass} flex items-center justify-center gap-2 rounded-[16px] px-3.5 h-[42px]`}
                          style={{ ...pillGlowVars, transformOrigin: 'center center' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.12, delay: 0.03, ease: 'easeOut' }}
                            className="flex items-center gap-2"
                          >
                            <span className="text-[13.5px] font-semibold tabular-nums whitespace-nowrap mr-1">
                              {formatClock(now, settings.showSeconds)}
                            </span>
                            {settings.modules.media && (
                              <QuickIconBtn title="Media" onClick={() => openCard('media')}>
                                <Music className="w-3.5 h-3.5" />
                              </QuickIconBtn>
                            )}
                            {settings.modules.playlists && (
                              <QuickIconBtn title="Playlists" onClick={() => openCard('playlists')}>
                                <ListMusic className="w-3.5 h-3.5" />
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
                              <QuickIconBtn title="Calculator" onClick={() => openCard('calc')}>
                                <Calculator className="w-3.5 h-3.5" />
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
                        </motion.div>
                      ) : (
                        <motion.div
                          key="idle-glow"
                          initial={{ opacity: 0, scaleX: 1.04, scaleY: 0.95 }}
                          animate={{ opacity: 1, scaleX: 1, scaleY: 1 }}
                          exit={{ opacity: 0, scaleX: 1.04, scaleY: 0.95 }}
                          transition={SPRING_COLLAPSE}
                          className="col-start-1 row-start-1 aero-gpu-layer"
                          style={{ transformOrigin: 'center center' }}
                        >
                          <IdleGlowPill
                            settings={settings}
                            adaptiveColors={activeAdaptiveColors}
                            width={
                              settings.livingIdleMode
                                ? hasWalker
                                  ? weatherText
                                    ? 296
                                    : 236
                                  : weatherText
                                    ? 248
                                    : 184
                                : 148
                            }
                            height={settings.livingIdleMode ? 38 : 22}
                            radius={settings.livingIdleMode ? 19 : 11}
                            showLivingContent={settings.livingIdleMode}
                            clockText={formatClock(now, settings.showSeconds)}
                            weatherText={weatherText}
                          >
                            <PrivacyDots />
                          </IdleGlowPill>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ) : (
                  /* Single Compact Active / Hover-Peek Pill */
                  <motion.div
                    ref={primaryRef}
                    layout
                    transition={spring}
                    onPointerDown={handlePillPointerDown}
                    onMouseEnter={() => setHovered(true)}
                    onMouseLeave={() => setHovered(false)}
                    onWheel={handlePillWheel}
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
                      gap: 10,
                    }}
                  >
                    {hasActiveMedia ? (
                      <>
                        {media.artworkDataUrl && !useLocalPlaylist ? (
                          <img src={media.artworkDataUrl} alt="" className="w-5.5 h-5.5 rounded-md object-cover shrink-0" />
                        ) : (
                          <div className="w-5.5 h-5.5 rounded-md grid place-items-center shrink-0" style={{ background: themeDiscBg }}>
                            <Music className="w-3 h-3 text-white" />
                          </div>
                        )}
                        <span className="text-[12.5px] font-medium max-w-[125px] truncate">
                          {shownTitle}
                        </span>
                        <Waveform playing={anyMusicPlaying} compact barCount={5} />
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
                            backgroundColor: battery.isCharging && battery.hasBattery ? '#22c55e' : 'var(--aero-accent)',
                            boxShadow:
                              battery.isCharging && battery.hasBattery
                                ? '0 0 10px rgba(34, 197, 94, 0.9)'
                                : '0 0 10px var(--aero-accent)',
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
                          transition={{ duration: 0.15 }}
                          className="flex items-center gap-1 pl-2 ml-1 overflow-hidden"
                          style={{ borderLeft: '1px solid var(--glass-border)' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {settings.modules.media && (
                            <QuickIconBtn title="Media" onClick={() => openCard('media')}>
                              <Music className="w-3.5 h-3.5" />
                            </QuickIconBtn>
                          )}
                          {settings.modules.playlists && (
                            <QuickIconBtn title="Playlists" onClick={() => openCard('playlists')}>
                              <ListMusic className="w-3.5 h-3.5" />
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
                            <QuickIconBtn title="Calculator" onClick={() => openCard('calc')}>
                              <Calculator className="w-3.5 h-3.5" />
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
              <div className="relative">
                {/* Minecraft Peeking Creeper beside the expanded panel */}
                {settings.theme === 'minecraft' && (
                  <div className="hidden sm:block absolute -right-[38px] bottom-5 z-0 pointer-events-none">
                    <PeekingCreeper />
                  </div>
                )}

                <motion.div
                  ref={primaryRef}
                  transition={spring}
                  initial={{ opacity: 0.2, scaleX: 0.88, scaleY: 0.72, y: -8 }}
                  animate={{ opacity: 1, scaleX: 1, scaleY: 1, y: 0 }}
                  exit={{ opacity: 0, scaleX: 0.9, scaleY: 0.78, y: -6 }}
                  className={`aero-glass aero-gpu-layer ${glowClass} pointer-events-auto w-[452px] rounded-[24px] p-4 flex flex-col gap-3 relative z-10`}
                  style={{ ...cardGlowVars, transformOrigin: 'top center' }}
                >
                  {/* Single lightweight feathered outer bloom on Expanded Card */}
                  {settings.idleGlowEnabled && settings.idleGlowSpeed !== 'static' && (
                    <span className="aero-bloom-layer" aria-hidden="true" />
                  )}
                  {settings.theme === 'night-sky' && <NightSkyMeteors />}

                  {/* Direct Update Available Prompt inside the Island */}
                  {availableUpdate && (
                    <div
                      className="relative z-10 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                      style={{
                        background: 'color-mix(in srgb, var(--aero-accent) 18%, rgba(0,0,0,0.28))',
                        border: '1px solid color-mix(in srgb, var(--aero-accent) 55%, transparent)',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Download className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--aero-accent)' }} />
                        <span className="text-[11.5px] font-semibold truncate">
                          AeroIsland v{availableUpdate.latestVersion} available
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={updatingNow}
                          onClick={handleTriggerUpdate}
                          className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer text-white disabled:opacity-60"
                          style={{ background: 'var(--aero-accent)' }}
                        >
                          {updatingNow ? 'Updating…' : 'Update Now'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAvailableUpdate(null)}
                          className="aero-glass-btn w-5.5 h-5.5 rounded-full grid place-items-center cursor-pointer"
                          title="Dismiss"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Header Icon Navigation Bar */}
                  <div className="flex items-center justify-between gap-2 relative z-10">
                    <div
                      className="flex items-center gap-0.5 p-0.5 rounded-full overflow-x-auto"
                      style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
                      onPointerDown={handlePillPointerDown}
                    >
                      {settings.modules.media && (
                        <IconTab active={activeTab === 'media'} onClick={() => setActiveTab('media')} title="Media">
                          <Music className="w-3.5 h-3.5" />
                        </IconTab>
                      )}
                      {settings.modules.playlists && (
                        <IconTab active={activeTab === 'playlists'} onClick={() => setActiveTab('playlists')} title="Playlists">
                          <ListMusic className="w-3.5 h-3.5" />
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
                      {settings.modules.fileShelf && (
                        <IconTab active={activeTab === 'converter'} onClick={() => setActiveTab('converter')} title="Extension Converter">
                          <FileCog className="w-3.5 h-3.5" />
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
                        <IconTab active={activeTab === 'calc'} onClick={() => setActiveTab('calc')} title="Keypad Calculator">
                          <Calculator className="w-3.5 h-3.5" />
                        </IconTab>
                      )}
                      {settings.modules.notifications && (
                        <IconTab active={activeTab === 'notification'} onClick={() => setActiveTab('notification')} title="Alerts & WhatsApp">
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
                  <div className="relative z-10">
                    <Suspense fallback={<div className="py-6 text-center text-[11px] opacity-50">Loading…</div>}>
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
                              {media.artworkDataUrl && !useLocalPlaylist ? (
                                <img
                                  src={media.artworkDataUrl}
                                  alt="Album artwork"
                                  className="w-[66px] h-[66px] rounded-[16px] object-cover shadow-lg shrink-0"
                                  style={{ border: '1px solid var(--glass-border)' }}
                                />
                              ) : (
                                <div
                                  className="w-[66px] h-[66px] rounded-[16px] grid place-items-center shadow-lg shrink-0"
                                  style={{
                                    background: themeDiscBg,
                                    border: '1px solid color-mix(in srgb, var(--aero-accent) 45%, rgba(255,255,255,0.22))',
                                  }}
                                >
                                  <Disc3 className="w-8 h-8 text-white/95" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-[15px] font-semibold leading-tight truncate">
                                      {shownTitle}
                                    </div>
                                    <div className="text-[12px] truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                                      {shownSubtitle}
                                    </div>
                                  </div>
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
                                          background: mediaView === m ? 'color-mix(in srgb, var(--aero-accent) 28%, var(--surface-hover))' : 'transparent',
                                          color: mediaView === m ? 'var(--text-primary)' : 'var(--text-muted)',
                                        }}
                                      >
                                        {m === 'waveform' ? 'Wave' : m === 'visualizer' ? 'Viz' : 'Lyrics'}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {mediaView === 'waveform' ? (
                                  <Waveform playing={shownPlaying} gradient barCount={22} className="justify-start" />
                                ) : (
                                  <AudioVisualizer
                                    playing={shownPlaying}
                                    mode={mediaView}
                                    media={useLocalPlaylist ? { ...media, title: shownTitle, artist: shownSubtitle, positionMs: shownPosMs, durationMs: shownDurMs } : media}
                                  />
                                )}
                              </div>
                            </div>

                            <div className="flex flex-col gap-1">
                              <GlassSlider
                                label="Playback position"
                                min={0}
                                max={shownDurMs}
                                value={shownPosMs}
                                onChange={(val) => setScrubOverrideMs(val)}
                                onCommit={(val) => {
                                  setScrubOverrideMs(null);
                                  if (useLocalPlaylist) {
                                    playlistPlayer.seek(val / 1000);
                                  } else if (media.canSeek) {
                                    api.mediaSeek(Math.round(val)).catch(() => {});
                                    setMedia((prev) => ({ ...prev, positionMs: Math.round(val) }));
                                  }
                                }}
                              />
                              <div className="flex items-center justify-between text-[11px] tabular-nums -mt-1" style={{ color: 'var(--text-muted)' }}>
                                <span>{formatDuration(shownPosMs)}</span>
                                <span>-{formatDuration(shownRemainingMs)}</span>
                              </div>
                            </div>

                            <div className="flex items-center justify-center gap-5 pt-0.5">
                              <button
                                type="button"
                                aria-label="Previous track"
                                onClick={() => {
                                  if (useLocalPlaylist) playlistPlayer.stepTrack(-1);
                                  else api.mediaPrevious().catch(() => {});
                                }}
                                className="aero-glass-btn w-9 h-9 rounded-full grid place-items-center cursor-pointer"
                              >
                                <SkipBack className="w-4.5 h-4.5" fill="currentColor" />
                              </button>
                              <button
                                type="button"
                                aria-label={shownPlaying ? 'Pause' : 'Play'}
                                onClick={() => {
                                  if (useLocalPlaylist) {
                                    playlistPlayer.togglePlay();
                                  } else {
                                    api.mediaTogglePlayPause().catch(() => {});
                                    setMedia((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
                                  }
                                }}
                                className="w-11 h-11 rounded-full grid place-items-center cursor-pointer transition-transform active:scale-95 shadow-lg"
                                style={{
                                  backgroundColor: 'var(--text-primary)',
                                  color: settings.theme === 'frosted-white' ? '#ffffff' : '#09090b',
                                }}
                              >
                                {shownPlaying ? <Pause className="w-5 h-5" fill="currentColor" /> : <Play className="w-5 h-5 ml-0.5" fill="currentColor" />}
                              </button>
                              <button
                                type="button"
                                aria-label="Next track"
                                onClick={() => {
                                  if (useLocalPlaylist) playlistPlayer.stepTrack(1);
                                  else api.mediaNext().catch(() => {});
                                }}
                                className="aero-glass-btn w-9 h-9 rounded-full grid place-items-center cursor-pointer"
                              >
                                <SkipForward className="w-4.5 h-4.5" fill="currentColor" />
                              </button>
                            </div>
                          </motion.div>
                        )}

                        {activeTab === 'playlists' && (
                          <motion.div key="tab-pl" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
                            <LazyPlaylistSidebar player={playlistPlayer} />
                          </motion.div>
                        )}

                        {activeTab === 'timer' && (
                          <motion.div key="tab-timer" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }} className="flex flex-col gap-3 py-1">
                            <div className="flex items-center justify-between gap-4">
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
                                  color={timerMode === 'focus' ? 'var(--aero-accent)' : '#22c55e'}
                                  label="Pomodoro session progress"
                                >
                                  <div className="w-10 h-10 rounded-full grid place-items-center" style={{ background: 'var(--surface-subtle)' }}>
                                    {timerRunning ? <Pause className="w-5 h-5" fill="currentColor" /> : <Play className="w-5 h-5 ml-0.5" fill="currentColor" />}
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
                                      const total = (nextMode === 'focus' ? settings.pomodoroMinutes : settings.breakMinutes) * 60;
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
                                      const total = (timerMode === 'focus' ? settings.pomodoroMinutes : settings.breakMinutes) * 60;
                                      setTimerTotalSec(total);
                                      setTimerRemainingSec(total);
                                    }}
                                    className="aero-glass-btn w-7 h-7 rounded-full grid place-items-center cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Zero-File Procedural Ambient Sound Mixer */}
                            <div
                              className="rounded-2xl p-2.5 flex flex-col gap-2"
                              style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
                            >
                              <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                                <span>Focus Ambient Sounds</span>
                                {ambientAudio.anyActive && (
                                  <button type="button" onClick={ambientAudio.stopAll} className="text-[10px] font-semibold text-rose-400 hover:underline cursor-pointer">
                                    Mute All
                                  </button>
                                )}
                              </div>
                              <div className="grid grid-cols-3 gap-2">
                                {[
                                  { id: 'rain' as const, label: 'Rain', icon: <CloudRain className="w-3 h-3 text-sky-400" /> },
                                  { id: 'brown' as const, label: 'Focus Noise', icon: <Wind className="w-3 h-3 text-indigo-300" /> },
                                  { id: 'campfire' as const, label: 'Campfire', icon: <Flame className="w-3 h-3 text-amber-400" /> },
                                ].map((ch) => (
                                  <div key={ch.id} className="flex flex-col gap-1">
                                    <div className="flex items-center gap-1 text-[10.5px] font-medium">
                                      {ch.icon}
                                      <span className="truncate">{ch.label}</span>
                                    </div>
                                    <GlassSlider
                                      label={ch.label}
                                      min={0}
                                      max={100}
                                      value={Math.round(ambientAudio.volumes[ch.id] * 100)}
                                      onChange={(v) => ambientAudio.setChannelVolume(ch.id, v / 100)}
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          </motion.div>
                        )}

                        {activeTab === 'shelf' && (
                          <motion.div key="tab-shelf" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }} className="flex flex-col gap-2">
                            {shareSession ? (
                              <div className="rounded-[18px] p-3 flex items-center gap-3.5" style={{ background: 'var(--surface-subtle)', border: '1px solid rgba(56,189,248,0.4)' }}>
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
                                    <button type="button" onClick={() => api.quickShareWindows(shareSession.path).catch(() => {})} className="aero-glass-btn px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer">
                                      Windows Share
                                    </button>
                                    <button type="button" onClick={() => { api.stopQuickShare().catch(() => {}); setShareSession(null); }} className="aero-glass-btn px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer">
                                      Done
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="rounded-[18px] p-3" style={{ border: '1.5px dashed var(--dropzone-border)', background: 'var(--surface-subtle)' }}>
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-[12px] font-semibold flex items-center gap-1.5">
                                    <Upload className="w-3.5 h-3.5 text-blue-400" />
                                    File Shelf (3-Zone Drop Enabled)
                                  </span>
                                  {shelfFiles.length > 0 && (
                                    <button type="button" onClick={() => api.clearShelfFiles().catch(() => {})} className="text-[11px] flex items-center gap-1 opacity-70 hover:opacity-100 cursor-pointer">
                                      <Trash2 className="w-3 h-3" /> Clear
                                    </button>
                                  )}
                                </div>
                                {shelfFiles.length === 0 ? (
                                  <div className="py-5 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
                                    Drag files onto the Island for <strong>Quick Share</strong>, <strong>File Shelf</strong>, or <strong>Converter</strong>.
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-3 gap-2 max-h-[140px] overflow-y-auto aero-scroll">
                                    {shelfFiles.map((file) => (
                                      <div
                                        key={file.id}
                                        onPointerDown={(e) => {
                                          if (e.button === 0) lastDragStartRef.current = { x: e.clientX, y: e.clientY, path: file.path };
                                        }}
                                        onDoubleClick={() => api.openShelfFile(file.path).catch(() => {})}
                                        title={`${file.name} — Drag out, double-click open`}
                                        className="group relative flex flex-col items-center gap-1 p-2 rounded-xl cursor-grab active:cursor-grabbing"
                                        style={{ background: 'var(--surface-subtle)' }}
                                      >
                                        <button type="button" title="Remove" onClick={(e) => { e.stopPropagation(); api.removeShelfFile(file.id).catch(() => {}); }} className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 w-4 h-4 rounded-full bg-black/60 text-white grid place-items-center cursor-pointer">
                                          <X className="w-2.5 h-2.5" />
                                        </button>
                                        <button
                                          type="button"
                                          title="Share via Wi-Fi QR"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            api.quickShareLanQr(file.path).then((session) => setShareSession({ path: file.path, session })).catch(() => api.quickShareWindows(file.path).catch(() => {}));
                                          }}
                                          className="absolute top-1 left-1 opacity-0 group-hover:opacity-100 w-4 h-4 rounded-full bg-sky-600/90 text-white grid place-items-center cursor-pointer"
                                        >
                                          <QrCode className="w-2.5 h-2.5" />
                                        </button>
                                        {renderShelfIcon(file.kind)}
                                        <span className="text-[10.5px] font-medium truncate max-w-full">{file.name}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </motion.div>
                        )}

                        {activeTab === 'converter' && (
                          <motion.div key="tab-conv" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
                            <LazyConverterTab
                              info={converterInfo}
                              onClear={() => setConverterInfo(null)}
                              onStartFileDrag={(path, clientX, clientY) => {
                                lastDragStartRef.current = { x: clientX, y: clientY, path };
                              }}
                            />
                          </motion.div>
                        )}

                        {activeTab === 'stats' && (
                          <motion.div key="tab-stats" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
                            <LazySysMonitorTab stats={stats} />
                          </motion.div>
                        )}

                        {activeTab === 'clipboard' && (
                          <motion.div key="tab-clip" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
                            <LazyClipboardTab entries={clipboardEntries} onChange={setClipboardEntries} />
                          </motion.div>
                        )}

                        {activeTab === 'notes' && (
                          <motion.div key="tab-notes" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
                            <LazyScratchpadTab />
                          </motion.div>
                        )}

                        {activeTab === 'calc' && (
                          <motion.div key="tab-calc" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
                            <LazyKeypadCalculator />
                          </motion.div>
                        )}

                        {activeTab === 'commands' && (
                          <motion.div key="tab-commands" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
                            <CommandBarTab
                              settings={settings}
                              micMuted={micMuted}
                              dimmerActive={dimmerActive}
                              onToggleMic={() => { api.toggleMicMute().then(setMicMuted).catch(() => {}); }}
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
                          <motion.div key="tab-notif" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }} className="flex flex-col gap-2 max-h-[195px] overflow-y-auto aero-scroll">
                            {recentReplies.length > 0 && (
                              <div className="flex flex-col gap-1 pb-1" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                                <span className="text-[10px] uppercase tracking-wider opacity-50">Recent Quick Replies</span>
                                {recentReplies.map((r) => (
                                  <div key={`${r.id}-${r.timestamp}`} className="text-[11px] px-2.5 py-1.5 rounded-lg bg-emerald-500/12 border border-emerald-400/20">
                                    <strong>{r.sender}:</strong> <span className="opacity-75">{r.repliedText}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {notifications.length === 0 ? (
                              <div className="py-5 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
                                Incoming Windows & WhatsApp notifications will mirror here automatically.
                              </div>
                            ) : (
                              notifications.map((n) => (
                                <div key={n.id} className="p-2.5 rounded-2xl flex items-start gap-2.5" style={{ background: 'var(--surface-subtle)' }}>
                                  <div
                                    className="w-8 h-8 rounded-xl grid place-items-center text-[11px] font-bold text-white shrink-0"
                                    style={{ backgroundColor: n.isWhatsapp ? '#22c55e' : '#6366f1' }}
                                  >
                                    {n.isWhatsapp ? <MessageCircle className="w-4 h-4" /> : (n.appName || 'W').slice(0, 2).toUpperCase()}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[12.5px] font-semibold truncate">{n.title || n.appName}</span>
                                      <span className="text-[10.5px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                                        {formatRelative(n.timestamp)}
                                      </span>
                                    </div>
                                    <div className="text-[12px] leading-snug line-clamp-2 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                                      {n.body}
                                    </div>
                                  </div>
                                  <button type="button" title="Dismiss" onClick={() => { setNotifications((prev) => prev.filter((item) => item.id !== n.id)); api.dismissNotification(n.id).catch(() => {}); }} className="aero-glass-btn w-6 h-6 rounded-full grid place-items-center shrink-0 cursor-pointer">
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ))
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </Suspense>
                  </div>
                </motion.div>
              </div>
            )}

            {/* CLEAN FROSTED HUD POPUPS (Volume, Brightness, Battery, Bluetooth — no harsh double neon rim!) */}
            <AnimatePresence>
              {popup && (
                <motion.div
                  ref={popupRef}
                  key={`popup-${popup.kind}`}
                  initial={{ opacity: 0, y: -10, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.94 }}
                  transition={spring}
                  className="aero-hud-pill pointer-events-auto rounded-full"
                >
                  {popup.kind === 'volume' && (
                    <div className="w-[272px] h-[42px] px-4 flex items-center gap-3">
                      <button type="button" aria-label="Toggle mute" onClick={() => { api.toggleMute().then((v) => { setVolume(v); showTransient({ kind: 'volume', level: v.level, muted: v.muted }, 2100); }); }} className="cursor-pointer opacity-85 hover:opacity-100 shrink-0">
                        {popup.muted || popup.level === 0 ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-white/90" />}
                      </button>
                      <div className="flex-1 h-[5px] rounded-full overflow-hidden bg-white/15 cursor-pointer relative" onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pct = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
                        setVolume({ level: pct, muted: pct === 0 });
                        api.setVolume(pct).catch(() => {});
                        showTransient({ kind: 'volume', level: pct, muted: pct === 0 }, 2100);
                      }}>
                        <div className="h-full rounded-full transition-all duration-75" style={{ width: `${popup.muted ? 0 : popup.level}%`, backgroundColor: popup.muted ? '#fb7185' : '#ffffff' }} />
                      </div>
                      <span className="text-[12px] font-semibold tabular-nums w-8 text-right opacity-90">
                        {popup.muted ? '0%' : `${popup.level}%`}
                      </span>
                    </div>
                  )}

                  {popup.kind === 'brightness' && (
                    <div className="w-[272px] h-[42px] px-4 flex items-center gap-3">
                      <Sun className="w-4 h-4 text-amber-300 shrink-0" />
                      <div className="flex-1 h-[5px] rounded-full overflow-hidden bg-white/15 cursor-pointer" onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pct = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
                        setBrightness((prev) => ({ ...prev, level: pct }));
                        api.setBrightness(pct).catch(() => {});
                        showTransient({ kind: 'brightness', level: pct }, 2100);
                      }}>
                        <div className="h-full rounded-full bg-amber-300 transition-all duration-75" style={{ width: `${popup.level}%` }} />
                      </div>
                      <span className="text-[12px] font-semibold tabular-nums w-8 text-right opacity-90">
                        {popup.level}%
                      </span>
                    </div>
                  )}

                  {popup.kind === 'battery' && (
                    <div className="px-4 py-2.5 flex items-center gap-3.5 min-w-[300px]">
                      <ProgressRing value={popup.battery.percentage} size={40} thickness={4.5} color={popup.battery.isCharging ? '#22c55e' : popup.battery.percentage < 20 ? '#ef4444' : '#38bdf8'} label="Battery level">
                        {popup.battery.isCharging ? <Zap className="w-4 h-4 text-green-400" fill="currentColor" /> : <BatteryCharging className="w-4 h-4" />}
                      </ProgressRing>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold" style={{ color: popup.battery.isCharging ? '#4ade80' : 'var(--text-primary)' }}>
                          {popup.battery.isCharging ? `Charging · ${popup.battery.percentage}%` : `Battery · ${popup.battery.percentage}%`}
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
                      <div className="w-9 h-9 rounded-full grid place-items-center" style={{ background: popup.connected ? 'rgba(59, 130, 246, 0.22)' : 'rgba(148, 163, 184, 0.2)' }}>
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

                  {(popup.kind === 'notification' || popup.kind === 'whatsapp') && (
                    <div className="w-[368px] p-3.5 flex flex-col gap-2.5">
                      <div className="flex items-start gap-3">
                        <div
                          className="w-10 h-10 rounded-xl grid place-items-center text-[13px] font-bold text-white shrink-0 shadow-md"
                          style={{ backgroundColor: popup.kind === 'whatsapp' ? '#22c55e' : '#6366f1' }}
                        >
                          {popup.kind === 'whatsapp' ? <MessageCircle className="w-5 h-5" /> : (popup.notification.appName || 'W').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-semibold truncate">
                              {popup.notification.title || popup.notification.appName}
                              <span className="text-[11px] font-normal ml-1.5" style={{ color: 'var(--text-muted)' }}>
                                · {formatRelative(popup.notification.timestamp)}
                              </span>
                            </span>
                            <button type="button" title="Dismiss" onClick={() => { api.dismissNotification(popup.notification.id).catch(() => {}); setPopup(null); }} className="opacity-65 hover:opacity-100 cursor-pointer">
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
                      ) : popup.kind === 'whatsapp' || showReplyBox ? (
                        <div className="flex flex-col gap-1.5">
                          <form onSubmit={(e) => handleReplySubmit(e, popup.notification)} className="flex items-center gap-2">
                            <input
                              type="text"
                              autoFocus={showReplyBox}
                              value={replyDraft}
                              onChange={(e) => setReplyDraft(e.target.value)}
                              placeholder={popup.kind === 'whatsapp' ? 'Reply to WhatsApp message…' : 'Write a quick reply…'}
                              onFocus={() => {
                                if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
                              }}
                              className="flex-1 rounded-full px-3 py-1.5 text-[12px] outline-none"
                              style={{ background: 'var(--surface-subtle)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)' }}
                            />
                            <button type="submit" title="Send / Copy reply" className="aero-glass-btn w-7.5 h-7.5 rounded-full grid place-items-center cursor-pointer">
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          </form>
                          {popup.kind === 'whatsapp' && (
                            <div className="flex items-center justify-end gap-2">
                              <button type="button" onClick={() => api.openWhatsApp().catch(() => {})} className="text-[11px] font-medium text-emerald-400 hover:underline cursor-pointer">
                                Open in WhatsApp
                              </button>
                              <button type="button" onClick={() => setPopup(null)} className="text-[11px] opacity-60 hover:opacity-100 cursor-pointer">
                                Dismiss
                              </button>
                            </div>
                          )}
                        </div>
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

const DropZoneCard: React.FC<{
  active: boolean;
  color: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
}> = ({ active, color, icon, title, desc }) => (
  <motion.div
    animate={{ scale: active ? 1.05 : 1 }}
    transition={SPRING_EXPAND}
    className="aero-glass w-[166px] rounded-[22px] p-3.5 flex flex-col items-center justify-center gap-1.5 text-center"
    style={{
      borderColor: active ? color : 'var(--glass-border)',
      boxShadow: active ? `0 0 26px ${color}66, var(--glass-shadow)` : 'var(--glass-shadow)',
    }}
  >
    <div className="w-9 h-9 rounded-2xl grid place-items-center" style={{ background: `${color}28` }}>
      {icon}
    </div>
    <div className="text-[12.5px] font-semibold">{title}</div>
    <div className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
      {desc}
    </div>
  </motion.div>
);

const QuickIconBtn: React.FC<{ title: string; onClick: () => void; children: React.ReactNode }> = ({
  title,
  onClick,
  children,
}) => (
  <button type="button" title={title} onClick={onClick} className="aero-quick-icon w-7 h-7 rounded-full grid place-items-center cursor-pointer shrink-0">
    {children}
  </button>
);

const IconTab: React.FC<{
  active: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}> = ({ active, onClick, title, children }) => (
  <button type="button" title={title} onClick={onClick} data-active={active ? 'true' : 'false'} className="aero-icon-tab w-7 h-7 rounded-full grid place-items-center cursor-pointer shrink-0">
    {children}
  </button>
);
