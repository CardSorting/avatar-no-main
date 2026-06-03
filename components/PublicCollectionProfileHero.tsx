'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Link2, Star, UserRound } from 'lucide-react';
import { ManagedImage } from './ManagedImage';
import type { PublicCollectionMember } from '../src/ui/publicCollections';

export type ProfileStat = {
  label: string;
  value: string;
};

interface PublicCollectionProfileHeroProps {
  title: string;
  subtitle: string;
  coverImageUrl: string;
  creatorName: string;
  creatorAvatar: string;
  stats: ProfileStat[];
  previewMembers?: PublicCollectionMember[];
  hasLiked?: boolean;
  shareLabel: string;
  backHref?: string;
  onFavorite: () => void;
  onShare: () => void;
}

function creatorHandle(name: string) {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return slug || 'creator';
}

/** TikTok-style profile header (styled via PublicCollection.css). */
export const PublicCollectionProfileHero: React.FC<PublicCollectionProfileHeroProps> = ({
  title,
  subtitle,
  coverImageUrl,
  creatorName,
  creatorAvatar,
  stats,
  previewMembers = [],
  hasLiked,
  shareLabel,
  backHref = '/discovery',
  onFavorite,
  onShare,
}) => {
  const bannerSrc = previewMembers[0]?.imageUrl ?? coverImageUrl;
  const handle = creatorHandle(creatorName);

  return (
    <section className="collection-profile">
      <div className="collection-profile__cover">
        <ManagedImage src={bannerSrc} alt="" className="collection-profile__cover-img" />
        <div className="collection-profile__cover-shade-a" aria-hidden />
        <div className="collection-profile__cover-shade-b" aria-hidden />

        <div className="collection-profile__cover-bar">
          <Link href={backHref} className="collection-profile__back" aria-label="Back to Discover">
            <ArrowLeft className="collection-icon collection-icon--lg" />
          </Link>
        </div>
      </div>

      <div className="collection-profile__body">
        <div className="collection-profile__identity">
          <div className="collection-profile__avatar-wrap">
            <div className="collection-profile__avatar-ring">
              <ManagedImage src={coverImageUrl} alt={title} className="collection-profile__avatar" />
            </div>
          </div>

          <h1 className="collection-profile__title">{title}</h1>

          <p className="collection-profile__handle">
            <ManagedImage
              src={creatorAvatar}
              alt=""
              className="collection-profile__handle-avatar"
            />
            <span>@{handle}</span>
          </p>

          {subtitle ? <p className="collection-profile__bio">{subtitle}</p> : null}

          <dl className="collection-profile__stats">
            {stats.map((stat) => (
              <div key={stat.label} className="collection-profile__stat">
                <dd className="collection-profile__stat-value">{stat.value}</dd>
                <dt className="collection-profile__stat-label">{stat.label}</dt>
              </div>
            ))}
          </dl>

          <div className="collection-profile__actions">
            <button
              type="button"
              onClick={onFavorite}
              className={
                hasLiked
                  ? 'collection-profile__btn collection-profile__btn--ghost collection-profile__btn--active'
                  : 'collection-profile__btn collection-profile__btn--ghost'
              }
            >
              <Star
                className={
                  hasLiked
                    ? 'collection-icon collection-icon--favorite-active'
                    : 'collection-icon'
                }
              />
              {hasLiked ? 'Saved' : 'Save banner'}
            </button>
            <button
              type="button"
              onClick={onShare}
              className="collection-profile__btn collection-profile__btn--primary"
            >
              <Link2 className="collection-icon" />
              {shareLabel}
            </button>
          </div>

          <p className="collection-profile__meta">
            <UserRound className="collection-icon collection-icon--sm" aria-hidden />
            <span>
              Published by <strong>{creatorName}</strong> on galx.ai
            </span>
          </p>

          <a href="#collection-characters" className="collection-profile__scroll-cta">
            View all characters below
          </a>
        </div>
      </div>

      <hr className="collection-profile__rule" />
    </section>
  );
};
