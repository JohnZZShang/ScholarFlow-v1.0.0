'use strict';

/**
 * Build the detached cleanup helpers used by the in-app uninstaller.
 * These are pure string builders so they can be unit-tested without Electron.
 */

function shellQuote(value) {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

/**
 * Windows: cmd.exe helper. The data directory, uninstaller path and the
 * "delete data" flag are passed as arguments instead of being embedded in the
 * file, so non-ASCII (e.g. Chinese) usernames and custom install paths survive.
 */
function windowsScript(pid) {
  return [
    '@echo off',
    'set "DATA=%~1"',
    'set "UNINST=%~2"',
    'set "DELETE=%~3"',
    'set "INSTDIR=%~4"',
    ':wait',
    `tasklist /FI "PID eq ${pid}" /NH 2>nul | find "${pid}" >nul`,
    'if not errorlevel 1 (',
    '  >nul ping -n 2 127.0.0.1',
    '  goto wait',
    ')',
    '>nul ping -n 3 127.0.0.1',
    'if "%DELETE%"=="1" (',
    '  if exist "%DATA%" (',
    '    rmdir /s /q "%DATA%"',
    '    if exist "%DATA%" (',
    '      >nul ping -n 2 127.0.0.1',
    '      rmdir /s /q "%DATA%"',
    '    )',
    '  )',
    ')',
    'if not exist "%UNINST%" goto skip_clean',
    'if "%DELETE%"=="1" (',
    '  start "" /wait "%UNINST%" /S --delete-app-data',
    ') else (',
    '  start "" /wait "%UNINST%" /S',
    ')',
    'set /a N=0',
    ':clean',
    'if not exist "%INSTDIR%" goto skip_clean',
    'set /a N+=1',
    'if %N% GTR 12 goto skip_clean',
    'rmdir /s /q "%INSTDIR%" 2>nul',
    '>nul ping -n 2 127.0.0.1',
    'goto clean',
    ':skip_clean',
    'del "%~f0"',
    '',
  ].join('\r\n');
}

function macScript({ pid, dataDir, bundle, deleteData, scriptPath }) {
  const lines = [
    '#!/bin/bash',
    `while kill -0 ${pid} 2>/dev/null; do sleep 0.4; done`,
    'sleep 0.6',
  ];
  if (deleteData) {
    lines.push(`rm -rf ${shellQuote(dataDir)}`);
    lines.push('rm -f "$HOME/Library/Preferences/com.scholarflow.desktop.plist"');
    lines.push('rm -rf "$HOME/Library/Saved Application State/com.scholarflow.desktop.savedState"');
  }
  if (bundle && bundle.endsWith('.app')) lines.push(`rm -rf ${shellQuote(bundle)}`);
  lines.push(`rm -f ${shellQuote(scriptPath)}`);
  return `${lines.join('\n')}\n`;
}

module.exports = { shellQuote, windowsScript, macScript };
