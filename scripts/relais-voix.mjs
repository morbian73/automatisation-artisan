import { createServer, request } from 'node:http';
import process from 'node:process';

const server = createServer((incoming, outgoing) => {
  const route = incoming.url;
  const allowed =
    (incoming.method === 'GET' && route === '/sante') ||
    (incoming.method === 'POST' &&
      (route === '/webhooks/voix/elevenlabs' || /^\/agent\/tools\/[a-z_]+$/.test(route ?? '')));

  if (!allowed) {
    outgoing.writeHead(404).end();
    return;
  }

  const headers = {};
  for (const name of ['content-type', 'content-length', 'x-agent-secret', 'elevenlabs-signature']) {
    const value = incoming.headers[name];
    if (typeof value === 'string') headers[name] = value;
  }
  const upstream = request(
    { host: '127.0.0.1', port: 4000, path: route, method: incoming.method, headers },
    (response) => {
      outgoing.writeHead(response.statusCode ?? 502, response.headers);
      response.pipe(outgoing);
    },
  );
  upstream.on('error', () => {
    if (!outgoing.headersSent) outgoing.writeHead(502);
    outgoing.end();
  });
  upstream.setTimeout(15_000, () => upstream.destroy());
  outgoing.on('close', () => upstream.destroy());
  incoming.pipe(upstream);
});

server.listen(4001, '127.0.0.1', () => {
  process.stdout.write('Relais vocal disponible sur http://127.0.0.1:4001\n');
});
