import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import multer from 'multer';
import { ApiError } from '../utils/http.js';
import { isProd } from '../config/env.js';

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
  } else {
    // Log the error without request bodies (which may contain survivor data).
    console.error(`[error] ${req.method} ${req.path}:`, err instanceof Error ? err.message : err);
    if (!isProd && err instanceof Error) console.error(err.stack);
    apiErr = new ApiError(500, 'INTERNAL', 'Something went wrong on our side. Please try again.');
  }
  res.status(apiErr.status).json({
    success: false,
    error: { code: apiErr.code, message: apiErr.message, ...(apiErr.details ? { details: apiErr.details } : {}) },
  });
}
