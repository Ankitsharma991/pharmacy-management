export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
        <rect width="32" height="32" rx="6" fill={dark ? '#16324F' : '#1F4266'} />
        <path d="M13 7h6v6h6v6h-6v6h-6v-6H7v-6h6z" fill="#14B8A6" />
      </svg>
      <span className={`text-[15px] font-semibold tracking-tight ${dark ? 'text-navy' : 'text-white'}`}>RxDesk</span>
    </div>
  )
}
