import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { MusicPlaylist, PlaylistTrack } from '../types';
import { api } from '../lib/tauri';

export type RepeatMode = 'all' | 'one' | 'off';

export interface PlaylistPlayerController {
  playlists: MusicPlaylist[];
  selectedPlaylistId: string | null;
  setSelectedPlaylistId: (id: string | null) => void;
  activePlaylist: MusicPlaylist | null;
  currentTrack: PlaylistTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  setShuffle: React.Dispatch<React.SetStateAction<boolean>>;
  repeatMode: RepeatMode;
  cycleRepeat: () => void;
  loading: boolean;
  loadPlaylists: () => Promise<void>;
  playTrack: (track: PlaylistTrack) => Promise<void>;
  stepTrack: (dir: 1 | -1) => void;
  togglePlay: () => void;
  stopAndClear: () => void;
  seek: (seconds: number) => void;
  audioElement: React.ReactNode;
}

/**
 * Persistent playlist audio player mounted at the root of DynamicIsland.
 * Keeps the <audio> element alive permanently across tab switches, collapses,
 * hovers, and fullscreen hides until the user explicitly clicks Pause.
 */
export function usePlaylistPlayer(): PlaylistPlayerController {
  const [playlists, setPlaylists] = useState<MusicPlaylist[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [currentTrack, setCurrentTrack] = useState<PlaylistTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');
  const [loading, setLoading] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const initializedRef = useRef(false);

  const loadPlaylists = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.scanMusicPlaylists();
      setPlaylists(list);
      setSelectedPlaylistId((prev) => prev ?? list[0]?.id ?? null);
    } catch {
      // ignore scan error gracefully
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      loadPlaylists();
    }
  }, [loadPlaylists]);

  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) ?? playlists[0] ?? null;

  const playTrack = useCallback(async (track: PlaylistTrack) => {
    try {
      const url = await api.getPlaylistTrackUrl(track.path);
      const el = audioRef.current;
      if (!el) return;
      el.src = url;
      setCurrentTrack(track);
      await el.play();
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
        void playTrack(list[randIdx]);
        return;
      }
      const curIdx = currentTrack ? list.findIndex((t) => t.id === currentTrack.id) : -1;
      const nextIdx = (curIdx + dir + list.length) % list.length;
      void playTrack(list[nextIdx]);
    },
    [activePlaylist, currentTrack, playTrack, shuffle],
  );

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (!currentTrack && activePlaylist?.tracks[0]) {
      void playTrack(activePlaylist.tracks[0]);
      return;
    }
    if (!el.paused) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [activePlaylist, currentTrack, playTrack]);

  const seek = useCallback((seconds: number) => {
    setCurrentTime(seconds);
    if (audioRef.current) {
      audioRef.current.currentTime = seconds;
    }
  }, []);

  const stopAndClear = useCallback(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    setCurrentTrack(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((m) => (m === 'all' ? 'one' : m === 'one' ? 'off' : 'all'));
  }, []);

  const audioElement = (
    <audio
      ref={audioRef}
      preload="auto"
      onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)}
      onLoadedMetadata={() => setDuration(audioRef.current?.duration ?? 0)}
      onPlay={() => setIsPlaying(true)}
      onPause={() => setIsPlaying(false)}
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
  );

  return {
    playlists,
    selectedPlaylistId,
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
    audioElement,
  };
}
