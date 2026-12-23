import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type {
  AppSettings,
  BatteryState,
  BrightnessState,
  ClipboardEntry,
  ConverterInfo,
  ConvertResult,
  HitRect,
  MediaState,
  MonitorDescriptor,
  MusicPlaylist,
  PrivacyState,
  ShareSession,
  ShelfFile,
  SystemStats,
  UpdateInfo,
  VolumeState,
} from '../types';
import { DEFAULT_SETTINGS, EMPTY_MEDIA } from '../types';

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function safeInvoke<T>(cmd: string, args?: Record<string, unknown>, fallback?: T): Promise<T> {
  if (!isTauri()) {
    return fallback as T;
  }
  return invoke<T>(cmd, args);
}

export async function safeListen<T>(
  event: string,
  handler: (payload: T) => void,
): Promise<UnlistenFn> {
  if (!isTauri()) {
    return () => {};
  }
  return listen<T>(event, (e) => handler(e.payload));
}

export const api = {
  getSettings: () => safeInvoke<AppSettings>('get_settings', undefined, DEFAULT_SETTINGS),
  updateSettings: (settings: AppSettings) =>
    safeInvoke<AppSettings>('update_settings', { settings }, settings),
  updateHitRegions: (rects: HitRect[]) =>
    safeInvoke<void>('update_hit_regions', { rects }, undefined),
  setDodgePassThrough: (active: boolean) =>
    safeInvoke<void>('set_dodge_pass_through', { active }, undefined),
  getMonitors: () =>
    safeInvoke<MonitorDescriptor[]>('get_monitors', undefined, [
      {
        index: 0,
        name: 'Primary Display',
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        isPrimary: true,
        scaleFactor: 1,
      },
    ]),
  openSettingsWindow: () => safeInvoke<void>('open_settings_window'),
  closeSettingsWindow: () => safeInvoke<void>('close_settings_window'),
  getMediaState: () => safeInvoke<MediaState>('get_media_state', undefined, EMPTY_MEDIA),
  mediaTogglePlayPause: () => safeInvoke<boolean>('media_toggle_play_pause', undefined, false),
  mediaNext: () => safeInvoke<boolean>('media_next', undefined, false),
  mediaPrevious: () => safeInvoke<boolean>('media_previous', undefined, false),
  mediaSeek: (positionMs: number) => safeInvoke<boolean>('media_seek', { positionMs }, false),
  getVolume: () => safeInvoke<VolumeState>('get_volume', undefined, { level: 64, muted: false }),
  setVolume: (level: number) =>
    safeInvoke<VolumeState>('set_volume', { level }, { level, muted: false }),
  toggleMute: () => safeInvoke<VolumeState>('toggle_mute', undefined, { level: 64, muted: true }),
  getBrightness: () =>
    safeInvoke<BrightnessState>('get_brightness', undefined, { level: 75, supported: false }),
  setBrightness: (level: number) =>
    safeInvoke<BrightnessState>('set_brightness', { level }, { level, supported: false }),
  getBattery: () =>
    safeInvoke<BatteryState>('get_battery', undefined, {
      hasBattery: true,
      percentage: 84,
      isCharging: true,
      acPlugged: true,
      batterySaver: false,
      remainingSeconds: null,
    }),
  getBluetoothDevices: () => safeInvoke<string[]>('get_bluetooth_devices', undefined, []),
  dismissNotification: (id: number) => safeInvoke<void>('dismiss_notification', { id }),
  openWhatsApp: () => safeInvoke<void>('open_whatsapp_app'),
  getShelfFiles: () => safeInvoke<ShelfFile[]>('get_shelf_files', undefined, []),
  addShelfFiles: (paths: string[]) => safeInvoke<ShelfFile[]>('add_shelf_files', { paths }, []),
  removeShelfFile: (id: string) => safeInvoke<ShelfFile[]>('remove_shelf_file', { id }, []),
  clearShelfFiles: () => safeInvoke<ShelfFile[]>('clear_shelf_files', undefined, []),
  revealShelfFile: (path: string) => safeInvoke<void>('reveal_shelf_file', { path }),
  openShelfFile: (path: string) => safeInvoke<void>('open_shelf_file', { path }),
  startNativeFileDrag: (path: string) => safeInvoke<void>('start_native_file_drag', { path }),
  // Quick Share
  quickShareLanQr: (path: string) =>
    safeInvoke<ShareSession>('quick_share_lan_qr', { path }),
  quickShareWindows: (path: string) =>
    safeInvoke<void>('quick_share_windows', { path }),
  stopQuickShare: () => safeInvoke<void>('stop_quick_share'),
  // Playlists
  scanMusicPlaylists: () => safeInvoke<MusicPlaylist[]>('scan_music_playlists', undefined, []),
  getPlaylistTrackUrl: (path: string) =>
    safeInvoke<string>('get_playlist_track_url', { path }),
  openMusicFolder: () => safeInvoke<void>('open_music_folder'),
  // File Extension Converter
  inspectConverterFile: (path: string) =>
    safeInvoke<ConverterInfo>('inspect_converter_file', { path }),
  convertFile: (sourcePath: string, targetExt: string) =>
    safeInvoke<ConvertResult>('convert_file_cmd', { sourcePath, targetExt }),
  // System Monitor
  setSystemMonitorActive: (active: boolean) =>
    safeInvoke<void>('set_system_monitor_active', { active }),
  getSystemStats: () =>
    safeInvoke<SystemStats>('get_system_stats', undefined, {
      cpuPercent: 0,
      ramPercent: 0,
      ramUsedGb: 0,
      ramTotalGb: 0,
      gpuPercent: 0,
      netDownKbps: 0,
      netUpKbps: 0,
    }),
  // Privacy indicators
  getPrivacyIndicators: () =>
    safeInvoke<PrivacyState>('get_privacy_indicators', undefined, {
      micActive: false,
      cameraActive: false,
      micApps: [],
      cameraApps: [],
    }),
  // Clipboard
  getClipboardHistory: () => safeInvoke<ClipboardEntry[]>('get_clipboard_history', undefined, []),
  toggleClipboardPin: (id: string) =>
    safeInvoke<ClipboardEntry[]>('toggle_clipboard_pin', { id }, []),
  deleteClipboardEntry: (id: string) =>
    safeInvoke<ClipboardEntry[]>('delete_clipboard_entry', { id }, []),
  clearClipboardHistory: () =>
    safeInvoke<ClipboardEntry[]>('clear_clipboard_history', undefined, []),
  copyTextToClipboard: (text: string) =>
    safeInvoke<void>('copy_text_to_clipboard', { text }),
  // Scratchpad
  getScratchpad: () => safeInvoke<string>('get_scratchpad', undefined, ''),
  setScratchpad: (content: string) => safeInvoke<void>('set_scratchpad', { content }),
  // Custom Quick Actions & Utilities
  pickActionFile: () => safeInvoke<string | null>('pick_action_file_cmd', undefined, null),
  launchCustomAction: (path: string) => safeInvoke<void>('launch_custom_action_cmd', { path }),
  setVisualizerActive: (active: boolean) =>
    safeInvoke<void>('set_visualizer_active', { active }),
  getMicMuteState: () => safeInvoke<boolean>('get_mic_mute_state', undefined, false),
  toggleMicMute: () => safeInvoke<boolean>('toggle_mic_mute_cmd', undefined, false),
  triggerSnip: () => safeInvoke<void>('trigger_snip'),
  lockPc: () => safeInvoke<void>('lock_pc'),
  sleepPc: () => safeInvoke<void>('sleep_pc'),
  checkForUpdates: () =>
    safeInvoke<UpdateInfo>('check_for_updates', undefined, {
      currentVersion: '2.3.0',
      latestVersion: '2.3.0',
      hasUpdate: false,
      releaseUrl: 'https://github.com/ScreeperX2/Aero-Island/releases/latest',
      exeDownloadUrl: null,
      dllDownloadUrl: null,
      notes: '',
    }),
  installUpdate: (exeUrl: string | null, dllUrl: string | null, releaseUrl: string) =>
    safeInvoke<void>('install_update', { exeUrl, dllUrl, releaseUrl }),
  emitDemoBluetooth: (deviceName: string, connected: boolean) =>
    safeInvoke<void>('emit_demo_bluetooth', { deviceName, connected }),
};
