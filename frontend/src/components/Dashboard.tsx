import React, { useEffect, useState } from 'react';
import Console from './Console';
import { Power, RefreshCw, LogOut, Cpu, HardDrive, Users } from 'lucide-react';
import clsx from 'clsx';

interface DashboardProps {
  token: string;
  onLogout: () => void;
}

interface Stats {
  cpu: number;
  ram: number;
  ramTotal: number;
}

export default function Dashboard({ token, onLogout }: DashboardProps) {
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [stats, setStats] = useState<Stats>({ cpu: 0, ram: 0, ramTotal: 0 });
  const [players, setPlayers] = useState<string>('');
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // Determine WS URL relative to current host
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/user`;

    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setIsConnected(true);
      setLogs(prev => [...prev, '\x1b[32m[PANEL] Connected to Real-time Socket\x1b[0m']);
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'console') {
          setLogs(prev => [...prev.slice(-999), data.line]);
        } else if (data.type === 'stats') {
          setStats(data.data);
        } else if (data.type === 'players') {
            setPlayers(data.data);
        }
      } catch (e) {
        console.error('WS Parse Error', e);
      }
    };

    ws.onclose = () => setIsConnected(false);
    setSocket(ws);

    return () => ws.close();
  }, []);

  const sendCommand = async (cmd: string) => {
    try {
      await fetch('/api/command', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}` 
        },
        body: JSON.stringify({ command: cmd })
      });
      // Optimistic log update
      setLogs(prev => [...prev, `> ${cmd}`]);
    } catch (e) {
      console.error(e);
    }
  };

  const powerAction = async (action: string) => {
    if(!confirm(`Are you sure you want to ${action} the server?`)) return;
    try {
      const res = await fetch('/api/power', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}` 
        },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      if (!res.ok) alert(data.error);
    } catch (e) {
      alert('Action failed');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-cyan-500/30">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/50 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_#22d3ee]"></div>
            <h1 className="font-bold text-xl tracking-wide bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
              NETHER<span className="font-light">PANEL</span>
            </h1>
            <span className={clsx("text-xs px-2 py-0.5 rounded border ml-4", isConnected ? "border-green-500/30 bg-green-500/10 text-green-400" : "border-red-500/30 bg-red-500/10 text-red-400")}>
              {isConnected ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
          <button onClick={onLogout} className="p-2 hover:bg-slate-800 rounded-lg transition-colors text-slate-400 hover:text-white">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
        
        {/* Left Column: Stats & Controls */}
        <div className="lg:col-span-1 space-y-6">
            {/* Server Controls */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5 backdrop-blur-sm">
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">Power Controls</h3>
                <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => powerAction('start')} className="flex flex-col items-center justify-center p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 hover:bg-green-500/20 transition-all">
                        <Power size={20} className="mb-1" />
                        <span className="text-sm font-medium">Start</span>
                    </button>
                    <button onClick={() => powerAction('restart')} className="flex flex-col items-center justify-center p-3 rounded-xl bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 hover:bg-yellow-500/20 transition-all">
                        <RefreshCw size={20} className="mb-1" />
                        <span className="text-sm font-medium">Restart</span>
                    </button>
                    <button onClick={() => powerAction('stop')} className="col-span-2 flex items-center justify-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-all">
                        <Power size={20} />
                        <span className="text-sm font-medium">Kill Server</span>
                    </button>
                </div>
            </div>

            {/* Resources */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5 backdrop-blur-sm space-y-4">
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Metrics</h3>
                
                <div>
                    <div className="flex justify-between text-sm mb-1">
                        <span className="flex items-center gap-2 text-slate-400"><Cpu size={14}/> CPU</span>
                        <span className="text-cyan-400 font-mono">{stats.cpu}%</span>
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-cyan-500 transition-all duration-500" style={{ width: `${Math.min(stats.cpu, 100)}%` }}></div>
                    </div>
                </div>

                <div>
                    <div className="flex justify-between text-sm mb-1">
                        <span className="flex items-center gap-2 text-slate-400"><HardDrive size={14}/> RAM</span>
                        <span className="text-purple-400 font-mono">{stats.ram} / {stats.ramTotal} GB</span>
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-purple-500 transition-all duration-500" style={{ width: `${Math.min((stats.ram / stats.ramTotal) * 100, 100)}%` }}></div>
                    </div>
                </div>
            </div>

             {/* Players */}
             <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5 backdrop-blur-sm flex-1">
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-2"><Users size={14}/> Player List</h3>
                <div className="text-sm text-slate-300 font-mono bg-slate-950/50 p-3 rounded border border-slate-800 min-h-[100px] break-words">
                    {players || "No players online."}
                </div>
             </div>
        </div>

        {/* Right Column: Console */}
        <div className="lg:col-span-3 h-[80vh] flex flex-col">
            <Console logs={logs} onCommand={sendCommand} />
        </div>

      </main>
    </div>
  );
}