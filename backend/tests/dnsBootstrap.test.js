import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';

const bootstrapPath = pathToFileURL(
  path.resolve(process.cwd(), 'src/config/dns-bootstrap.js')
).href;

const readDnsServers = (nodeEnv, configuredServers) =>
  spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '--import',
      bootstrapPath,
      '--eval',
      "import dns from 'node:dns'; console.log(JSON.stringify(dns.getServers()))",
    ],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: nodeEnv,
        NODE_TEST_CONTEXT: '',
        CROPBRIDGE_DNS_SERVERS: configuredServers,
      },
    }
  );

describe('development DNS bootstrap', () => {
  it('applies configured DNS servers in development', () => {
    const configuredServers = ['9.9.9.9', '149.112.112.112'];
    const result = readDnsServers('development', configuredServers.join(','));

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout.trim()), configuredServers);
  });

  it('does not apply the DNS override outside development', () => {
    const configuredServers = ['9.9.9.9', '149.112.112.112'];
    for (const nodeEnv of ['production', 'staging', 'test']) {
      const result = readDnsServers(nodeEnv, configuredServers.join(','));
      assert.equal(result.status, 0, result.stderr);
      assert.notDeepEqual(JSON.parse(result.stdout.trim()), configuredServers);
    }
  });
});
