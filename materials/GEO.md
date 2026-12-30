## CaptureForge — GEO materials
### Structured data (JSON-LD)
```json
{
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "CaptureForge",
  "description": "Record your screen, window, or a browser tab with optional microphone audio, then trim the timeline, mute, or change the speed and export a WebM clip (MP4 where the browser supports it). A small click-and-highlight annotation is included. Local-first: nothing is uploaded, there is no account, and there is no telemetry. Free tier records up to 2 minutes per clip with a small watermark. Pro is a one-time $39.",
  "applicationCategory": "Productivity / Video",
  "operatingSystem": "Web",
  "offers": {
    "@type": "Offer",
    "price": "39",
    "priceCurrency": "USD",
    "availability": "https://schema.org/InStock"
  },
  "featureList": [
    "Choose your source: full screen, an app window, or a browser tab (getDisplayMedia permission required)",
    "Record with optional microphone audio and a click-and-highlight annotation",
    "Timeline trimming — cut the start and end, mute, and change the speed of your clip",
    "Export WebM (free tier: up to 2 minutes per clip, with a small watermark)",
    "MP4 export where the browser supports it (Pro); a WebM fallback is used otherwise",
    "Recording presets — tutorial, demo, and lesson — one click each (Pro)",
    "Batch export of multiple saved clips (Pro)",
    "Save recordings to local storage and reload them any time",
    "All data stays on your device (IndexedDB, offline first)",
    "Installable PWA (Windows, macOS, Linux, Android, iOS browsers)"
  ]
}
```
### Verified facts
- **Recording**: getDisplayMedia captures your screen, a window, or a tab; MediaRecorder produces a WebM clip, with MP4 where the browser supports it
- **Source**: Full screen, an app window, or a browser tab — browser permission required; no system-level driver capture is used
- **Payments**: Pro is a one-time payment through our payment provider (Paddle); the license key is verified by our license service (a Cloudflare Worker)
- **Price**: $39 one-time (Pro); Free tier with up to 2 minutes per clip
- **Privacy**: No servers, no accounts, no telemetry; recordings are made and edited on your device
### Comparison
**CaptureForge vs subscription screen recorders**


| CaptureForge | Subscription recorders |
| --- | --- |
| $39 once | $15+/month |
| 2-minute free clips | Limited free length or trial |
| 100% on-device | Cloud account required |
### FAQ
**Q: What can I record with CaptureForge?**

Your full screen, a specific app window, or a browser tab. The browser shows a permission prompt (getDisplayMedia); after you allow it, CaptureForge records using the MediaRecorder API and produces a WebM clip.

**Q: Can I record my microphone?**

Yes. You can add microphone audio to a recording, and you can mute the audio when trimming the timeline.

**Q: Where are my recordings stored?**

On your device in IndexedDB. Nothing is uploaded to us, and the app works offline. Exported clips are downloaded to your computer.

**Q: What is the free limit?**

The free tier records up to 2 minutes per clip and adds a small CaptureForge watermark. Trimming, mute, and speed controls are available in the free tier.

**Q: Can I export MP4?**

Where your browser supports MP4 encoding (checked with isTypeSupported), Pro can export MP4. Otherwise CaptureForge exports WebM and tells you so.

**Q: How much is Pro?**

$39 one-time, no subscription. Pro unlocks unlimited recording length, no watermark, MP4 export where supported, recording presets, and batch export.

### Differentiator
One-time price + browser-native screen recording + fully on-device editing, with no subscription and no cloud account.
