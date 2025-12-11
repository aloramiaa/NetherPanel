/**
 * AGENT.JS
 * Runs on the Minecraft Host.
 * - Tails logs
 * - Handles RCON
 * - Reports stats
 */

const WebSocket = require('ws');
const { Rcon } = require('rcon-client');
const { Tail } = require('tail');
const si = require('systeminformation');
const fs = require('fs');
require('dotenv').config();

// --- CONSTANTS & CONFIG ---
const PANEL_URL = process.env.PANEL_WS_URL || 'ws://localhost:8080/agent';
const LOG_FILE = process.env.LOG_FILE || '/root/mcserver/logs/latest.log';
const RCON_HOST = process.env.RCON_HOST || '127.0.0.1';
const RCON_PORT = parseInt(process.env.RCON_PORT || '25575');
const RCON_PASSWORD = process.env.RCON_PASSWORD || 'New@2020';

let ws;
let rcon;
let tail;

// --- RCON MANAGEMENT ---
async function connectRcon() {
  try {
    if (rcon) await rcon.end();
    rcon = new Rcon({ host: RCON_HOST, port: RCON_PORT, password: RCON_PASSWORD });
    
    rcon.on('connect', () => console.log('✅ RCON Connected'));
    rcon.on('authenticated', () => console.log('✅ RCON Authenticated'));
    rcon.on('error', (err) => console.error('❌ RCON Error:', err));
    
    await rcon.connect();
  } catch (e) {
    console.error('⚠️ Could not connect to RCON (will retry on command):', e.message);
  }
}

// --- LOG TAILING ---
function startTailing() {
  if (!fs.existsSync(LOG_FILE)) {
    console.error(`❌ Log file not found at ${LOG_FILE}. Waiting...`);
    setTimeout(startTailing, 5000);
    return;
  }

  console.log(`👀 Tailing ${LOG_FILE}`);
  tail = new Tail(LOG_FILE);

  tail.on("line", (data) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'console', line: data }));
    }
  });

  tail.on("error", (error) => {
    console.log('❌ Tail Error:', error);
  });
}

// --- WEBSOCKET CLIENT ---
function connectWs() {
  console.log(`🔌 Connecting to Backend at ${PANEL_URL}...`);
  ws = new WebSocket(PANEL_URL);

  ws.on('open', () => {
    console.log('✅ Connected to Panel Backend');
    // Identify
    ws.send(JSON.stringify({ type: 'auth', secret: process.env.AGENT_SECRET || 'default_secret' }));
  });

  ws.on('message', async (data) => {
    try {
      const msg = JSON.parse(data);
      handleMessage(msg);
    } catch (e) {
      console.error('Failed to parse message:', e);
    }
  });

  ws.on('close', () => {
    console.log('⚠️ Disconnected from Backend. Retrying in 5s...');
    setTimeout(connectWs, 5000);
  });

  ws.on('error', (err) => {
    console.error('❌ WS Error:', err.message);
  });
}

// --- MESSAGE HANDLER ---
async function handleMessage(msg) {
  if (msg.type === 'cmd') {
    // Execute RCON Command
    console.log(`Executing: ${msg.command}`);
    try {
      if (!rcon || !rcon.socket) await connectRcon();
      const response = await rcon.send(msg.command);
      
      // Send response back to panel
      ws.send(JSON.stringify({ type: 'console', line: `> ${response}` }));
    } catch (e) {
      ws.send(JSON.stringify({ type: 'console', line: `Error sending command: ${e.message}` }));
    }
  } else if (msg.type === 'request') {
    if (msg.name === 'stats') {
      const cpu = await si.currentLoad();
      const mem = await si.mem();
      ws.send(JSON.stringify({
        type: 'stats',
        data: {
          cpu: cpu.currentLoad.toFixed(1),
          ram: (mem.active / 1024 / 1024 / 1024).toFixed(2),
          ramTotal: (mem.total / 1024 / 1024 / 1024).toFixed(2)
        }
      }));
    } else if (msg.name === 'players') {
      // Get players via RCON "list" command
      try {
        if (!rcon || !rcon.socket) await connectRcon();
        const response = await rcon.send('list');
        ws.send(JSON.stringify({ type: 'players', data: response }));
      } catch (e) {
        ws.send(JSON.stringify({ type: 'players', data: 'Error fetching players' }));
      }
    }
  }
}

// --- INIT ---
connectRcon();
startTailing();
connectWs();
