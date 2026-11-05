import { ArgumentsHost, Catch, HttpException, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

/**
 * Mencatat setiap error ke terminal (method, url, status, pesan; stack trace untuk 5xx),
 * lalu meneruskan ke filter bawaan Nest sehingga format respons tidak berubah.
 */
@Catch()
export class AllExceptionsFilter extends BaseExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost) {
    const req = host.switchToHttp().getRequest();
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    const response = exception instanceof HttpException ? exception.getResponse() : undefined;
    const message =
      typeof response === 'object' && response && 'message' in response
        ? JSON.stringify((response as { message: unknown }).message)
        : exception instanceof Error
          ? exception.message
          : String(exception);

    const line = `${req?.method} ${req?.originalUrl ?? req?.url} -> ${status} ${message}`;
    if (status >= 500) {
      this.logger.error(line, exception instanceof Error ? exception.stack : undefined);
    } else {
      this.logger.warn(line);
    }

    super.catch(exception, host);
  }
}
