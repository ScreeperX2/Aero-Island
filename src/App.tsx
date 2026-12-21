import React, { Suspense, useCallback, useEffect, useState } from 'react';
import type { AppSettings } from './types';
import { DEFAULT_SETTINGS } from './types';
import { api, safeListen } from './lib/tauri';
import { DynamicIsland } from './components/DynamicIsland';
import { getAccentColor } from './components/IdleGlowPill';

const LazySettingsWindow = React.lazy(() =>
  import('./components/SettingsWindow').then((m) => ({ default: m.SettingsWindow })),
);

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
    root.style.setProperty('--aero-accent', getAccentColor(settings));
  }, [
    settings.theme,
    settings.opacity,
    settings.blurIntensity,
    settings.idleGlowMode,
    settings.idleGlowSolidColor,
    settings.idleGlowColor1,
    settings.idleGlowColor2,
  ]);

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

  const saveTimerRef = React.useRef<number | null>(null);
  const pendingRef = React.useRef<AppSettings | null>(null);

  const handleUpdate = useCallback((next: AppSettings) => {
    setSettings(next);
    pendingRef.current = next;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      const toSave = pendingRef.current;
      pendingRef.current = null;
      saveTimerRef.current = null;
      if (toSave) {
        api.updateSettings(toSave).catch(() => {});
      }
    }, 120);
  }, []);

  if (settingsView) {
    return (
      <Suspense fallback={null}>
        <LazySettingsWindow settings={settings} onUpdate={handleUpdate} />
      </Suspense>
    );
  }

  return <DynamicIsland settings={settings} onUpdateSettings={handleUpdate} />;
}

export default App;
