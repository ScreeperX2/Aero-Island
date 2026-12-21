import React, { useCallback, useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';
import type { MusicPlaylist, PlaylistTrack } from '../types';
import { api } from '../lib/tauri';
import { GlassSlider } from './GlassSlider';

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const PlaylistSidebar: React.FC = () => {
  const [playlists, setPlaylists] = useState<MusicPlaylist[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [currentTrack, setCurrentTrack] = useState<PlaylistTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'all' | 'one' | 'off'>('all');
  const [loading, setLoading] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadPlaylists = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.scanMusicPlaylists();
      setPlaylists(list);
      setSelectedPlaylistId((prev) => prev ?? list[0]?.id ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlaylists();
  }, [loadPlaylists]);

  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0] ?? null;

  const playTrack = useCallback(async (track: PlaylistTrack) => {
    try {
      const url = await api.getPlaylistTrackUrl(track.path);
      if (!audioRef.current) return;
      audioRef.current.src = url;
      await audioRef.current.play();
      setCurrentTrack(track);
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  }, []);

  const stepTrack = useCallback(
    (dir: 1 | -1) => {
      if (!activePlaylist || activePlaylist.tracks.length === 0) return;
      const list = activePlaylist.tracks;
      if (shuffle && list.length > 1) {
        const randIdx = Math.floor(Math.random() * list.length);
        playTrack(list[randIdx]);
        return;
      }
      const curIdx = currentTrack ? list.findIndex((t) => t.id === currentTrack.id) : -1;
      const nextIdx = (curIdx + dir + list.length) % list.length;
      playTrack(list[nextIdx]);
    },
    [activePlaylist, currentTrack, playTrack, shuffle],
  );

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (!currentTrack && activePlaylist?.tracks[0]) {
      playTrack(activePlaylist.tracks[0]);
      return;
    }
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <audio
        ref={audioRef}
        onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)}
        onLoadedMetadata={() => setDuration(audioRef.current?.duration ?? 0)}
        onEnded={() => {
          if (repeatMode === 'one' && audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
          } else if (repeatMode === 'all') {
            stepTrack(1);
          } else {
            setIsPlaying(false);
          }
        }}
      />

      {/* Top Row: Refresh & Open Music Folder */}
      <div className="flex items-center justify-between">
        <span className="text-[11.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          Music Folders ({playlists.length})
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Refresh playlists"
            onClick={loadPlaylists}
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
                  onClick={() => playTrack(track)}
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
              onChange={(v) => {
                setCurrentTime(v);
                if (audioRef.current) audioRef.current.currentTime = v;
              }}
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
          </div>

          <button
            type="button"
            title={`Repeat: ${repeatMode}`}
            onClick={() =>
              setRepeatMode((m) => (m === 'all' ? 'one' : m === 'one' ? 'off' : 'all'))
            }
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
