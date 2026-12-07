import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { errorMessage } from '../lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'

export default function RegisterPage() {
  const { register, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isAuthenticated) navigate('/dashboard', { replace: true })
  }, [isAuthenticated, navigate])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const fullName = form.fullName.trim()
    const email = form.email.trim().toLowerCase()
    if (!fullName) { setError('Full name is required.'); return }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { setError('Enter a valid email address.'); return }
    if (form.password !== form.confirm) { setError('Passwords do not match.'); return }
    if (form.password.length < 8) { setError('Password must be at least 8 characters.'); return }
    if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) { setError('Password must contain at least one letter and one number.'); return }
    setLoading(true)
    try {
      const user = await register(fullName, email, form.password)
      toast.success(`Account created. Welcome, ${user.fullName.split(' ')[0]}.`)
      navigate('/dashboard')
    } catch (err) {
      if (err?.response?.data?.code === 'EMAIL_IN_USE') setError('An account with this email already exists. Sign in instead.')
      else setError(errorMessage(err, 'Unable to create your account.'))
    } finally {
      setLoading(false)
    }
  }

  const field = (id, label, type, value, onChange, placeholder, extra) => (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[#D4D4D4]">{label}</Label>
      <div className={extra ? 'relative' : ''}>
        <Input id={id} type={type} required value={value} onChange={onChange} placeholder={placeholder}
          className={'border-white/10 bg-white/[0.03] text-white placeholder:text-[#666] ' + (extra ? 'pr-11' : '')} />
        {extra}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-black px-5 py-8 text-white sm:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-[480px] flex-col justify-center">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5">
            <img src="/Brandlogo.svg" alt="FeedbackIQ logo" className="h-10 w-auto" />
            <img src="/Brandname.svg" alt="FeedbackIQ" className="h-6 w-auto" />
          </Link>
          <div className="mt-10 rounded-2xl border border-white/[0.08] bg-[#0B0B0B] p-6 sm:p-8">
            <p className="text-[12px] tracking-[0.2em] text-[#8A8A8A]">GET STARTED</p>
            <h1 className="mt-4 text-[2rem] font-semibold leading-[1.05] tracking-[-0.04em] text-white sm:text-[2.4rem]">Create account</h1>
            <p className="mt-3 text-[14px] leading-7 text-[#B3B3B3]">Set up your workspace to start analysing feedback.</p>
            <form onSubmit={submit} className="mt-7 space-y-5">
              {error && <Alert className="border-rose-500/20 bg-rose-500/10 text-rose-200"><AlertDescription>{error}</AlertDescription></Alert>}
              {field('fullName', 'Full name', 'text', form.fullName, (e) => setForm({ ...form, fullName: e.target.value }), 'Your name')}
              {field('email', 'Email address', 'email', form.email, (e) => setForm({ ...form, email: e.target.value }), 'name@company.com')}
              {field('password', 'Password', showPassword ? 'text' : 'password', form.password, (e) => setForm({ ...form, password: e.target.value }), 'At least 8 characters',
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-white p-1 text-black hover:bg-[#E6E6E6]" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              )}
              {field('confirm', 'Confirm password', showConfirm ? 'text' : 'password', form.confirm, (e) => setForm({ ...form, confirm: e.target.value }), 'Repeat password',
                <button type="button" onClick={() => setShowConfirm((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-white p-1 text-black hover:bg-[#E6E6E6]" aria-label={showConfirm ? 'Hide password' : 'Show password'}>{showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              )}
              <Button type="submit" disabled={loading} className="w-full rounded-full bg-white text-black hover:bg-[#EAEAEA]">
                {loading ? 'Creating account...' : 'Create account'}
                {!loading && <ArrowRight size={16} />}
              </Button>
            </form>
          </div>
          <p className="mt-6 text-center text-[14px] text-[#8A8A8A]">
            Already have an account?{' '}
            <Link to="/login" className="text-white underline decoration-white/20 underline-offset-4 transition-colors hover:decoration-white/60">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
