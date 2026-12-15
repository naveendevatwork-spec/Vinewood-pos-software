; ==============================================================================
; VINEWOOD POS - NSIS Custom Installer & Uninstaller Script
; ==============================================================================
; Ensures that complete uninstallation removes all application-managed local data
; directly inside the application installation directory ($INSTDIR).
; No data is stored in or left behind in %APPDATA% or %LOCALAPPDATA%.
; ==============================================================================

!macro customUnInstall
  MessageBox MB_YESNO|MB_ICONEXCLAMATION \
    "Uninstall VINEWOOD POS Local Business Data:$\n$\nDo you want to permanently delete all local databases, business records, customer transactions, and backups from this installation directory?$\n$\nSelect 'Yes' to completely remove all local business data, or 'No' to preserve your records." \
    IDNO keep_vinewood_data
      RMDir /r "$INSTDIR\data"
      RMDir /r "$INSTDIR\config"
      RMDir /r "$INSTDIR\backups"
      RMDir /r "$INSTDIR\logs"
      RMDir /r "$INSTDIR\uploads"
      RMDir /r "$INSTDIR\archives"
  keep_vinewood_data:
!macroend
