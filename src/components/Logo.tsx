export function Logo({ size = 28 }: { size?: number }) {
  // Custom mark: a square that is deliberately incomplete, with one corner left open and an ember dot where it resumes.
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <path d="M4 4 H28 V20" stroke="#F4F1EC" strokeWidth="2.5" /><path d="M4 4 V28 H18" stroke="#F4F1EC" strokeWidth="2.5" />
      <path d="M22 28 H28" stroke="#F4F1EC" strokeWidth="2.5" strokeDasharray="2 3" /><circle cx="28" cy="28" r="2.6" fill="#FF6542" />
    </svg>
  );
}
