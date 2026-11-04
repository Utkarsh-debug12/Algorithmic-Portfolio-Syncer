# macOS launchd Background Service Setup

This setup allows Algorithmic Portfolio Syncer to automatically start on laptop boot and run in the background.

## 1. Quick Install

Run the install script from the repository root:

```bash
chmod +x deploy/macos/install.sh
./deploy/macos/install.sh
```

## 2. Manual Install

1. Locate your `node` path:
   ```bash
   which node
   ```

2. Copy the `.plist` file to your user `LaunchAgents` folder:
   ```bash
   cp deploy/macos/com.aps.syncer.plist ~/Library/LaunchAgents/
   ```

3. Edit `~/Library/LaunchAgents/com.aps.syncer.plist` to replace:
   - `<string>/usr/local/bin/node</string>` with the output of `which node`.
   - `WorkingDirectory` with your absolute repo path (e.g. `/Users/utkarshkumar/Algorithmic-Portfolio-Syncer`).

4. Load and start the service:
   ```bash
   launchctl load ~/Library/LaunchAgents/com.aps.syncer.plist
   ```

5. Verify it is running:
   ```bash
   launchctl list | grep com.aps.syncer
   curl http://127.0.0.1:4310/api/v1/health
   ```

## 3. Uninstall / Stop

```bash
launchctl unload ~/Library/LaunchAgents/com.aps.syncer.plist
rm ~/Library/LaunchAgents/com.aps.syncer.plist
```
