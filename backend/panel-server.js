/**
 * PANEL-SERVER.JS
 * Node.js Backend for NetherPanel.
 * - Serves Frontend
 * - WebSocket Server (Hub)
 * - API
 */

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// --- CONFIG ---
const PORT = process.env.PORT || 8080;
const JWT_SECRET = process.env.JWT_SECRET || 'CHANGE_THIS_SECRET_IMMEDIATELY';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'admin';
const SERVICE_NAME = process.env.SYSTEMD_SERVICE || 'mcserver';

// --- MIDDLEWARE ---
app.use(cors());
app.use(express.json());
// Serve frontend static files
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// --- STATE ---
let agentWs = null;
const userClients = new Set();
// Cache stats
let lastStats = { cpu: 0, ram: 0, ramTotal: 0, tps: 20 };

// --- WEBSOCKET HANDLER ---
wss.on('connection', (ws, req) => {
  const url = req.url;

  if (url === '/agent') {
    handleAgentConnection(ws);
  } else if (url === '/user') {
    handleUserConnection(ws);
  } else {
    ws.close();
  }
});

function handleAgentConnection(ws) {
  console.log('✅ Agent Connected');
  agentWs = ws;

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      
      // Broadcast console logs to all users
      if (data.type === 'console') {
        broadcastToUsers(data);
      } 
      // Update local stats cache
      else if (data.type === 'stats') {
        lastStats = { ...lastStats, ...data.data };
        broadcastToUsers(data);
      }
      // Forward player list to users
      else if (data.type === 'players') {
        broadcastToUsers(data);
      }

    } catch (e) {
      console.error('Error parsing agent message', e);
    }
  });

  ws.on('close', () => {
    console.log('❌ Agent Disconnected');
    agentWs = null;
  });
}

function handleUserConnection(ws) {
  // In a real prod app, you might validate JWT in the WS handshake 
  // protocols header, but for simplicity we assume connection is open
  // and handle auth via API for actions.
  userClients.add(ws);

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      
      // Allow authenticated commands via WS? 
      // For security, we prefer using the HTTP API for commands,
      // but if the user sends {type: 'cmd'} we forward to agent ONLY if we trusted the socket.
      // For this demo, we'll route commands through the REST API to ensure JWT auth.
    } catch(e) {}
  });

  ws.on('close', () => {
    userClients.delete(ws);
  });
}

function broadcastToUsers(data) {
  const msg = JSON.stringify(data);
  for (const client of userClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

// --- AUTH MIDDLEWARE ---
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (token == null) return res.sendStatus(401);

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
};

// --- REST API ---

// 1. Login
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    const token = jwt.sign({ username: username }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token });
  } else {
    res.status(401).json({ error: 'Invalid credentials' });
  }
});

// 2. Command
app.post('/api/command', authenticateToken, (req, res) => {
  const { command } = req.body;
  if (!command) return res.status(400).json({ error: 'Missing command' });

  if (agentWs && agentWs.readyState === WebSocket.OPEN) {
    agentWs.send(JSON.stringify({ type: 'cmd', command }));
    res.json({ status: 'sent' });
  } else {
    res.status(503).json({ error: 'Agent not connected' });
  }
});

// 3. Power Actions (Systemd)
// WARNING: This requires the node process to have permissions to run systemctl
app.post('/api/power', authenticateToken, (req, res) => {
  const { action } = req.body; // start, stop, restart
  
  if (!['start', 'stop', 'restart'].includes(action)) {
    return res.status(400).json({ error: 'Invalid action' });
  }

  const cmd = `systemctl ${action} ${SERVICE_NAME}`;
  console.log(`⚡ Executing: ${cmd}`);
  
  exec(cmd, (error, stdout, stderr) => {
    if (error) {
      console.error(`Exec error: ${error}`);
      return res.status(500).json({ error: error.message, stderr });
    }
    // Also send a console message to UI
    broadcastToUsers({ type: 'console', line: `\n[SYSTEM] Executed ${action} on ${SERVICE_NAME}\n` });
    res.json({ status: 'ok', output: stdout });
  });
});

// 4. Stats & Players
app.get('/api/stats', authenticateToken, (req, res) => {
  // Trigger an update from Agent
  if (agentWs && agentWs.readyState === WebSocket.OPEN) {
    agentWs.send(JSON.stringify({ type: 'request', name: 'stats' }));
    agentWs.send(JSON.stringify({ type: 'request', name: 'players' }));
  }
  res.json(lastStats);
});

// Serve React App for any other route
app.get('*', (req, res) => {
  const indexFile = path.join(__dirname, '../frontend/dist/index.html');
  if (!fs.existsSync(indexFile)) {
    return res.status(404).send(`
      <body style="background:#0f172a;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;flex-direction:column;">
        <h1>NetherPanel - Frontend Not Found</h1>
        <p>You probably need to run the build script.</p>
        <code style="background:#334155;padding:10px;border-radius:5px;">
          cd /opt/netherpanel/frontend<br>
          npm run build
        </code>
      </body>
    `);
  }
  res.sendFile(indexFile);
});

// --- POLLING LOOP ---
// Ask agent for stats every 5 seconds
setInterval(() => {
  if (agentWs && agentWs.readyState === WebSocket.OPEN) {
    agentWs.send(JSON.stringify({ type: 'request', name: 'stats' }));
  }
}, 5000);

// Ask for players every 10 seconds
setInterval(() => {
    if (agentWs && agentWs.readyState === WebSocket.OPEN) {
      agentWs.send(JSON.stringify({ type: 'request', name: 'players' }));
    }
  }, 10000);

server.listen(PORT, () => {
  console.log(`🚀 Panel Server running on http://localhost:${PORT}`);
});