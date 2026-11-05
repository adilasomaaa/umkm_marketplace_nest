import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { join } from 'path';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      console.log(`[${req.method}] ${req.url} - ${res.statusCode} (${Date.now() - start}ms) - Size: ${res.get('Content-Length') || 0}`);
    });
    next();
  });

  
  app.useGlobalFilters(new AllExceptionsFilter(app.get(HttpAdapterHost).httpAdapter));

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const defaultOrigins = [
    'http://localhost:5173',
    'https://ecommerce-demo.adilasoma.cloud',
    'http://ecommerce-demo.adilasoma.cloud',
    'https://inbiz.azhr.cloud',
    'http://inbiz.azhr.cloud',
    'https://api-inbiz.azhr.cloud',
    'http://api-inbiz.azhr.cloud',
    'https://dev-inbiz.azhr.cloud',
    'https://api-dev-inbiz.azhr.cloud',
  ];

  let origins: (string | RegExp)[] = [...defaultOrigins];

  if (process.env.CORS_ORIGINS) {
    const extraOrigins = process.env.CORS_ORIGINS.split(',')
      .map((o) => o.trim().replace(/^["']|["']$/g, '')) // Hapus tanda kutip jika ada
      .filter((o) => o.length > 0);
    origins = [...new Set([...origins, ...extraOrigins])];
  }

  console.log('Final Allowed CORS Origins:', origins);

  app.enableCors({
    origin: (origin, callback) => {
      const allowed =
        !origin ||
        origins.some((o) => (o instanceof RegExp ? o.test(origin) : o === origin));
      if (!allowed) {
        console.warn(`[CORS] Origin ditolak: ${origin} (tambahkan ke CORS_ORIGINS di .env jika perlu)`);
      }
      callback(null, allowed);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  const config = new DocumentBuilder()
    .setTitle('UMKM KTG')
    .setDescription('Dokumentasi API')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'JWT',
        description: 'Enter JWT token',
        in: 'header',
      },
      'JWT-auth',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);
  const publicPath = join(process.cwd(), 'public');
  app.useStaticAssets(publicPath);
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
