import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env, isTest } from './config/env.js';
import { buildRoutes } from './routes/index.js';
import { csrfProtection, generalLimiter } from './middleware/security.js';
import { errorHandler, notFoundHandler, redactPath } from './middleware/error.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY_HOPS);

  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      referrerPolicy: { policy: 'no-referrer' },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(cors({ origin: env.FRONTEND_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '20kb' })); // telecom gateways post form-encoded data
  app.use(cookieParser());

  // Log method, path and status only — never bodies, query strings, IPs or location-link tokens (survivor privacy).
  morgan.token('url[pathname]', (req) => redactPath(req.url ?? ''));
  if (!isTest) app.use(morgan(':method :url[pathname] :status :response-time ms'));

  app.use('/api', generalLimiter);
  // Gateways authenticate with a shared key instead of cookies, so CSRF doesn't apply to them.
  app.use('/api', (req, res, next) => (req.path.startsWith('/gateways/') ? next() : csrfProtection(req, res, next)));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', buildRoutes());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
