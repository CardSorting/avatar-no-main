'use client';

import React, { useId, useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { GACHA_TIER_LEGEND, GACHA_HELP_STEPS } from '../src/ui/publicCollectionCollectibles';

interface PublicCollectionGachaBannerProps {
  title: string;
  memberCount: number;
}

/** Quick-start guide + collapsible rarity key (reduces overwhelm for new users). */
export const PublicCollectionGachaBanner: React.FC<PublicCollectionGachaBannerProps> = ({
  title,
  memberCount,
}) => {
  const [legendOpen, setLegendOpen] = useState(false);
  const legendId = useId();

  return (
    <aside className="collection-gacha-banner" aria-label="How this banner works">
      <ol className="collection-gacha-banner__steps">
        {GACHA_HELP_STEPS.map((step, i) => (
          <li key={step.title} className="collection-gacha-banner__step">
            <span className="collection-gacha-banner__step-num" aria-hidden>
              {i + 1}
            </span>
            <span className="collection-gacha-banner__step-text">
              <strong>{step.title}</strong>
              <span>{step.body}</span>
            </span>
          </li>
        ))}
      </ol>

      <div className="collection-gacha-banner__head">
        <p className="collection-gacha-banner__eyebrow">Character banner</p>
        <h2 className="collection-gacha-banner__title">{title}</h2>
        <p className="collection-gacha-banner__pool">
          <span className="collection-gacha-banner__pool-count">{memberCount}</span>
          characters to browse
        </p>
      </div>

      <button
        type="button"
        className="collection-gacha-banner__toggle"
        onClick={() => setLegendOpen((v) => !v)}
        aria-expanded={legendOpen}
        aria-controls={legendId}
      >
        <HelpCircle className="collection-icon collection-icon--sm" aria-hidden />
        What do the colors mean?
        <ChevronDown
          className={`collection-gacha-banner__chevron collection-icon ${legendOpen ? 'collection-gacha-banner__chevron--open' : ''}`}
          aria-hidden
        />
      </button>

      <div
        id={legendId}
        className={
          legendOpen
            ? 'collection-gacha-banner__legend-wrap collection-gacha-banner__legend-wrap--open'
            : 'collection-gacha-banner__legend-wrap'
        }
        hidden={!legendOpen}
      >
        <ul className="collection-gacha-banner__legend">
          {GACHA_TIER_LEGEND.map((row) => (
            <li
              key={row.tier}
              className={`collection-gacha-banner__legend-item collection-gacha-banner__legend-item--${row.tier}`}
            >
              <span className="collection-gacha-banner__code">{row.code}</span>
              <span className="collection-gacha-banner__legend-text">
                <strong>{row.label}</strong>
                <span>{row.hint}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="collection-gacha-banner__footnote">
          Same labels used in games like Genshin Impact and Fate/GO — gold is rarest, gray is most common.
        </p>
      </div>
    </aside>
  );
};
