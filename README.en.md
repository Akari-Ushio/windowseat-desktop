# Windowseat Desktop (preview)

Extract and run `windowseat.exe`. Windows 10/11 and Microsoft WebView2 Runtime are required. If the runtime is absent, the application displays a local message; install it yourself from Microsoft's official site. This build is unsigned, so Windows SmartScreen may show an unknown publisher warning. Verify the download with the accompanying SHA256.

The application has no network features and collects no information; it works offline. The Microsoft WebView2 runtime may itself connect to Microsoft services by default. The application does not start automatically or download the runtime.

State is stored in `data/state.json` next to the executable when writable, otherwise in `%APPDATA%\Windowseat\state.json`. The window scene includes generative-AI artwork. See THIRD-PARTY-NOTICES for dependency licenses.
