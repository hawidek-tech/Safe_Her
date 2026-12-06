// Vercel serverless entry for the SafeHer API.
// The Express app is compiled to dist/ by `npm run vercel-build`; every request is rewritten here
// by vercel.json and routed by Express exactly as on a long-running server.
// Not available on Vercel: Socket.IO (no persistent connections) and the hourly retention timer
// (replaced by Vercel Cron -> api/cron/retention.js). See docs/deployment/VERCEL_BACKEND.md.
import { createApp } from '../dist/src/app.js';

const app = createApp();
export default app;
