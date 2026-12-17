use std::{fs::{self, OpenOptions}, io::Write, path::{Path, PathBuf}, sync::atomic::{AtomicU64, Ordering}};
static NEXT: AtomicU64 = AtomicU64::new(0);

fn temporary(dir: &Path) -> PathBuf {
    dir.join(format!(".windowseat-{}-{}.tmp", std::process::id(), NEXT.fetch_add(1, Ordering::Relaxed)))
}
fn writable(dir: &Path) -> bool {
    if fs::create_dir_all(dir).is_err() { return false; }
    let p = temporary(dir);
    match OpenOptions::new().write(true).create_new(true).open(&p) {
        Ok(file) => { drop(file); let _ = fs::remove_file(p); true }
        Err(_) => false,
    }
}
pub fn data_dir() -> Result<PathBuf, String> {
    let portable = std::env::current_exe().map_err(|e| e.to_string())?.parent().ok_or("missing exe directory")?.join("data");
    if writable(&portable) { return Ok(portable); }
    let roaming = PathBuf::from(std::env::var_os("APPDATA").ok_or("APPDATA unavailable")?).join("Windowseat");
    if writable(&roaming) { Ok(roaming) } else { Err("Neither portable data directory nor APPDATA is writable".into()) }
}
pub fn read() -> Result<serde_json::Value, String> {
    match fs::read(data_dir()?.join("state.json")) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| e.to_string()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(serde_json::json!({})),
        Err(e) => Err(e.to_string()),
    }
}
pub fn write(value: &serde_json::Value) -> Result<(), String> {
    let dir = data_dir()?;
    let path = dir.join("state.json");
    let temp = temporary(&dir);
    let result = (|| -> Result<(), String> {
        let mut f = OpenOptions::new().create_new(true).write(true).open(&temp).map_err(|e| e.to_string())?;
        serde_json::to_writer(&mut f, value).map_err(|e| e.to_string())?;
        f.flush().and_then(|_| f.sync_all()).map_err(|e| e.to_string())?;
        drop(f);
        replace(&temp, &path).map_err(|e| e.to_string())
    })();
    if result.is_err() { let _ = fs::remove_file(temp); }
    result
}
#[cfg(windows)]
fn replace(from: &Path, to: &Path) -> std::io::Result<()> {
    use std::{os::windows::ffi::OsStrExt, iter::once};
    use windows_sys::Win32::Storage::FileSystem::{MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH};
    let f: Vec<u16> = from.as_os_str().encode_wide().chain(once(0)).collect();
    let t: Vec<u16> = to.as_os_str().encode_wide().chain(once(0)).collect();
    if unsafe { MoveFileExW(f.as_ptr(), t.as_ptr(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH) } == 0 { Err(std::io::Error::last_os_error()) } else { Ok(()) }
}
