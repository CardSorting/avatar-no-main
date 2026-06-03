'use client';

import React from 'react';

export type CollectionStat = {
  label: string;
  value: string;
  hint?: string;
};

interface PublicCollectionStatsBarProps {
  stats: CollectionStat[];
}

export const PublicCollectionStatsBar: React.FC<PublicCollectionStatsBarProps> = ({ stats }) => {
  return (
    <div className="os-stats-scroll overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 sm:overflow-visible">
      <dl className="flex items-end gap-0 min-w-max sm:min-w-0">
        {stats.map((stat, index) => (
          <React.Fragment key={stat.label}>
            {index > 0 && (
              <div className="os-stat-divider mx-5 sm:mx-8 lg:mx-10 shrink-0" aria-hidden />
            )}
            <div className="shrink-0">
              <dt className="text-[11px] sm:text-[12px] leading-4 font-normal text-[#8a939b] whitespace-nowrap">
                {stat.label}
              </dt>
              <dd
                className="text-[20px] sm:text-[24px] font-medium text-white tabular-nums leading-none mt-1.5 tracking-[-0.02em]"
                title={stat.hint}
              >
                {stat.value}
              </dd>
            </div>
          </React.Fragment>
        ))}
      </dl>
    </div>
  );
};
