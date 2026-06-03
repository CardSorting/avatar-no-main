'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface PublicCollectionDetailsSectionProps {
  title: string;
  description: string;
  tags: string[];
  defaultOpen?: boolean;
}

export const PublicCollectionDetailsSection: React.FC<PublicCollectionDetailsSectionProps> = ({
  title,
  description,
  tags,
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="collection-details">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="collection-details__toggle"
        aria-expanded={open}
      >
        <h2 className="collection-details__title">Details</h2>
        <ChevronDown className="collection-details__chevron collection-icon collection-icon--lg" />
      </button>

      {open && (
        <div className="collection-details__panel">
          <div>
            <h3 className="collection-details__heading">About {title}</h3>
            <p className="collection-details__text">{description}</p>
          </div>

          {tags.length > 0 && (
            <div>
              <h3 className="collection-details__heading">Tags</h3>
              <ul className="collection-details__tags">
                {tags.map((tag) => (
                  <li key={tag}>
                    <span className="collection-details__tag">{tag.replace(/_/g, ' ')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
