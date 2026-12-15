!macro customInstall
  CreateShortCut "$SMPROGRAMS\卸载 ScholarFlow.lnk" "$INSTDIR\Uninstall ScholarFlow.exe"
!macroend

!macro customUnInstall
  Delete "$SMPROGRAMS\卸载 ScholarFlow.lnk"
  IfSilent sf_silent_uninstall
  MessageBox MB_YESNO|MB_ICONQUESTION "是否同时删除本机数据与模型 API Key？$\r$\n$\r$\n选择“否”将保留数据库与模型配置，仅删除应用。$\r$\n工作目录中的文件不会被删除。" IDNO sf_keep_data
  RMDir /r "$APPDATA\ScholarFlow"
  sf_keep_data:
  sf_silent_uninstall:
  SetOutPath "$TEMP"
  RMDir "$INSTDIR"
!macroend
