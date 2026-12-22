import { ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Badge, Button, Input } from '../components/common';
import { getDashboardPathByRole, useAuth } from '../context/AuthContext';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const res = await login({ email: email.trim(), password });
      const role = res.data.user.role;
      setSuccess(`Welcome back, ${res.data.user.name}. Redirecting to your ${role} dashboard...`);
      setTimeout(() => {
        navigate(getDashboardPathByRole(role), { replace: true });
      }, 350);
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-full bg-[#F0FDF4]/45 px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto grid max-w-6xl overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white shadow-[0_18px_50px_rgba(20,83,45,0.08)] lg:grid-cols-12">
        {/* Brand Side Panel */}
        <div className="flex flex-col justify-between bg-[#14532D] p-8 text-white sm:p-10 lg:col-span-5">
          <div className="space-y-6">
            <Badge
              tone="forest"
              className="border border-emerald-600/50 bg-[#15803D] text-white"
            >
              <Lock className="h-3.5 w-3.5" />
              JWT-Protected Authentication
            </Badge>
            <h1 className="font-display text-3xl font-bold leading-tight text-white">
              Welcome back to direct farm trade.
            </h1>
            <p className="text-sm leading-relaxed text-emerald-100/85">
              Sign in with your CropBridge account. We automatically route you to your dedicated
              Farmer, Buyer, or Admin dashboard.
            </p>
          </div>

          <ul className="mt-10 space-y-3 text-sm text-emerald-100/90">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              Farmers route to Harvest &amp; Offer Management
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              Buyers route to Direct Procurement &amp; Bids
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              Admins route to User &amp; Role Governance
            </li>
          </ul>
        </div>

        {/* Form Panel */}
        <div className="p-8 sm:p-10 lg:col-span-7">
          <div className="mx-auto max-w-md">
            <h2 className="font-display text-2xl font-bold text-[#1F2937]">Sign in to CropBridge</h2>
            <p className="mt-1 text-sm text-gray-500">
              New to the platform?{' '}
              <Link to="/register" className="font-semibold text-[#15803D] hover:text-[#14532D] hover:underline">
                Create an account
              </Link>
            </p>

            {error && (
              <Alert variant="error" className="mt-5">
                {error}
              </Alert>
            )}
            {success && (
              <Alert variant="success" className="mt-5">
                {success}
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <Input
                id="login-email"
                label="Email Address"
                type="email"
                placeholder="you@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Input
                id="login-password"
                label="Password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
