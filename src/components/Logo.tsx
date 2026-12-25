/** The Genie mark: a speech-bubble genie with a twig topknot, rising from a bowl. Same drawing as app/icon.svg, without the tile. */
export function Mark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="7 0 50 64" className={className} aria-hidden="true">
      <path fill="#3A1238" d="M32 11.5C42.5 11.5 50 17.3 50 25.6C50 33.5 43.5 38 37 39.6C32.5 40.7 33 44.5 38.5 48H22.5C17.5 44.5 17.5 40.5 20.5 37.4C16.5 34.8 14 30.7 14 25.6C14 17.3 21.5 11.5 32 11.5Z" />
      <path fill="#1E7F4F" d="M31.5 12.5C24.5 12.5 20.5 8.5 20.5 3C27.5 2.5 32 6 31.5 12.5ZM32 12C31.5 5 36 1 43.5 1.5C43.5 8 39 12.5 32 12Z" />
      <path fill="#FFC23D" d="M26 20.5a2.2 3 0 0 1 0 6a2.2 3 0 0 1 0-6ZM38 20.5a2.2 3 0 0 1 0 6a2.2 3 0 0 1 0-6Z" />
      <path fill="none" stroke="#FFC23D" strokeWidth="2.2" strokeLinecap="round" d="M28.5 30.5C30.5 32.3 33.5 32.3 35.5 30.5" />
      <path fill="#EA580C" d="M9 46.5H55C55 56.5 46.5 62.5 32 62.5S9 56.5 9 46.5Z" />
    </svg>
  );
}

/** shortOnPhones: only the mark on narrow screens, where the header also holds the menu. */
export function Logo({ shortOnPhones = false }: { shortOnPhones?: boolean }) {
  return (
    <span className="flex items-center gap-2 font-display text-xl font-extrabold leading-none text-brinjal">
      <Mark className="h-9 w-7" />
      <span className={shortOnPhones ? "hidden sm:inline" : ""}>Twiggy Genie</span>
    </span>
  );
}
