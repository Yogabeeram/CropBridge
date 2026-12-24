import http from 'node:http';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env, validateEnv } from './config/env.js';
import { listenHttpServer } from './config/http-server.js';
import { initSocket } from './config/socket.js';
import { seedDefaultUsers } from './utils/seedUsers.js';

let server;

const gracefulShutdown = async (signal, exitCode = 0) => {
  console.info(`[Server] ${signal} received. Closing HTTP server and database connection...`);

  if (server) {
    await new Promise((resolve) => {
      server.close(() => {
        console.info('[Server] HTTP server closed.');
        resolve();
      });
    });
  }

  await disconnectDB();
  process.exit(exitCode);
};

const startServer = async () => {
  try {
    validateEnv();
    await connectDB();

    if (!env.isProduction) {
      await seedDefaultUsers();
    }

    const httpServer = http.createServer(app);
    initSocket(httpServer);

    server = listenHttpServer(httpServer, env.port, () => {
      console.info(
        `[Server] CropBridge backend listening on http://localhost:${env.port} (${env.nodeEnv})`
      );
    });
  } catch (error) {
    console.error(`[Server] Startup aborted: ${error.message}`);
    await disconnectDB().catch(() => {});
    process.exit(1);
  }
};

process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));

process.on('unhandledRejection', (reason) => {
  console.error('[Process] Unhandled Rejection:', reason);
  gracefulShutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (error) => {
  console.error('[Process] Uncaught Exception:', error);
  gracefulShutdown('uncaughtException', 1);
});

startServer();
