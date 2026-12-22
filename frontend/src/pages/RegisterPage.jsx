import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Badge, Button, Input } from '../components/common';
import { getDashboardPathByRole, useAuth } from '../context/AuthContext';

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialParam = searchParams.get('role');
  const initialRole =
    initialParam === 'buyer' || initialParam === 'admin' ? initialParam : 'farmer';

  const [role, setRole] = useState(initialRole);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [adminInviteCode, setAdminInviteCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [errorDetails, setErrorDetails] = useState([]);
  const [success, setSuccess] = useState('');

  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setErrorDetails([]);
    setSuccess('');

    if (!name.trim() || name.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please provide a valid email address.');
      return;
    }
    if (!phone.trim() || phone.trim().length < 7) {
      setError('Please enter a valid phone number (at least 7 digits).');
      return;
    }
    if (!address.trim() || address.trim().length < 3) {
      setError('Please enter your farm or business address.');
      return;
    }
    if (role === 'admin' && !adminInviteCode.trim()) {
      setError('Administrator invite code is required for Admin accounts.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await register({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        role,
        password,
        ...(role === 'admin' ? { adminInviteCode: adminInviteCode.trim() } : {}),
      });

      const createdRole = res.data.user.role;
      setSuccess(
        `Account created for ${res.data.user.name}. Redirecting to your ${createdRole} dashboard...`
      );
      setTimeout(() => {
        navigate(getDashboardPathByRole(createdRole), { replace: true });
      }, 450);
    } catch (err) {
      setError(err.message || 'Registration failed. Please review your details.');
      if (Array.isArray(err.details)) {
        setErrorDetails(err.details);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-full bg-[#F0FDF4]/45 px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto grid max-w-6xl overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white shadow-[0_18px_50px_rgba(20,83,45,0.08)] lg:grid-cols-12">
        {/* Brand Panel */}
        <div className="flex flex-col justify-between bg-[#14532D] p-8 text-white sm:p-10 lg:col-span-5">
          <div className="space-y-6">
            <Badge
              tone="forest"
              className="border border-emerald-600/50 bg-[#15803D] text-white"
            >
              Join CropBridge
            </Badge>
            <h1 className="font-display text-3xl font-bold leading-tight text-white">
              {role === 'farmer'
                ? 'Sell your harvest directly to verified buyers.'
                : role === 'buyer'
                  ? 'Source traceable harvests straight from the farm gate.'
                  : 'Govern platform onboarding and marketplace trust.'}
            </h1>
            <p className="text-sm leading-relaxed text-emerald-100/85">
              {role === 'farmer'
                ? 'Create your grower or FPO account to list crops, receive competitive bids, and eliminate mandi brokerage.'
                : role === 'buyer'
                  ? 'Register your mill, retail chain, or export business to discover graded farm lots and negotiate directly.'
                  : 'Admin accounts require a valid invite code and govern user verification across CropBridge.'}
            </p>
          </div>

          <div className="mt-10 space-y-3 rounded-2xl border border-white/15 bg-white/10 p-5 text-xs leading-relaxed text-emerald-50">
            <p className="flex items-center gap-2 font-semibold text-white">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              Encrypted Credentials &amp; Role Access
            </p>
            <p>
              Your password is hashed with bcrypt before storage and your session is secured with a
              signed JSON Web Token.
            </p>
          </div>
        </div>

        {/* Form Panel */}
        <div className="p-8 sm:p-10 lg:col-span-7">
          <div className="mx-auto max-w-lg">
            <h2 className="font-display text-2xl font-bold text-[#1F2937]">Create your account</h2>
            <p className="mt-1 text-sm text-gray-500">
              Already registered?{' '}
              <Link to="/login" className="font-semibold text-[#15803D] hover:text-[#14532D] hover:underline">
                Sign in here
              </Link>
            </p>

            {/* Role Selector */}
            <div className="mt-6 grid grid-cols-3 gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F0FDF4] p-1">
              <button
                type="button"
                onClick={() => setRole('farmer')}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition-all sm:text-sm ${
                  role === 'farmer'
                    ? 'bg-[#15803D] text-white shadow-xs'
                    : 'text-[#1F2937] hover:bg-white hover:text-[#15803D]'
                }`}
              >
                <Sprout className="h-4 w-4" />
                Farmer
              </button>
              <button
                type="button"
                onClick={() => setRole('buyer')}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition-all sm:text-sm ${
                  role === 'buyer'
                    ? 'bg-[#15803D] text-white shadow-xs'
                    : 'text-[#1F2937] hover:bg-white hover:text-[#15803D]'
                }`}
              >
                <Building2 className="h-4 w-4" />
                Buyer
              </button>
              <button
                type="button"
                onClick={() => setRole('admin')}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition-all sm:text-sm ${
                  role === 'admin'
                    ? 'bg-[#15803D] text-white shadow-xs'
                    : 'text-[#1F2937] hover:bg-white hover:text-[#15803D]'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Admin
              </button>
            </div>

            {error && (
              <Alert variant="error" className="mt-5" title={error}>
                {errorDetails.length > 0 && (
                  <ul className="mt-1 list-disc pl-4 text-xs">
                    {errorDetails.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </Alert>
            )}
            {success && (
              <Alert variant="success" className="mt-5">
                {success}
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="reg-name"
                  label="Full Name"
                  placeholder={role === 'farmer' ? 'e.g. Rajendra Patel' : 'e.g. Meera Krishnan'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
                <Input
                  id="reg-phone"
                  label="Phone Number"
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>

              <Input
                id="reg-email"
                label="Email Address"
                type="email"
                placeholder="you@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <Input
                id="reg-address"
                label={role === 'farmer' ? 'Farm / Village Address' : 'Business / Delivery Address'}
                placeholder="e.g. Village Ashta, Sehore, Madhya Pradesh"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />

              {role === 'admin' && (
                <Input
                  id="reg-admin-code"
                  label="Admin Invite Code"
                  placeholder="Enter administrator invite code"
                  value={adminInviteCode}
                  onChange={(e) => setAdminInviteCode(e.target.value)}
                  required
                />
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="reg-password"
                  label="Password"
                  type="password"
                  placeholder="Min. 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <Input
                  id="reg-confirm"
                  label="Confirm Password"
                  type="password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                {submitting ? 'Creating Account...' : `Create ${role} Account`}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
