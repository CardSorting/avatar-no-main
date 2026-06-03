'use client';

import React from 'react';
import { ChevronDown, LayoutGrid, Plus, Rows3, Search, SlidersHorizontal } from 'lucide-react';

export type FloorSortMode = 'default' | 'newest' | 'oldest';
export type FloorDensity = 'comfortable' | 'compact';
export type FloorItemFilter = 'all' | 'base' | 'variant';

interface PublicCollectionFloorToolbarProps {
  itemCount: number;
  search: string;
  onSearchChange: (value: string) => void;
  sort: FloorSortMode;
  onSortChange: (value: FloorSortMode) => void;
  density: FloorDensity;
  onDensityChange: (value: FloorDensity) => void;
  itemFilter: FloorItemFilter;
  onItemFilterChange: (value: FloorItemFilter) => void;
}

const SORT_LABELS: Record<FloorSortMode, string> = {
  default: 'Default',
  newest: 'Recently created',
  oldest: 'Oldest',
};

const FILTER_CHIPS: { id: FloorItemFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'base', label: 'Base' },
  { id: 'variant', label: 'Variants' },
];

export const PublicCollectionFloorToolbar: React.FC<PublicCollectionFloorToolbarProps> = ({
  itemCount,
  search,
  onSearchChange,
  sort,
  onSortChange,
  density,
  onDensityChange,
  itemFilter,
  onItemFilterChange,
}) => {
  return (
    <div className="collection-toolbar">
      <nav className="collection-toolbar__tabs" aria-label="Collection sections">
        <button type="button" className="collection-tab collection-tab--active" aria-current="page">
          Gallery
          <span className="collection-tab__count">{itemCount}</span>
        </button>
        <span className="collection-tab collection-tab--disabled" title="Not available">
          Holders
        </span>
        <span className="collection-tab collection-tab--disabled" title="Not available">
          Activity
        </span>
        <span className="collection-tab collection-tab--disabled" title="Not available">
          Insights
        </span>
      </nav>

      <div className="collection-toolbar__filters">
        <div className="collection-toolbar__chips">
          <span className="collection-toolbar__status-label">
            <SlidersHorizontal className="collection-icon collection-icon--sm" aria-hidden />
            Status
          </span>
          {FILTER_CHIPS.map((chip) => {
            const active = itemFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => onItemFilterChange(chip.id)}
                className={active ? 'collection-chip collection-chip--active' : 'collection-chip'}
              >
                {chip.label}
              </button>
            );
          })}
          <button
            type="button"
            disabled
            className="collection-chip collection-chip--hide-mobile"
            title="Not available"
          >
            Properties
          </button>
          <button
            type="button"
            disabled
            className="collection-chip"
            title="Not available"
          >
            <Plus className="collection-icon collection-icon--sm" aria-hidden />
            <span className="collection-chip__label-hide-mobile">More</span>
          </button>
        </div>

        <div className="collection-toolbar__controls">
          <div className="collection-search">
            <Search className="collection-search__icon collection-icon" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by name or trait"
              className="collection-input"
              aria-label="Search items"
            />
          </div>

          <div className="collection-select-wrap">
            <label className="collection-sr-only" htmlFor="floor-sort">
              Sort items
            </label>
            <select
              id="floor-sort"
              value={sort}
              onChange={(e) => onSortChange(e.target.value as FloorSortMode)}
              className="collection-input collection-select"
            >
              <option value="default">Sort: Default</option>
              <option value="newest">Recently created</option>
              <option value="oldest">Oldest</option>
            </select>
            <ChevronDown className="collection-select__icon collection-icon" aria-hidden />
          </div>

          <div className="collection-density" role="group" aria-label="View layout">
            <button
              type="button"
              onClick={() => onDensityChange('comfortable')}
              className={
                density === 'comfortable'
                  ? 'collection-density__btn collection-density__btn--active'
                  : 'collection-density__btn'
              }
              aria-label="Grid view"
              aria-pressed={density === 'comfortable'}
            >
              <LayoutGrid className="collection-icon" />
            </button>
            <button
              type="button"
              onClick={() => onDensityChange('compact')}
              className={
                density === 'compact'
                  ? 'collection-density__btn collection-density__btn--active'
                  : 'collection-density__btn'
              }
              aria-label="Dense grid"
              aria-pressed={density === 'compact'}
            >
              <Rows3 className="collection-icon" />
            </button>
          </div>
        </div>
      </div>
      <p className="collection-sr-only">Sorted by {SORT_LABELS[sort]}</p>
    </div>
  );
};
