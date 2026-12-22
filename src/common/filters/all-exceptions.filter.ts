import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    HttpException,
    HttpStatus,
    Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { toHttpException } from '../exceptions/http-exception.mapper';

// Safety net for any throw that escapes a controller's try/catch. Domain
// exceptions get mapped to HTTP status codes via the shared mapper; built-in
// HttpExceptions are passed through unchanged. Every 5xx outcome is logged
// here, with the original stack, because the mapper collapses the cause.
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
    private readonly logger = new Logger(AllExceptionsFilter.name);

    catch(exception: unknown, host: ArgumentsHost): void {
        const context = host.switchToHttp();
        const response = context.getResponse<Response>();
        const httpException =
            exception instanceof HttpException ? exception : toHttpException(exception);
        const status = httpException.getStatus();

        if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
            this.logServerError(exception, status, context.getRequest<Request>());
        }

        response.status(status).json(httpException.getResponse());
    }

    private logServerError(exception: unknown, status: number, request: Request): void {
        const path = request.originalUrl.split('?')[0];
        const prefix = `${request.method} ${path} -> ${status} (reqId=${String(request.id)})`;

        if (exception instanceof Error) {
            this.logger.error(`${prefix}: ${exception.message}`, exception.stack);

            return;
        }

        this.logger.error(`${prefix}: non_error_thrown`, String(exception));
    }
}
