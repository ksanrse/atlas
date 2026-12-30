//! Embed the Atlas icon into the Windows executable.
//!
//! The application manifest belongs to the NSH runner, which embeds its own
//! RT_MANIFEST. Two RT_MANIFEST resources in one executable fail the MSVC link
//! with CVT1100 "duplicate resource", so Atlas leaves that resource alone.
//!
//! Cross-compile path: x86_64-w64-mingw32-windres → COFF .o → rustc link-arg.

use std::env;
use std::path::PathBuf;
use std::process::Command;

/// The build records the commit it came from, and when that commit was made:
/// the settings screen prints both beside the version, so two builds of one
/// version are told apart. A missing `git` is not an error — the stamp then
/// says `unknown`, and the build still knows what it does not know.
fn stamp_commit() {
    let ask = |args: &[&str]| -> Option<String> {
        let output = Command::new("git").args(args).output().ok()?;
        if !output.status.success() {
            return None;
        }
        let text = String::from_utf8(output.stdout).ok()?.trim().to_string();
        Some(text)
    };
    // In a worktree `.git` is a file, and a path that is not there makes Cargo
    // run this again, and link everything again, on every build.
    if let Some(head) = ask(&["rev-parse", "--git-path", "HEAD"]) {
        println!("cargo:rerun-if-changed={head}");
    }
    let commit = ask(&["rev-parse", "--short=7", "HEAD"])
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "unknown".into());
    let time = ask(&["log", "-1", "--format=%cd", "--date=format:%d.%m.%Y %H:%M"])
        .filter(|value| !value.is_empty())
        .unwrap_or_default();
    println!("cargo:rustc-env=ATLAS_COMMIT={commit}");
    println!("cargo:rustc-env=ATLAS_COMMIT_TIME={time}");
}

fn main() {
    stamp_commit();
    let target = env::var("TARGET").unwrap_or_default();
    if !target.contains("windows") {
        return;
    }

    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    let windows_dir = manifest_dir.join("windows");
    let rc = windows_dir.join("app.rc");
    println!("cargo:rerun-if-changed={}", rc.display());
    println!(
        "cargo:rerun-if-changed={}",
        windows_dir.join("app.ico").display()
    );

    // MSVC host/target: rc.exe via embed-resource (locates the Windows SDK
    // itself). GNU (cross or native mingw): windres → COFF .o → rustc link-arg.
    #[cfg(target_os = "windows")]
    if target.ends_with("-msvc") {
        // An icon is cosmetic, so a host without a resource compiler is not a
        // build failure.
        embed_resource::compile(&rc, embed_resource::NONE)
            .manifest_optional()
            .unwrap();
        return;
    }

    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("OUT_DIR"));
    let obj = out_dir.join("app_icon.o");

    let windres = if target.starts_with("x86_64-pc-windows-gnu")
        || target.starts_with("x86_64-w64-windows-gnu")
    {
        "x86_64-w64-mingw32-windres"
    } else if target.starts_with("i686-") {
        "i686-w64-mingw32-windres"
    } else {
        "windres"
    };

    let status = Command::new(windres)
        .current_dir(&windows_dir)
        .arg("--input")
        .arg("app.rc")
        .arg("--output")
        .arg(&obj)
        .arg("--output-format=coff")
        .status()
        .unwrap_or_else(|e| panic!("failed to spawn {windres}: {e}"));
    if !status.success() {
        panic!("{windres} failed with {status}");
    }

    println!("cargo:rustc-link-arg={}", obj.display());
}
