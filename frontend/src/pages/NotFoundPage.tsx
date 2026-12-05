import { Link } from 'react-router-dom'
import { buttonClass } from '../components/common/button-styles'

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-center gap-3 py-20 text-center">
      <p className="text-sm font-medium text-accent-strong">404</p>
      <h1 className="text-lg font-semibold">Page not found</h1>
      <p className="text-slate-500">The page you're looking for doesn't exist or was moved.</p>
      <Link to="/" className={buttonClass('secondary')}>
        Back to dashboard
      </Link>
    </div>
  )
}
