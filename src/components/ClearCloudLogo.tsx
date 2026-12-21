interface ClearCloudLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

export function ClearCloudLogo({
  size = 'md',
  showWordmark = true,
}: ClearCloudLogoProps) {
  const iconBoxClass =
    size === 'sm'
      ? 'h-7 w-7 rounded-lg'
      : size === 'lg'
        ? 'h-10 w-10 rounded-xl'
        : 'h-8 w-8 rounded-[9px]';

  const textClass =
    size === 'sm'
      ? 'text-base'
      : size === 'lg'
        ? 'text-xl'
        : 'text-[17px]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <span
        aria-hidden="true"
        className={`relative flex shrink-0 items-center justify-center border border-orange-500/45 bg-gradient-to-br from-[#231912] via-[#120e0b] to-[#080706] shadow-[0_2px_10px_-2px_rgba(234,88,12,0.38)] dark:border-orange-500/60 dark:shadow-[0_0_18px_-2px_rgba(249,115,22,0.5)] ${iconBoxClass}`}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          className="h-[72%] w-[72%]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="cc-mark-grad" x1="4" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fdba74" />
              <stop offset="50%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#ea580c" />
            </linearGradient>
          </defs>
          {/* Architectural Cloud Outline */}
          <path
            d="M9.5 22.5H23C25.4853 22.5 27.5 20.4853 27.5 18C27.5 15.6935 25.7647 13.7921 23.5281 13.5306C22.8142 10.0852 19.7619 7.5 16.1 7.5C12.2408 7.5 9.0552 10.3738 8.5698 14.1005C6.3822 14.5223 4.7 16.4489 4.7 18.75C4.7 20.8211 6.3789 22.5 8.45 22.5H9.5Z"
            stroke="url(#cc-mark-grad)"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Inner Signal Wire + Nodes */}
          <path
            d="M11 17.5H14.8L16.8 14.8L19.1 17.5H21.6"
            stroke="#ffedd5"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="10.7" cy="17.5" r="1.4" fill="#f97316" />
          <circle cx="21.7" cy="17.5" r="1.4" fill="#fb923c" />
        </svg>
      </span>
      {showWordmark && (
        <span
          className={`font-display font-bold tracking-tight text-stone-900 dark:text-stone-50 ${textClass}`}
        >
          MyClear
          <span className="text-orange-600 dark:text-orange-400">Cloud</span>
        </span>
      )}
    </span>
  );
}
