'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('container, reverse-proxy, and deployment configuration sanity', () => {
  it('configures Nginx gateway upstreams, WebSocket upgrade, /api rewrite, timeouts, and security headers', () => {
    const conf = readRepoFile('nginx/default.conf');
    assert.ok(/upstream\s+client\s*\{[\s\S]*?server\s+client:3000;/.test(conf));
    assert.ok(/upstream\s+api\s*\{[\s\S]*?server\s+api:5000;/.test(conf));
    assert.ok(/location\s+\/sockjs-node\s*\{[\s\S]*?Upgrade\s+\$http_upgrade;/.test(conf));
    assert.ok(/Connection\s+"Upgrade";/.test(conf));
    assert.ok(/rewrite\s+\^\/api\/\(\.\*\)\$\s+\/\$1\s+break;/.test(conf));
    assert.ok(/proxy_read_timeout\s+30s;/.test(conf));
    assert.ok(/X-Content-Type-Options\s+"nosniff"/.test(conf));
    assert.ok(/X-Frame-Options\s+"DENY"/.test(conf));
    assert.ok(/server_tokens\s+off;/.test(conf));
  });

  it('copies client production Nginx config to valid /etc/nginx/conf.d/default.conf path', () => {
    const clientDockerfile = readRepoFile('client/Dockerfile');
    assert.ok(clientDockerfile.includes('/etc/nginx/conf.d/default.conf'));
    assert.ok(!clientDockerfile.includes('/etc/nginx/conf.d/default/conf'));

    const clientNginxConf = readRepoFile('client/nginx/default.conf');
    assert.ok(clientNginxConf.includes('listen 3000;'));
    assert.ok(clientNginxConf.includes('try_files $uri $uri/ /index.html;'));
  });

  it('defines all six Compose services with pinned images and parameterized credentials', () => {
    const compose = readRepoFile('docker-compose.yml');
    for (const svc of ['postgres:', 'redis:', 'api:', 'worker:', 'client:', 'nginx:']) {
      assert.ok(compose.includes(`  ${svc}`), `Missing service ${svc}`);
    }
    assert.ok(!compose.includes(':latest'));
    assert.ok(!compose.includes('postgres_password'));
  });

  it('parameterizes registry namespaces and Elastic Beanstalk targets across CI/CD configs', () => {
    const filesToAudit = [
      '.travis.yml',
      'Dockerrun.aws.json',
      'docker-compose.yml',
      '.env.example'
    ];

    for (const relPath of filesToAudit) {
      const content = readRepoFile(relPath);
      assert.ok(!/\b\d{12}\b/.test(content), `Unexpected 12-digit AWS account ID in ${relPath}`);
    }

    const travis = readRepoFile('.travis.yml');
    assert.ok(travis.includes('$DOCKER_NAMESPACE/multi-server'));
    assert.ok(travis.includes('$EB_BUCKET_NAME'));

    const dockerrun = JSON.parse(readRepoFile('Dockerrun.aws.json'));
    assert.strictEqual(dockerrun.AWSEBDockerrunVersion, 2);
    assert.strictEqual(dockerrun.containerDefinitions.length, 4);
    for (const def of dockerrun.containerDefinitions) {
      assert.ok(def.image.startsWith('${DOCKER_NAMESPACE}/'), `Unparameterized image ${def.image}`);
    }
  });
});
