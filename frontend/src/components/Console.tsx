import React, { useRef, useEffect, useState } from 'react';
import { Send, Terminal } from 'lucide-react';

interface ConsoleProps {
  logs: string[];
  onCommand: (cmd: string) => void;
}

export default function Console({ logs, onCommand }: ConsoleProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);

  // Simple ANSI stripper for cleanliness
  const cleanLog = (text: string) => {
    // eslint-disable-next-line
    return text.replace(/\u001b\[.*?m/g, ''); 
  };

  useEffect(() => {
    if (autoScroll) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim()) {
      onCommand(input);
      setInput('');
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl shadow-black/50 ring-1 ring-slate-800">
      
      {/* Console Header */}
      <div className="bg-slate-900 border-b border-slate-800 p-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-slate-400">
            <Terminal size={18} />
            <span className="text-sm font-medium">Live Console</span>
        </div>
        <div className="flex items-center gap-3">
             <label className="flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
                <input type="checkbox" checked={autoScroll} onChange={e => setAutoScroll(e.target.checked)} className="rounded bg-slate-800 border-slate-700 text-cyan-500 focus:ring-0" />
                Auto-scroll
            </label>
        </div>
      </div>

      {/* Logs Area */}
      <div className="flex-1 overflow-y-auto p-4 font-mono text-xs md:text-sm space-y-1 bg-black/50 custom-scrollbar">
        {logs.map((line, i) => (
            <div key={i} className="break-words">
                <span className="text-slate-500 select-none mr-2">
                    {new Date().toLocaleTimeString('en-GB', { hour12: false })}
                </span>
                <span className={
                    line.toLowerCase().includes('error') || line.toLowerCase().includes('exception') ? 'text-red-400' :
                    line.toLowerCase().includes('warn') ? 'text-yellow-400' :
                    line.includes('>') ? 'text-cyan-400 font-bold' :
                    'text-slate-300'
                }>
                    {cleanLog(line)}
                </span>
            </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input Area */}
      <form onSubmit={handleSubmit} className="p-2 bg-slate-900 border-t border-slate-800">
        <div className="relative">
            <input 
                type="text" 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type a command..." 
                className="w-full bg-slate-950 text-white rounded-lg pl-4 pr-12 py-3 border border-slate-800 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 transition-all font-mono text-sm"
            />
            <button 
                type="submit"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-md transition-colors"
            >
                <Send size={16} />
            </button>
        </div>
      </form>
    </div>
  );
}