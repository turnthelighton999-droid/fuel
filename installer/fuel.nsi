Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!include "FileFunc.nsh"

!define APPNAME "Fuel"
!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Fuel"

Name "${APPNAME}"
OutFile "..\release\Fuel-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\Fuel"
InstallDirRegKey HKCU "Software\Fuel" "InstallDir"
RequestExecutionLevel user
BrandingText "Fuel ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Fuel"
VIAddVersionKey "FileDescription" "Fuel installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" ""

!define MUI_ICON "..\build\icon.ico"
!define MUI_UNICON "..\build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Fuel.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Fuel now"
!define MUI_WELCOMEPAGE_TEXT "This will install Fuel, your diet, calorie and workout tracker.$\r$\n$\r$\nYour data stays on this computer. No account or administrator rights needed.$\r$\n$\r$\nClick Next to continue."

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section "Install"
  ; Ask a running copy to close (it saves on close); if it is sitting in the tray, make sure it stops.
  nsExec::Exec 'taskkill /IM Fuel.exe'
  Sleep 2000
  nsExec::Exec 'taskkill /F /IM Fuel.exe'
  Sleep 500
  SetOutPath "$INSTDIR"
  File /r "..\release\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Uninstall Fuel.exe"
  CreateShortCut "$SMPROGRAMS\Fuel.lnk" "$INSTDIR\Fuel.exe" "" "$INSTDIR\Fuel.exe" 0
  CreateShortCut "$DESKTOP\Fuel.lnk" "$INSTDIR\Fuel.exe" "" "$INSTDIR\Fuel.exe" 0
  WriteRegStr HKCU "Software\Fuel" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "Fuel"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "Fuel"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\Fuel.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall Fuel.exe"'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" "$0"
  ; Automatic updates run this installer silently; reopen Fuel afterwards.
  IfSilent 0 +2
    Exec '"$INSTDIR\Fuel.exe"'
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM Fuel.exe'
  Sleep 2000
  nsExec::Exec 'taskkill /F /IM Fuel.exe'
  Sleep 500
  ; Remove the "start with Windows" entry if it was turned on.
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "app.fuel.tracker"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Fuel"
  Delete "$SMPROGRAMS\Fuel.lnk"
  Delete "$DESKTOP\Fuel.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "Software\Fuel"
  ; Your food, workout and weight data in %APPDATA%\Fuel is deliberately kept.
SectionEnd
