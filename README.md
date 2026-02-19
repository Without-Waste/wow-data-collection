# WOW Event Waste Logger (Offline PWA)

A tiny offline-first Progressive Web App for recording waste stream weights at events and exporting them to CSV.

## Features
- Works offline (service worker cached app shell)
- Stores records locally on a single device (IndexedDB)
- Export to CSV for reporting
- Optional JSON backup export
- Installable on iOS/Android as a home screen app

## Data captured per record
- record_id (UUID)
- event_name
- recorded_at (ISO datetime)
- waste_stream
- weight_kg
- container_type
- notes
- recorder

## Run locally
You must serve it via a local web server (opening `index.html` directly may break service worker).

### Option A: Python
```bash
python3 -m http.server 5173
```
Then open:
- http://localhost:5173

### Option B: Node
```bash
npx serve .
```

## Deploy on GitHub Pages
1. Create a repo and push these files.
2. In GitHub: Settings → Pages → Deploy from a branch → choose `main` and `/ (root)`.
3. Open the Pages URL on your phone/tablet.
4. Add to Home Screen to install.

## Notes
- Storage is per-device. Export CSV at pack-down to avoid data loss if the browser storage is cleared.
