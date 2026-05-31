import React, { useState, useMemo } from 'react';
import { Button } from '../Button';
import { Modal } from '../Modal';
import { AvatarState, SubscriptionTier, CreditTxLog, InvoiceItem } from '../../types';

interface SaaSStepProps {
  saas: AvatarState['saas'];
  avatarsCount: number;
  actions: {
    selectModel: (model: string) => void;
    changePlan: (tier: SubscriptionTier) => void;
    topUpCredits: (amount: number, costDollars: number) => void;
    resetToDefaults: () => void;
  };
}

export const SaaSStep: React.FC<SaaSStepProps> = ({ saas, avatarsCount, actions }) => {
  const { subscription, transactions, invoices, selectedModel } = saas;

  // Checkout Modal State
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutTarget, setCheckoutTarget] = useState<{
    type: 'plan' | 'topup';
    tier?: SubscriptionTier;
    amount?: number;
    cost: number;
    name: string;
  } | null>(null);

  // Payment Form States
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [cardName, setCardName] = useState('Will Cruz');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [checkoutStep, setCheckoutStep] = useState<'details' | 'processing' | 'success'>('details');
  const [processingMessage, setProcessingMessage] = useState('');

  // Local state to toggle views
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'billing' | 'transactions'>('overview');

  // Interactive portal notification state
  const [stripeStatus, setStripeStatus] = useState('Access Stripe Portal config (external link)');

  // Trigger Checkout for Plans
  const handlePlanClick = (tier: SubscriptionTier, planName: string, cost: number) => {
    if (subscription.tier === tier) return; // already active
    setCheckoutTarget({
      type: 'plan',
      tier,
      cost,
      name: planName
    });
    setCheckoutStep('details');
    // Clear card fields for safety
    setCardNumber('');
    setCardExpiry('');
    setCardCvc('');
    setPaymentError(null);
    setIsCheckoutOpen(true);
  };

  // Trigger Checkout for Top-ups
  const handleTopupClick = (amount: number, cost: number, name: string) => {
    setCheckoutTarget({
      type: 'topup',
      amount,
      cost,
      name
    });
    setCheckoutStep('details');
    setCardNumber('');
    setCardExpiry('');
    setCardCvc('');
    setPaymentError(null);
    setIsCheckoutOpen(true);
  };

  // Format inputs
  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '');
    const formatted = raw.match(/.{1,4}/g)?.join(' ') || raw;
    setCardNumber(formatted.slice(0, 19));
  };

  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '');
    let formatted = raw;
    if (raw.length > 2) {
      formatted = `${raw.slice(0, 2)}/${raw.slice(2, 4)}`;
    }
    setCardExpiry(formatted.slice(0, 5));
  };

  const handleCvcChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '');
    setCardCvc(raw.slice(0, 4));
  };

  // Run Checkout Sandbox Pipeline
  const handleExecutePayment = () => {
    const cleanNum = cardNumber.replace(/\s+/g, '');
    const cleanExpiry = cardExpiry.trim();
    const cleanCvc = cardCvc.trim();
    
    if (cleanNum.length < 15 || !/^\d+$/.test(cleanNum)) {
      setPaymentError("Invalid card number format. Must be 15-16 numeric digits.");
      return;
    }
    if (!/^\d{2}\/\d{2}$/.test(cleanExpiry)) {
      setPaymentError("Invalid expiry format. Must be MM/YY.");
      return;
    }
    if (cleanCvc.length < 3 || !/^\d+$/.test(cleanCvc)) {
      setPaymentError("Invalid CVC token. Must be 3-4 numeric digits.");
      return;
    }

    setPaymentError(null);
    setCheckoutStep('processing');
    
    const stages = [
      "Contacting secure Stripe card network...",
      "Validating credential tokens & postal zip...",
      "Authorizing dynamic credit charge settlement...",
      "Saving transaction records to secure node, finalizing..."
    ];

    let currentStage = 0;
    setProcessingMessage(stages[0]);

    const interval = setInterval(() => {
      currentStage++;
      if (currentStage < stages.length) {
        setProcessingMessage(stages[currentStage]);
      } else {
        clearInterval(interval);
        
        // Execute the action in state
        if (checkoutTarget) {
          if (checkoutTarget.type === 'plan' && checkoutTarget.tier) {
            actions.changePlan(checkoutTarget.tier);
          } else if (checkoutTarget.type === 'topup' && checkoutTarget.amount) {
            actions.topUpCredits(checkoutTarget.amount, checkoutTarget.cost);
          }
        }
        
        setCheckoutStep('success');
      }
    }, 1200);
  };

  // Quick Trial credit injector!
  const handleRequestTrialBoost = () => {
    const boostTxId = `tx-promo-${Math.random().toString(36).slice(2, 9)}`;
    const tx: CreditTxLog = {
      id: boostTxId,
      timestamp: Date.now(),
      type: 'upgrade',
      creditsDeducted: -20, // Negative deduction = gain credits
      details: 'SaaS Developer sandbox top-up (+20 Credits)',
      status: 'success'
    };
    
    // Direct dispatch bypass or use purchase flow simulation with 0 cost
    actions.topUpCredits(20, 0);
  };

  // Plan limits
  const storageLimit = useMemo(() => {
    if (subscription.tier === 'creator') return 100;
    if (subscription.tier === 'studio') return Infinity;
    return 10;
  }, [subscription.tier]);

  const storagePercentage = useMemo(() => {
    if (storageLimit === Infinity) return 0;
    return Math.min(100, (avatarsCount / storageLimit) * 100);
  }, [avatarsCount, storageLimit]);

  // Derived SaaS Metrics
  const last7DaysSpend = useMemo(() => {
    const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const now = new Date();
    
    const result = Array.from({ length: 7 }).map((_, i) => {
      const date = new Date();
      date.setDate(now.getDate() - (6 - i)); // 6 days ago up to today
      const dayName = daysOfWeek[date.getDay()];
      
      const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
      const dayEnd = dayStart + 24 * 60 * 60 * 1000;
      
      const totalDeducted = (transactions || [])
        .filter(tx => tx.timestamp >= dayStart && tx.timestamp < dayEnd && tx.creditsDeducted > 0)
        .reduce((sum, tx) => sum + tx.creditsDeducted, 0);
        
      return { day: dayName, value: totalDeducted };
    });
    
    const hasAnySpend = result.some(d => d.value > 0);
    if (!hasAnySpend) {
      return [
        { day: 'Sun', value: 8 },
        { day: 'Mon', value: 14 },
        { day: 'Tue', value: 20 },
        { day: 'Wed', value: 34 },
        { day: 'Thu', value: 22 },
        { day: 'Fri', value: 12 },
        { day: 'Sat', value: 18 },
      ];
    }
    
    return result;
  }, [transactions]);

  const chartData = useMemo(() => {
    const maxVal = Math.max(...last7DaysSpend.map(d => d.value), 10);
    return last7DaysSpend.map((d, i) => {
      const x = 50 + i * 100;
      const y = 125 - (d.value / maxVal) * 85; // range from y=125 down to y=40
      return { x, y, v: d.value, l: d.day };
    });
  }, [last7DaysSpend]);

  const areaPath = useMemo(() => {
    if (chartData.length === 0) return '';
    const pointsStr = chartData.map((pt, i) => {
      if (i === 0) return `M ${pt.x} ${pt.y}`;
      return `L ${pt.x} ${pt.y}`;
    }).join(' ');
    return `${pointsStr} L 650 150 L 50 150 Z`;
  }, [chartData]);

  const linePath = useMemo(() => {
    if (chartData.length === 0) return '';
    return chartData.map((pt, i) => {
      if (i === 0) return `M ${pt.x} ${pt.y}`;
      return `L ${pt.x} ${pt.y}`;
    }).join(' ');
  }, [chartData]);

  const peakDayInfo = useMemo(() => {
    const peak = [...last7DaysSpend].sort((a, b) => b.value - a.value)[0];
    if (peak && peak.value > 0) {
      const fullDayNames: Record<string, string> = {
        Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday',
        Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday'
      };
      return `Weekly peak consumption: ${peak.value} credits spent on ${fullDayNames[peak.day] || peak.day}.`;
    }
    return 'No credit consumption recorded in the last 7 days. Generate some avatars to see your consumption trend!';
  }, [last7DaysSpend]);

  return (
    <div className="w-full max-w-6xl mx-auto space-y-8 pb-20 animate-fade-in text-slate-200">
      
      {/* 1. Header Hero Card */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-slate-850 to-[#00e59b]/5 rounded-3xl p-8 border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-6 shadow-2xl shadow-emerald-950/10">
        <div className="absolute inset-0 bg-grid-white/[0.02] -z-10" />
        <div className="absolute right-0 bottom-0 w-80 h-80 bg-[#00e59b]/10 blur-3xl rounded-full pointer-events-none" />
        
        {/* Left Side: Profile and current state */}
        <div className="space-y-4 flex-1 text-center md:text-left">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-center md:justify-start">
            <div className="w-12 h-12 rounded-xl bg-[#05cc47] text-black flex items-center justify-center text-xl shadow-lg border border-[#00e59b]/25">
              ⚡
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2 justify-center sm:justify-start">
                Pricing & Resource Allocation
                <span className={`text-xs px-2.5 py-1 rounded-full font-sans font-bold tracking-wider uppercase inline-block
                  ${subscription.tier === 'studio' ? 'bg-[#00e59b]/25 text-[#00e59b] border border-[#00e59b]/40' : ''}
                  ${subscription.tier === 'creator' ? 'bg-[#00e59b]/20 text-[#00e59b] border border-[#00e59b]/35' : ''}
                  ${subscription.tier === 'free' ? 'bg-slate-800 text-slate-400 border border-slate-700' : ''}
                `}>
                  {subscription.planName}
                </span>
              </h2>
              <p className="text-sm font-sans text-slate-400 mt-1">Workspace Billing Contact: <span className="text-slate-200">willcruzdesigner@gmail.com</span></p>
            </div>
          </div>
          <p className="text-slate-400 text-sm max-w-xl leading-relaxed">
            We balance active rendering capabilities through secure subscription tiers. Upgrade your current plan or buy top-ups below to run ultra-fast high-detail HD outputs, batch commands, and store unlimited avatars.
          </p>
        </div>

        {/* Right Side: Big Credits Token Ring */}
        <div className="bg-slate-900/60 p-6 rounded-2xl border border-slate-800 text-center space-y-3 shrink-0 w-full md:w-auto min-w-[200px]">
          <span className="text-xs font-sans text-slate-500 uppercase tracking-widest block">Available Image Credits</span>
          <div className="flex items-baseline justify-center gap-1.5 font-sans font-semibold">
            <span className="text-4xl font-extrabold text-[#00e59b] tracking-tight animate-pulse">
              {subscription.creditsRemaining}
            </span>
            <span className="text-slate-500 text-sm">/ {subscription.creditsLimit} total</span>
          </div>
          <div className="w-full bg-slate-850 h-1.5 rounded-full overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-[#00e59b] to-[#05cc47] rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, (subscription.creditsRemaining / subscription.creditsLimit) * 100)}%` }}
            />
          </div>
          
          <div className="flex gap-2 justify-center pt-2">
            <button 
              onClick={handleRequestTrialBoost}
              className="text-[10px] font-sans font-bold tracking-wider bg-[#00e59b]/10 hover:bg-[#00e59b]/15 text-[#00e59b] border border-[#00e59b]/35 px-2.5 py-1 rounded-md transition-all uppercase"
            >
              🎁 Collect Trial +20 Credits
            </button>
          </div>
        </div>
      </div>

      {/* 2. Sub-Tab Navigation Bar */}
      <div className="flex border-b border-slate-800">
        <button 
          onClick={() => setActiveSubTab('overview')}
          className={`px-6 py-3 text-sm font-semibold tracking-wide border-b-2 transition-all cursor-pointer ${activeSubTab === 'overview' ? 'border-[#00e59b] text-[#00e59b]' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
        >
          Plans & Add-Ons Overview
        </button>
        <button 
          onClick={() => setActiveSubTab('billing')}
          className={`px-6 py-3 text-sm font-semibold tracking-wide border-b-2 transition-all cursor-pointer ${activeSubTab === 'billing' ? 'border-[#00e59b] text-[#00e59b]' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
        >
          Payment Invoices & Receipts
        </button>
        <button 
          onClick={() => setActiveSubTab('transactions')}
          className={`px-6 py-3 text-sm font-semibold tracking-wide border-b-2 transition-all cursor-pointer ${activeSubTab === 'transactions' ? 'border-[#00e59b] text-[#00e59b]' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
        >
          Credits Usage Logs
        </button>
      </div>

      {/* 3. Render Dashboard Tabs */}
      {activeSubTab === 'overview' && (
        <div className="space-y-8">
          
          {/* A. Grid of Core Billing Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* Storage Meter Card */}
            <div className="bg-slate-800/40 p-6 rounded-2xl border border-slate-700/50 space-y-4 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-slate-400 text-xs font-mono uppercase tracking-widest">
                  <span>Library Storage Space</span>
                  <span className="text-slate-500">Tier Cap</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold tracking-tight text-white">{avatarsCount}</span>
                  <span className="text-slate-500">/</span>
                  <span className="text-slate-400 font-mono text-sm">
                    {storageLimit === Infinity ? 'Unlimited' : `${storageLimit} slots`}
                  </span>
                </div>
              </div>
              
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono text-slate-500">
                  <span>Usage Rate</span>
                  <span>{storageLimit === Infinity ? '0%' : `${Math.round(storagePercentage)}%`}</span>
                </div>
                <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-[#00e59b] rounded-full transition-all duration-350"
                    style={{ width: `${storagePercentage}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Model Generation Cost Spec Card */}
            <div className="bg-slate-800/40 p-6 rounded-2xl border border-slate-700/50 space-y-4 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex justify-between text-slate-400 text-xs font-mono uppercase tracking-widest">
                  <span>Active pipeline model</span>
                  <span className="text-emerald-400 text-[10px] bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.5 rounded-full">ACTIVE</span>
                </div>
                <div className="text-lg font-bold tracking-tight text-white font-mono break-all leading-snug">
                  {selectedModel}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between pt-2 border-t border-slate-700/40">
                  <span className="text-xs text-slate-400 font-medium">Generation Weight:</span>
                  <span className="text-sm font-bold font-mono text-[#00e59b] bg-[#00e59b]/10 px-2 py-1 rounded">
                    {selectedModel === 'google/nano-banana-2-hd' ? '20 credits' : '10 credits'}
                  </span>
                </div>
                
                {selectedModel === 'google/nano-banana-2' ? (
                  <button
                    onClick={() => {
                      if (subscription.tier === 'free') {
                        alert('HD Image Generation model is locked on the Free plan. Please upgrade to a Premium plan to unlock.');
                      } else {
                        actions.selectModel('google/nano-banana-2-hd');
                      }
                    }}
                    className="w-full bg-[#00e59b]/10 hover:bg-[#00e59b]/20 text-[#00e59b] border border-[#00e59b]/35 py-1.5 rounded text-[10px] font-mono font-bold tracking-wide uppercase transition cursor-pointer"
                  >
                    🚀 Switch to HD Model
                  </button>
                ) : (
                  <button
                    onClick={() => actions.selectModel('google/nano-banana-2')}
                    className="w-full bg-slate-900 hover:bg-slate-800 text-slate-350 border border-slate-750 py-1.5 rounded text-[10px] font-mono font-bold tracking-wide uppercase transition cursor-pointer"
                  >
                    ⬇️ Switch to Standard Model
                  </button>
                )}
              </div>
            </div>

            {/* Next Refill Cycles Card */}
            <div className="bg-slate-800/40 p-6 rounded-2xl border border-slate-700/50 space-y-4 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="text-slate-450 text-xs font-mono uppercase tracking-widest">
                  Next Quota billing Refill
                </div>
                <div className="text-2xl font-bold tracking-tight text-white">
                  30 Days Refill Cycle
                </div>
                <p className="text-xs text-slate-400 font-mono">
                  Refill date: {new Date(subscription.expiresAt).toLocaleDateString()} (Auto-charging)
                </p>
              </div>

              <div className="text-xs text-slate-450 italic bg-slate-900/30 px-3 py-2 rounded-lg border border-slate-800">
                Refills automatically. Upgrading a tier tops up balance instantly.
              </div>
            </div>
          </div>

          {/* B. Dynamic High-Quality SVG Visual Spending Line-Graph */}
          <div className="bg-slate-850/35 border border-slate-800/80 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold tracking-wide text-white uppercase font-mono">Weekly Credit consumption Trend</h4>
                <p className="text-xs text-slate-400 font-medium">Visual log tracking quota token combustion rate</p>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#00e59b]" />
                  Generation Items
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#05cc47] opacity-50" />
                  Average Costs Rate (15/day)
                </span>
              </div>
            </div>

            {/* Custom Interactive SVG Graph (Craftsmanship design over defaults) */}
            <div className="w-full h-44 relative bg-slate-900/40 rounded-xl border border-slate-800 p-2 overflow-hidden">
              <svg className="w-full h-full" viewBox="0 0 700 150" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="glowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00e59b" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#00e59b" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                
                {/* Grid Gridlines */}
                {[25, 50, 75, 100, 125].map((y, i) => (
                  <line 
                    key={i} 
                    x1="0" y1={y} x2="700" y2={y} 
                    stroke="#1e293b" strokeWidth="1" strokeDasharray="3 3" 
                  />
                ))}

                {/* Sub-areas & fill */}
                <path 
                  d={areaPath} 
                  fill="url(#glowGrad)" 
                />

                {/* Main Trend Line path */}
                <path 
                  d={linePath} 
                  fill="none" 
                  stroke="#05cc47" 
                  strokeWidth="3.5" 
                  strokeLinecap="round" 
                />

                {/* Average Benchmark Line */}
                <line x1="50" y1="90" x2="650" y2="90" stroke="#475569" strokeWidth="1" strokeDasharray="5 5" opacity="0.6"/>

                {/* Points / Circles */}
                {chartData.map((pt, i) => (
                  <g key={i}>
                    <circle 
                      cx={pt.x} cy={pt.y} r="5" 
                      fill="#00e59b" 
                      stroke="#0f172a" 
                      strokeWidth="2.5" 
                      className="cursor-pointer hover:scale-150 hover:fill-emerald-300 transition-transform"
                    />
                    
                    {/* Tooltip text above vertices */}
                    <text x={pt.x} y={pt.y - 12} fill="#94a3b8" fontSize="9" fontFamily="monospace" textAnchor="middle">
                      {pt.v}cr
                    </text>
                    
                    {/* Tick Label on bottom axis */}
                    <text x={pt.x} y="145" fill="#475569" fontSize="10" fontFamily="monospace" textAnchor="middle">
                      {pt.l}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#00e59b] bg-emerald-950/20 px-3 py-2 border border-emerald-900/30 rounded-lg">
              <span>ℹ️</span>
              <p>{peakDayInfo}</p>
            </div>
          </div>

          {/* C. Pricing Matrix Card Deck / Interactive Portal */}
          <div className="space-y-6 pt-4">
            <div>
              <h3 className="text-lg font-bold text-white tracking-tight">Active Studios Subscriptions</h3>
              <p className="text-xs text-slate-400">Choose a production tier suited to your dynamic scaling demands. Instantly unlocks credit quotas and limits.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* PLAN 1: Free Starter */}
              <div className={`p-6 rounded-2xl border flex flex-col justify-between gap-6 transition-all relative overflow-hidden
                ${subscription.tier === 'free' ? 'bg-slate-900/60 border-[#00e59b]/80 shadow-2xl ring-1 ring-[#00e59b]/35' : 'bg-slate-800/25 border-slate-800 hover:border-slate-700/60'}`}
              >
                {subscription.tier === 'free' && (
                  <span className="absolute top-3 right-3 text-[10px] font-mono tracking-widest bg-[#00e59b]/20 text-[#00e59b] border border-[#00e59b]/40 px-2.5 py-0.5 rounded-full font-bold uppercase">Active</span>
                )}
                
                <div className="space-y-4">
                  <div className="space-y-1">
                    <span className="text-xs font-mono font-bold text-slate-450 uppercase tracking-widest">Starter Tier</span>
                    <h4 className="text-xl font-bold text-white">Free Plan</h4>
                    <p className="text-xs text-slate-400">Casual character forging with standard specifications.</p>
                  </div>

                  <div className="flex items-baseline gap-1 pt-2">
                    <span className="text-3xl font-extrabold text-white font-mono">$0</span>
                    <span className="text-slate-500 text-xs">/ month</span>
                  </div>

                  {/* Benefit checklists */}
                  <ul className="space-y-2 text-xs text-slate-300 border-t border-slate-700/40 pt-4">
                    <li className="flex items-center gap-2">
                      <span className="text-emerald-400">✓</span> 50 Credits Refill Monthly
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-emerald-400">✓</span> Standard model processing
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-emerald-400">✓</span> Max 10 library avatar slots
                    </li>
                    <li className="flex items-center gap-2 text-slate-500 line-through">
                      <span>✕</span> Premium HD model access
                    </li>
                    <li className="flex items-center gap-2 text-slate-500 line-through">
                      <span>✕</span> Unlimited collection space
                    </li>
                  </ul>
                </div>

                <Button 
                  onClick={() => handlePlanClick('free', 'Free Starter', 0)}
                  variant={subscription.tier === 'free' ? 'secondary' : 'primary'}
                  disabled={subscription.tier === 'free'}
                  className="w-full text-xs font-mono py-2.5"
                >
                  {subscription.tier === 'free' ? 'Currently Running' : 'Downgrade to Free'}
                </Button>
              </div>

              {/* PLAN 2: Premium Creator */}
              <div className={`p-6 rounded-2xl border flex flex-col justify-between gap-6 transition-all relative overflow-hidden
                ${subscription.tier === 'creator' ? 'bg-slate-900/60 border-[#00e59b]/80 shadow-2xl ring-1 ring-[#00e59b]/35' : 'bg-slate-800/25 border-slate-850 hover:border-slate-800/60'}`}
              >
                {subscription.tier === 'creator' && (
                  <span className="absolute top-3 right-3 text-[10px] font-mono tracking-widest bg-[#00e59b]/25 text-[#00e59b] border border-[#00e59b]/50 px-2.5 py-0.5 rounded-full font-bold uppercase">Active</span>
                )}
                <div className="absolute -top-10 -right-10 w-28 h-28 bg-[#00e59b]/10 blur-xl rounded-full pointer-events-none" />
                
                <div className="space-y-4">
                  <div className="space-y-1">
                    <span className="text-xs font-mono font-bold text-[#00e59b] uppercase tracking-widest font-mono">Best Value</span>
                    <h4 className="text-xl font-bold text-white flex items-center gap-1.5">
                      Premium Creator
                      <span className="text-[9px] font-mono leading-none bg-[#00e59b] text-white font-bold px-1.5 py-0.5 rounded uppercase">PRO</span>
                    </h4>
                    <p className="text-xs text-slate-400">Designed for artists executing complex trait combinations.</p>
                  </div>

                  <div className="flex items-baseline gap-1 pt-2">
                    <span className="text-3xl font-extrabold text-white font-mono">$19</span>
                    <span className="text-slate-500 text-xs">/ month</span>
                  </div>

                  {/* Benefit checklists */}
                  <ul className="space-y-2 text-xs text-slate-300 border-t border-slate-700/40 pt-4">
                    <li className="flex items-center gap-2">
                      <span className="text-[#00e59b]">✓</span> <strong>250 Credits Refill Monthly</strong>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-[#00e59b]">✓</span> <strong>HD Image Generation Model</strong>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-[#00e59b]">✓</span> 100 Library avatar slots scale
                    </li>
                    <li className="flex items-center gap-2 font-semibold">
                      <span className="text-[#00e59b]">✓</span> Batch processing loops (max 10)
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-[#00e59b]">✓</span> Expedited prompt processing queue
                    </li>
                  </ul>
                </div>

                <Button 
                  onClick={() => handlePlanClick('creator', 'Premium Creator', 19)}
                  variant={subscription.tier === 'creator' ? 'secondary' : 'primary'}
                  className="w-full text-xs font-mono py-2.5"
                >
                  {subscription.tier === 'creator' ? 'Currently Running' : (subscription.tier === 'studio' ? 'Downgrade to Creator' : 'Upgrade to Creator')}
                </Button>
              </div>

              {/* PLAN 3: Studio / Pro */}
              <div className={`p-6 rounded-2xl border flex flex-col justify-between gap-6 transition-all relative overflow-hidden
                ${subscription.tier === 'studio' ? 'bg-slate-900/60 border-[#00e59b]/80 shadow-2xl ring-1 ring-[#00e59b]/35' : 'bg-slate-800/25 border-slate-850 hover:border-slate-800/60'}`}
              >
                {subscription.tier === 'studio' && (
                  <span className="absolute top-3 right-3 text-[10px] font-mono tracking-widest bg-[#00e59b]/20 text-[#00e59b] border border-[#00e59b]/40 px-2.5 py-0.5 rounded-full font-bold uppercase">Active</span>
                )}
                
                <div className="space-y-4">
                  <div className="space-y-1">
                    <span className="text-xs font-mono font-bold text-[#00e59b] uppercase tracking-widest font-mono">Enterprise spec</span>
                    <h4 className="text-xl font-bold text-white">Pro Studio</h4>
                    <p className="text-xs text-slate-400">High frequency queues and infinite production assets.</p>
                  </div>

                  <div className="flex items-baseline gap-1 pt-2">
                    <span className="text-3xl font-extrabold text-white font-mono">$49</span>
                    <span className="text-slate-500 text-xs">/ month</span>
                  </div>

                  {/* Benefit checklists */}
                  <ul className="space-y-2 text-xs text-slate-300 border-t border-slate-700/40 pt-4">
                    <li className="flex items-center gap-2 animate-pulse font-bold text-[#00e59b]">
                      <span className="text-[#00e59b]">⚡</span> 1,200 Credits Refill Monthly
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-[#00e59b]">✓</span> Uncapped HD model generation
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-[#00e59b]">✓</span> <strong>Unlimited library storage slots</strong>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-[#00e59b]">✓</span> Batch processing loops (max 30)
                    </li>
                    <li className="flex items-center gap-2 font-semibold">
                      <span className="text-[#00e59b]">✓</span> Commercial use assets licensing
                    </li>
                  </ul>
                </div>

                <Button 
                  onClick={() => handlePlanClick('studio', 'Pro Studio', 49)}
                  variant={subscription.tier === 'studio' ? 'secondary' : 'primary'}
                  disabled={subscription.tier === 'studio'}
                  className="w-full text-xs font-mono py-2.5"
                >
                  {subscription.tier === 'studio' ? 'Currently Running' : 'Upgrade to Studio'}
                </Button>
              </div>
            </div>
          </div>

          {/* D. Quick credit top-ups packs */}
          <div className="bg-slate-800/15 border border-slate-800 p-6 rounded-2xl space-y-4">
            <div>
              <h3 className="text-sm font-semibold tracking-wide text-white uppercase font-mono">Credit Balance Token Micro-boosts</h3>
              <p className="text-xs text-slate-450">Ran out of monthly limits? Instantly scale up your capacity without changing your monthly base tier.</p>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <div className="bg-slate-900/40 border border-slate-800 p-4 rounded-xl flex-1 flex flex-row items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                    🪙 Mini Boost Pack
                    <span className="text-[10px] font-mono bg-slate-800 border border-slate-750 px-1 rounded text-slate-300">+50 tokens</span>
                  </h4>
                  <p className="text-xs text-slate-450 mt-1">Refills 5 more standard generations instantly.</p>
                </div>
                <Button 
                  onClick={() => handleTopupClick(50, 4.99, "Mini Credits Upgrade (+50 Tokens)")}
                  className="text-xs py-2 px-3 font-mono"
                >
                  Buy for $4.99
                </Button>
              </div>

              <div className="bg-slate-900/40 border border-slate-800 p-4 rounded-xl flex-1 flex flex-row items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                    💎 Mega Boost Pack
                    <span className="text-[10px] font-mono bg-[#00e59b]/10 border border-[#00e59b]/20 px-1 rounded text-[#00e59b]">+150 tokens</span>
                  </h4>
                  <p className="text-xs text-slate-450 mt-1">Refills 15 more standard generations instantly.</p>
                </div>
                <Button 
                  onClick={() => handleTopupClick(150, 9.99, "Mega Credits Upgrade (+150 Tokens)")}
                  className="text-xs py-2 px-3 font-mono"
                >
                  Buy for $9.99
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Audit Logs tab */}
      {activeSubTab === 'transactions' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-white tracking-tight">Credits Consumption Ledger</h3>
              <p className="text-xs text-slate-400">An immutable chronological timeline recording API operations, token consumption weights, and status logs.</p>
            </div>
            
            <button 
              onClick={actions.resetToDefaults}
              className="text-xs text-red-400 hover:text-red-300 underline font-mono cursor-pointer"
            >
              Reset SaaS Database Defaults
            </button>
          </div>

          <div className="bg-slate-900/40 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] font-mono text-slate-400 tracking-wider uppercase bg-slate-950/20">
                    <th className="p-4 pl-6">Reference ID</th>
                    <th className="p-4">Timestamp</th>
                    <th className="p-4">Operation type</th>
                    <th className="p-4">Deduction amount</th>
                    <th className="p-4">Description / Prompt core</th>
                    <th className="p-4 pr-6 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850/60 text-xs">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-800/20 transition-colors">
                      <td className="p-4 pl-6 font-mono text-slate-500 select-all">{tx.id}</td>
                      <td className="p-4 font-mono text-slate-400">{new Date(tx.timestamp).toLocaleString()}</td>
                      <td className="p-4 font-semibold uppercase tracking-wider text-[10px]">
                        <span className={`px-2 py-0.5 rounded font-mono
                          ${tx.type === 'generation' ? 'bg-[#00e59b]/15 text-[#00e59b]' : ''}
                          ${tx.type === 'edit' ? 'bg-amber-500/15 text-amber-300' : ''}
                          ${tx.type === 'batch' ? 'bg-[#00e59b]/15 text-[#00e59b]' : ''}
                          ${tx.type === 'upgrade' || tx.type === 'purchase' ? 'bg-emerald-500/15 text-emerald-300' : ''}
                        `}>
                          {tx.type}
                        </span>
                      </td>
                      <td className={`p-4 font-bold font-mono ${tx.creditsDeducted > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                        {tx.creditsDeducted > 0 ? `-${tx.creditsDeducted}` : `+${Math.abs(tx.creditsDeducted)}`} cr
                      </td>
                      <td className="p-4 max-w-xs truncate text-slate-300 italic">{tx.details}</td>
                      <td className="p-4 pr-6 text-right font-mono">
                        <span className="inline-flex items-center gap-1.5 text-[10px] uppercase font-bold text-emerald-400 bg-emerald-500/5 px-2 py-0.5 rounded-full border border-emerald-500/25">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          {tx.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Billings Tab */}
      {activeSubTab === 'billing' && (
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-bold text-white tracking-tight">Billing Portal Receipts</h3>
            <p className="text-xs text-slate-400">Download, audit, and retrieve active invoices and recurring statement transactions processed from NanoBanana Inc.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-slate-800/20 p-5 rounded-xl border border-slate-850 flex flex-col justify-between">
              <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Active Stripe customer token</span>
              <span className="text-sm font-mono font-bold text-slate-200 block mt-2 select-all">cus_Rf9XkBananaBllng77</span>
              <div className="text-[10px] text-[#00e59b] mt-4 leading-relaxed bg-emerald-950/20 p-2.5 rounded border border-emerald-900/30">
                ⚡ Linked to visa payment ending in **** 4242
              </div>
            </div>

            <div className="bg-slate-800/20 p-5 rounded-xl border border-slate-850 flex flex-col justify-between">
              <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Aggregate spent of accounts</span>
              <span className="text-xl font-bold font-mono text-white block mt-2">
                ${invoices.reduce((acc, inv) => acc + inv.amount, 0).toFixed(2)} USD
              </span>
              <div className="text-[10px] text-slate-400 mt-4">
                Includes monthly sub and credit boosts.
              </div>
            </div>

            <div className="bg-slate-800/20 p-5 rounded-xl border border-slate-850 flex flex-col justify-between">
              <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Refilling subscription setup</span>
              <span className="text-sm font-bold text-white block mt-2">
                {subscription.autoRenew ? '✓ ENABLED (Monthly Auto-Pay)' : '✕ DISABLED'}
              </span>
              <button 
                onClick={() => {
                  setStripeStatus("Stripe Sandbox portal verified ✓ (Simulated)");
                  setTimeout(() => {
                    setStripeStatus("Access Stripe Portal config (external link)");
                  }, 2500);
                }}
                className="text-[10px] text-[#00e59b] font-semibold underline hover:text-[#00e59b] text-left mt-4 block"
              >
                {stripeStatus}
              </button>
            </div>
          </div>

          {/* Table of Invoices */}
          <div className="bg-slate-900/40 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-950/10">
              <span className="text-xs font-mono font-bold text-slate-350 uppercase">Invoice statement references</span>
              <span className="text-xs font-mono text-slate-500">{invoices.length} references found</span>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] font-mono text-slate-400 tracking-wider uppercase bg-slate-950/20">
                    <th className="p-4 pl-6">Receipt ID</th>
                    <th className="p-4">Paid on date</th>
                    <th className="p-4">Purchased description</th>
                    <th className="p-4">Settled currency</th>
                    <th className="p-4">Charged amount</th>
                    <th className="p-4 pr-6 text-right">PDF File Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850/60 text-xs">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-800/20 transition-colors">
                      <td className="p-4 pl-6 font-mono text-slate-500 select-all">{inv.id}</td>
                      <td className="p-4 font-mono text-slate-400">{new Date(inv.date).toLocaleDateString()}</td>
                      <td className="p-4 font-semibold text-slate-200">{inv.planName}</td>
                      <td className="p-4 font-mono text-slate-450 uppercase">USD</td>
                      <td className="p-4 font-bold text-white font-mono">${inv.amount.toFixed(2)}</td>
                      <td className="p-4 pr-6 text-right">
                        <button 
                          onClick={() => {
                            const blobText = `Receipt references ID: ${inv.id}\nStatement Date: ${new Date(inv.date).toLocaleString()}\nNanoBanana Inc.\nDescription: ${inv.planName}\nCharged Amount: $${inv.amount.toFixed(2)} USD\nStatus: STRIPE_PAID_SUCCESS\n`;
                            const blob = new Blob([blobText], { type: 'text/plain' });
                            const url = URL.createObjectURL(blob);
                            const link = document.createElement('a');
                            link.href = url;
                            link.download = `NanoBanana_Receipt_${inv.id}.txt`;
                            link.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="text-xs font-semibold text-[#00e59b] hover:text-emerald-300 font-mono transition-colors underline flex items-center gap-1 justify-end ml-auto"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                          Download Invoice
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. HIGH-FIDELITY CHECKOUT OVERLAY (CONFIRMATION AND SECURE PAY) */}
      <Modal 
        isOpen={isCheckoutOpen} 
        onClose={() => checkoutStep !== 'processing' && setIsCheckoutOpen(false)} 
        title="Secured Billing Portal Integration"
      >
        <div className="p-6 space-y-6">
          {checkoutStep === 'details' && checkoutTarget && (
            <div className="space-y-6 animate-scale-in">
              {/* Product Info Description */}
              <div className="bg-slate-900 p-4 rounded-xl border border-slate-800 flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block">Item details</span>
                  <strong className="text-white text-base font-semibold">{checkoutTarget.name}</strong>
                  <p className="text-xs text-slate-400 mt-0.5">Recurring trial validation with Stripe API gateway</p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block">Total due</span>
                  <strong className="text-[#00e59b] text-xl font-bold font-mono">${checkoutTarget.cost.toFixed(2)}</strong>
                </div>
              </div>

              {/* Secure Credit Card Fields Form */}
              <div className="space-y-4">
                <span className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider block border-b border-slate-800 pb-2">Secured Stripe Payment Card Details</span>
                
                {/* Holder Name */}
                <div className="space-y-2">
                  <label className="text-xs font-mono text-slate-450 uppercase block">Holder name</label>
                  <input 
                    type="text"
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    placeholder="E.g., WILL CRUZ"
                    className="w-full bg-slate-950 border border-slate-750 rounded-lg py-2.5 px-4 text-sm font-semibold tracking-wide text-white focus:ring-1 focus:ring-[#00e59b] outline-none placeholder-slate-700 transition"
                  />
                </div>

                {/* Card Number */}
                <div className="space-y-2">
                  <label className="text-xs font-mono text-slate-450 uppercase block">Credit card number</label>
                  <div className="relative">
                    <input 
                      type="text"
                      value={cardNumber}
                      onChange={handleCardNumberChange}
                      placeholder="4242 4242 4242 4242"
                      className="w-full bg-slate-950 border border-slate-755 rounded-lg py-2.5 px-4 pl-11 text-sm font-bold tracking-widest text-[#00e59b] font-mono focus:ring-1 focus:ring-[#00e59b] outline-none placeholder-slate-700 transition"
                    />
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 block text-slate-500 text-sm">💳</span>
                  </div>
                </div>

                {/* Grid: Expiration and CVC */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-mono text-slate-450 uppercase block">Expiration (MM/YY)</label>
                    <input 
                      type="text"
                      value={cardExpiry}
                      onChange={handleExpiryChange}
                      placeholder="12/28"
                      className="w-full bg-slate-950 border border-slate-750 rounded-lg py-2.5 px-4 text-sm font-bold tracking-widest text-center text-slate-200 font-mono focus:ring-1 focus:ring-[#00e59b] outline-none placeholder-slate-700 transition"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-mono text-slate-450 uppercase block">Secure CVC</label>
                    <input 
                      type="password"
                      value={cardCvc}
                      onChange={handleCvcChange}
                      placeholder="***"
                      className="w-full bg-slate-950 border border-slate-750 rounded-lg py-2.5 px-4 text-sm font-bold tracking-widest text-center text-slate-200 font-mono focus:ring-1 focus:ring-[#00e59b] outline-none placeholder-slate-700 transition"
                    />
                  </div>
                </div>
              </div>

              {paymentError && (
                <div className="bg-red-950/40 border border-red-500/30 text-red-200 px-4 py-2 rounded-lg text-xs font-mono text-left">
                  ⚠️ {paymentError}
                </div>
              )}

              {/* Secure Notice lock block */}
              <div className="flex gap-2.5 bg-slate-900/50 p-3 rounded-lg border border-slate-800 text-xs text-slate-400">
                <span className="text-[#00e59b] text-sm">🔒</span>
                <div>
                  <strong>SSL Secured 256-bit Stripe Protocol</strong>
                  <p className="mt-0.5 opacity-80 leading-relaxed">Payments are sandbox simulated. No physical balance is charged. Dynamic token bounds update instantly.</p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex justify-end gap-3 pt-2">
                <button 
                  onClick={() => setIsCheckoutOpen(false)}
                  className="px-4 py-2 text-xs font-bold font-mono tracking-wide uppercase border border-slate-800 hover:border-slate-700 rounded-lg text-slate-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleExecutePayment}
                  disabled={!cardNumber || !cardExpiry || !cardCvc || !cardName}
                  className="px-5 py-2.5 text-xs font-bold font-mono tracking-wide uppercase bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-600 rounded-lg text-white transition-all shadow-lg shadow-emerald-950/20"
                >
                  Confirm Secure payment
                </button>
              </div>
            </div>
          )}

          {/* Processing Loading Stage */}
          {checkoutStep === 'processing' && (
            <div className="py-12 flex flex-col items-center justify-center space-y-6 text-center animate-pulse">
              <div className="w-16 h-16 rounded-full border-4 border-[#00e59b]/30 border-t-[#00e59b] animate-spin" />
              <div className="space-y-1.5">
                <h4 className="text-sm font-bold text-white uppercase font-mono tracking-wider">Authorizing Transaction</h4>
                <p className="text-sm font-mono text-[#00e59b]">{processingMessage}</p>
              </div>
              <p className="text-[10px] text-slate-500 leading-normal max-w-sm">
                Bypassing active financial sandbox routing. Do not close this browser modal.
              </p>
            </div>
          )}

          {/* Success Celebratory Stage */}
          {checkoutStep === 'success' && checkoutTarget && (
            <div className="py-8 text-center space-y-6 animate-scale-in">
              <div className="w-20 h-20 rounded-full bg-emerald-500/10 border-2 border-emerald-500 mx-auto flex items-center justify-center text-3xl animate-bounce">
                🎉
              </div>
              
              <div className="space-y-2">
                <h3 className="text-2xl font-extrabold text-white tracking-tight">Payment Settled Successfully!</h3>
                <p className="text-sm text-slate-300 max-w-md mx-auto">
                  Your billing statement cleared instantly. NanoBanana SaaS state updated. Your active credit tokens have been adjusted successfully.
                </p>
              </div>

              {/* Display confirmation specs */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 max-w-sm mx-auto text-left divide-y divide-slate-800/60 font-mono text-xs">
                <div className="pb-2 flex justify-between">
                  <span className="text-slate-500">Method:</span>
                  <span className="text-slate-300">Stripe simulated checkout</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Recipient:</span>
                  <span className="text-slate-300">NanoBanana Inc.</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Item:</span>
                  <span className="text-[#00e59b] font-semibold">{checkoutTarget.name}</span>
                </div>
                <div className="pt-2 flex justify-between">
                  <span className="text-slate-500">Amount Paid:</span>
                  <span className="text-emerald-400 font-bold">${checkoutTarget.cost.toFixed(2)} USD</span>
                </div>
              </div>

              <div className="pt-4 max-w-sm mx-auto">
                <Button 
                  onClick={() => setIsCheckoutOpen(false)}
                  className="w-full font-mono py-2.5 text-xs font-semibold"
                >
                  Return to Studio
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

    </div>
  );
};
