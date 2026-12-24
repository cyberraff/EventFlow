import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { authApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/utils';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await authApi.verifyEmail(token.trim());
      setVerified(true);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid or expired verification token.'));
    } finally {
      setLoading(false);
    }
  };

  if (verified) {
    return (
      <div className="mx-auto max-w-md py-10">
        <div className="card space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
          <h1 className="text-2xl font-bold text-gray-900">Email verified</h1>
          <p className="text-sm text-gray-600">
            Your email has been verified. You can now sign in to your account.
          </p>
          <Link to="/login" className="btn btn-primary w-full">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="card">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-gray-900">Verify your email</h1>
          <p className="mt-1 text-sm text-gray-600">
            Paste the verification token sent to your email address.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="verify-token" className="label">
              Verification Token
            </label>
            <input
              id="verify-token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="input font-mono text-xs"
              placeholder="Paste your token here"
            />
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary w-full py-2.5" disabled={loading}>
            {loading ? 'Verifying...' : 'Verify Email'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default VerifyEmailPage;
