import React from 'react';
import {
  FolderOpen,
  Music,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
} from 'lucide-react';
import type { PlaylistPlayerController } from '../hooks/usePlaylistPlayer';
import { api } from '../lib/tauri';
import { GlassSlider } from './GlassSlider';

interface PlaylistSidebarProps {
  player: PlaylistPlayerController;
}

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const PlaylistSidebar: React.FC<PlaylistSidebarProps> = ({ player }) => {
  const {
    playlists,
    setSelectedPlaylistId,
    activePlaylist,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    shuffle,
    setShuffle,
    repeatMode,
    cycleRepeat,
    loading,
    loadPlaylists,
    playTrack,
    stepTrack,
    togglePlay,
    stopAndClear,
    seek,
  } = player;

  return (
    <div className="flex flex-col gap-2">
      {/* Top Row: Refresh & Open Music Folder */}
      <div className="flex items-center justify-between">
        <span className="text-[11.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          Music Folders ({playlists.length})
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Refresh playlists"
            onClick={() => void loadPlaylists()}
            className="aero-glass-btn w-6.5 h-6.5 rounded-full grid place-items-center cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            title="Open Windows Music folder"
            onClick={() => api.openMusicFolder().catch(() => {})}
            className="aero-glass-btn px-2 py-0.5 rounded-full text-[10.5px] flex items-center gap-1 cursor-pointer"
          >
            <FolderOpen className="w-3 h-3" /> Add Folder
          </button>
        </div>
      </div>

      {playlists.length === 0 ? (
        <div className="py-6 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
          No audio folders found in <code>%USERPROFILE%\Music</code>. Add subfolders with{' '}
          <code>.mp3</code>, <code>.wav</code>, <code>.flac</code>, <code>.ogg</code>, or{' '}
          <code>.m4a</code> files.
        </div>
      ) : (
        <div className="grid grid-cols-[120px_1fr] gap-2 h-[142px]">
          {/* Playlist Folders Column */}
          <div
            className="rounded-xl p-1 overflow-y-auto aero-scroll flex flex-col gap-0.5"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            {playlists.map((pl) => {
              const active = activePlaylist?.id === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setSelectedPlaylistId(pl.id)}
                  className="text-left px-2 py-1.5 rounded-lg text-[11px] font-semibold truncate cursor-pointer transition-colors"
                  style={{
                    background: active ? 'color-mix(in srgb, var(--aero-accent) 24%, transparent)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {pl.name}
                  <span className="block text-[9.5px] font-normal opacity-60">
                    {pl.tracks.length} tracks
                  </span>
                </button>
              );
            })}
          </div>

          {/* Track Sidebar */}
          <div
            className="rounded-xl p-1 overflow-y-auto aero-scroll flex flex-col gap-0.5"
            style={{ background: 'var(--surface-subtle)', border: '1px solid var(--glass-border)' }}
          >
            {activePlaylist?.tracks.map((track) => {
              const active = currentTrack?.id === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => void playTrack(track)}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[11.5px] cursor-pointer transition-colors"
                  style={{
                    background: active ? 'color-mix(in srgb, var(--aero-accent) 22%, transparent)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <Music className="w-3 h-3 shrink-0 opacity-75" />
                  <span className="truncate flex-1 font-medium">{track.name}</span>
                  <span className="text-[9.5px] uppercase opacity-50">{track.extension}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Playback Controls & Seek Bar */}
      <div className="flex flex-col gap-1 pt-0.5">
        <div className="flex items-center gap-2">
          <span className="text-[10px] tabular-nums opacity-60 w-7">{fmtTime(currentTime)}</span>
          <div className="flex-1">
            <GlassSlider
              label="Seek track"
              min={0}
              max={Math.max(1, duration)}
              value={currentTime}
              onChange={(v) => seek(v)}
            />
          </div>
          <span className="text-[10px] tabular-nums opacity-60 w-7 text-right">
            {fmtTime(duration)}
          </span>
        </div>

        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            title="Shuffle"
            onClick={() => setShuffle((s) => !s)}
            className="aero-glass-btn w-7 h-7 rounded-full grid place-items-center cursor-pointer"
            style={shuffle ? { color: 'var(--aero-accent)' } : undefined}
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              title="Previous"
              onClick={() => stepTrack(-1)}
              className="aero-glass-btn w-7.5 h-7.5 rounded-full grid place-items-center cursor-pointer"
            >
              <SkipBack className="w-3.5 h-3.5" fill="currentColor" />
            </button>
            <button
              type="button"
              title={isPlaying ? 'Pause' : 'Play'}
              onClick={togglePlay}
              className="w-8.5 h-8.5 rounded-full grid place-items-center cursor-pointer shadow-md"
              style={{ background: 'var(--aero-accent)', color: '#fff' }}
            >
              {isPlaying ? <Pause className="w-4 h-4" fill="currentColor" /> : <Play className="w-4 h-4 ml-0.5" fill="currentColor" />}
            </button>
            <button
              type="button"
              title="Next"
              onClick={() => stepTrack(1)}
              className="aero-glass-btn w-7.5 h-7.5 rounded-full grid place-items-center cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" fill="currentColor" />
            </button>
            {currentTrack && (
              <button
                type="button"
                title="Stop & close song"
                onClick={stopAndClear}
                className="aero-glass-btn w-7 h-7 rounded-full grid place-items-center cursor-pointer text-rose-400"
              >
                <Square className="w-3 h-3" fill="currentColor" />
              </button>
            )}
          </div>

          <button
            type="button"
            title={`Repeat: ${repeatMode}`}
            onClick={cycleRepeat}
            className="aero-glass-btn w-7 h-7 rounded-full grid place-items-center cursor-pointer"
            style={repeatMode !== 'off' ? { color: 'var(--aero-accent)' } : undefined}
          >
            {repeatMode === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
