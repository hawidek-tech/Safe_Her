import type { NextFunction, Request, RequestHandler, Response } from 'express';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
  static badRequest(msg = 'Invalid request', details?: unknown) {
    return new ApiError(400, 'BAD_REQUEST', msg, details);
  }
  static unauthorized(msg = 'Please sign in to continue') {
    return new ApiError(401, 'UNAUTHORIZED', msg);
  }
  static forbidden(msg = 'You do not have permission to do this') {
    return new ApiError(403, 'FORBIDDEN', msg);
  }
  static notFound(msg = 'Not found') {
    return new ApiError(404, 'NOT_FOUND', msg);
  }
  static conflict(msg: string) {
    return new ApiError(409, 'CONFLICT', msg);
  }
}

export function ok<T>(res: Response, data: T, status = 200) {
  return res.status(status).json({ success: true, data });
}

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };
