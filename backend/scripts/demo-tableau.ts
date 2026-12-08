import Fastify from 'fastify';
import { enregistrerPageTableau } from '../src/tableau/page.ts';

const app = Fastify();
enregistrerPageTableau(app, true);
await app.listen({ host: '127.0.0.1', port: 4011 });
