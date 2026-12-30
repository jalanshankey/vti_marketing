import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app.js';
import type { OnlineUser, UserRole } from './src/shared/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

interface WsClient {
  ws: WebSocket;
  user: OnlineUser;
}

const clients = new Map<string, WsClient>();

function broadcast(event: string, payload: unknown) {
  const msg = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const client of clients.values()) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(msg);
    }
  }
}

function broadcastPresence() {
  const list = Array.from(clients.values()).map((c) => c.user);
  broadcast('presence:update', { onlineUsers: list });
}

const { app } = createApiApp({ broadcast });
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const clientId = crypto.randomUUID();
  let registered = false;

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as {
        type?: string;
        email?: string;
        displayName?: string;
        role?: UserRole;
      };
      if (msg.type === 'register' && msg.email) {
        clients.set(clientId, {
          ws,
          user: {
            clientId,
            email: msg.email,
            displayName: msg.displayName || msg.email.split('@')[0],
            role: msg.role || 'Viewer',
            connectedAt: new Date().toISOString(),
          },
        });
        registered = true;
        ws.send(JSON.stringify({ event: 'registered', payload: { clientId } }));
        broadcastPresence();
      } else if (msg.type === 'ping') {
        ws.send(JSON.stringify({ event: 'pong', payload: {} }));
      }
    } catch {
      // ignore malformed messages
    }
  });

  ws.on('close', () => {
    if (registered) {
      clients.delete(clientId);
      broadcastPresence();
    }
  });
});

async function start() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, '.');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VTI MIS server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
