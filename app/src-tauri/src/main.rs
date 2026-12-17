#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod storage;
use std::ptr::null_mut;
use tauri::{LogicalSize, PhysicalPosition, Window, WindowEvent};
use windows_sys::Win32::UI::WindowsAndMessaging::{GetWindowLongPtrW, SetWindowLongPtrW, SetLayeredWindowAttributes, GWL_EXSTYLE, WS_EX_LAYERED, LWA_ALPHA};
use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ};
use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONWARNING, MB_OK};
use windows_sys::Win32::Foundation::RECT;
use windows_sys::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};

fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() }

fn installed(root: HKEY, path: &str) -> bool {
    let mut buf = [0u16; 128];
    let mut size = std::mem::size_of_val(&buf) as u32;
    let status = unsafe { RegGetValueW(root, wide(path).as_ptr(), wide("pv").as_ptr(), RRF_RT_REG_SZ, null_mut(), buf.as_mut_ptr().cast(), &mut size) };
    let version = String::from_utf16_lossy(&buf[..buf.iter().position(|&c| c == 0).unwrap_or(buf.len())]);
    status == 0 && !version.is_empty() && version != "0.0.0.0"
}

#[tauri::command]
fn save_state(value: serde_json::Value) -> Result<(), String> { storage::write(&value) }
#[tauri::command]
fn load_state() -> Result<serde_json::Value, String> { storage::read() }
#[tauri::command]
fn window_control(window: tauri::WebviewWindow, action: String, value: Option<f64>) -> Result<(), String> {
    match action.as_str() {
        "top" => window.set_always_on_top(value.unwrap_or(0.0) != 0.0).map_err(|e| e.to_string()),
        "mini" => { let (w, h) = if value.unwrap_or(0.0) != 0.0 { (220.0, 120.0) } else { (320.0, 220.0) }; window.set_size(LogicalSize::new(w, h)).map_err(|e| e.to_string()) },
        "drag" => window.start_dragging().map_err(|e| e.to_string()),
        "close" => window.close().map_err(|e| e.to_string()),
        "opacity" => {
            let alpha = value.ok_or("missing opacity")?;
            if !alpha.is_finite() || !(0.3..=1.0).contains(&alpha) { return Err("opacity must be 0.3 to 1.0".into()); }
            let hwnd = window.hwnd().map_err(|e| e.to_string())?.0 as _;
            unsafe { let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE); SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style | WS_EX_LAYERED as isize); if SetLayeredWindowAttributes(hwnd, 0, (alpha * 255.0).round() as u8, LWA_ALPHA) == 0 { return Err(std::io::Error::last_os_error().to_string()); } }
            Ok(())
        }
        _ => Err("unknown window action".into()),
    }
}

// Snap by the visible frame: undecorated Win10 windows keep invisible resize borders (about 7px left/right/bottom),
// so aligning the raw window rect would leave a visible gap at the screen edge.
fn frame_insets(window: &Window, pos: PhysicalPosition<i32>, w: i32, h: i32) -> (i32, i32, i32, i32) {
    let Ok(hwnd) = window.hwnd() else { return (0, 0, 0, 0) };
    let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 };
    let hr = unsafe { DwmGetWindowAttribute(hwnd.0 as _, DWMWA_EXTENDED_FRAME_BOUNDS as _, (&mut r as *mut RECT).cast(), std::mem::size_of::<RECT>() as u32) };
    if hr != 0 || r.right <= r.left { return (0, 0, 0, 0); }
    let clamp = |v: i32| v.clamp(0, 32);
    (clamp(r.left - pos.x), clamp(r.top - pos.y), clamp(pos.x + w - r.right), clamp(pos.y + h - r.bottom))
}

fn snap(window: &Window) {
    let (Ok(Some(m)), Ok(pos), Ok(size)) = (window.current_monitor(), window.outer_position(), window.outer_size()) else { return };
    let a = m.work_area();
    let (w, h) = (size.width as i32, size.height as i32);
    let (il, it, ir, ib) = frame_insets(window, pos, w, h);
    let mut x = pos.x; let mut y = pos.y;
    let threshold = (12.0 * m.scale_factor()).round() as i32;
    let left = a.position.x - il;
    let right = a.position.x + a.size.width as i32 - w + ir;
    let top = a.position.y - it;
    let bottom = a.position.y + a.size.height as i32 - h + ib;
    if (x - left).abs() <= threshold { x = left; } else if (x - right).abs() <= threshold { x = right; }
    if (y - top).abs() <= threshold { y = top; } else if (y - bottom).abs() <= threshold { y = bottom; }
    if x != pos.x || y != pos.y { let _ = window.set_position(PhysicalPosition::new(x, y)); }
}

fn main() {
    let key = r"Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
    let key32 = r"Software\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
    if !installed(HKEY_CURRENT_USER, key) && !installed(HKEY_LOCAL_MACHINE, key) && !installed(HKEY_LOCAL_MACHINE, key32) {
        unsafe { MessageBoxW(null_mut(), wide("需要先安装 Microsoft WebView2 Runtime。\n请自行访问 https://developer.microsoft.com/microsoft-edge/webview2/ 下载并安装。本程序不会自动联网下载。\n\nMicrosoft WebView2 Runtime is required.\nPlease install it from https://developer.microsoft.com/microsoft-edge/webview2/ . This app never downloads it automatically.\n\nMicrosoft WebView2 Runtime が必要です。\n上記の Microsoft 公式ページからインストールしてください。本アプリが自動でダウンロードすることはありません。").as_ptr(), wide("Windowseat").as_ptr(), MB_OK | MB_ICONWARNING); }
        return;
    }
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_state, load_state, window_control])
        .on_window_event(|window, event| { if matches!(event, WindowEvent::Moved(_)) { snap(window); } })
        .run(tauri::generate_context!()).expect("failed to start Windowseat");
}
