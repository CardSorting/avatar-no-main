"use client";

/**
 * [LAYER: INFRASTRUCTURE]
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { 
  Sparkles, 
  Send, 
  Check, 
  Globe, 
  Activity, 
  ArrowRight,
  ShieldCheck
} from 'lucide-react';
import { SubscriptionTier } from '../types';

interface FooterProps {
  onStartOnboarding?: (selectedTier: SubscriptionTier, targetTab?: 'overview' | 'forge') => void;
  onQuickAccess?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onStartOnboarding,
  onQuickAccess
}) => {
  const [email, setEmail] = useState('');
  const [subscribeStatus, setSubscribeStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [language, setLanguage] = useState('en');

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || subscribeStatus === 'success') return;
    setSubscribeStatus('loading');
    setTimeout(() => {
      setSubscribeStatus('success');
      setEmail('');
    }, 1200);
  };

  return (
    <footer className="galx-footer">
      <div className="galx-footer-glow" />
      <div className="galx-footer-line" />

      <div className="galx-footer-container">
        
        {/* Row 1: Ready to Make Avatar / Action Banner */}
        {onStartOnboarding && (
          <div className="galx-footer-banner">
            <div style={{ position: 'absolute', top: 0, right: 0, width: '300px', height: '100%', background: 'linear-gradient(to left, rgba(0, 229, 155, 0.03), transparent)', filter: 'blur(20px)', pointerEvents: 'none' }} />
            <div style={{ zIndex: 1 }}>
              <div className="galx-footer-banner-badge">
                <Sparkles className="w-3 h-3" style={{ color: '#00e59b' }} /> Unconstrained Imagination
              </div>
              <h3 className="galx-footer-banner-title">
                Ready to forge your visual identity?
              </h3>
              <p className="galx-footer-banner-desc">
                Describe your fantasy avatar, select from hundreds of bespoke traits, adjust lighting, and generate high-fidelity personas in seconds.
              </p>
            </div>
            <div className="galx-footer-banner-actions">
              {onQuickAccess && (
                <button
                  onClick={onQuickAccess}
                  className="galx-footer-btn-secondary"
                >
                  Launch Instant Demo
                </button>
              )}
              <button
                onClick={() => onStartOnboarding('free', 'forge')}
                className="galx-footer-btn-primary"
              >
                Start Creating Free <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Row 2: Grid of Links, Brand and Newsletter */}
        <div className="galx-footer-grid">
          
          {/* Brand Info (3 Cols) */}
          <div className="galx-footer-col-brand">
            <Link href="/" className="galx-footer-logo-container">
              <div className="galx-footer-logo-box">
                <svg viewBox="0 0 24 24" style={{ width: '18px', height: '18px', fill: '#00e59b' }}>
                  <path d="M19.3 2.5h-5.2l-.4.4-2.8 5.3H7.3v3.6h5.8l-5.3 10v1.7h5.2l.4-.4 2.8-5.3h3.6v-3.6h-5.8l5.3-10V2.5z"/>
                </svg>
              </div>
              <span className="galx-footer-brand-title">
                galx<span>/</span>art
              </span>
            </Link>
            <p className="galx-footer-brand-desc">
              The creative frontier for AI-powered avatars and digital characters. Securely forge, customize, and trade design presets with a vibrant community.
            </p>
            {/* Social Icons */}
            <div className="galx-footer-socials">
              <a 
                href="https://github.com" 
                target="_blank" 
                rel="noreferrer" 
                aria-label="GitHub Repository"
                className="galx-footer-social-link github"
              >
                <svg viewBox="0 0 24 24" style={{ width: '16px', height: '16px' }}>
                  <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.577.688.479C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
                </svg>
              </a>
              <a 
                href="https://twitter.com" 
                target="_blank" 
                rel="noreferrer" 
                aria-label="Twitter Feed"
                className="galx-footer-social-link twitter"
              >
                <svg viewBox="0 0 24 24" style={{ width: '14px', height: '14px' }}>
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a 
                href="https://discord.com" 
                target="_blank" 
                rel="noreferrer" 
                aria-label="Discord Server"
                className="galx-footer-social-link discord"
              >
                <svg viewBox="0 0 24 24" style={{ width: '16px', height: '16px' }}>
                  <path d="M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028 14.09 14.09 0 001.226-1.994.076.076 0 00-.041-.106 13.107 13.107 0 01-1.873-.894.077.077 0 01-.008-.128c.126-.093.252-.19.372-.287a.075.075 0 01.077-.011c3.92 1.793 8.18 1.793 12.061 0a.073.073 0 01.078.009c.12.099.246.195.373.289a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.894.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.156 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.156 2.418z" />
                </svg>
              </a>
              <a 
                href="https://youtube.com" 
                target="_blank" 
                rel="noreferrer" 
                aria-label="YouTube Channel"
                className="galx-footer-social-link youtube"
              >
                <svg viewBox="0 0 24 24" style={{ width: '16px', height: '16px' }}>
                  <path d="M23.498 6.163a3.003 3.003 0 00-2.11-2.11C19.518 3.5 12 3.5 12 3.5s-7.518 0-9.388.553a3.003 3.003 0 00-2.11 2.11C0 8.033 0 12 0 12s0 3.967.502 5.837a3.003 3.003 0 002.11 2.11c1.87.553 9.388.553 9.388.553s7.518 0 9.388-.553a3.002 3.002 0 002.11-2.11C24 15.967 24 12 24 12s0-3.967-.502-5.837zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Links Columns (6 Cols total, 3 x 2 cols) */}
          <div className="galx-footer-col-nav">
            <div className="galx-footer-nav-inner">
              {/* Col 1 */}
              <div className="galx-footer-link-group">
                <h4 className="galx-footer-col-title">Create & Customize</h4>
                <ul className="galx-footer-links-list">
                  <li className="galx-footer-link-item">
                    <Link href="/onboarding">
                      AI Creator Studio
                      <span className="galx-footer-link-sublabel">Create avatars from descriptions</span>
                    </Link>
                  </li>
                  <li className="galx-footer-link-item">
                    <Link href="/dashboard/sequencer">
                      Avatar Editor
                      <span className="galx-footer-link-sublabel">Adjust traits, lighting & lenses</span>
                    </Link>
                  </li>
                  <li className="galx-footer-link-item">
                    <Link href="/dashboard/library">
                      Saved Gallery
                      <span className="galx-footer-link-sublabel">View and manage your library</span>
                    </Link>
                  </li>
                </ul>
              </div>

              {/* Col 2 */}
              <div className="galx-footer-link-group">
                <h4 className="galx-footer-col-title">Community</h4>
                <ul className="galx-footer-links-list">
                  <li className="galx-footer-link-item">
                    <Link href="/discovery">
                      Community Showroom
                      <span className="galx-footer-link-sublabel">Browse featured community art</span>
                    </Link>
                  </li>
                  <li className="galx-footer-link-item">
                    <Link href="/discovery?sort=daily">
                      Daily Showcases
                      <span className="galx-footer-link-sublabel">Featured highlight drop of the day</span>
                    </Link>
                  </li>
                  <li className="galx-footer-link-item">
                    <Link href="/dashboard/billing">
                      Pricing & Plans
                      <span className="galx-footer-link-sublabel">Upgrade credits and unlock HD</span>
                    </Link>
                  </li>
                </ul>
              </div>

              {/* Col 3 */}
              <div className="galx-footer-link-group">
                <h4 className="galx-footer-col-title">Platform Status</h4>
                <ul className="galx-footer-status-list">
                  <li className="galx-footer-status-node">
                    <span className="galx-footer-pulse">
                      <span className="galx-footer-pulse-ping" />
                      <span className="galx-footer-pulse-dot" />
                    </span>
                    <span className="text-slate-300 font-medium">Nodes Operational</span>
                  </li>
                  <li className="galx-footer-status-item">
                    <Activity className="w-3.5 h-3.5" />
                    <span>SLA 2.4s avg render</span>
                  </li>
                  <li className="galx-footer-status-item">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Database Online</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Newsletter Column (3 Cols) */}
          <div className="galx-footer-col-news">
            <h4 className="galx-footer-col-title">Stay Inspired</h4>
            <p className="galx-footer-news-desc">
              Get the latest generative prompts, artist spotlights, and platform guides directly in your inbox.
            </p>
            
            <form onSubmit={handleSubscribe} className="galx-footer-news-form">
              <div className="galx-footer-news-form-wrapper">
                <input 
                  type="email" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter email address" 
                  className="galx-footer-news-input"
                  required
                  disabled={subscribeStatus === 'success'}
                />
                <button
                  type="submit"
                  disabled={subscribeStatus !== 'idle'}
                  className="galx-footer-news-btn"
                  aria-label="Subscribe"
                >
                  {subscribeStatus === 'loading' ? (
                    <div style={{ width: '14px', height: '14px', border: '2px solid #00e59b', borderTopColor: 'transparent', borderRadius: '50%' }} className="galx-animate-spin" />
                  ) : subscribeStatus === 'success' ? (
                    <Check className="w-3.5 h-3.5 galx-animate-bounce" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {subscribeStatus === 'success' && (
                <div className="galx-footer-news-success">
                  <span>✨ Welcome to the guild! Inbox linked.</span>
                </div>
              )}
            </form>
          </div>

        </div>

        {/* Row 3: Bottom Copyright, Language, System Stats */}
        <div className="galx-footer-bottom">
          <div className="galx-footer-bottom-info">
            <span className="galx-footer-bottom-info-brand">galx.ai</span>
            <span>© 2026 • Made for global creators</span>
          </div>

          <div className="galx-footer-bottom-links">
            {/* Interactive Language Selector */}
            <div className="galx-footer-lang-picker">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <select 
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="galx-footer-lang-select"
                aria-label="Select language"
              >
                <option value="en">English (US)</option>
                <option value="es">Español</option>
                <option value="ja">日本語</option>
              </select>
            </div>
            
            <Link href="/">Privacy Policy</Link>
            <Link href="/">Terms of Service</Link>
          </div>
        </div>

      </div>
    </footer>
  );
};
