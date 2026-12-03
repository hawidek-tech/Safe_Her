# Integration status

| Integration | Interface | Current state | What "live" requires | Claimed live? |
|---|---|---|---|---|
| SMS out (alerts, codes, replies) | `NotificationAdapter` (`integrations/sms`) | **Simulated**; the simulator emits delivery receipts through the real receipt handler | Africa's Talking (adapter written, untested) or another aggregator; funded account; approved sender ID; delivery-report callback | No |
| SMS in (keywords) | `POST /api/gateways/sms/inbound` | Works via the simulator | Long code / shortcode from the aggregator pointed at this endpoint with `X-Gateway-Key` | No |
| USSD | `POST /api/gateways/ussd` (CON/END convention) | Works via the simulator | USSD shortcode through an aggregator with Ethio telecom / Safaricom Ethiopia; partnership agreement | No |
| IVR (voice menu) | `handleIvr` state machine, `POST /api/gateways/ivr` (JSON) | Simulated | Voice provider (e.g. Africa's Talking Voice) plus a thin adapter turning `{say, gather}` into provider XML; local-language voice prompts recorded by native speakers | No |
| SafeWord during an IVR call | — | **Not implemented** | Provider-side speech recognition on live calls | No |
| Push to contacts | FCM HTTP v1 adapter | Simulated (FCM adapter untested) | Firebase project, service account, a contact app; APNs for iOS | No |
| Voice calls to contacts | `NotificationAdapter` | Simulated | Voice provider adapter | No |
| Responder dispatch | `offerToResponders` | Works; **all responders are fictional** in demo | Partner organisations to vet, train and supervise real responders; an operating protocol | No |
| Telecom network location | `LocationUpdate.source = TELECOM` reserved | Not connected | Operator agreement and legal basis | No |
| Maps | Links to OpenStreetMap; schematic map in-app | Works | Optional tile provider (privacy review) | — |
| AI assistant | `AI_PROVIDER=anthropic` (Claude `claude-opus-5-5`, server-side fallbacks, curated fallback on error/refusal) | Curated (default); Claude path untested without a key | `ANTHROPIC_API_KEY`, data-processing review | No |
| Storage | `SecureStorage` (local AES-256-GCM) | Works | S3-compatible encrypted bucket for production | — |

## Ethiopian telecom partnership (summary)
1. Choose an aggregator licensed in Ethiopia that offers SMS, USSD and voice.
2. Apply for a USSD shortcode and SMS sender ID (zero-rated if possible, so survivors with no airtime can use it).
3. Agree on delivery-report semantics (what "Success" means) and map them in `gateway.controller.ts`.
4. Provide callback URLs. Signed requests or IP allow-lists are strongly recommended.
5. Test end-to-end delivery on each network before enabling `APP_MODE=production`.
