import { useState, useRef } from 'react';
import { Shield, Lock, User as UserIcon, Loader2, GraduationCap, Camera, ArrowRight, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

interface PortalLoginProps {
  onLoginSuccess: (token: string, role: string) => void;
}

export default function PortalLogin({ onLoginSuccess }: PortalLoginProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [role, setRole] = useState<'student' | 'admin'>('student');
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      if (mode === 'login') {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: identifier, password })
        });

        const data = await res.json();

        if (res.ok) {
          localStorage.setItem('auth_token', data.access_token);
          localStorage.setItem('user_role', role);
          onLoginSuccess(data.access_token, role);
        } else {
          setError(data.detail || 'Login failed');
        }
      } else {
        // Admin Signup logic (Student signup moved to Admin Dashboard)
        const res = await fetch('/api/auth/register/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email: identifier, password })
        });

        if (res.ok) {
          setSuccess('Admin registration successful. Please login.');
          setMode('login');
        } else {
          const data = await res.json();
          setError(data.detail || 'Registration failed');
        }
      }
    } catch (err) {
      setError('Connection error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-10">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="border border-[#1F1F1F] p-8 bg-[#0F0F0F] space-y-8 shadow-2xl rounded-lg relative overflow-hidden"
      >
        {/* Subtle background glow */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-[#3B82F6]/10 blur-[100px] rounded-full" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-[#3B82F6]/5 blur-[100px] rounded-full" />

        <div className="flex flex-col items-center gap-4 text-center relative z-10">
          <motion.div 
            key={role}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-14 h-14 bg-[#FAFAFA] flex items-center justify-center rounded-xl shadow-lg shadow-black/50"
          >
            {role === 'admin' ? <Shield className="w-7 h-7 text-[#050505]" /> : <GraduationCap className="w-7 h-7 text-[#050505]" />}
          </motion.div>
          <div className="space-y-1">
            <h2 className="text-2xl font-serif italic tracking-tight">
              {mode === 'login' ? 'Establish Session' : 'Admin Enrollment'}
            </h2>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#A1A1AA]">
              {role === 'admin' ? 'Administrative Access' : 'Student Identity Verification'}
            </p>
          </div>
          
          <div className="flex bg-[#050505] p-1 w-full rounded-md border border-[#1F1F1F]">
            <button 
              type="button"
              onClick={() => { setRole('student'); setMode('login'); }}
              className={cn(
                "flex-1 py-2 text-[10px] font-mono uppercase tracking-widest transition-all rounded-sm",
                role === 'student' ? "bg-[#1F1F1F] text-[#FAFAFA] shadow-sm" : "text-[#A1A1AA] hover:text-[#FAFAFA]"
              )}
            >
              Student
            </button>
            <button 
              type="button"
              onClick={() => setRole('admin')}
              className={cn(
                "flex-1 py-2 text-[10px] font-mono uppercase tracking-widest transition-all rounded-sm",
                role === 'admin' ? "bg-[#1F1F1F] text-[#FAFAFA] shadow-sm" : "text-[#A1A1AA] hover:text-[#FAFAFA]"
              )}
            >
              Admin
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 relative z-10">
          <AnimatePresence mode="wait">
            {mode === 'signup' && role === 'admin' && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-4 overflow-hidden"
              >
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA]">Full Name</label>
                  <input 
                    type="text" required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full bg-[#050505] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                    placeholder="Admin Name"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-1.5">
            <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA] flex items-center gap-2">
              <UserIcon className="w-3 h-3" /> {role === 'admin' ? 'Email' : 'College ID'}
            </label>
            <input 
              type="text"
              required
              value={identifier}
              onChange={e => setIdentifier(e.target.value)}
              className="w-full bg-[#050505] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
              placeholder={role === 'admin' ? 'admin@portal.db' : '2024CS001'}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA] flex items-center gap-2">
              <Lock className="w-3 h-3" /> Password
            </label>
            <input 
              type="password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-[#050505] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <motion.p 
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className="text-[10px] font-mono uppercase text-red-500 text-center bg-red-500/10 py-2 rounded border border-red-500/20"
            >
              {error}
            </motion.p>
          )}
          {success && (
            <motion.p 
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              className="text-[10px] font-mono uppercase text-green-500 text-center flex items-center justify-center gap-2 bg-green-500/10 py-2 rounded border border-green-500/20"
            >
              <CheckCircle2 className="w-3 h-3" /> {success}
            </motion.p>
          )}

          <button 
            type="submit" 
            disabled={loading}
            className="w-full bg-[#FAFAFA] text-[#050505] py-4 text-xs font-bold uppercase tracking-[0.2em] hover:bg-[#3B82F6] hover:text-white transition-all flex items-center justify-center gap-3 rounded-md shadow-lg shadow-black/20"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : (
              <>
                {mode === 'login' ? 'Establish Session' : 'Enroll Identity'}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {role === 'admin' && (
            <div className="text-center">
              <button 
                type="button"
                onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
                className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors"
              >
                {mode === 'login' ? "Don't have an account? Enroll" : "Already enrolled? Session Login"}
              </button>
            </div>
          )}
        </form>
      </motion.div>
    </div>
  );
}
