import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ApiError } from '../utils/http.js';

type Part = 'body' | 'query' | 'params';

/** Validates and replaces req[part] with the parsed (coerced, stripped) value. */
export const validate =
  (schema: ZodType, part: Part = 'body') =>
  (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return next(ApiError.badRequest('Some fields need attention', details));
    }
    if (part === 'query') {
      // req.query is a getter in Express 5-style routers; assign safely
      Object.defineProperty(req, 'query', { value: result.data, writable: true });
    } else {
      (req as unknown as Record<Part, unknown>)[part] = result.data;
    }
    next();
  };
