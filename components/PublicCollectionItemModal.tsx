'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  X,
  Star,
  ExternalLink,
  Copy,
  Check,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { ManagedImage } from './ManagedImage';
import type { PublicCollectionMember } from '../src/ui/publicCollections';

type DetailTab = 'overview' | 'traits';

type TraitRow = {
  trait_type: string;
  value: string;
  count: number;
  total: number;
};

interface PublicCollectionItemModalProps {
  member: PublicCollectionMember;
  index: number;
  collectionTitle: string;
  collectionId: string;
  memberCount: number;
  variantCount: number;
  hasLiked?: boolean;
  likesCount: number;
  itemPosition?: number;
  itemTotal?: number;
  onClose: () => void;
  onToggleLike: () => void;
  onRemix: (prompt: string) => void;
  onPrevious?: () => void;
  onNext?: () => void;
}

function traitPercent(count: number, total: number) {
  if (total <= 0) return 0;
  return Math.max(1, Math.round((count / total) * 100));
}

export const PublicCollectionItemModal: React.FC<PublicCollectionItemModalProps> = ({
  member,
  index,
  collectionTitle,
  collectionId,
  memberCount,
  variantCount,
  hasLiked,
  likesCount,
  itemPosition,
  itemTotal,
  onClose,
  onToggleLike,
  onRemix,
  onPrevious,
  onNext,
}) => {
  const [tab, setTab] = useState<DetailTab>('overview');
  const [copied, setCopied] = useState(false);

  const itemName =
    member.role === 'base' ? `${collectionTitle} #0` : `${collectionTitle} #${index + 1}`;

  const traits: TraitRow[] = useMemo(
    () => [
      {
        trait_type: 'Role',
        value: member.role === 'base' ? 'Base' : 'Variant',
        count: member.role === 'base' ? 1 : variantCount,
        total: memberCount,
      },
      {
        trait_type: 'Token ID',
        value: member.role === 'base' ? '0' : String(index + 1),
        count: 1,
        total: memberCount,
      },
      {
        trait_type: 'Created',
        value: new Date(member.createdAt).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        count: 1,
        total: memberCount,
      },
      {
        trait_type: 'Collection',
        value: collectionTitle,
        count: memberCount,
        total: memberCount,
      },
    ],
    [collectionTitle, index, member.createdAt, member.role, memberCount, variantCount]
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft' && onPrevious) onPrevious();
      if (event.key === 'ArrowRight' && onNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose, onNext, onPrevious]);

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(member.prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy prompt:', member.prompt);
    }
  };

  return (
    <div className="collection-modal-root" role="dialog" aria-modal="true" aria-label={itemName}>
      <button
        type="button"
        className="collection-modal-backdrop"
        onClick={onClose}
        aria-label="Close"
      />

      {onPrevious && (
        <button
          type="button"
          onClick={onPrevious}
          className="collection-modal-nav collection-modal-nav--prev"
          aria-label="Previous item"
        >
          <ChevronLeft className="collection-icon collection-icon--lg" />
        </button>
      )}
      {onNext && (
        <button
          type="button"
          onClick={onNext}
          className="collection-modal-nav collection-modal-nav--next"
          aria-label="Next item"
        >
          <ChevronRight className="collection-icon collection-icon--lg" />
        </button>
      )}

      <div className="collection-modal">
        <button
          type="button"
          onClick={onClose}
          className="collection-modal__close-mobile"
          aria-label="Close"
        >
          <X className="collection-icon collection-icon--lg" />
        </button>

        <div className="collection-modal__media-panel">
          {(onPrevious || onNext) && (
            <div className="collection-modal__mobile-nav">
              <button
                type="button"
                onClick={onPrevious}
                disabled={!onPrevious}
                className="collection-modal__mobile-nav-btn"
              >
                Previous
              </button>
              {itemPosition != null && itemTotal != null && (
                <span className="collection-modal__position">
                  {itemPosition} / {itemTotal}
                </span>
              )}
              <button
                type="button"
                onClick={onNext}
                disabled={!onNext}
                className="collection-modal__mobile-nav-btn"
              >
                Next
              </button>
            </div>
          )}
          <figure className="collection-modal__figure">
            <ManagedImage src={member.imageUrl} alt={itemName} className="collection-modal__img" />
          </figure>
          {itemPosition != null && itemTotal != null && (
            <p className="collection-modal__position-desktop">
              Item {itemPosition} of {itemTotal}
            </p>
          )}
        </div>

        <div className="collection-modal__panel">
          <div className="collection-modal__header">
            <ol className="collection-modal__breadcrumb" aria-label="Breadcrumb">
              <li>
                <Link href="/discovery" onClick={onClose}>
                  Discover
                </Link>
              </li>
              <li className="collection-modal__breadcrumb-sep" aria-hidden>
                <ChevronRight className="collection-icon collection-icon--sm" />
              </li>
              <li>
                <button type="button" onClick={onClose}>
                  {collectionTitle}
                </button>
              </li>
              <li className="collection-modal__breadcrumb-sep" aria-hidden>
                <ChevronRight className="collection-icon collection-icon--sm" />
              </li>
              <li className="collection-modal__breadcrumb-current">{itemName}</li>
            </ol>

            <div className="collection-modal__title-row">
              <div>
                <h2 className="collection-modal__title">{itemName}</h2>
                <Link
                  href={`/discovery/collection?id=${encodeURIComponent(collectionId)}`}
                  className="collection-modal__collection-link"
                  onClick={onClose}
                >
                  {collectionTitle}
                </Link>
              </div>
              <div className="collection-modal__header-actions">
                <button
                  type="button"
                  onClick={onToggleLike}
                  className={
                    hasLiked
                      ? 'collection-modal__icon-btn collection-modal__icon-btn--liked'
                      : 'collection-modal__icon-btn'
                  }
                  aria-label="Favorite collection"
                >
                  <Star
                    className={
                      hasLiked
                        ? 'collection-icon collection-icon--lg collection-icon--favorite-active'
                        : 'collection-icon collection-icon--lg'
                    }
                  />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="collection-modal__icon-btn"
                  aria-label="Close"
                >
                  <X className="collection-icon collection-icon--lg" />
                </button>
              </div>
            </div>
          </div>

          <div className="collection-modal__tabs">
            {(
              [
                { key: 'overview' as const, label: 'Overview' },
                { key: 'traits' as const, label: 'Traits' },
              ] as const
            ).map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={tab === key ? 'collection-tab collection-tab--active' : 'collection-tab'}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="collection-modal__body">
            {tab === 'overview' && (
              <div className="collection-modal__overview">
                <p className="collection-modal__overview-text">
                  Part of a published variant set on galx.ai. Open Forge to remix this prompt in your
                  own style.
                </p>
                <button
                  type="button"
                  onClick={() => onRemix(member.prompt)}
                  className="collection-modal__forge-btn"
                >
                  <ExternalLink className="collection-icon" />
                  Open in Forge
                </button>
                <p className="collection-modal__likes">
                  {likesCount} {likesCount === 1 ? 'favorite' : 'favorites'} on this collection
                </p>
              </div>
            )}

            {tab === 'traits' && (
              <div>
                <h3 className="collection-modal__traits-title">
                  Traits
                  <span className="collection-modal__traits-count">{traits.length}</span>
                </h3>
                <div className="collection-modal__traits-grid">
                  {traits.map((trait) => {
                    const pct = traitPercent(trait.count, trait.total);
                    return (
                      <div key={trait.trait_type} className="collection-trait-card">
                        <p className="collection-trait-card__type">{trait.trait_type}</p>
                        <p className="collection-trait-card__value" title={trait.value}>
                          {trait.value}
                        </p>
                        <p className="collection-trait-card__pct">{pct}% have this trait</p>
                        <div className="collection-trait-card__bar">
                          <div
                            className="collection-trait-card__bar-fill"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <div className="collection-trait-card collection-trait-card--wide">
                    <div className="collection-trait-card__prompt-header">
                      <p className="collection-trait-card__type">Prompt</p>
                      <button
                        type="button"
                        onClick={() => void copyPrompt()}
                        className="collection-trait-card__copy"
                      >
                        {copied ? (
                          <>
                            <Check className="collection-icon collection-icon--sm" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="collection-icon collection-icon--sm" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <p className="collection-trait-card__prompt">{member.prompt}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
