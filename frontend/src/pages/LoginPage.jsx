import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { errorMessage } from '../lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'

export default function LoginPage() {
  const { login, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [searchParams] = useSearchParams()
  const [form, setForm] = useState({ email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isAuthenticated) navigate('/dashboard', { replace: true })
  }, [isAuthenticated, navigate])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const email = form.email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setError('Enter a valid email address.')
      return
    }
    setLoading(true)
    try {
      const user = await login(email, form.password)
      toast.success(`Welcome back, ${user.fullName.split(' ')[0]}.`)
      navigate('/dashboard')
    } catch (err) {
      setError(errorMessage(err, 'Unable to sign in. Check your email and password.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-black px-5 py-8 text-white sm:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-[480px] flex-col justify-center">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5">
            <img src="/Brandlogo.svg" alt="FeedbackIQ logo" className="h-10 w-auto" />
            <img src="/Brandname.svg" alt="FeedbackIQ" className="h-6 w-auto" />
          </Link>

          <div className="mt-10 rounded-2xl border border-white/[0.08] bg-[#0B0B0B] p-6 sm:p-8">
            <p className="text-[12px] tracking-[0.2em] text-[#8A8A8A]">WELCOME BACK</p>
            <h1 className="mt-4 text-[2rem] font-semibold leading-[1.05] tracking-[-0.04em] text-white sm:text-[2.4rem]">Sign in</h1>
            <p className="mt-3 text-[14px] leading-7 text-[#B3B3B3]">Enter your email and password to continue.</p>

            {searchParams.get('expired') && (
              <Alert className="mt-6 border-amber-500/20 bg-amber-500/10 text-amber-200">
                <AlertDescription>Session expired. Please sign in again to continue.</AlertDescription>
              </Alert>
            )}

            <form onSubmit={submit} className="mt-7 space-y-5">
              {error && (
                <Alert className="border-rose-500/20 bg-rose-500/10 text-rose-200">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-[#D4D4D4]">Email address</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="name@company.com"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-[#666]"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-[#D4D4D4]">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    placeholder="Enter your password"
                    value={form.password}
                    onChange={(event) => setForm({ ...form, password: event.target.value })}
                    className="border-white/10 bg-white/[0.03] pr-11 text-white placeholder:text-[#666]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-white p-1 text-black transition-colors hover:bg-[#E6E6E6]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <Button type="submit" disabled={loading} className="w-full rounded-full bg-white text-black hover:bg-[#EAEAEA]">
                {loading ? 'Signing in...' : 'Sign in'}
                {!loading && <ArrowRight size={16} />}
              </Button>
            </form>
          </div>

          <p className="mt-6 text-center text-[14px] text-[#8A8A8A]">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="text-white underline decoration-white/20 underline-offset-4 transition-colors hover:decoration-white/60">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
