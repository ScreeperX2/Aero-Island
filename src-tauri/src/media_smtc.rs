use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::ImageFormat;
use serde::{Deserialize, Serialize};
use std::io::Cursor;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

static PREFERRED_MEDIA_APP: Mutex<String> = Mutex::new(String::new());

pub fn set_preferred_media_app(filter: String) {
    if let Ok(mut guard) = PREFERRED_MEDIA_APP.lock() {
        *guard = filter.trim().to_lowercase();
    }
}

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
    /// Extracted only for whitelisted dedicated players (Spotify, VLC, Windows Media Player)
    pub adaptive_colors: Option<[String; 3]>,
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
            adaptive_colors: None,
            position_ms: 0,
            duration_ms: 0,
            can_next: false,
            can_previous: false,
            can_seek: false,
        }
    }
}

/// Strict whitelist: ONLY adapt glow/visualizer colors for dedicated players (never browsers/YouTube)
fn is_whitelisted_player(app_id: &str) -> bool {
    let id = app_id.to_lowercase();
    if id.contains("brave")
        || id.contains("chrome")
        || id.contains("msedge")
        || id.contains("edge")
        || id.contains("firefox")
        || id.contains("opera")
        || id.contains("vivaldi")
        || id.contains("youtube")
        || id.contains("arc")
    {
        return false;
    }
    id.contains("spotify")
        || id.contains("vlc")
        || id.contains("wmplayer")
        || id.contains("zunemusic")
        || id.contains("windows media player")
        || id.contains("mediaplayer")
}

fn extract_palette(img: &image::RgbaImage) -> Option<[String; 3]> {
    let (w, h) = img.dimensions();
    if w == 0 || h == 0 {
        return None;
    }
    let mut r_sum = [0u64; 3];
    let mut g_sum = [0u64; 3];
    let mut b_sum = [0u64; 3];
    let mut cnt = [0u64; 3];

    let step = (w.max(h) / 24).max(1);
    let mut y = 0u32;
    while y < h {
        let mut x = 0u32;
        while x < w {
            let p = img.get_pixel(x, y);
            if p[3] > 180 {
                let (r, g, b) = (p[0] as f32, p[1] as f32, p[2] as f32);
                let max_c = r.max(g).max(b);
                let min_c = r.min(g).min(b);
                let sat = if max_c > 1.0 { (max_c - min_c) / max_c } else { 0.0 };
                let lum = 0.299 * r + 0.587 * g + 0.114 * b;
                // Skip near-black / near-white washes for richer neon rims
                if lum > 35.0 && lum < 235.0 && sat > 0.12 {
                    let band = ((x as f32 / w as f32) * 3.0).min(2.0) as usize;
                    r_sum[band] += p[0] as u64;
                    g_sum[band] += p[1] as u64;
                    b_sum[band] += p[2] as u64;
                    cnt[band] += 1;
                }
            }
            x += step;
        }
        y += step;
    }

    let total_cnt: u64 = cnt.iter().sum();
    if total_cnt == 0 {
        return None;
    }

    let avg = |idx: usize| -> String {
        if cnt[idx] > 0 {
            format!(
                "#{:02X}{:02X}{:02X}",
                (r_sum[idx] / cnt[idx]) as u8,
                (g_sum[idx] / cnt[idx]) as u8,
                (b_sum[idx] / cnt[idx]) as u8
            )
        } else {
            let r_all: u64 = r_sum.iter().sum();
            let g_all: u64 = g_sum.iter().sum();
            let b_all: u64 = b_sum.iter().sum();
            format!(
                "#{:02X}{:02X}{:02X}",
                (r_all / total_cnt) as u8,
                (g_all / total_cnt) as u8,
                (b_all / total_cnt) as u8
            )
        }
    };

    Some([avg(0), avg(1), avg(2)])
}

#[cfg(windows)]
macro_rules! await_op {
    ($op:expr, $timeout_ms:expr) => {{
        match $op {
            Ok(op) => {
                let start = std::time::Instant::now();
                loop {
                    match op.Status().map(|s| s.0) {
                        Ok(1) => break op.GetResults().ok(),
                        Ok(0) => {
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
    let pref = PREFERRED_MEDIA_APP
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default();
    if !pref.is_empty() {
        if let Ok(sessions) = manager.GetSessions() {
            let count = sessions.Size().unwrap_or(0);
            for i in 0..count {
                if let Ok(sess) = sessions.GetAt(i) {
                    let id = sess
                        .SourceAppUserModelId()
                        .ok()
                        .map(|s| s.to_string().to_lowercase())
                        .unwrap_or_default();
                    if id.contains(&pref) {
                        return Some(sess);
                    }
                }
            }
        }
    }
    manager.GetCurrentSession().ok()
}

#[cfg(windows)]
fn read_thumbnail_and_palette(
    thumb_ref: &IRandomAccessStreamReference,
    extract_colors: bool,
) -> (Option<String>, Option<[String; 3]>) {
    let Some(stream) = await_op!(thumb_ref.OpenReadAsync(), 1200) else {
        return (None, None);
    };
    let size = match stream.Size() {
        Ok(s) if s > 0 && s <= 4 * 1024 * 1024 => s,
        _ => return (None, None),
    };
    let content_type = stream
        .ContentType()
        .ok()
        .map(|s| s.to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "image/png".to_string());

    let Ok(reader) = DataReader::CreateDataReader(&stream) else {
        return (None, None);
    };
    let Some(loaded) = await_op!(reader.LoadAsync(size as u32), 1200) else {
        return (None, None);
    };
    if loaded == 0 {
        return (None, None);
    }
    let mut buf = vec![0u8; loaded as usize];
    if reader.ReadBytes(&mut buf).is_err() {
        return (None, None);
    }
    let _ = reader.Close();

    // Downsample to 128x128 PNG when decodable (reduces RAM & IPC payload dramatically)
    if let Ok(decoded) = image::load_from_memory(&buf) {
        let thumb = decoded.thumbnail(128, 128).to_rgba8();
        let palette = if extract_colors {
            extract_palette(&thumb)
        } else {
            None
        };
        let mut out_png = Vec::new();
        if thumb
            .write_to(&mut Cursor::new(&mut out_png), ImageFormat::Png)
            .is_ok()
        {
            return (
                Some(format!("data:image/png;base64,{}", BASE64.encode(&out_png))),
                palette,
            );
        }
    }

    (
        Some(format!("data:{};base64,{}", content_type, BASE64.encode(&buf))),
        None,
    )
}

#[cfg(windows)]
fn read_current_media(
    last_art_key: &mut String,
    last_art_url: &mut Option<String>,
    last_palette: &mut Option<[String; 3]>,
) -> MediaState {
    let Some(session) = get_session() else {
        last_art_key.clear();
        *last_art_url = None;
        *last_palette = None;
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
    let whitelisted = is_whitelisted_player(&app_id);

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
            let start = tl.StartTime().map(|t| t.Duration / 10_000).unwrap_or(0);
            let end = tl.EndTime().map(|t| t.Duration / 10_000).unwrap_or(0);
            let pos = tl.Position().map(|t| t.Duration / 10_000).unwrap_or(0);
            let duration = (end - start).max(0);
            let position = (pos - start).clamp(0, duration.max(pos));
            (position, duration, duration > 0)
        }
        Err(_) => (0, 0, false),
    };

    let art_key = format!("{}|{}|{}|{}", app_id, title, artist, album);
    if art_key != *last_art_key {
        *last_art_key = art_key;
        let (url, pal) = props
            .Thumbnail()
            .ok()
            .map(|t| read_thumbnail_and_palette(&t, whitelisted))
            .unwrap_or((None, None));
        *last_art_url = url;
        *last_palette = if whitelisted { pal } else { None };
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
        adaptive_colors: if whitelisted {
            last_palette.clone()
        } else {
            None
        },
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
        let mut last_palette: Option<[String; 3]> = None;
        let mut last_state = MediaState::default();

        loop {
            #[cfg(windows)]
            {
                let current =
                    read_current_media(&mut last_art_key, &mut last_art_url, &mut last_palette);
                if current != last_state {
                    let _ = app.emit("media-changed", &current);
                    last_state = current;
                }
            }
            let sleep_ms = if last_state.is_playing { 950 } else { 1800 };
            thread::sleep(Duration::from_millis(sleep_ms));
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
        let mut pal = None;
        read_current_media(&mut key, &mut url, &mut pal)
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
