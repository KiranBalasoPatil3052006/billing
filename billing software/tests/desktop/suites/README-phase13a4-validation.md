# Phase 13A.4 installed-runtime validation

The packaged application uses Electron's normal `app.getPath('userData')` location by default.

For isolated validation only, launch the installed executable with an explicit absolute path:

```text
Patora Business Suite.exe --patora-user-data=E:\billing software\.phase13a4-userdata
```

This switch is disabled unless explicitly supplied and must only point to a fresh validation directory. It is not part of normal application startup and must never be used with real user data.
