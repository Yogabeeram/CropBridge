import dns from 'node:dns';
import { env } from './env.js';

if (env.isDevelopment) {
  dns.setServers(env.dnsServers);
}
