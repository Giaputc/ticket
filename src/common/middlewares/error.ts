import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { ZodError } from 'zod';
import { logger } from '../../config/logger.js';
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../errors/AppError.js';
import type { ApiFailure } from '../utils/response.js';

export const errorMiddleware: ErrorRequestHandler = (err, req, res, _next) => {
  let error: AppError;

  if (err instanceof AppError) {
    error = err;
  } else if (err instanceof ZodError) {
    error = new ValidationError(
      'Validation failed',
      err.issues.map((issue) => ({
        path: issue.path.join('.') || '(root)',
        code: issue.code,
        message: issue.message,
      })),
    );
  } else if (err instanceof jwt.TokenExpiredError) {
    error = new UnauthorizedError('Token expired');
  } else if (err instanceof jwt.JsonWebTokenError) {
    error = new UnauthorizedError('Invalid token');
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = (err.meta?.target as string[] | undefined)?.join(', ') ?? 'field';
      error = new ConflictError(`Duplicate value for ${target}`);
    } else if (err.code === 'P2025') {
      error = new NotFoundError('Resource not found');
    } else {
      error = new BadRequestError('Invalid database request');
    }
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    error = new BadRequestError('Invalid database query');
  } else if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
    error = new BadRequestError('Malformed JSON body');
  } else {
    logger.error({ err, url: req.originalUrl }, 'Unhandled error');
    error = new AppError(500, 'INTERNAL_SERVER_ERROR', 'Internal server error');
  }

  if (error.statusCode >= 500) {
    logger.error({ err, url: req.originalUrl }, error.message);
  }

  const body: ApiFailure = {
    success: false,
    error: {
      code: error.code,
      message: error.message,
      ...(error.details !== undefined ? { details: error.details } : {}),
    },
  };

  res.status(error.statusCode).json(body);
};
