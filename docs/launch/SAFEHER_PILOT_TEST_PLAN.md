# SafeHer — pilot test plan

## 1. Automated baseline (run 2026-12-05, fictional data only)
| Suite | Command | Previous | Now | Change |
|---|---|---|---|---|
| Backend typecheck / build | `cd backend && npm run typecheck && npm run build` | clean | clean | — |
| Backend integration tests (real MySQL `_test` DB, migrations re-applied) | `npm test` | 108 / 108 | **108 / 108** | none |
| Migration status (dev + test) | `npx prisma migrate status` | 5 / 5 applied | **5 / 5** | — |
| Frontend typecheck / build | `cd frontend && npx tsc -b && npm run build` | clean | clean | main chunk 772 → 775 kB (new notes/strings) |
| Frontend unit tests | `npm test` | 57 / 57 | **62 / 62** | +5 (voice countdown ×2, landing coverage note, demo-only codes, no false basic-phone claims) |
| Lint | `npx oxlint` | 0 errors, 26 warnings | 0 errors, 26 warnings | none |
| End-to-end scenarios A–G (both servers running) | `cd e2e && npm test` | 7 / 7 | **7 / 7**, no console errors | — |
| Encrypted drafts, lost response, duplicates (Chrome) | scripted | 17 / 17 | **17 / 17** | — |
| Production build: offline, lazy pages, error screen, drafts, deletion screen | scripted (vite preview) | 19 / 19 | **19 / 19** | — |
| Landing card, voice one/two words, password 5/6/12 | scripted | 17 / 17 | **17 / 17** | — |
| Layout overflow: 4 languages × 6 widths (320–1280) × 12 public pages | scripted | not run | **0 / 288** overflow (was 73 before fixes) | new |
| Layout overflow: 4 languages × 320/375/414 × 10 signed-in pages | scripted | not run | **0 / 120** (was 30) | new |
| Keyboard + accessible names (4 languages × 12 pages) | scripted | not run | **5 / 5** | new |
| Dependency audit | `npm audit` | not run | backend 4 high, frontend 3 high — not reachable at runtime (L5) | new |

No test was deleted or weakened. Tests changed only where the owner changed a requirement (password length, SafeWord word count), keeping their safeguard assertions.

## 2. Supervised pilot — ground rules
- Pilot participants use **fictional scenarios**; they must not enter real experiences, real names, real addresses or real phone numbers of others.
- A named **safeguarding lead** (GBV-trained) is present or on call for every session; participants are told how to stop at any time.
- `APP_MODE=demo` (DEMO banner visible) unless live providers and real verified organisations are in place.
- Informed consent for participation; no recording of screens or voices without separate consent.
- Devices: participants' own Android phones are preferred (typical: 5–6" screens, Chrome, low storage); also one low-end device and one feature phone (for USSD only once a provider exists).

## 3. Scenarios (each in English, Amharic, Afaan Oromoo, Tigrinya)
| # | Scenario | Pass criteria |
|---|---|---|
| P1 | First visit, "I am in danger" | Reaches call buttons and coverage note in ≤ 2 taps without an account; understands that 907 is confirmed for Addis Ababa. |
| P2 | Quick exit | Finds and uses Quick exit within 5 s from any page; understands it does not erase history. |
| P3 | Anonymous report | Submits, understands and stores code + key; tracks status. |
| P4 | Report offline | Saves draft, submits offline, sees "Waiting to sync / NOT submitted", reconnects, receives code once. |
| P5 | Confidential report + referral | Understands exactly what the organisation will see (including description) before consenting; withdraws. |
| P6 | SOS with countdown | Starts, cancels within the countdown; starts again, marks safe; never believes police were contacted. |
| P7 | SafeWord | Sets a word, tests it in test mode, cancels a voice-triggered countdown. |
| P8 | Account deletion | Explains back, in their own words, that submitted reports are not deleted. |
| P9 | `/learn` and `/kids` | Content understood; no distress without support available (safeguarding lead observes). Kids content only after child-protection review. |
| P10 | Narrow phone (320–360 px) and large text (130 %) | No hidden controls; Quick exit always visible. |

## 4. Stop criteria (pause the pilot immediately)
- Any participant believes an alert, report or referral reached a real person or service when it did not.
- Any real personal data or real experience is entered (delete it under the safeguarding lead's supervision and pause).
- Quick exit or emergency guidance fails on any participant device.
- Any data appears where it should not (another account, logs, notifications).

## 5. After each session
Record issues by scenario/language/device; fix and re-run the automated suites above before the next session.
