use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession,
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
#[cfg(windows)]
use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};
#[cfg(windows)]
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
    pub available: bool,
    pub is_playing: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub app_id: String,
    pub artwork_data_url: Option<String>,
    pub position_ms: i64,
    pub duration_ms: i64,
    pub can_next: bool,
    pub can_previous: bool,
    pub can_seek: bool,
}

impl Default for MediaState {
    fn default() -> Self {
        Self {
            available: false,
            is_playing: false,
            title: String::new(),
            artist: String::new(),
            album: String::new(),
            app_id: String::new(),
            artwork_data_url: None,
            position_ms: 0,
            duration_ms: 0,
            can_next: false,
            can_previous: false,
            can_seek: false,
        }
    }
}

#[cfg(windows)]
macro_rules! await_op {
    ($op:expr, $timeout_ms:expr) => {{
        match $op {
            Ok(op) => {
                let start = std::time::Instant::now();
                loop {
                    match op.Status().map(|s| s.0) {
                        Ok(1) => break op.GetResults().ok(), // AsyncStatus::Completed
                        Ok(0) => {
                            // AsyncStatus::Started
                            if start.elapsed() >= Duration::from_millis($timeout_ms) {
                                let _ = op.Cancel();
                                break None;
                            }
                            thread::sleep(Duration::from_millis(12));
                        }
                        _ => break None,
                    }
                }
            }
            Err(_) => None,
        }
    }};
}

#[cfg(windows)]
fn get_session() -> Option<GlobalSystemMediaTransportControlsSession> {
    let manager = await_op!(
        GlobalSystemMediaTransportControlsSessionManager::RequestAsync(),
        1200
    )?;
    manager.GetCurrentSession().ok()
}

#[cfg(windows)]
fn read_thumbnail_data_url(thumb_ref: &IRandomAccessStreamReference) -> Option<String> {
    let stream = await_op!(thumb_ref.OpenReadAsync(), 1200)?;
    let size = stream.Size().ok()?;
    if size == 0 || size > 4 * 1024 * 1024 {
        return None;
    }
    let content_type = stream
        .ContentType()
        .ok()
        .map(|s| s.to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "image/png".to_string());

    let reader = DataReader::CreateDataReader(&stream).ok()?;
    let loaded = await_op!(reader.LoadAsync(size as u32), 1200)?;
    if loaded == 0 {
        return None;
    }
    let mut buf = vec![0u8; loaded as usize];
    reader.ReadBytes(&mut buf).ok()?;
    let _ = reader.Close();

    Some(format!("data:{};base64,{}", content_type, BASE64.encode(&buf)))
}

#[cfg(windows)]
fn read_current_media(last_art_key: &mut String, last_art_url: &mut Option<String>) -> MediaState {
    let Some(session) = get_session() else {
        last_art_key.clear();
        *last_art_url = None;
        return MediaState::default();
    };

    let props = match await_op!(session.TryGetMediaPropertiesAsync(), 1200) {
        Some(p) => p,
        None => return MediaState::default(),
    };

    let title = props.Title().map(|s| s.to_string()).unwrap_or_default();
    let artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
    let album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();
    let app_id = session
        .SourceAppUserModelId()
        .map(|s| s.to_string())
        .unwrap_or_default();

    let (is_playing, can_next, can_previous) = match session.GetPlaybackInfo() {
        Ok(info) => {
            let status = info
                .PlaybackStatus()
                .unwrap_or(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed);
            let playing = status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;
            let (next, prev) = match info.Controls() {
                Ok(c) => (
                    c.IsNextEnabled().unwrap_or(false),
                    c.IsPreviousEnabled().unwrap_or(false),
                ),
                Err(_) => (false, false),
            };
            (playing, next, prev)
        }
        Err(_) => (false, false, false),
    };

    let (position_ms, duration_ms, can_seek) = match session.GetTimelineProperties() {
        Ok(tl) => {
            // TimeSpan.Duration is in 100-nanosecond ticks
            let start = tl.StartTime().map(|t| t.Duration / 10_000).unwrap_or(0);
            let end = tl.EndTime().map(|t| t.Duration / 10_000).unwrap_or(0);
            let pos = tl.Position().map(|t| t.Duration / 10_000).unwrap_or(0);
            let duration = (end - start).max(0);
            let position = (pos - start).clamp(0, duration.max(pos));
            (position, duration, duration > 0)
        }
        Err(_) => (0, 0, false),
    };

    let art_key = format!("{}|{}|{}", title, artist, album);
    if art_key != *last_art_key {
        *last_art_key = art_key;
        *last_art_url = props
            .Thumbnail()
            .ok()
            .and_then(|t| read_thumbnail_data_url(&t));
    }

    let available = !title.is_empty() || !artist.is_empty() || is_playing;

    MediaState {
        available,
        is_playing,
        title,
        artist,
        album,
        app_id,
        artwork_data_url: last_art_url.clone(),
        position_ms,
        duration_ms,
        can_next,
        can_previous,
        can_seek,
    }
}

pub fn start_media_watcher(app: AppHandle) {
    thread::spawn(move || {
        #[cfg(windows)]
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }

        let mut last_art_key = String::new();
        let mut last_art_url: Option<String> = None;
        let mut last_state = MediaState::default();

        loop {
            #[cfg(windows)]
            {
                let current = read_current_media(&mut last_art_key, &mut last_art_url);
                if current != last_state {
                    let _ = app.emit("media-changed", &current);
                    last_state = current;
                }
            }
            thread::sleep(Duration::from_millis(500));
        }
    });
}

pub fn get_media_snapshot() -> MediaState {
    #[cfg(windows)]
    {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let mut key = String::new();
        let mut url = None;
        read_current_media(&mut key, &mut url)
    }
    #[cfg(not(windows))]
    {
        MediaState::default()
    }
}

pub fn media_toggle_play_pause() -> Result<bool, String> {
    #[cfg(windows)]
    {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let session = get_session().ok_or_else(|| "No active media session".to_string())?;
        Ok(await_op!(session.TryTogglePlayPauseAsync(), 1500).unwrap_or(false))
    }
    #[cfg(not(windows))]
    {
        Ok(false)
    }
}

pub fn media_next() -> Result<bool, String> {
    #[cfg(windows)]
    {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let session = get_session().ok_or_else(|| "No active media session".to_string())?;
        Ok(await_op!(session.TrySkipNextAsync(), 1500).unwrap_or(false))
    }
    #[cfg(not(windows))]
    {
        Ok(false)
    }
}

pub fn media_previous() -> Result<bool, String> {
    #[cfg(windows)]
    {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let session = get_session().ok_or_else(|| "No active media session".to_string())?;
        Ok(await_op!(session.TrySkipPreviousAsync(), 1500).unwrap_or(false))
    }
    #[cfg(not(windows))]
    {
        Ok(false)
    }
}

pub fn media_seek(position_ms: i64) -> Result<bool, String> {
    #[cfg(windows)]
    {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let session = get_session().ok_or_else(|| "No active media session".to_string())?;
        let ticks = position_ms.max(0) * 10_000;
        Ok(await_op!(session.TryChangePlaybackPositionAsync(ticks), 1500).unwrap_or(false))
    }
    #[cfg(not(windows))]
    {
        let _ = position_ms;
        Ok(false)
    }
}
