import { useState } from 'react';
import { checkinApi } from '@/lib/api';
import { Ticket } from 'lucide-react';

interface CheckinResult {
  result: string;
  ticketCode?: string;
  ticketId?: string;
}

export function CheckinPage() {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<CheckinResult | null>(null);
  const [error, setError] = useState('');

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      const res = await checkinApi.post('/validate', { code });
      setResult(res.data.data);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Check-in failed');
    }
  };

  return (
    <div className="max-w-xl mx-auto py-8 px-4">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Check-in</h1>
        <button className="flex items-center gap-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 px-4 py-2">
          <Ticket className="w-4 h-4 mr-1" /> Scan QR Code
        </button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="col-span-2 md:col-span-2 lg:col-span-2">
          <form onSubmit={handleScan} className="space-y-4">
            <div className="relative">
              <input
                type="text"
                value={code}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCode(e.target.value)}
                placeholder="Ticket code or QR payload..."
                className="w-full pl-10 py-2 input"
              />
              <button
                type="submit"
                className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center px-3 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700"
              >
                Scan
              </button>
            </div>
            {error && (
              <div className="rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                {error}
              </div>
            )}
          </form>
        </div>

        <div className="col-span-1 md:col-span-1 lg:col-span-1">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
            <h3 className="text-sm font-semibold text-gray-600 mb-4">Scan Result</h3>
            {result ? (
              <div
                className={`p-4 rounded-lg text-center ${result.result === 'success' ? 'bg-green-50' : 'bg-red-50'}`}
              >
                <div
                  className={`text-4xl mb-2 ${result.result === 'success' ? 'text-green-600' : 'text-red-600'}`}
                >
                  {result.result === 'success' ? '✓' : '✗'}
                </div>
                <p className="font-semibold text-gray-900 mb-1">{result.result}</p>
                {result.ticketCode && (
                  <p className="text-sm text-gray-600 mt-1">Ticket: {result.ticketCode}</p>
                )}
              </div>
            ) : (
              <div className="text-center text-gray-500">Scan a ticket to begin</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default CheckinPage;
