import { useState } from 'react';
import { Shield, Lock, User as UserIcon, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';

interface AdminLoginProps {
  onLoginSuccess: (token: string) => void;
}

export default function AdminLogin({ onLoginSuccess }: AdminLoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: email, password })
      });

      const data = await res.json();

      if (res.ok) {
        localStorage.setItem('admin_token', data.access_token);
        onLoginSuccess(data.access_token);
      } else {
        setError(data.detail || 'Login failed');
      }
    } catch (err) {
      setError('Connection error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-20">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="border border-[#141414] p-8 bg-white/50 space-y-8"
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="w-12 h-12 bg-[#141414] flex items-center justify-center">
            <Shield className="w-6 h-6 text-[#E4E3E0]" />
          </div>
          <h2 className="text-2xl font-serif italic">Admin Portal Access</h2>
          <p className="text-[10px] font-mono uppercase opacity-50">Authorized Personnel Only</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase opacity-50 flex items-center gap-2">
              <UserIcon className="w-3 h-3" /> Identifier
            </label>
            <input 
              type="text"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full bg-transparent border-b border-[#141414] py-2 text-sm focus:outline-none"
              placeholder="admin@portal.db"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase opacity-50 flex items-center gap-2">
              <Lock className="w-3 h-3" /> Password
            </label>
            <input 
              type="password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-transparent border-b border-[#141414] py-2 text-sm focus:outline-none"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="text-[10px] font-mono uppercase text-red-600 text-center">{error}</p>
          )}

          <button 
            type="submit" 
            disabled={loading}
            className="w-full bg-[#141414] text-[#E4E3E0] py-3 text-xs font-bold uppercase tracking-widest hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Establish Session'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
