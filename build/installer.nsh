# Added to the installer electron-builder makes (nsis.include).
#
# An update installs without any of the installer's windows. Because that still takes a few seconds in
# which Switchboard can't be open, a card tells what's going on. It looks like the window Switchboard
# shows before it (src/renderer/splash.html); scripts/update-card.mjs makes its pictures.

!include LogicLib.nsh
!include getProcessInfo.nsh
Var pid

!macro customInit
  # The installer sees to this itself, because Switchboard 0.2.1 and older start it with its windows.
  ${if} ${isUpdated}
    SetSilent silent
    # For everyone's copy there are two installers: the first only asks Windows for permission.
    ${if} $hasPerMachineInstallation == "0"
    ${orIf} ${UAC_IsAdmin}
      !insertmacro showCard
    ${endIf}
    ${if} ${isForceRun}
      StrCpy $startsApp "1"
    ${endIf}
  ${endIf}
!macroend

# electron-builder asks PowerShell whether the app is still open. That takes 8 of the 12 seconds of an
# update, and finds Switchboard Lite as well, because the name of its folder begins the same. Windows
# doesn't let anybody write to a program that's running, so trying to is enough to know.
!macro customCheckAppRunning
  StrCpy $R1 0
  ${do}
    System::Call 'kernel32::CreateFile(t "$INSTDIR\${APP_EXECUTABLE_FILENAME}", i 0x40000000, i 7, p 0, i 3, i 0, p 0) p .r0 ?e'
    Pop $1
    ${if} $0 != -1
      System::Call 'kernel32::CloseHandle(p r0)'
      StrCpy $1 0
    ${endIf}
    # 32: in use. An update starts while the app is still closing.
    ${if} $1 != 32
    ${orIfNot} ${isUpdated}
    ${orIf} $R1 >= 100
      ${exitDo}
    ${endIf}
    Sleep 100
    IntOp $R1 $R1 + 1
  ${loop}
  # Neither writable nor gone: leave it to electron-builder, which closes the app or asks to.
  ${if} $1 != 0
  ${andIf} $1 != 2
  ${andIf} $1 != 3
    !insertmacro IS_POWERSHELL_AVAILABLE
    !insertmacro _CHECK_APP_RUNNING
  ${endIf}
!macroend

!ifndef BUILD_UNINSTALLER
  Var card # its window
  Var startsApp # "1" when Switchboard is started afterwards

  # Each edition's pictures have its own name on them.
  !if "${PRODUCT_NAME}" == "Switchboard Lite"
    !define CARDS "${BUILD_RESOURCES_DIR}\update\lite"
  !else
    !define CARDS "${BUILD_RESOURCES_DIR}\update"
  !endif

  # The Banner plugin has a window that keeps working while files are unpacked: the installer's "Please
  # wait" dialog, with an icon and two lines of text. A picture takes the place of all three.
  !macro showCard
    InitPluginsDir
    # Sharp on every screen
    System::Call 'user32::SetProcessDpiAwarenessContext(p -2)'
    # The same button in the taskbar as Switchboard
    System::Call 'shell32::SetCurrentProcessExplicitAppUserModelID(w "${APP_ID}")'
    Banner::show "Updating ${PRODUCT_NAME}"
    Banner::getWindow
    Pop $card
    ShowWindow $card ${SW_HIDE} # until it's finished

    # Of the window, because the system's stays what it was when the user signed in
    System::Call 'user32::GetDpiForWindow(p $card) i .r0'
    ${if} $0 >= 192
      File "/oname=$PLUGINSDIR\card.bmp" "${CARDS}\200.bmp"
    ${elseIf} $0 >= 144
      File "/oname=$PLUGINSDIR\card.bmp" "${CARDS}\150.bmp"
    ${elseIf} $0 >= 120
      File "/oname=$PLUGINSDIR\card.bmp" "${CARDS}\125.bmp"
    ${else}
      File "/oname=$PLUGINSDIR\card.bmp" "${CARDS}\100.bmp"
    ${endIf}
    System::Call 'user32::LoadImage(p 0, t "$PLUGINSDIR\card.bmp", i 0, i 0, i 0, i 0x10) p .r1'
    System::Call 'kernel32::GetModuleHandle(p 0) p .r2'
    System::Call 'user32::LoadImage(p r2, p 103, i 1, i 0, i 0, i 0x8040) p .r2'
    SendMessage $card ${WM_SETTEXT} 0 "STR:Updating ${PRODUCT_NAME}"
    SendMessage $card 0x80 0 $2 # WM_SETICON
    SendMessage $card 0x80 1 $2

    # The icon and the second line would stay on top of the picture, right on its logo.
    FindWindow $0 "Static" "" $card
    StrCpy $3 $0
    ${do}
      FindWindow $3 "Static" "" $card $3
      ${if} $3 == 0
        ${exitDo}
      ${endIf}
      ShowWindow $3 ${SW_HIDE}
    ${loop}

    # The picture, as large as it is
    System::Call 'user32::SetWindowLong(p r0, i -16, i 0x5000000E)' # a visible child, SS_BITMAP
    System::Call 'user32::SetWindowLong(p r0, i -20, i 0)'
    SendMessage $0 0x172 0 $1 # STM_SETIMAGE
    System::Call '*(i, i, i, i) p .r2'
    System::Call 'user32::GetClientRect(p r0, p r2)'
    System::Call '*$2(i, i, i .r3, i .r4)'
    System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i r3, i r4, i 0x34)'

    # No frame, round corners, in the middle of the screen
    System::Call 'user32::SetWindowLong(p $card, i -16, i 0x82000000)' # a popup
    System::Call 'user32::SetWindowLong(p $card, i -20, i 0x40000)' # with a button in the taskbar
    System::Call 'dwmapi::DwmSetWindowAttribute(p $card, i 33, *i 2, i 4)'
    System::Call 'user32::SystemParametersInfo(i 0x30, i 0, p r2, i 0)'
    System::Call '*$2(i .r5, i .r6, i .r7, i .r8)'
    System::Free $2
    IntOp $5 $5 + $7
    IntOp $5 $5 - $3
    IntOp $5 $5 / 2
    IntOp $6 $6 + $8
    IntOp $6 $6 - $4
    IntOp $6 $6 / 2
    System::Call 'user32::SetWindowPos(p $card, p 0, i r5, i r6, i r3, i r4, i 0x64)'
    System::Call 'user32::SetForegroundWindow(p $card)'
  !macroend

  # The card stays until the window of the new version is there, which has just been started.
  Function .onInstSuccess
    ${if} $card != ""
    ${andIf} $startsApp == "1"
      StrCpy $R1 0
      ${do}
        Sleep 100
        IntOp $R1 $R1 + 1
        FindWindow $0 "Chrome_WidgetWin_1" "${PRODUCT_NAME}"
        System::Call 'user32::IsWindowVisible(p r0) i .r1'
        ${if} $1 != 0
          ${exitDo}
        ${endIf}
      ${loopUntil} $R1 >= 150
      Banner::destroy
    ${endIf}
  FunctionEnd
!endif
