# SafeHer frontend

React 19 + TypeScript + Vite + Tailwind CSS v4.

```bash
npm install
npm run dev      # http://localhost:5173 (proxies /api and /socket.io to :4000)
npm test         # unit tests
npm run build    # type-check + production build (enables the offline service worker)
```

## Structure
- `src/pages/` — public, survivor, org, admin, responder screens (staff portals are lazy-loaded)
- `src/components/` — UI kit (`ui/`), SOS button, directory, referral flow, brand, status badges
- `src/contexts/` — auth, accessibility preferences, emergency lifecycle, system status (DEMO mode)
- `src/i18n/` — `en.ts`, `am.ts`, `om.ts`, `ti.ts` plus `ext/` for newer features. Dictionaries are typed: a missing key in any language fails the build, and a unit test checks placeholders.
- `src/styles/index.css` — design tokens: plum (primary), rose (accent), cream surfaces, teal success, red reserved for SOS.

## Adding a language
Copy `src/i18n/en.ts` and `src/i18n/ext/en.ts`, translate them, register the language in `LANGUAGES` and `DICTS` (`src/i18n/index.tsx`), and add backend alert/USSD strings in `backend/src/services/*`. Mark the translation as a draft until native speakers review it.
