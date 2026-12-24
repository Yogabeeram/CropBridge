export const listenHttpServer = (httpServer, port, onListening) =>
  httpServer.listen(port, '0.0.0.0', onListening);
