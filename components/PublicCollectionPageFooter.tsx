'use client';

import React from 'react';
import Link from 'next/link';

export const PublicCollectionPageFooter: React.FC = () => (
  <footer className="collection-footer">
    <div className="collection-container collection-footer__inner">
      <p className="collection-footer__copy">© {new Date().getFullYear()} galx.ai</p>
      <ul className="collection-footer__nav">
        <li>
          <Link href="/discovery">Discover</Link>
        </li>
        <li>
          <Link href="/onboarding/free/forge">Forge</Link>
        </li>
        <li>
          <Link href="/legal/privacy">Privacy</Link>
        </li>
        <li>
          <Link href="/legal/terms">Terms</Link>
        </li>
      </ul>
    </div>
  </footer>
);
