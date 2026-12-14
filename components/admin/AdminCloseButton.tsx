export default function AdminCloseButton({ onClick, disabled, label = "Close dialog", onDark = false }: {
  onClick: () => void; disabled?: boolean; label?: string; onDark?: boolean;
}) {
  return <button type="button" onClick={onClick} disabled={disabled} aria-label={label}
    className={`grid size-11 shrink-0 place-items-center rounded-full border focus-visible:ring-2 disabled:opacity-50 ${onDark
      ? "border-white/30 text-white hover:bg-white/10 focus-visible:ring-white"
      : "border-[#4c5534]/15 text-[#4c5534] hover:bg-[#f0eee4] focus-visible:ring-[#526b56]"}`}>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-5">
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  </button>;
}
