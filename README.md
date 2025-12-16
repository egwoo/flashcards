# Flashcards (Audio Dictation)

Simple, dependency-free mobile web app (PWA) for audio-first dictation flashcards:

- Front: play recorded audio
- Back: reveal typed answer and/or a photo
- Decks: create multiple lists of cards
- Storage: on-device (IndexedDB)

## Run locally

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Use on iPhone/iPad

Microphone and camera access require serving over `https://` (or `localhost`).

Once hosted, open the site in Safari → Share → **Add to Home Screen**.

## Notes

- Cards are stored in the browser’s site data; clearing Safari website data will remove them.
- Audio recording requires a browser that supports `MediaRecorder` (recent iOS Safari).
- Photo capture uses the camera when available; the file picker remains as a fallback.
