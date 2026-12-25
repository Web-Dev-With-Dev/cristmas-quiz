import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock, Mail, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuthStore } from '../store/useAuthStore';
import { BrandCrest } from '../components/BrandCrest';
import { SnowAndSparkles } from '../components/SnowAndSparkles';

export const HostLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const setAdmin = useAuthStore((s) => s.setAdmin);

  const [email, setEmail] = useState('host@gdgocldce.org');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAdmin(res.admin, res.token);
      navigate('/host/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Invalid credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="parchment-bg relative min-h-screen flex items-center justify-center px-4 py-10">
      <SnowAndSparkles lite />

      <div className="relative z-20 max-w-md w-full">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-ui font-medium text-burgundy hover:underline mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Landing Page
        </Link>

        <div className="parchment-card rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <BrandCrest size="md" />
            <h1 className="font-display text-2xl font-bold text-burgundy mt-2">Host Portal</h1>
            <p className="font-serif italic text-base text-dark-brown/80">
              Authorized event organizers only
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block font-ui text-xs font-semibold uppercase tracking-wider text-dark-brown mb-1">
                Organizer Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-dark-brown/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-cream border-2 border-gold/60 focus:border-burgundy focus:outline-none font-ui text-sm text-dark-brown"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-ui text-xs font-semibold uppercase tracking-wider text-dark-brown mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-dark-brown/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter host password"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-cream border-2 border-gold/60 focus:border-burgundy focus:outline-none font-ui text-sm text-dark-brown"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-burgundy/10 border border-burgundy/40 px-4 py-2.5 text-sm font-ui text-burgundy">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="wax-seal-btn w-full py-3.5 rounded-full font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-gold" />
              {loading ? 'Verifying...' : 'Sign In as Host'}
            </button>
          </form>

          <p className="text-center font-ui text-xs text-dark-brown/65 mt-5">
            Seeded default: <code>host@gdgocldce.org</code> (password in <code>.env</code>)
          </p>
        </div>
      </div>
    </div>
  );
};
