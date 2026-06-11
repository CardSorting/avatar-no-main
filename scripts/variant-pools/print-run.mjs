/**
 * Distributes 2160 print-run copies across variation tiers.
 * Target mix: UR 2%, SSR 4%, SR 30%, R remainder.
 */
export function printRunForVariation(gachaTier, tierCounts) {
  const urSlots = tierCounts.ur || 0;
  const ssrSlots = tierCounts.ssr || 0;
  const srSlots = tierCounts.sr || 0;
  const rSlots = tierCounts.r || 0;

  switch (gachaTier) {
    case 'ur':
      return urSlots > 0 ? Math.max(1, Math.round((2160 * 0.02) / urSlots)) : 1;
    case 'ssr':
      return ssrSlots > 0 ? Math.max(1, Math.round((2160 * 0.04) / ssrSlots)) : 1;
    case 'sr':
      return srSlots > 0 ? Math.max(1, Math.round((2160 * 0.3) / srSlots)) : 1;
    default:
      return rSlots > 0 ? Math.max(1, Math.round((2160 * 0.64) / rSlots)) : 1;
  }
}
