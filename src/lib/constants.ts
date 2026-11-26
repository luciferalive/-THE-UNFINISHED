export const CATEGORIES = [
  ['software', 'Software'], ['websites', 'Websites'], ['applications', 'Applications'], ['hardware', 'Hardware'],
  ['engineering', 'Engineering'], ['robotics', 'Robotics'], ['science', 'Science'], ['research', 'Research'],
  ['design', 'Design'], ['business', 'Business'], ['creative', 'Creative'], ['open-source', 'Open Source'], ['other', 'Other'],
] as const;
export const categoryLabel = (slug: string) => CATEGORIES.find((c) => c[0] === slug)?.[1] ?? slug;

export type Mode = 'collaboration' | 'takeover' | 'adoption';
export const MODES: Record<Mode, { label: string; action: string; blurb: string; path: string; color: string }> = {
  collaboration: { label: 'Collaboration', action: 'Request to collaborate', blurb: 'The creator is still in, but needs more hands.', path: '/collaborate', color: 'text-violet' },
  takeover: { label: 'Takeover', action: 'Propose takeover', blurb: 'The creator wants someone else to take control.', path: '/takeover', color: 'text-ember' },
  adoption: { label: 'Adoption', action: 'Request adoption', blurb: 'Abandoned, available under stated terms.', path: '/adoption', color: 'text-mint' },
};
export const STATUS_LABEL: Record<string, string> = { draft: 'Draft', open: 'Open', in_transfer: 'In transfer', resurrected: 'Resurrected', archived: 'Archived' };

export const LIMITS = { fileBytes: 25 * 1024 * 1024, imageBytes: 5 * 1024 * 1024, avatarBytes: 2 * 1024 * 1024 };
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
export const FILE_TYPES = ['application/pdf', 'application/zip', 'text/plain', 'text/markdown', 'image/png', 'image/jpeg', 'image/webp', 'application/json'];
