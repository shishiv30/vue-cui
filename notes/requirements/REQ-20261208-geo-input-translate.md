# REQ-20261208: Geo input translation (on-device)

Status: built, waiting for user check.

## Goal
On the geo page, let users type a place in another language and have it searched in English, with no service.

## Scope
- `client/src/utils/translate.ts`: wraps the browser's `LanguageDetector` and `Translator` (Chrome/Edge 138+).
- `client/src/pages/GeoCanvas.vue`: a language dropdown (Auto by default), shown only when the API exists. Raw text searches right away; 400 ms later a translation replaces it and is shown as `→ <english>`.
- Auto mode reads the letters first (`guessLang`): the writing system (kana → ja, Hangul → ko, Han → zh, Cyrillic → ru…) or a special letter (ñ ¿ → es, ß → de, ã → pt, ơ ư → vi…). Letters that do not decide it (é, ü) go to `LanguageDetector`.
- Marked Latin text stays as typed when it is a known place (`Cañon City`) or has an English word (`homes near Cañon City`).
- Latin text with no special letters (`casas baratas`) is not detected: pick the language.
- The dropdown sits bottom left, on the row of the Chat / Debug switch. A new pick reruns the typed text and sets the voice input language.
- Unsupported browsers: no dropdown, and nothing changes.

## Check (user)
- Chrome 138+, `/geo`: `旧金山` shows `→ San Francisco`.
- Chrome 138+, `/geo`: `¿casas en Austin?` finds Austin with no pick; `Cañon City` is not translated.
- Dropdown shows bottom left on desktop and phone, with nothing overlapping.
- Pick `Español`, type `Nueva York`, and you get New York.
- Safari shows no dropdown.
