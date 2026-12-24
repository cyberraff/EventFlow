import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { authApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/utils';

export function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [devToken, setDevToken] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await authApi.register({ name, email, password });
      setRegisteredEmail(res.data?.data?.email || email);
      if (res.data?.data?.verificationToken) {
        setDevToken(res.data.data.verificationToken);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Registration failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  if (registeredEmail) {
    return (
      <div className="mx-auto max-w-md py-10">
        <div className="card space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
          <h1 className="text-2xl font-bold text-gray-900">Check your email</h1>
          <p className="text-sm text-gray-600">
            We created your account for <span className="font-medium">{registeredEmail}</span>.
            Please verify your email address before signing in.
          </p>

          {devToken && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-800">
              <p className="font-semibold">Development verification token</p>
              <p className="mt-1 break-all font-mono">{devToken}</p>
              <Link
                to={`/verify-email?token=${encodeURIComponent(devToken)}`}
                className="mt-2 inline-block font-semibold text-indigo-700 underline"
              >
                Verify now →
              </Link>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2">
            <Link to="/verify-email" className="btn btn-primary w-full">
              Enter verification token
            </Link>
            <Link to="/login" className="btn btn-secondary w-full">
              Go to Sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="card">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-gray-900">Create account</h1>
          <p className="mt-1 text-sm text-gray-600">Join EventFlow today</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="register-name" className="label">
              Full Name
            </label>
            <input
              id="register-name"
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input"
              placeholder="Jane Doe"
            />
          </div>

          <div>
            <label htmlFor="register-email" className="label">
              Email
            </label>
            <input
              id="register-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="register-password" className="label">
              Password
            </label>
            <input
              id="register-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
              placeholder="At least 8 characters"
            />
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary w-full py-2.5" disabled={loading}>
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-600">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-indigo-600 hover:text-indigo-500">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default RegisterPage;
