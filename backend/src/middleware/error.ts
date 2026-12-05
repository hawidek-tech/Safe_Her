import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import multer from 'multer';
import { ApiError } from '../utils/http.js';
import { isProd } from '../config/env.js';

/**
 * Paths safe to log: drops the query string and replaces secret path segments (the location-link token in
 * /track/<token>) so server logs never hold a working link to a survivor's live location. (Security audit F4.)
 */
export function redactPath(path: string): string {
  return path.split('?')[0].replace(/(\/track\/)[^/]+/, '$1[redacted]');
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction) {
  next(ApiError.notFound('Endpoint not found'));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  let apiErr: ApiError;
  if (err instanceof ApiError) apiErr = err;
  else if (err instanceof multer.MulterError) {
    apiErr = ApiError.badRequest(err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : 'Upload rejected');
  } else if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    apiErr = ApiError.conflict('This record already exists');
  } else if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
    apiErr = ApiError.notFound();
  } else if (err instanceof SyntaxError && 'body' in (err as object)) {
    apiErr = ApiError.badRequest('Malformed JSON');
  } else if ((err as { type?: string })?.type === 'entity.too.large') {
    // Security audit F6: was a 500 (and a server-log entry) for every oversized body.
    apiErr = new ApiError(413, 'PAYLOAD_TOO_LARGE', 'This request is too large.');
  } else {
    // Log without request bodies (which may contain survivor data). Prisma messages can embed query arguments,
    // so for database errors only the error code/class is logged (security audit F7).
    const isDb = err instanceof Prisma.PrismaClientKnownRequestError || err instanceof Prisma.PrismaClientValidationError || err instanceof Prisma.PrismaClientUnknownRequestError;
    const detail = isDb ? `database error ${(err as { code?: string }).code ?? (err as Error).name}` : err instanceof Error ? err.message : 'non-error thrown';
    console.error(`[error] ${req.method} ${redactPath(req.path)}: ${detail}`);
    if (!isProd && !isDb && err instanceof Error) console.error(err.stack);
    apiErr = new ApiError(500, 'INTERNAL', 'Something went wrong on our side. Please try again.');
  }
  res.status(apiErr.status).json({
    success: false,
    error: { code: apiErr.code, message: apiErr.message, ...(apiErr.details ? { details: apiErr.details } : {}) },
  });
}
