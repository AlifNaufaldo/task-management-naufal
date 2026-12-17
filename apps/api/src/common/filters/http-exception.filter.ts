import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';

export type ErrorResponseBody = {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
};

function resolveHttpError(exception: unknown): {
  statusCode: number;
  error: string;
  message: string | string[];
} {
  if (exception instanceof HttpException) {
    const statusCode = exception.getStatus();
    const raw = exception.getResponse();
    const fallbackError = HttpStatus[statusCode] ?? 'Error';

    if (typeof raw === 'string') {
      return { statusCode, error: fallbackError, message: raw };
    }

    if (typeof raw === 'object' && raw !== null) {
      const body = raw as Record<string, unknown>;
      const message =
        Array.isArray(body.message) || typeof body.message === 'string'
          ? (body.message as string | string[])
          : exception.message;
      const error = typeof body.error === 'string' ? body.error : fallbackError;
      return { statusCode, error, message };
    }

    return { statusCode, error: fallbackError, message: exception.message };
  }

  return {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    error: 'Internal Server Error',
    message: 'Internal server error',
  };
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const { statusCode, error, message } = resolveHttpError(exception);
    const timestamp = new Date().toISOString();
    const path = req.originalUrl ?? req.url;

    if (statusCode >= 500) {
      const reason = exception instanceof Error ? exception.message : String(exception);
      process.stderr.write(
        `${JSON.stringify({
          level: 'error',
          timestamp,
          method: req.method,
          path,
          statusCode,
          reason,
        })}\n`,
      );
    }

    const payload: ErrorResponseBody = {
      statusCode,
      error,
      message,
      path,
      timestamp,
    };

    res.status(statusCode).json(payload);
  }
}
