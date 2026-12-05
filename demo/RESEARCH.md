# Research notes: iPhone web app and plant-doctor UX (19:05)

What the research changed in `web/`, with sources.

## iPhone install ("Add to Home Screen")
- iOS 16.4+ opens a home-screen web app full screen when the manifest has `display: standalone`; iOS 26 does it for any site.
  → `web/manifest.webmanifest` with standalone, pink theme and background colours.
- Keep a 180×180 PNG `apple-touch-icon`; SVG touch icons aren't reliable on older iOS.
  → `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` (a pink flower).
- Respect the safe areas with `env(safe-area-inset-*)`. → The pinned bottom action bar pads for the home indicator.
- Sources: [firt.dev iOS PWA notes](https://firt.dev/notes/pwa-ios/), [web.dev PWA enhancements](https://web.dev/learn/pwa/enhancements), [Apple: configuring web apps](https://developer.apple.com/library/safari/documentation/AppleApplications/Reference/SafariWebContent/ConfiguringWebApplications/ConfiguringWebApplications.html)

## Camera and photos on iPhone Safari
- `<input type=file accept=image/* capture=environment>` opens the camera directly; without `capture` the user can choose the camera or the library.
  → Two buttons: **Take photo** (camera) and **Library** (a pre-taken photo, a stage backup).
- iPhone photos are HEIC and their EXIF rotation can be lost; redrawing on a canvas gives an upright, small JPEG.
  → Already done: a 1024 px JPEG for the model, plus a 160 px thumbnail for history.
- Sources: [web.dev: capturing images](https://web.dev/media-capturing-images/), [HEIC images and the web](https://dev.to/tarwin/heic-images-and-the-web-6f0), [upload traps on mobile](https://blog.filestack.com/upload-jpg-file-mobile-traps/)

## Plant-doctor result UX
- Show confidence and present answers as ranked possibilities, not one verdict, since the right answer is often second.
  → Ranked, expandable causes with high/medium/low pills, and an overall "% sure" ring.
- Keep the path short: slow or multi-step flows lose people.
  → One screen to ask; the button tells you what's missing ("Add a photo first", "Name the plant"); a scanning animation over your photo while it works.
- Make results easy to save and come back to. → Automatic history of the last 12 checkups (🕘 in the header), plus Share.
- Sources: [DEV: plant care app UI/UX](https://dev.to/emmaexplores/why-even-the-best-plant-care-app-fails-without-a-thoughtful-uiux-5725), [PictureThis review](https://petapixel.com/picturethis-best-plant-identifier-app/), [plant app onboarding examples](https://screensdesign.com/articles/plant-care-app-onboarding-examples/)

## Not done (worth it after the hackathon)
- A service worker for offline use, and splash screens (`apple-touch-startup-image` needs per-device sizes).
- Showing reference photos of each suspected problem next to the user's photo.
