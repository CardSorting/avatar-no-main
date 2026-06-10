import React, { useState } from 'react';
import { 
  Building2, 
  Mail, 
  Workflow, 
  Sparkles, 
  Check, 
  ArrowRight, 
  ArrowLeft,
  CreditCard,
  Lock,
  Cpu,
  Smile
} from 'lucide-react';
import { SubscriptionTier } from '@/src/domain/models/UserProfile';
import { auth, db } from '../../src/infrastructure/firebase';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { createUserProfile, loadWorkspaceProfile } from '../../src/infrastructure/userProfile';


interface OnboardingFlowProps {
  initialTier: SubscriptionTier;
  initialIsSigningIn?: boolean;
  onComplete: (data: {
    workspaceName: string;
    email: string;
    tier: SubscriptionTier;
    stylePreset: string;
    cardDetails?: {
      number: string;
      holder: string;
    };
  }) => void;
  onCancel: () => void;
}

const defaultSubscription = (tier: SubscriptionTier) => {
  const plan =
    tier === 'studio'
      ? { planName: 'Pro Studio', creditsLimit: 1200, priceMonthly: 49 }
      : tier === 'creator'
        ? { planName: 'Premium Creator', creditsLimit: 250, priceMonthly: 19 }
        : { planName: 'Free Starter', creditsLimit: 50, priceMonthly: 0 };

  return {
    tier,
    planName: plan.planName,
    creditsRemaining: plan.creditsLimit,
    creditsLimit: plan.creditsLimit,
    priceMonthly: plan.priceMonthly,
    status: 'active',
    expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    autoRenew: true,
  };
};

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ 
  initialTier, 
  initialIsSigningIn = false,
  onComplete,
  onCancel
}) => {
  // Wizard steps: 1 = Profile setup, 2 = Preset Choice, 3 = Stripe Billing (for creator/studio), 4 = Booting
  const [step, setStep] = useState<number>(1);
  const [selectedTier, setSelectedTier] = useState<SubscriptionTier>(initialTier);
  
  // Form values
  const [workspaceName, setWorkspaceName] = useState('Cruz Studio');
  const [email, setEmail] = useState('will@cruz.design');
  const [purpose, setPurpose] = useState('Visual Content Creator');
  const [stylePreset, setStylePreset] = useState('cyberpunk');
  const [password, setPassword] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(initialIsSigningIn);

  React.useEffect(() => {
    setIsSigningIn(initialIsSigningIn);
  }, [initialIsSigningIn]);

  const [isLostPassword, setIsLostPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const [authError, setAuthError] = useState<string | null>(null);

  // CC values
  const [cardName, setCardName] = useState('WILL CRUZ');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExpiry, setCardExpiry] = useState('08/29');
  const [cardCvc, setCardCvc] = useState('443');

  // Loading simulation state
  const [bootProgress, setBootProgress] = useState(0);
  const [bootMessage, setBootMessage] = useState('Configuring Cloud Run limits...');
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const handleNextStep = () => {
    if (step === 1) {
      if (password.length < 6) {
        setAuthError("Password must be at least 6 characters.");
        return;
      }
      setAuthError(null);
      setStep(2);
    } else if (step === 2) {
      if (selectedTier === 'free') {
        initiateBoot();
      } else {
        setStep(3);
      }
    } else if (step === 3) {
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
      initiateBoot();
    }
  };

  const initiateBoot = () => {
    setStep(4);
    setAuthError(null);
    // Simulate setup processes
    const steps = [
      { prg: 20, msg: 'Preparing showroom space handles...' },
      { prg: 45, msg: 'Connecting to galx.ai social style showroom grid...' },
      { prg: 70, msg: 'Synchronizing OpenRouter visual rendering pipelines...' },
      { prg: 90, msg: 'Provisioning initial token credits to your workspace...' },
      { prg: 100, msg: 'Creator handle secured! Transitioning to private creator Dashboard...' }
    ];

    let index = 0;
    const interval = setInterval(async () => {
      if (index < steps.length - 1) {
        setBootProgress(steps[index].prg);
        setBootMessage(steps[index].msg);
        index++;
      } else {
        clearInterval(interval);
        try {
          // Register Firebase User
          const userCredential = await createUserWithEmailAndPassword(auth, email, password);
          const user = userCredential.user;
          await updateProfile(user, { displayName: workspaceName });

          await createUserProfile({
            uid: user.uid,
            workspaceName,
            email: user.email || email,
            purpose,
            stylePreset,
            subscription: defaultSubscription('free'),
          });

          setBootProgress(100);
          setBootMessage(steps[steps.length - 1].msg);

          setTimeout(() => {
            onComplete({
              workspaceName,
              email,
              tier: selectedTier,
              stylePreset,
              cardDetails: selectedTier !== 'free' ? {
                number: cardNumber,
                holder: cardName
              } : undefined
            });
          }, 500);
        } catch (err: any) {
          console.error("Firebase Registration Error:", err);
          setStep(1);
          setAuthError(err.message || "Failed to register account. Please try again.");
        }
      }
    }, 600);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStep(4);
    setAuthError(null);
    setBootProgress(20);
    setBootMessage("Authenticating credentials...");

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      setBootProgress(60);
      setBootMessage("Syncing workspace parameters...");

      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists() && userDoc.data()?.subscription) {
        const profile = await loadWorkspaceProfile(user);
        if (!profile) {
          throw new Error('Profile is missing subscription data.');
        }

        setBootProgress(100);
        setBootMessage('Authorized! Welcome back to the dashboard...');
        setTimeout(() => {
          onComplete(profile);
        }, 500);
      } else {
        const defaultName = user.displayName || email.split('@')[0];
        await createUserProfile({
          uid: user.uid,
          workspaceName: defaultName,
          email: user.email || email,
          stylePreset: 'cyberpunk',
          subscription: defaultSubscription('free'),
        });

        const profile = {
          workspaceName: defaultName,
          email: user.email || email,
          tier: 'free' as SubscriptionTier,
          stylePreset: 'cyberpunk',
        };

        setBootProgress(100);
        setBootMessage("Authorized! Welcome back to the dashboard...");
        setTimeout(() => {
          onComplete(profile);
        }, 500);
      }
    } catch (err: any) {
      console.error("Firebase Sign-in Error:", err);
      setStep(1);
      setAuthError(err.message || "Invalid email or password.");
    }
  };

  const handleGoogleSignIn = async () => {
    setStep(4);
    setAuthError(null);
    setBootProgress(20);
    setBootMessage("Initiating Google Sign-In...");

    try {
      const provider = new GoogleAuthProvider();
      const userCredential = await signInWithPopup(auth, provider);
      const user = userCredential.user;

      setBootProgress(60);
      setBootMessage("Syncing workspace parameters...");

      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists() && userDoc.data()?.subscription) {
        const profile = await loadWorkspaceProfile(user);
        if (!profile) {
          throw new Error('Profile is missing subscription data.');
        }

        setBootProgress(100);
        setBootMessage('Authorized! Welcome back to the dashboard...');
        setTimeout(() => {
          onComplete(profile);
        }, 500);
      } else {
        const defaultName = user.displayName || user.email?.split('@')[0] || 'Creator';
        await createUserProfile({
          uid: user.uid,
          workspaceName: defaultName,
          email: user.email || '',
          stylePreset: 'cyberpunk',
          subscription: defaultSubscription('free'),
        });

        const profile = {
          workspaceName: defaultName,
          email: user.email || '',
          tier: 'free' as SubscriptionTier,
          stylePreset: 'cyberpunk',
        };

        setBootProgress(100);
        setBootMessage("Authorized! Welcome back to the dashboard...");
        setTimeout(() => {
          onComplete(profile);
        }, 500);
      }
    } catch (err: any) {
      console.error("Firebase Google Sign-in Error:", err);
      setStep(1);
      setAuthError(err.message || "Failed to sign in with Google.");
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setResetSent(false);
    setResetError(null);
    try {
      await sendPasswordResetEmail(auth, email);
      setResetSent(true);
    } catch (err: any) {
      console.error("Firebase Password Reset Error:", err);
      setResetError(err.message || "Failed to send reset link. Please check the email address.");
    }
  };

  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.replace(/\s+/g, '').replace(/[^0-9]/gi, '');
    let matches = raw.match(/\d{4,16}/g);
    let match = (matches && matches[0]) || '';
    let parts = [];

    for (let i = 0, len = match.length; i < len; i += 4) {
      parts.push(match.substring(i, i + 4));
    }

    if (parts.length > 0) {
      setCardNumber(parts.join(' '));
    } else {
      setCardNumber(raw);
    }
  };

  return (
    <div className="w-full min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 relative overflow-hidden font-sans">
      
      {/* Background radial spotlights */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-emerald-500/5 blur-[120px] rounded-full pointer-events-none -z-10" />
      <div className="absolute top-0 left-0 right-0 h-[400px] bg-[linear-gradient(to_right,#020617_1px,transparent_1px),linear-gradient(to_bottom,#020617_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none -z-10 opacity-20" />

      {/* Main Glass Centered Card container */}
      <div className="w-full max-w-xl bg-slate-900/90 rounded-3xl border border-slate-800 shadow-2xl p-6 sm:p-10 relative backdrop-blur-xl">
        
        {/* Step dots overlay */}
        {step < 4 && (
          <div className="flex items-center justify-between border-b border-sidebar-divider border-slate-800/80 pb-6 mb-8">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-[#00e59b]/10 border border-[#00e59b]/30 flex items-center justify-center select-none text-xs"><Sparkles className="w-3.5 h-3.5 text-[#00e59b]" /></div>
              <span className="font-mono text-xs text-[#00e59b] font-bold tracking-wider">CREATOR ONboarding FLOW</span>
            </div>
            
            <div className="flex items-center gap-1.5 font-mono text-xs text-slate-500">
              <span className={`${step >= 1 ? 'text-[#00e59b] font-bold' : ''}`}>Handle</span>
              <span>/</span>
              <span className={`${step >= 2 ? 'text-[#00e59b] font-bold' : ''}`}>Preset Style</span>
              {selectedTier !== 'free' && (
                <>
                  <span>/</span>
                  <span className={`${step >= 3 ? 'text-[#00e59b] font-bold' : ''}`}>Checkout</span>
                </>
              )}
            </div>
          </div>
        )}

        {/* STEP 1: profile setups */}
        {step === 1 && (
          <div className="space-y-6 animate-scale-in">
            {isLostPassword ? (
              // LOST PASSWORD LAYOUT
              <>
                <div className="space-y-2">
                  <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">Reset Your Password</h2>
                  <p className="text-xs text-slate-400 leading-normal">
                    Enter your account email below. We'll send you a secure link to reset your studio password.
                  </p>
                </div>

                <form onSubmit={handleForgotPasswordSubmit} className="space-y-4 pt-2">
                  {resetError && (
                    <div className="bg-red-950/40 border border-red-500/30 text-red-200 px-4 py-2.5 rounded-xl text-xs font-mono text-left">
                      ⚠️ {resetError}
                    </div>
                  )}

                  {resetSent && (
                    <div className="bg-emerald-950/40 border border-[#00e59b]/30 text-[#00e59b] px-4 py-2.5 rounded-xl text-xs font-mono text-left">
                      ✨ Reset link sent successfully! Check your inbox for instructions.
                    </div>
                  )}

                  {/* Email Address label */}
                  <div className="space-y-2">
                    <label className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest block">Account Email</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 block text-slate-500"><Mail className="w-4 h-4" /></span>
                      <input 
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-11 pr-4 text-sm font-semibold text-white focus:ring-1 focus:ring-[#00e59b] outline-none transition"
                        placeholder="will@cruz.design"
                        required
                        disabled={resetSent}
                      />
                    </div>
                  </div>

                  {/* Navigation row buttons */}
                  <div className="flex items-center justify-between pt-6 border-t border-slate-800/80">
                    <button 
                      type="button"
                      onClick={() => { setIsLostPassword(false); setResetSent(false); setResetError(null); }}
                      className="text-xs font-bold font-mono tracking-wider text-slate-500 hover:text-slate-350 uppercase transition-colors flex items-center gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to Log In
                    </button>
                    
                    <button 
                      type="submit"
                      disabled={!email.trim() || resetSent}
                      className="bg-[#05cc47] hover:bg-[#00e59b] text-slate-950 font-mono text-xs font-bold py-3 px-6 rounded-xl transition duration-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                    >
                      Send Reset Link <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>
              </>
            ) : isSigningIn ? (
              // SIGN IN LAYOUT
              <>
                <div className="space-y-2">
                  <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">Sign In to Creator Dashboard</h2>
                  <p className="text-xs text-slate-400 leading-normal">
                    Enter your email and password to reload your workspaces, credits, and community posts.
                  </p>
                </div>

                <form onSubmit={handleSignInSubmit} className="space-y-4 pt-2">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="w-full bg-white hover:bg-slate-100 text-slate-900 font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2.5 transition active:scale-95 border border-slate-200"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path fill="#EA4335" d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.68 1.54 14.98 1 12 1 7.35 1 3.37 3.65 1.42 7.55l3.86 2.99C6.2 7.74 8.87 5.04 12 5.04z"/>
                      <path fill="#4285F4" d="M23.49 12.27c0-.81-.07-1.59-.2-2.34H12v4.47h6.46c-.28 1.48-1.12 2.74-2.38 3.58l3.69 2.87c2.16-1.99 3.42-4.92 3.42-8.58z"/>
                      <path fill="#FBBC05" d="M5.28 14.77c-.24-.72-.38-1.5-.38-2.3s.14-1.58.38-2.3L1.42 7.18C.51 9.01 0 11.05 0 13.2s.51 4.19 1.42 6.02l3.86-2.99s.001 0 0 0z"/>
                      <path fill="#34A853" d="M12 23c3.24 0 5.97-1.07 7.96-2.92l-3.69-2.87c-1.1.74-2.52 1.18-4.27 1.18-3.13 0-5.8-2.7-6.72-5.5l-3.86 2.99C3.37 20.35 7.35 23 12 23z"/>
                    </svg>
                    <span>Sign In with Google</span>
                  </button>

                  <div className="flex items-center gap-3 py-1">
                    <div className="h-px bg-slate-800 flex-1" />
                    <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">or email credentials</span>
                    <div className="h-px bg-slate-800 flex-1" />
                  </div>

                  {authError && (
                    <div className="bg-red-950/40 border border-red-500/30 text-red-200 px-4 py-2.5 rounded-xl text-xs font-mono text-left">
                      ⚠️ {authError}
                    </div>
                  )}

                  {/* Email Address label */}
                  <div className="space-y-2">
                    <label className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest block">Account Email</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 block text-slate-500"><Mail className="w-4 h-4" /></span>
                      <input 
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-11 pr-4 text-sm font-semibold text-white focus:ring-1 focus:ring-[#00e59b] outline-none transition"
                        placeholder="will@cruz.design"
                        required
                      />
                    </div>
                  </div>

                  {/* Password label */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest block">Password</label>
                      <button
                        type="button"
                        onClick={() => setIsLostPassword(true)}
                        className="text-[10px] font-mono text-[#00e59b] hover:text-[#05cc47] transition-colors"
                      >
                        Lost Password?
                      </button>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 block text-slate-500"><Lock className="w-4 h-4 text-emerald-500" /></span>
                      <input 
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-11 pr-4 text-sm font-semibold text-white focus:ring-1 focus:ring-[#00e59b] outline-none transition"
                        placeholder="••••••••"
                        required
                      />
                    </div>
                  </div>

                  {/* Navigation row buttons */}
                  <div className="flex items-center justify-between pt-6 border-t border-slate-800/80">
                    <button 
                      type="button"
                      onClick={() => { setIsSigningIn(false); setAuthError(null); }}
                      className="text-xs font-bold font-mono tracking-wider text-slate-500 hover:text-slate-350 uppercase transition-colors"
                    >
                      Need an account? Sign Up
                    </button>
                    
                    <button 
                      type="submit"
                      disabled={!email.trim() || !password.trim()}
                      className="bg-[#05cc47] hover:bg-[#00e59b] text-slate-950 font-mono text-xs font-bold py-3 px-6 rounded-xl transition duration-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                    >
                      Log In to Studio <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>
              </>
            ) : (
              // SIGN UP LAYOUT
              <>
                <div className="space-y-2">
                  <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">Create Your Creator Handle</h2>
                  <p className="text-xs text-slate-400 leading-normal">
                    Set up your public creator profile and credentials to sync your avatars to Firestore, share designs with the feed, and manage your billing plan.
                  </p>
                </div>

                <div className="space-y-4 pt-2">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="w-full bg-white hover:bg-slate-100 text-slate-900 font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2.5 transition active:scale-95 border border-slate-200"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path fill="#EA4335" d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.68 1.54 14.98 1 12 1 7.35 1 3.37 3.65 1.42 7.55l3.86 2.99C6.2 7.74 8.87 5.04 12 5.04z"/>
                      <path fill="#4285F4" d="M23.49 12.27c0-.81-.07-1.59-.2-2.34H12v4.47h6.46c-.28 1.48-1.12 2.74-2.38 3.58l3.69 2.87c2.16-1.99 3.42-4.92 3.42-8.58z"/>
                      <path fill="#FBBC05" d="M5.28 14.77c-.24-.72-.38-1.5-.38-2.3s.14-1.58.38-2.3L1.42 7.18C.51 9.01 0 11.05 0 13.2s.51 4.19 1.42 6.02l3.86-2.99s.001 0 0 0z"/>
                      <path fill="#34A853" d="M12 23c3.24 0 5.97-1.07 7.96-2.92l-3.69-2.87c-1.1.74-2.52 1.18-4.27 1.18-3.13 0-5.8-2.7-6.72-5.5l-3.86 2.99C3.37 20.35 7.35 23 12 23z"/>
                    </svg>
                    <span>Sign Up with Google</span>
                  </button>

                  <div className="flex items-center gap-3 py-1">
                    <div className="h-px bg-slate-800 flex-1" />
                    <span className="text-[10px] font-mono text-slate-550 uppercase tracking-widest">or email credentials</span>
                    <div className="h-px bg-slate-800 flex-1" />
                  </div>

                  {authError && (
                    <div className="bg-red-950/40 border border-red-500/30 text-red-200 px-4 py-2.5 rounded-xl text-xs font-mono text-left">
                      ⚠️ {authError}
                    </div>
                  )}

                  {/* Workspace name label */}
                  <div className="space-y-2">
                    <label className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest block">Studio Profile Name / Handle</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 block text-slate-555"><Smile className="w-4 h-4 text-[#00e59b]" /></span>
                      <input 
                        type="text"
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-750 rounded-xl py-3 pl-11 pr-4 text-sm font-semibold text-white focus:ring-1 focus:ring-[#00e59b] outline-none transition"
                        placeholder="E.g., @Neon_Dreamer"
                        required
                      />
                    </div>
                  </div>

                  {/* Email Address label */}
                  <div className="space-y-2">
                    <label className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest block">Primary Account Email</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 block text-slate-500"><Mail className="w-4 h-4" /></span>
                      <input 
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-755 rounded-xl py-3 pl-11 pr-4 text-sm font-semibold text-white focus:ring-1 focus:ring-[#00e59b] outline-none transition"
                        placeholder="will@cruz.design"
                        required
                      />
                    </div>
                  </div>

                  {/* Password label */}
                  <div className="space-y-2">
                    <label className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest block">Choose Password (Min 6 chars)</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 block text-slate-500"><Lock className="w-4 h-4 text-emerald-500" /></span>
                      <input 
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-755 rounded-xl py-3 pl-11 pr-4 text-sm font-semibold text-white focus:ring-1 focus:ring-[#00e59b] outline-none transition"
                        placeholder="••••••••"
                        required
                      />
                    </div>
                  </div>

                  {/* Purpose and Usage Dropdown */}
                  <div className="space-y-2">
                    <label className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest block">Primary Purpose</label>
                    <select 
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-750 rounded-xl py-3 px-4 text-sm font-semibold text-slate-200 focus:ring-1 focus:ring-[#00e59b] outline-none transition"
                    >
                      <option value="Visual Content Creator">AI Visual Research & Content Creator</option>
                      <option value="Game Developer">Game Designer & Character Illustrator</option>
                      <option value="Visual Designer">Professional Graphic & UI Designer</option>
                      <option value="Hobbyist Explorer">Creative Hobbyist Explorer</option>
                    </select>
                  </div>

                  {/* Subscription Toggle */}
                  <div className="space-y-2 pt-2">
                    <label className="text-xs font-mono font-bold text-slate-400 uppercase tracking-widest block">Plan Package Choice</label>
                    <div className="grid grid-cols-3 gap-3">
                      {([
                        { key: 'free', label: 'Free' },
                        { key: 'creator', label: 'Creator' },
                        { key: 'studio', label: 'Pro Studio' }
                      ] as const).map(item => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setSelectedTier(item.key)}
                          className={`py-3 px-2 text-center rounded-xl font-mono text-[10px] font-bold uppercase tracking-wider border transition
                            ${selectedTier === item.key 
                              ? 'bg-emerald-950/20 border-[#00e59b] text-[#00e59b]' 
                              : 'bg-slate-950 border-slate-800 text-slate-500 hover:border-slate-700 hover:text-slate-350'
                            }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Navigation row buttons */}
                <div className="flex items-center justify-between pt-6 border-t border-slate-800/80">
                  <button 
                    type="button"
                    onClick={() => { setIsSigningIn(true); setAuthError(null); }}
                    className="text-xs font-bold font-mono tracking-wider text-slate-500 hover:text-slate-350 uppercase transition-colors"
                  >
                    Already have account? Log In
                  </button>
                  
                  <button 
                    type="button"
                    onClick={handleNextStep}
                    disabled={!workspaceName.trim() || !email.trim() || !password.trim()}
                    className="bg-[#05cc47] hover:bg-[#00e59b] text-slate-950 font-mono text-xs font-bold py-3 px-6 rounded-xl transition duration-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                  >
                    Configure style preset <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 2: default model style presets */}
        {step === 2 && (
          <div className="space-y-6 animate-scale-in">
            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">Select Creative Preset</h2>
              <p className="text-xs text-slate-400 leading-normal">
                Setting a primary style preset automatically pre-fills your initial Generation studio prompt parameters for superfast results.
              </p>
            </div>

            {/* Preset items grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[300px] overflow-y-auto pr-1">
              {[
                { 
                  id: 'cyberpunk', 
                  title: 'Cyberpunk Neon Street', 
                  desc: 'High contrast vector overlays, neon accents, cinematic rain reflections.',
                  emoji: '🌆'
                },
                { 
                  id: 'clay', 
                  title: '3D Clay Render', 
                  desc: 'Cute clay textures, soft shadows, pastel gradients, stylized and bubbly.',
                  emoji: '🧸'
                },
                { 
                  id: 'anime', 
                  title: 'Cute Anime Vector', 
                  desc: 'Cel shaded vector style, vibrant primary colors, beautiful visual lines.',
                  emoji: '🌸'
                },
                { 
                  id: 'retro8', 
                  title: 'Retro 8-Bit Pixel', 
                  desc: 'Pixelated retro layout, arcade colors, dithered shading blocks.',
                  emoji: '👾'
                }
              ].map(preset => (
                <div 
                  key={preset.id}
                  onClick={() => setStylePreset(preset.id)}
                  className={`border p-4 rounded-2xl cursor-pointer transition flex items-start gap-3.5
                    ${stylePreset === preset.id 
                      ? 'border-[#00e59b] bg-emerald-950/20 shadow-lg shadow-emerald-950/10' 
                      : 'border-slate-800 hover:border-slate-700 bg-slate-950/40 hover:bg-slate-950/80'}`}
                >
                  <span className="text-2xl pt-1 block">{preset.emoji}</span>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-white tracking-wide">{preset.title}</h4>
                    <p className="text-[10px] text-slate-400 leading-normal">{preset.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Navigation row buttons */}
            <div className="flex items-center justify-between pt-6 border-t border-slate-800/80">
              <button 
                type="button"
                onClick={() => setStep(1)}
                className="text-xs font-bold font-mono tracking-wider text-slate-500 hover:text-slate-300 uppercase transition-colors flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              
              <button 
                type="button"
                onClick={handleNextStep}
                className="bg-[#05cc47] hover:bg-[#00e59b] text-slate-950 font-mono text-xs font-bold py-3 px-6 rounded-xl transition duration-200 flex items-center gap-1"
              >
                {selectedTier === 'free' ? 'Authorize Workspace' : 'Billing checkout Setup'} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: payment checkout trial setups */}
        {step === 3 && (
          <div className="space-y-6 animate-scale-in">
            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
                <CreditCard className="text-[#00e59b] w-6 h-6" /> Secured Billing Sandbox
              </h2>
              <p className="text-xs text-slate-400 leading-normal">
                You selected the <strong className="text-[#00e59b] uppercase">{selectedTier} plan</strong>. Secure the container transaction trail by launching simulated Stripe details.
              </p>
            </div>

            {/* Item sum */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex justify-between items-center text-xs font-mono">
              <div>
                <span className="text-slate-500 block uppercase text-[9px]">SaaS subscription package</span>
                <strong className="text-white font-sans text-sm">{selectedTier === 'creator' ? 'Premium Creator Plan' : 'Pro Studio Package'}</strong>
              </div>
              <div className="text-right">
                <span className="text-slate-500 block uppercase text-[9px]">Due Monthly (Simulated)</span>
                <strong className="text-[#00e59b] text-lg font-bold">${selectedTier === 'creator' ? '19.00' : '49.00'}</strong>
              </div>
            </div>

            {/* Stripe simulated inputs form */}
            <div className="space-y-3 pt-2">
              {/* Account Holder */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold text-slate-450 uppercase block">Billing Card Holder</label>
                <input 
                  type="text"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2.5 px-4 text-xs font-semibold text-white focus:ring-1 focus:ring-[#00e59b] outline-none placeholder-slate-705"
                  placeholder="WILL CRUZ"
                />
              </div>

              {/* CC card number */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold text-slate-455 uppercase block">Credit Card Token Sequence</label>
                <input 
                  type="text"
                  value={cardNumber}
                  onChange={handleCardNumberChange}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2.5 px-4 text-xs font-bold font-mono tracking-widest text-[#00e59b] focus:ring-1 focus:ring-[#00e59b] outline-none"
                  placeholder="4242 4242 4242 4242"
                />
              </div>

              {/* Expiry and cvc rows */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono font-bold text-slate-450 uppercase block">Expiration (MM/YY)</label>
                  <input 
                    type="text"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2.5 px-4 text-xs font-mono text-center text-slate-200 focus:ring-1 focus:ring-[#00e59b] outline-none"
                    placeholder="12/28"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono font-bold text-slate-455 uppercase block">Secure CVC</label>
                  <input 
                    type="password"
                    value={cardCvc}
                    onChange={(e) => setCardCvc(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg py-2.5 px-4 text-xs font-mono text-center text-slate-200 focus:ring-1 focus:ring-[#00e59b] outline-none"
                    placeholder="***"
                  />
                </div>
              </div>
            </div>

            {paymentError && (
              <div className="bg-red-950/40 border border-red-500/30 text-red-200 px-4 py-2.5 rounded-xl text-xs font-mono text-left">
                ⚠️ {paymentError}
              </div>
            )}

            {/* Cert label security info */}
            <div className="flex gap-2.5 bg-slate-950/40 p-3 rounded-xl border border-slate-850 text-[10px] text-slate-450 leading-relaxed font-mono">
              <Lock className="w-4 h-4 text-emerald-450 shrink-0 mt-0.5" />
              <span>Simulated SSL certified pipeline. Credits and billing are managed in Firestore by the backend. No real charges are made.</span>
            </div>

            {/* Navigation row buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-800/80">
              <button 
                type="button"
                onClick={() => setStep(2)}
                className="text-xs font-bold font-mono tracking-wider text-slate-500 hover:text-slate-300 uppercase transition-colors flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
              
              <button 
                type="button"
                onClick={handleNextStep}
                disabled={!cardNumber || !cardName || !cardCvc || !cardExpiry}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-bold py-3 px-6 rounded-xl transition duration-200 disabled:opacity-40 disabled:cursor-not-allowed uppercase tracking-wider bg-emerald-600 shadow-md shadow-emerald-905"
              >
                Complete Payment Setup
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: booting loading states screen */}
        {step === 4 && (
          <div className="py-12 space-y-8 text-center animate-scale-in">
            <div className="relative w-20 h-20 mx-auto">
              {/* Spinning visual orbits */}
              <div className="absolute inset-0 rounded-full border-4 border-[#00e59b]/15 border-t-[#00e59b] animate-spin" />
              <div className="absolute inset-2.5 rounded-full border-4 border-emerald-500/15 border-t-emerald-400 rotate-45 animate-spin duration-3000" />
              <span className="absolute inset-0 flex items-center justify-center text-3xl">💻</span>
            </div>
            
            <div className="space-y-3">
              <h3 className="text-xl font-extrabold text-white tracking-tight uppercase font-mono">Provisioning Environment</h3>
              <p className="text-sm font-mono text-[#00e59b]">{bootMessage}</p>
            </div>

            {/* Progress Bar container */}
            <div className="max-w-xs mx-auto space-y-1.5">
              <div className="w-full bg-slate-950 border border-slate-850 h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-gradient-to-r from-[#00e59b] to-[#05cc47] h-full rounded-full transition-all duration-300"
                  style={{ width: `${bootProgress}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                <span>SECTOR_BOOT</span>
                <span>{bootProgress}%</span>
              </div>
            </div>

            <p className="text-[10px] text-slate-500 max-w-sm mx-auto leading-normal font-mono">
              Mapping workspace structures across sandboxed states. This simulated latency matches cold starts from production containers.
            </p>
          </div>
        )}

      </div>
    </div>
  );
};
