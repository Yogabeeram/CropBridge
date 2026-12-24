import path from 'node:path';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { doubleCsrfProtection } from './config/csrf.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import apiRoutes from './routes/index.js';

const app = express();

const allowedOrigins = env.clientOrigins;

export const configureProxyTrust = (application, isProduction) => {
  // Render is one trusted proxy hop. Do not use true or trust arbitrary chains.
  application.set('trust proxy', isProduction ? 1 : false);
};

configureProxyTrust(app, env.isProduction);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(doubleCsrfProtection);
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

if (env.nodeEnv !== 'test') {
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));
}

app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    name: 'CropBridge API',
    message: 'Direct farmer-to-buyer marketplace backend is running.',
    health: '/api/health',
  });
});

app.use('/api', apiRoutes);
app.use('/api/v1', apiRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
