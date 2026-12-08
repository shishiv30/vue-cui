# REQ-20261208: Geo input translation (on-device)

Status: built, waiting for user check.

## Goal
On the geo page, let users type a place in another language and have it searched in English, with no service.

## Scope
- `client/src/utils/translate.ts`: wraps the browser's `LanguageDetector` and `Translator` (Chrome/Edge 138+).
- `client/src/pages/GeoCanvas.vue`: a language dropdown (Auto by default), shown only when the API exists. Raw text searches right away; 400 ms later a translation replaces it and is shown as `→ <english>`.
- Auto mode translates only text that has non-Latin letters. Pick a language to translate Latin-script text (e.g. Spanish).
- Unsupported browsers: no dropdown, and nothing changes.

## Check (user)
- Chrome 138+, `/geo`: `旧金山` shows `→ San Francisco`.
- Pick `Español`, type `Nueva York`, and you get New York.
- Safari shows no dropdown.
