'use client';

import React from 'react';

export const PublicCollectionProfileSkeleton: React.FC = () => (
  <section className="collection-profile collection-profile--skeleton">
    <div className="collection-profile__cover" />
    <div className="collection-profile__body">
      <div className="collection-profile__identity">
        <div className="collection-profile__avatar-ring collection-skeleton-block" />
        <div
          className="collection-skeleton-block"
          style={{ width: '12rem', height: '1.5rem', marginTop: '1rem' }}
        />
        <div
          className="collection-skeleton-block"
          style={{ width: '7rem', height: '1rem', marginTop: '0.5rem' }}
        />
        <div
          className="collection-skeleton-block"
          style={{ width: '100%', maxWidth: '16rem', height: '2.5rem', marginTop: '1rem' }}
        />
        <div style={{ display: 'flex', gap: '2rem', marginTop: '1.25rem' }}>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="collection-skeleton-block"
              style={{ width: '3.5rem', height: '2.5rem' }}
            />
          ))}
        </div>
        <div
          style={{ display: 'flex', gap: '0.625rem', width: '100%', maxWidth: '22.5rem', marginTop: '1.25rem' }}
        >
          <div className="collection-skeleton-block" style={{ flex: 1, height: '2.75rem' }} />
          <div className="collection-skeleton-block" style={{ flex: 1, height: '2.75rem' }} />
        </div>
      </div>
    </div>
    <hr className="collection-profile__rule" />
  </section>
);
