import { useCallback, useEffect, useState } from 'react';
import type { AppSettings } from './types';
import { DEFAULT_SETTINGS } from './types';
import { api, safeListen } from './lib/tauri';
import { DynamicIsland } from './components/DynamicIsland';
import { SettingsWindow } from './components/SettingsWindow';

function isSettingsRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('view') === 'settings';
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const settingsView = isSettingsRoute();

  // Apply theme, opacity, blur, and dynamic glow accent CSS variables instantaneously
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.style.setProperty('--aero-opacity', String(settings.opacity));
    root.style.setProperty('--aero-blur', `${settings.blurIntensity}px`);

    const accent =
      settings.idleGlowMode === 'solid'
        ? settings.idleGlowSolidColor || '#FF3E8E'
        : settings.idleGlowMode === 'custom-gradient'
          ? settings.idleGlowColor2 || settings.idleGlowColor1 || '#FF3E8E'
          : '#FF3E8E'; // GTA 6 Sunset signature accent
    root.style.setProperty('--aero-accent', accent);
  }, [
    settings.theme,
    settings.opacity,
    settings.blurIntensity,
    settings.idleGlowMode,
    settings.idleGlowSolidColor,
    settings.idleGlowColor1,
    settings.idleGlowColor2,
  ]);

  // Load persisted settings & subscribe to live updates across both windows / tray
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      const loaded = await api.getSettings();
      setSettings(loaded);
      unlisten = await safeListen<AppSettings>('settings-updated', (updated) => {
        setSettings(updated);
      });
    })();
    return () => {
      unlisten?.();
    };
  }, []);

  const handleUpdate = useCallback((next: AppSettings) => {
    setSettings(next);
    api.updateSettings(next).catch(() => {});
  }, []);

  if (settingsView) {
    return <SettingsWindow settings={settings} onUpdate={handleUpdate} />;
  }

  return <DynamicIsland settings={settings} onUpdateSettings={handleUpdate} />;
}

export default App;
