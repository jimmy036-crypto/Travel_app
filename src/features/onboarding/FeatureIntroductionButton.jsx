export function FeatureIntroductionButton({
  onOpen,
  className = '',
  compact = false,
}) {
  return (
    <button
      type="button"
      data-testid="feature-introduction-button"
      aria-label="認識 Travel"
      onClick={onOpen}
      className={`min-h-11 rounded-xl bg-[var(--travel-wash)] px-4 py-2 font-bold text-[var(--travel-link)] hover:brightness-95 ${className}`}
    >
      {compact ? '認識 Travel' : '✨ 認識 Travel'}
    </button>
  );
}
