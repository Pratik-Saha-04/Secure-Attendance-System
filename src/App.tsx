import { useState, useEffect } from 'react';
import { auth, db } from './lib/firebase';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { UserProfile } from './types';
import { LogIn, LogOut, Shield, User as UserIcon, MapPin, Camera, Clock, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';

// Components
import AdminDashboard from './components/AdminDashboard';
import StudentDashboard from './components/StudentDashboard';
import PortalLogin from './components/PortalLogin';

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('auth_token'));
  const [userRole, setUserRole] = useState(() => localStorage.getItem('user_role'));

  const fetchProfile = async (token: string) => {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data);
      } else {
        handleLogout();
      }
    } catch (err) {
      console.error("Profile fetch failed:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authToken) {
      fetchProfile(authToken);
    } else {
      setLoading(false);
    }
  }, [authToken]);

  const handleLogout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_role');
    setAuthToken(null);
    setUserRole(null);
    setUser(null);
  };

  const handleLoginSuccess = (token: string, role: string) => {
    setLoading(true);
    localStorage.setItem('auth_token', token);
    localStorage.setItem('user_role', role);
    setAuthToken(token);
    setUserRole(role);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center font-mono">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-[#FAFAFA] flex flex-col items-center gap-6"
        >
          <div className="relative">
            <div className="w-16 h-16 border-2 border-[#1F1F1F] rounded-full" />
            <div className="absolute inset-0 w-16 h-16 border-2 border-[#3B82F6] border-t-transparent rounded-full animate-spin" />
          </div>
          <div className="text-center space-y-2">
            <p className="text-xs uppercase tracking-[0.3em] font-bold">Initializing Portal</p>
            <p className="text-[10px] opacity-40 uppercase tracking-widest">Establishing Secure Link...</p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-[#FAFAFA] font-sans selection:bg-[#3B82F6] selection:text-white">
      {/* Header */}
      <header className="border-b border-[#1F1F1F] p-4 flex justify-between items-center sticky top-0 bg-[#050505]/80 backdrop-blur-md z-50">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-[#FAFAFA] flex items-center justify-center rounded-sm">
            <Shield className="w-6 h-6 text-[#050505]" />
          </div>
          <div>
            <h1 className="text-sm font-bold uppercase tracking-widest">Secure Attendance System</h1>
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
              <p className="text-[9px] font-mono opacity-40 uppercase tracking-tighter">v1.2.0-stable • Network: Secure</p>
            </div>
          </div>
        </div>

        {authToken ? (
          <div className="flex items-center gap-6">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-bold uppercase tracking-tight">{user?.name || 'Active Session'}</p>
              <p className="text-[10px] font-mono text-[#A1A1AA] uppercase tracking-widest">{userRole}</p>
            </div>
            <button 
              onClick={handleLogout}
              className="p-2.5 bg-[#0F0F0F] hover:bg-[#1F1F1F] text-[#A1A1AA] hover:text-[#FAFAFA] transition-all border border-[#1F1F1F] rounded-md group"
              title="Logout"
            >
              <LogOut className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        ) : null}
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-8">
        <AnimatePresence mode="wait">
          {!authToken ? (
            <div className="space-y-12">
              <motion.div 
                key="login-hero"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="flex flex-col items-center justify-center py-10 text-center"
              >
                <div className="max-w-md space-y-6">
                  <h2 className="text-4xl font-serif italic tracking-tight">Secure Attendance for the Modern Campus.</h2>
                  <p className="text-sm opacity-70 leading-relaxed">
                    The Spatio-Biometric Portal uses high-precision geolocation and AI-driven face verification to ensure integrity in academic attendance tracking.
                  </p>
                </div>
              </motion.div>

              <PortalLogin onLoginSuccess={handleLoginSuccess} />
            </div>
          ) : user ? (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-8"
            >
              {userRole === 'admin' ? (
                <AdminDashboard user={user} />
              ) : (
                <StudentDashboard user={user} />
              )}
            </motion.div>
          ) : (
            <div className="min-h-[400px] flex items-center justify-center">
              <div className="w-8 h-8 border-2 border-[#141414] border-t-transparent rounded-full animate-spin opacity-20" />
            </div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#1F1F1F] p-6 mt-auto bg-[#0F0F0F]/50">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4 text-[9px] font-mono uppercase tracking-[0.2em] text-[#A1A1AA]">
          <div className="flex items-center gap-2">
            <span className="w-1 h-1 bg-[#3B82F6] rounded-full" />
            <span>&copy; 2024 Attendance DB Systems • All Rights Reserved</span>
          </div>
          <div className="flex gap-6">
            <span className="flex items-center gap-1.5">
              <span className="w-1 h-1 bg-green-500 rounded-full" />
              System Status: Operational
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-1 h-1 bg-[#3B82F6] rounded-full" />
              Encryption: AES-256
            </span>
          </div>
        </div>
      </footer>

      {error && (
        <div className="fixed bottom-4 right-4 bg-red-500 text-white p-4 flex items-center gap-3 shadow-2xl z-[100]">
          <AlertCircle className="w-5 h-5" />
          <p className="text-xs font-bold uppercase">{error}</p>
          <button onClick={() => setError(null)} className="ml-4 hover:opacity-50">✕</button>
        </div>
      )}
    </div>
  );
}
