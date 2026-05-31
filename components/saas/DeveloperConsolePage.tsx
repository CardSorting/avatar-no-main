import React, { useState } from 'react';
import { 
  Terminal, 
  Copy, 
  Check, 
  Key, 
  Code, 
  Globe, 
  RefreshCw, 
  ArrowRight,
  Sparkles,
  Cpu
} from 'lucide-react';

interface DeveloperConsolePageProps {
  onBackToHub: () => void;
}

export const DeveloperConsolePage: React.FC<DeveloperConsolePageProps> = ({ onBackToHub }) => {
  const [apiKey, setApiKey] = useState('gx_sk_live_94f83b2762a1d87e07caef29bd39');
  const [isRevealed, setIsRevealed] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [activeLang, setActiveLang] = useState<'node' | 'python' | 'curl'>('node');

  // Interactive mockup state
  const [apiLogs, setApiLogs] = useState([
    { id: '1', method: 'POST', endpoint: '/v1/avatars/generate', status: 201, time: 'Just now', latency: '425ms' },
    { id: '2', method: 'GET', endpoint: '/v1/avatars/templates', status: 200, time: '3 mins ago', latency: '82ms' },
    { id: '3', method: 'PATCH', endpoint: '/v1/avatars/traits/seq_83', status: 200, time: '14 mins ago', latency: '194ms' },
  ]);

  const handleCopyKey = () => {
    navigator.clipboard.writeText(apiKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleCopyCode = (id: string, codeText: string) => {
    navigator.clipboard.writeText(codeText);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleRegenerateKey = () => {
    const randomHex = Array.from({ length: 24 }, () => 
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
    setApiKey(`gx_sk_live_${randomHex}`);
    
    // Add positive UX log
    setApiLogs(prev => [
      { 
        id: Date.now().toString(), 
        method: 'POST', 
        endpoint: '/v1/keys/rotate', 
        status: 200, 
        time: 'Just now', 
        latency: '110ms' 
      },
      ...prev
    ]);
  };

  const codeSnippets = {
    node: `// Call Cloudflare Workers AI REST API via fetch
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;

async function renderAvatar() {
  const response = await fetch(
    \`https://api.cloudflare.com/client/v4/accounts/\${accountId}/ai/run\`,
    {
      method: "POST",
      headers: {
        "Authorization": \`Bearer \${apiToken}\`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/nano-banana-2",
        input: {
          prompt: "Vivid cyberpunk detective avatar, flat design vector",
          aspect_ratio: "1:1"
        }
      }),
    }
  );

  const data = await response.json();
  const imageUrl = data.result?.image || data.image;
  console.log("Avatar complete. Image Data/URL:", imageUrl);
}`,
    python: `# Call Cloudflare Workers AI via requests
import os
import requests

account_id = os.environ.get("CLOUDFLARE_ACCOUNT_ID")
api_token = os.environ.get("CLOUDFLARE_API_TOKEN")

url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run"
headers = {
    "Authorization": f"Bearer {api_token}",
    "Content-Type": "application/json"
}
payload = {
    "model": "google/nano-banana-2",
    "input": {
        "prompt": "Vivid cyberpunk detective avatar, flat design vector",
        "aspect_ratio": "1:1"
    }
}

response = requests.post(url, headers=headers, json=payload)
data = response.json()
image_url = data.get("result", {}).get("image") or data.get("image")
print(f"Generated character: {image_url}")`,
    curl: `curl -X POST "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/ai/run" \\
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "google/nano-banana-2",
    "input": {
      "prompt": "Vivid cyberpunk detective avatar, flat design vector",
      "aspect_ratio": "1:1"
    }
  }'`
  };

  return (
    <div className="w-full space-y-6 animate-fade-in pb-16">
      
      {/* Page Title Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-slate-900 pb-5">
        <div>
          <span className="text-[10px] font-mono tracking-widest text-indigo-400 font-bold uppercase block">API INTEGRATOR & SECRETS</span>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2 mt-1">
            <Code className="w-6 h-6 text-indigo-500" /> Developer Engine Portal
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Query sandbox keys, access official Cloudflare Workers AI integration guidelines, and inspect background webhook events.
          </p>
        </div>
        
        <button
          onClick={onBackToHub}
          className="text-xs font-mono font-bold bg-slate-900 hover:bg-slate-850 text-indigo-300 border border-slate-800 py-2.5 px-4 rounded-xl transition flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          Return to Dashboard Hub <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Grid: Keys & Logs vs SDKs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left 5 Cols: Keys & Real-Time Event Logs */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Key Management Box */}
          <div className="bg-slate-900 border border-slate-850 rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                <Key className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold font-sans uppercase tracking-wider text-white">Sandbox API Key</h3>
                <p className="text-[10px] text-slate-500 font-sans">Authorize requests to galx.ai microservices</p>
              </div>
            </div>

            <div className="space-y-3.5">
              <div className="relative">
                <input
                  type={isRevealed ? "text" : "password"}
                  value={apiKey}
                  readOnly
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-3.5 pr-20 text-xs font-mono text-slate-350 outline-none focus:ring-1 focus:ring-indigo-500 tracking-wide font-semibold"
                />
                
                <div className="absolute right-2.5 top-1.5 flex items-center gap-1">
                  <button
                    onClick={() => setIsRevealed(!isRevealed)}
                    className="text-[10px] font-mono font-bold bg-slate-900 hover:bg-slate-850 px-2 py-1 rounded text-slate-400 hover:text-slate-205 transition cursor-pointer"
                  >
                    {isRevealed ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div className="flex gap-2.5 pt-1.5">
                <button
                  onClick={handleCopyKey}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-mono text-[10.5px] font-bold py-2.5 rounded-xl transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey ? "Copied Key!" : "Copy Secret Key"}
                </button>

                <button
                  onClick={handleRegenerateKey}
                  title="Rotate API Key Credentials"
                  className="bg-slate-950 border border-slate-800 hover:bg-slate-900 text-slate-400 hover:text-white font-mono text-[10px] px-3.5 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Rotate
                </button>
              </div>
            </div>

            <p className="text-[10px] text-slate-500 leading-normal bg-slate-950/40 p-3 rounded-xl border border-slate-800/40">
              ⚠️ <strong>Security Advisory:</strong> Keep this credential confidential. Do not check your keys into public git repositories or expose them on your client-side bundle.
            </p>
          </div>

          {/* Real-time Logger Terminal */}
          <div className="bg-slate-900 border border-slate-850 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-bold font-sans uppercase tracking-wider text-slate-300">Sandbox Event Webhooks</h3>
              </div>
              <span className="text-[9px] font-mono text-emerald-400 uppercase bg-emerald-900/10 px-2 py-0.5 rounded border border-emerald-900/30">Live Stream</span>
            </div>

            <div className="space-y-3">
              {apiLogs.map(log => (
                <div key={log.id} className="bg-slate-950/80 border border-slate-850/50 p-2.5 rounded-xl font-mono text-[10.5px] flex items-center justify-between transition-colors hover:border-slate-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded leading-none text-center inline-block ${
                      log.status === 201 ? 'bg-indigo-900/40 text-indigo-400' : 'bg-slate-900 text-slate-400'
                    }`}>
                      {log.status}
                    </span>
                    <span className="font-bold text-slate-500">{log.method}</span>
                    <span className="text-slate-300 truncate font-semibold">{log.endpoint}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-slate-500 text-[9px]">
                    <span>{log.latency}</span>
                    <span>•</span>
                    <span>{log.time}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2">
              <button
                onClick={() => setApiLogs(prev => [
                  { id: Date.now().toString(), method: 'GET', endpoint: '/v1/models/status', status: 200, time: 'Just now', latency: '48ms' },
                  ...prev.slice(0, 5)
                ])}
                className="w-full py-2 bg-slate-955 bg-slate-950 hover:bg-slate-850 text-[10px] font-mono font-bold text-indigo-400 rounded-xl border border-slate-850 transition text-center cursor-pointer"
              >
                Refresh Log Signals
              </button>
            </div>
          </div>

        </div>

        {/* Right 7 Cols: SDK Tab-switcher & Code Samples */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-850 rounded-2xl p-6 flex flex-col justify-between">
          <div className="space-y-4">
            
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 border-b border-slate-800/80 pb-3">
              <h3 className="text-xs font-bold font-sans uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-400" /> Certified SDK Snippets
              </h3>
              
              {/* Language Pills switcher */}
              <div className="flex items-center p-0.5 bg-slate-950 rounded-lg border border-slate-800">
                <button
                  onClick={() => setActiveLang('node')}
                  className={`text-[9.5px] font-mono font-bold px-2.5 py-1 rounded transition cursor-pointer
                    ${activeLang === 'node' ? 'bg-indigo-600 text-white shadow' : 'text-slate-450 hover:text-slate-200'}`}
                >
                  NodeJS
                </button>
                <button
                  onClick={() => setActiveLang('python')}
                  className={`text-[9.5px] font-mono font-bold px-2.5 py-1 rounded transition cursor-pointer
                    ${activeLang === 'python' ? 'bg-indigo-600 text-white shadow' : 'text-slate-450 hover:text-slate-200'}`}
                >
                  Python
                </button>
                <button
                  onClick={() => setActiveLang('curl')}
                  className={`text-[9.5px] font-mono font-bold px-2.5 py-1 rounded transition cursor-pointer
                    ${activeLang === 'curl' ? 'bg-indigo-600 text-white shadow' : 'text-slate-455 hover:text-slate-202'}`}
                >
                  cURL REST
                </button>
              </div>
            </div>

            {/* SDK Code Block Display board */}
            <div className="relative">
              <button
                onClick={() => handleCopyCode(activeLang, codeSnippets[activeLang])}
                className="absolute top-3 right-3 bg-indigo-600/30 hover:bg-indigo-600 text-indigo-200 hover:text-white p-2 rounded-lg border border-indigo-500/20 hover:border-indigo-500/40 transition cursor-pointer"
                title="Copy Snippet to Clipboard"
              >
                {copiedCode === activeLang ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>

              <pre className="bg-slate-950/80 border border-slate-850 p-4 rounded-xl text-left font-mono text-[11px] leading-relaxed overflow-x-auto text-indigo-300 max-h-[380px]">
                <code>{codeSnippets[activeLang]}</code>
              </pre>
            </div>

            <div className="flex gap-2 items-center bg-slate-950/30 p-3 rounded-xl border border-slate-850/40 text-[10px] text-slate-450 leading-relaxed">
              <Cpu className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>
                These samples consume your workspace balance when invoked. Standard models cost <strong>10 credits</strong>; hyper-fidelity HD presets consume <strong>20 credits</strong> per render event.
              </span>
            </div>

          </div>

          <div className="pt-4 border-t border-slate-800/80 text-[10px] font-mono text-slate-500 flex justify-between items-center mt-4">
            <span>INTEGRATION PROTOCOL: CLOUDFLARE_WORKERS_AI V1.0+</span>
            <span className="text-slate-400">Documentation v3.1-Stable</span>
          </div>

        </div>

      </div>

    </div>
  );
};
