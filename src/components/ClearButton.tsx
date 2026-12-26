type ClearButtonProps = {
  label: string
  onClick: () => void
  className?: string
}

export function ClearButton({ label, onClick, className = '' }: ClearButtonProps) {
  return (
    <button
      type="button"
      aria-label={`Clear ${label}`}
      onClick={onClick}
      className={`grid w-8 shrink-0 place-items-center rounded-[0.2rem] text-[#68e9aa] hover:bg-[#34976866] hover:text-[#f4fbff] ${className}`}
    >
      <span
        aria-hidden="true"
        className="relative size-3.5 before:absolute before:inset-x-0 before:top-1/2 before:h-0.5 before:-translate-y-1/2 before:rotate-45 before:bg-current after:absolute after:inset-x-0 after:top-1/2 after:h-0.5 after:-translate-y-1/2 after:-rotate-45 after:bg-current"
      />
    </button>
  )
}
