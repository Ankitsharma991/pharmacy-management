export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'

const VARIANTS: Record<ButtonVariant, string> = {
  // Navy text on teal keeps the accent readable (white on #14B8A6 is too faint).
  primary: 'bg-accent text-navy hover:bg-accent-strong hover:text-white border border-transparent',
  secondary: 'bg-white text-navy border border-slate-300 hover:bg-slate-50',
  ghost: 'text-slate-600 border border-transparent hover:bg-slate-100 hover:text-navy',
  danger: 'bg-red-600 text-white border border-transparent hover:bg-red-700',
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
}

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md') {
  return [
    'inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap transition-colors',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
    'disabled:pointer-events-none disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
  ].join(' ')
}
