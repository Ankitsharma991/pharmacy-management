import { LogIn } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { isInvalidCredentials } from '../../api/auth'
import { getErrorMessage } from '../../api/errors'
import { Button } from '../../components/common/Button'
import { Alert } from '../../components/common/States'
import { Field } from '../../components/forms/Field'
import { Logo } from '../../components/layout/Logo'
import { useAuth } from '../../hooks/useAuth'

export function LoginPage() {
  const { status, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/'

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (status === 'authenticated') return <Navigate to={redirectTo} replace />

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors = {
      username: username.trim() ? undefined : 'Enter your username.',
      password: password ? undefined : 'Enter your password.',
    }
    setErrors(nextErrors)
    setFormError(null)
    if (nextErrors.username || nextErrors.password) return

    setSubmitting(true)
    try {
      await login(username.trim(), password)
      navigate(redirectTo, { replace: true })
    } catch (error) {
      setFormError(
        isInvalidCredentials(error)
          ? 'Incorrect username or password, or the account is inactive.'
          : getErrorMessage(error),
      )
      setPassword('')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Logo dark />
        </div>

        <div className="card p-6 shadow-sm">
          <h1 className="text-lg font-semibold">Sign in</h1>
          <p className="mt-0.5 mb-5 text-slate-500">Use the account your administrator created for you.</p>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {formError && <Alert>{formError}</Alert>}

            <Field label="Username" htmlFor="username" error={errors.username}>
              <input
                id="username"
                className="input"
                autoComplete="username"
                autoFocus
                value={username}
                aria-invalid={!!errors.username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </Field>

            <Field label="Password" htmlFor="password" error={errors.password}>
              <input
                id="password"
                type="password"
                className="input"
                autoComplete="current-password"
                value={password}
                aria-invalid={!!errors.password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>

            <Button type="submit" variant="primary" icon={LogIn} loading={submitting} className="w-full">
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </div>

        <p className="mt-4 text-center text-xs text-slate-400">Pharmacy management · Branch inventory &amp; billing</p>
      </div>
    </div>
  )
}
