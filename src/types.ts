export type ThemeId =
  | 'liquid-glass'
  | 'frosted-white'
  | 'obsidian-black'
  | 'dr-doom'
  | 'night-sky'
  | 'minecraft'
  | 'hollow-knight'
  | 'pac-man'
  | 'campfire'
  | 'spider-man'
  | 'iron-man'
  | 'naruto';

export type RazorLineMode = 'auto' | 'always' | 'off';
export type IdleLineStyle = 'auto' | 'white' | 'black';
export type IdleGlowMode = 'sunset' | 'solid' | 'custom-gradient';
export type IdleGlowSpeed = 'slow' | 'normal' | 'fast' | 'static';
export type DodgeMode = 'ghost' | 'slide';

export interface CustomQuickAction {
  id: string;
  name: string;
  emoji: string;
  path: string;
}

export interface ModuleToggles {
  media: boolean;
  volumeBrightness: boolean;
  batteryBluetooth: boolean;
  timer: boolean;
  notifications: boolean;
  fileShelf: boolean;
  privacyDots: boolean;
  systemMonitor: boolean;
  clipboard: boolean;
  scratchpad: boolean;
  utilities: boolean;
  playlists: boolean;
  whatsappQuickReply: boolean;
}

export interface AppSettings {
  theme: ThemeId;
  opacity: number;
  blurIntensity: number;
  alwaysOnTop: boolean;
  autoStart: boolean;
  clickThrough: boolean;
  fluidAnimations: boolean;
  autoHideFullscreen: boolean;
  modules: ModuleToggles;
  topOffset: number;
  horizontalOffset: number;
  monitorIndex: number;
  showSeconds: boolean;
  pomodoroMinutes: number;
  breakMinutes: number;
  razorLineMode: RazorLineMode;
  idleLineStyle: IdleLineStyle;
  livingIdleMode: boolean;
  showWeather: boolean;
  idleGlowEnabled: boolean;
  idleGlowMode: IdleGlowMode;
  idleGlowSolidColor: string;
  idleGlowColor1: string;
  idleGlowColor2: string;
  idleGlowColor3: string;
  idleGlowIntensity: number;
  idleGlowSpeed: IdleGlowSpeed;
  dodgeMode: DodgeMode;
  commandHotkeyEnabled: boolean;
  commandHotkey: string;
  preferredMediaApp: string;
  ecoMode: boolean;
  customActions: CustomQuickAction[];
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  exeDownloadUrl: string | null;
  dllDownloadUrl: string | null;
  notes: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'liquid-glass',
  opacity: 0.72,
  blurIntensity: 28,
  alwaysOnTop: true,
  autoStart: true,
  clickThrough: false,
  fluidAnimations: true,
  autoHideFullscreen: true,
  modules: {
    media: true,
    volumeBrightness: true,
    batteryBluetooth: true,
    timer: true,
    notifications: true,
    fileShelf: true,
    privacyDots: true,
    systemMonitor: true,
    clipboard: true,
    scratchpad: true,
    utilities: true,
    playlists: true,
    whatsappQuickReply: true,
  },
  topOffset: 10,
  horizontalOffset: 0,
  monitorIndex: 0,
  showSeconds: false,
  pomodoroMinutes: 25,
  breakMinutes: 5,
  razorLineMode: 'always',
  idleLineStyle: 'auto',
  livingIdleMode: true,
  showWeather: true,
  idleGlowEnabled: true,
  idleGlowMode: 'sunset',
  idleGlowSolidColor: '#FF3E8E',
  idleGlowColor1: '#FFBE55',
  idleGlowColor2: '#FF3E8E',
  idleGlowColor3: '#4B4BFF',
  idleGlowIntensity: 1.0,
  idleGlowSpeed: 'normal',
  dodgeMode: 'ghost',
  commandHotkeyEnabled: true,
  commandHotkey: 'Alt+Space',
  preferredMediaApp: '',
  ecoMode: false,
  customActions: [],
};

export interface HitRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MonitorDescriptor {
  index: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isPrimary: boolean;
  scaleFactor: number;
}

export interface MediaState {
  available: boolean;
  isPlaying: boolean;
  title: string;
  artist: string;
  album: string;
  appId: string;
  artworkDataUrl: string | null;
  adaptiveColors: [string, string, string] | null;
  positionMs: number;
  durationMs: number;
  canNext: boolean;
  canPrevious: boolean;
  canSeek: boolean;
}

export const EMPTY_MEDIA: MediaState = {
  available: false,
  isPlaying: false,
  title: '',
  artist: '',
  album: '',
  appId: '',
  artworkDataUrl: null,
  adaptiveColors: null,
  positionMs: 0,
  durationMs: 0,
  canNext: false,
  canPrevious: false,
  canSeek: false,
};

export interface PlaylistTrack {
  id: string;
  name: string;
  fileName: string;
  path: string;
  extension: string;
  sizeBytes: number;
}

export interface MusicPlaylist {
  id: string;
  name: string;
  folderPath: string;
  tracks: PlaylistTrack[];
}

export interface ConverterInfo {
  filePath: string;
  fileName: string;
  category: 'video' | 'audio' | 'image' | 'doc' | 'unsupported';
  currentExt: string;
  targets: string[];
  ffmpegAvailable: boolean;
}

export interface ConvertResult {
  outputPath: string;
  fileName: string;
  sizeBytes: number;
}

export interface VolumeState {
  level: number;
  muted: boolean;
}

export interface BrightnessState {
  level: number;
  supported: boolean;
}

export interface BatteryState {
  hasBattery: boolean;
  percentage: number;
  isCharging: boolean;
  acPlugged: boolean;
  batterySaver: boolean;
  remainingSeconds: number | null;
}

export interface BluetoothEvent {
  deviceName: string;
  connected: boolean;
}

export interface MirroredNotification {
  id: number;
  appName: string;
  title: string;
  body: string;
  timestamp: number;
  isWhatsapp: boolean;
}

export interface QuickReplyThread {
  id: number;
  sender: string;
  lastMessage: string;
  repliedText: string;
  timestamp: number;
}

export interface ShelfFile {
  id: string;
  path: string;
  name: string;
  extension: string;
  sizeBytes: number;
  kind: 'image' | 'pdf' | 'doc' | 'code' | 'archive' | 'audio' | 'video' | 'folder' | 'file';
  isDir: boolean;
  addedAt: number;
}

export interface ShareSession {
  url: string;
  fileName: string;
  fileSize: number;
  port: number;
  active: boolean;
}

export interface SystemStats {
  cpuPercent: number;
  ramPercent: number;
  ramUsedGb: number;
  ramTotalGb: number;
  gpuPercent: number;
  netDownKbps: number;
  netUpKbps: number;
}

export interface PrivacyState {
  micActive: boolean;
  cameraActive: boolean;
  micApps: string[];
  cameraApps: string[];
}

export interface ClipboardEntry {
  id: string;
  kind: 'text' | 'link' | 'image';
  text: string | null;
  imageDataUrl: string | null;
  pinned: boolean;
  sensitive: boolean;
  timestamp: number;
}

export type ActiveTab =
  | 'media'
  | 'playlists'
  | 'timer'
  | 'shelf'
  | 'converter'
  | 'stats'
  | 'clipboard'
  | 'notes'
  | 'calc'
  | 'notification'
  | 'commands';

export type TransientPopup =
  | { kind: 'volume'; level: number; muted: boolean }
  | { kind: 'brightness'; level: number }
  | { kind: 'battery'; battery: BatteryState }
  | { kind: 'bluetooth'; deviceName: string; connected: boolean }
  | { kind: 'notification'; notification: MirroredNotification }
  | { kind: 'whatsapp'; notification: MirroredNotification };
