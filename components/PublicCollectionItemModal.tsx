'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, ChevronRight, ChevronLeft, Star, Share2, RotateCw } from 'lucide-react';
import { ManagedImage } from './ManagedImage';
import type { PublicCollectionMember } from '../src/ui/publicCollections';
import { buildGachaPullProfile, GACHA_TIER_LEGEND } from '../src/ui/publicCollectionCollectibles';
import './PublicCollectionGacha.css';

interface PublicCollectionItemModalProps {
  member: PublicCollectionMember;
  index: number;
  collectionTitle: string;
  members: PublicCollectionMember[];
  memberCount: number;
  variantCount: number;
  likesCount: number;
  hasLiked?: boolean;
  itemPosition?: number;
  itemTotal?: number;
  shareLabel?: string;
  onClose: () => void;
  onToggleFavorite: () => void;
  onShare: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
}

function formatItemLabel(collectionTitle: string, role: PublicCollectionMember['role'], index: number) {
  const num = role === 'base' ? '0' : String(index + 1);
  return `${collectionTitle} #${num}`;
}

function StarRow({ count }: { count: number }) {
  return (
    <span className="tc-stars" aria-label={`${count} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={i < count ? 'tc-stars__on' : 'tc-stars__off'} aria-hidden>
          ★
        </span>
      ))}
    </span>
  );
}

const MAX_TILT_X = 14;
const MAX_TILT_Y = 18;
const FLIP_SWIPE_PX = 48;

export const PublicCollectionItemModal: React.FC<PublicCollectionItemModalProps> = ({
  member,
  index,
  collectionTitle,
  members,
  memberCount,
  variantCount,
  likesCount,
  hasLiked,
  itemPosition,
  itemTotal,
  shareLabel = 'Share with friends',
  onClose,
  onToggleFavorite,
  onShare,
  onPrevious,
  onNext,
}) => {
  const [flipped, setFlipped] = useState(false);
  const [isFlipping, setIsFlipping] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [holoPos, setHoloPos] = useState({ x: 50, y: 50 });
  const [swapAnim, setSwapAnim] = useState<'from-left' | 'from-right' | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [entered, setEntered] = useState(false);

  const tiltRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const memberIdRef = useRef(member.id);

  const itemName = formatItemLabel(collectionTitle, member.role, index);
  const pull = useMemo(
    () =>
      buildGachaPullProfile(
        member,
        index,
        memberCount,
        variantCount,
        likesCount,
        members,
        itemPosition,
        itemTotal
      ),
    [index, itemPosition, itemTotal, likesCount, member, memberCount, members, variantCount]
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduceMotion(mq.matches);
    const handler = () => setReduceMotion(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const t = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(t);
  }, []);

  useEffect(() => {
    if (memberIdRef.current === member.id) return;
    memberIdRef.current = member.id;
    setFlipped(false);
    setIsFlipping(false);
    setTilt({ x: 0, y: 0 });
    setHoloPos({ x: 50, y: 50 });
  }, [member.id]);

  useEffect(() => {
    const node = innerRef.current;
    if (!node) return;
    const onEnd = (event: TransitionEvent) => {
      if (event.propertyName === 'transform') setIsFlipping(false);
    };
    node.addEventListener('transitionend', onEnd);
    return () => node.removeEventListener('transitionend', onEnd);
  }, []);

  useEffect(() => {
    if (!swapAnim || reduceMotion) return;
    const t = window.setTimeout(() => setSwapAnim(null), 420);
    return () => window.clearTimeout(t);
  }, [swapAnim, member.id, reduceMotion]);

  const goPrevious = useCallback(() => {
    if (!onPrevious) return;
    setSwapAnim('from-right');
    setFlipped(false);
    onPrevious();
  }, [onPrevious]);

  const goNext = useCallback(() => {
    if (!onNext) return;
    setSwapAnim('from-left');
    setFlipped(false);
    onNext();
  }, [onNext]);

  const toggleFlip = useCallback(() => {
    setIsFlipping(true);
    setFlipped((v) => !v);
    setTilt({ x: 0, y: 0 });
    setHoloPos({ x: 50, y: 50 });
    swipeRef.current.active = false;
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft' && onPrevious) goPrevious();
      if (event.key === 'ArrowRight' && onNext) goNext();
      if (event.key === ' ' || event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        toggleFlip();
      }
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [goNext, goPrevious, onClose, onNext, onPrevious, toggleFlip]);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (reduceMotion || flipped) return;
      swipeRef.current = { x: event.clientX, y: event.clientY, active: true };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [flipped, reduceMotion]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!tiltRef.current) return;

      if (swipeRef.current.active && !flipped && !reduceMotion) {
        const dx = event.clientX - swipeRef.current.x;
        if (Math.abs(dx) > FLIP_SWIPE_PX && Math.abs(event.clientY - swipeRef.current.y) < 40) {
          swipeRef.current.active = false;
          toggleFlip();
          return;
        }
      }

      if (reduceMotion || flipped || isFlipping) return;

      const rect = tiltRef.current.getBoundingClientRect();
      const px = (event.clientX - rect.left) / rect.width;
      const py = (event.clientY - rect.top) / rect.height;
      setTilt({
        x: (py - 0.5) * -MAX_TILT_X,
        y: (px - 0.5) * MAX_TILT_Y,
      });
      setHoloPos({ x: px * 100, y: py * 100 });
    },
    [flipped, isFlipping, reduceMotion, toggleFlip]
  );

  const resetPointer = useCallback(() => {
    swipeRef.current.active = false;
    setTilt({ x: 0, y: 0 });
    setHoloPos({ x: 50, y: 50 });
  }, []);

  const tiltStyle =
    reduceMotion || flipped || isFlipping
      ? undefined
      : { transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` };

  const holoStyle = {
    '--tc-holo-x': `${holoPos.x}%`,
    '--tc-holo-y': `${holoPos.y}%`,
  } as React.CSSProperties;

  const tiltClasses = [
    'tc-tilt',
    swapAnim ? `tc-tilt--swap-${swapAnim}` : '',
    isFlipping ? 'tc-tilt--flipping' : '',
    flipped ? 'tc-tilt--show-back' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const cardClasses = [
    'tc-card',
    `tc-card--${pull.tier}`,
    flipped ? 'tc-card--flipped' : '',
    isFlipping ? 'tc-card--animating' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const activeDot = itemPosition != null ? itemPosition - 1 : 0;

  return (
    <div
      className={entered ? 'tc-overlay tc-overlay--open' : 'tc-overlay'}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tc-card-name"
    >
      <button type="button" className="tc-overlay__backdrop" onClick={onClose} aria-label="Close" />

      <div className={entered ? 'tc-lightbox tc-lightbox--open' : 'tc-lightbox'}>
        <header className="tc-lightbox__bar">
          <div className="tc-lightbox__bar-text">
            <p className="tc-lightbox__title">Character card</p>
            <p className="tc-lightbox__counter">{pull.browseLabel}</p>
          </div>
          <button type="button" className="tc-lightbox__close" onClick={onClose} aria-label="Close">
            <X className="collection-icon" />
          </button>
        </header>

        <div className="tc-lightbox__body">
          <div className="tc-lightbox__deck" aria-label="Card viewer">
            <button
              type="button"
              className="tc-lightbox__arrow"
              onClick={goPrevious}
              disabled={!onPrevious}
              aria-label="Previous card"
            >
              <ChevronLeft className="collection-icon collection-icon--lg" />
              <span>Prev</span>
            </button>

            <div className="tc-lightbox__card-slot">
              <div className="tc-scene">
                <div className="tc-scene__shadow" aria-hidden />
                <div
                  ref={tiltRef}
                  className={tiltClasses}
                  style={tiltStyle}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerLeave={resetPointer}
                  onPointerUp={resetPointer}
                  onPointerCancel={resetPointer}
                >
                  <button
                    type="button"
                    className={cardClasses}
                    onClick={toggleFlip}
                    aria-label={flipped ? 'Show front of card' : 'Show back of card'}
                    aria-pressed={flipped}
                    style={holoStyle}
                  >
                    <div ref={innerRef} className="tc-card__inner">
                      <div className="tc-card__face tc-card__face--front">
                        <div className="tc-card__frame tc-card__frame--front">
                          <div className="tc-card__holo" aria-hidden />
                          <div className="tc-card__glare" aria-hidden />
                          {pull.isNewPull && <span className="tc-card__stamp">NEW</span>}
                          <div className="tc-card__header-bar">
                            <span className={`tc-card__tier-badge tc-card__tier-badge--${pull.tier}`}>
                              {pull.tierCode}
                            </span>
                            <StarRow count={pull.stars} />
                          </div>
                          <div className="tc-card__art">
                            <ManagedImage src={member.imageUrl} alt="" className="tc-card__art-img" />
                          </div>
                          <div className="tc-card__nameplate">
                            <h2 id="tc-card-name" className="tc-card__name">
                              {itemName}
                            </h2>
                            <p className="tc-card__subtype">{pull.tierPlainName}</p>
                          </div>
                          <div className="tc-card__stats-bar">
                            <div className="tc-card__stat-pip">
                              <span className="tc-card__stat-label">Rarity</span>
                              <span className="tc-card__stat-value">{pull.scarcityLabel}</span>
                            </div>
                            <div className="tc-card__stat-pip">
                              <span className="tc-card__stat-label">Rate</span>
                              <span className="tc-card__stat-value">{pull.dropRateLabel}</span>
                            </div>
                          </div>
                          <p className="tc-card__footer-line">{collectionTitle}</p>
                        </div>
                      </div>

                      <div className="tc-card__face tc-card__face--back">
                        <div className="tc-card__frame tc-card__frame--back">
                          <div className="tc-card__back-shine" aria-hidden />
                          <div className="tc-card__back-head">
                            <span className={`tc-card__tier-badge tc-card__tier-badge--${pull.tier}`}>
                              {pull.tierCode}
                            </span>
                            <p className="tc-card__back-title">{itemName}</p>
                          </div>
                          <p className="tc-card__back-blurb">{pull.tierBlurb}</p>
                          <p className="tc-card__back-hint">{pull.compareHint}</p>
                          <ul className="tc-card__facts">
                            {pull.traits.slice(0, 4).map((trait) => (
                              <li key={trait.label} className="tc-card__fact">
                                <span>{trait.label}</span>
                                <strong>{trait.value}</strong>
                              </li>
                            ))}
                          </ul>
                          <div className="tc-card__rate-block">
                            <span>Rate</span>
                            <strong>{pull.dropRateLabel}</strong>
                          </div>
                          <ul className="tc-card__tier-row" aria-label="Rarity tiers">
                            {GACHA_TIER_LEGEND.map((row) => (
                              <li
                                key={row.tier}
                                className={
                                  row.tier === pull.tier
                                    ? `tc-card__tier-chip tc-card__tier-chip--${row.tier} tc-card__tier-chip--active`
                                    : `tc-card__tier-chip tc-card__tier-chip--${row.tier}`
                                }
                              >
                                {row.code}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="tc-lightbox__arrow"
              onClick={goNext}
              disabled={!onNext}
              aria-label="Next card"
            >
              <span>Next</span>
              <ChevronRight className="collection-icon collection-icon--lg" />
            </button>
          </div>

          <aside className="tc-lightbox__rail" aria-label="Card controls">
            {itemTotal != null && itemTotal > 1 && (
              <div className="tc-lightbox__progress" role="tablist" aria-label="Position in gallery">
                {itemTotal <= 12 ? (
                  Array.from({ length: itemTotal }, (_, i) => (
                    <span
                      key={i}
                      className={
                        i === activeDot ? 'tc-lightbox__dot tc-lightbox__dot--active' : 'tc-lightbox__dot'
                      }
                      aria-hidden
                    />
                  ))
                ) : (
                  <span className="tc-lightbox__progress-text">{pull.browseLabel}</span>
                )}
              </div>
            )}

            <div className="tc-lightbox__tool-row">
              <button
                type="button"
                className={`tc-lightbox__tool tc-lightbox__tool--flip ${isFlipping ? 'tc-lightbox__tool--spin' : ''}`}
                onClick={toggleFlip}
              >
                <RotateCw className="collection-icon collection-icon--sm" aria-hidden />
                {flipped ? 'Front' : 'Flip'}
              </button>
              <button
                type="button"
                onClick={onToggleFavorite}
                className={
                  hasLiked
                    ? 'tc-lightbox__tool tc-lightbox__tool--save-active'
                    : 'tc-lightbox__tool tc-lightbox__tool--save'
                }
              >
                <Star
                  className={
                    hasLiked
                      ? 'collection-icon collection-icon--sm collection-icon--favorite-active'
                      : 'collection-icon collection-icon--sm'
                  }
                />
                {hasLiked ? 'Saved' : 'Save'}
              </button>
              <button type="button" onClick={onShare} className="tc-lightbox__tool">
                <Share2 className="collection-icon collection-icon--sm" aria-hidden />
                Share
              </button>
            </div>

            <p className="tc-lightbox__hints">
              Drag card to tilt · Tap to flip · Arrow keys change card
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
};
