; Atlas for Windows: one file to download and run, as v0.0.1 shipped.
;
;   makensis /DVERSION=0.1.0 /DNUMERIC_VERSION=0.1.0 /DEXE=dist\Atlas\Atlas.exe /DOUT=dist\Atlas-Setup-0.1.0.exe /DPAYLOAD=dist\Atlas atlas.nsi
;
; It installs into the user's own folder, puts Atlas in the Start menu and on
; the desktop, and leaves an uninstaller behind. The app reads Engine from the
; per-user data folder, and the update replaces the app itself: a folder of the
; user's own is the one it can write, so an install under Program Files would
; always need a person and a password to update.
;
; `nsh package --target windows` writes the payload (`dist\Atlas`): the runner
; as `Atlas.exe`, `nsh\` with the bundle and updater config, and any runtime
; DLLs beside it. This script keeps the old install folder and registry keys so
; a copy installed by an earlier release upgrades in place.

Unicode true

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
;; A nightly names itself `0.1.4-nightly.2`, but an executable's version
;; resource takes four numbers: pass the plain part separately.
!ifndef NUMERIC_VERSION
  !define NUMERIC_VERSION "${VERSION}"
!endif
!ifndef PAYLOAD
  !define PAYLOAD "dist\Atlas"
!endif
!ifndef EXE
  !define EXE "${PAYLOAD}\Atlas.exe"
!endif
!ifndef OUT
  !define OUT "Atlas-Setup.exe"
!endif

Name "Atlas"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Atlas"
InstallDirRegKey HKCU "Software\Atlas" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "${NUMERIC_VERSION}.0"
VIAddVersionKey "ProductName" "Atlas"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Atlas installer"
VIAddVersionKey "FileVersion" "${NUMERIC_VERSION}.0"

Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section "Atlas" SecMain
  SetOutPath "$INSTDIR"
  ; Before NSH the runner was lowercase `atlas.exe`. Remove it so shortcuts
  ; and the updater see only the new `Atlas.exe`, and start `nsh\` fresh.
  Delete "$INSTDIR\atlas.exe"
  Delete "$INSTDIR\Atlas.exe"
  RMDir /r "$INSTDIR\nsh"
  ; Copy the whole payload (`nsh\`, runtime DLLs and their licences), then the
  ; executable once at the install root.
  File /r /x "Atlas.exe" "${PAYLOAD}\*.*"
  File /oname=Atlas.exe "${EXE}"
  WriteRegStr HKCU "Software\Atlas" "InstallDir" "$INSTDIR"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  CreateShortCut "$SMPROGRAMS\Atlas.lnk" "$INSTDIR\Atlas.exe"
  CreateShortCut "$DESKTOP\Atlas.lnk" "$INSTDIR\Atlas.exe"

  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Atlas" "DisplayName" "Atlas"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Atlas" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Atlas" "Publisher" "Mundus"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Atlas" "DisplayIcon" "$INSTDIR\Atlas.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Atlas" "UninstallString" "$INSTDIR\uninstall.exe"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Atlas" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Atlas" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$INSTDIR\Atlas.exe"
  Delete "$INSTDIR\atlas.exe"
  Delete "$INSTDIR\uninstall.exe"
  Delete "$INSTDIR\dxcompiler*"
  RMDir /r "$INSTDIR\nsh"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\Atlas.lnk"
  Delete "$DESKTOP\Atlas.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Atlas"
  DeleteRegKey HKCU "Software\Atlas"
SectionEnd
