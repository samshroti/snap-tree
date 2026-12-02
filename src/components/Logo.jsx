export default function Logo({ size = 'md' }) {
  const dimensions = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';

  return (
    <div
      className={`${dimensions} rounded-xl bg-amber-950/60 border border-amber-800/60 flex items-center justify-center shrink-0`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-5 h-5 text-amber-600"
      >
        {/* Main trunk */}
        <path d="M12 21V9" />
        {/* Primary branches */}
        <path d="M12 15l-5-4" />
        <path d="M12 13l5-4" />
        {/* Secondary twigs */}
        <path d="M7 11V7" />
        <path d="M7 11l-3-1" />
        <path d="M17 9V5" />
        <path d="M17 9l3-1" />
        {/* Top crown fork */}
        <path d="M12 9l-2.5-3.5" />
        <path d="M12 9l2.5-3.5" />
      </svg>
    </div>
  );
}