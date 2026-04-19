import { useState, useEffect, useRef } from 'react';
import { Classroom, AttendanceLog, UserProfile } from '../types';
import { Plus, Trash2, History, MapPin, Save, X, LayoutDashboard, Table as TableIcon, Edit2, User as UserIcon, Camera, Loader2, RefreshCw, ShieldCheck, UserPlus, UserMinus, Download } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import ClassroomMap from './ClassroomMap';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot, orderBy, where } from 'firebase/firestore';

export default function AdminDashboard({ user }: { user: UserProfile }) {
  const [activeTab, setActiveTab] = useState<'management' | 'attendance' | 'enrollment' | 'admins'>('management');
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [editingClass, setEditingClass] = useState<Classroom | null>(null);
  const [newClass, setNewClass] = useState({ name: '', lat: 0, lng: 0, radius: 50 });
  const [selectedPos, setSelectedPos] = useState<[number, number] | null>(null);
  const [token] = useState(() => localStorage.getItem('auth_token') || '');

  // Enrollment State
  const [enrollName, setEnrollName] = useState('');
  const [enrollId, setEnrollId] = useState('');
  const [enrollPassword, setEnrollPassword] = useState('');
  const [enrollPhoto, setEnrollPhoto] = useState<string | null>(null);
  const [enrollStream, setEnrollStream] = useState<MediaStream | null>(null);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [enrollError, setEnrollError] = useState('');
  const [enrollSuccess, setEnrollSuccess] = useState('');
  const enrollVideoRef = useRef<HTMLVideoElement>(null);

  // Admin Management State
  const [admins, setAdmins] = useState<UserProfile[]>([]);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminSuccess, setAdminSuccess] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [revokeConfirmId, setRevokeConfirmId] = useState<string | null>(null);

  const [mgmtStatus, setMgmtStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [students, setStudents] = useState<UserProfile[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'users'), where('role', '==', 'student'), orderBy('created_at', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setStudents(snapshot.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile)));
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (mgmtStatus) {
      const timer = setTimeout(() => setMgmtStatus(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [mgmtStatus]);

  const fetchAdmins = async () => {
    try {
      const res = await fetch('/api/auth/admins', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAdmins(data);
      }
    } catch (err) {
      console.error("Failed to fetch admins:", err);
    }
  };

  const handleAddAdmin = async (e: any) => {
    e.preventDefault();
    setAdminLoading(true);
    setAdminError('');
    setAdminSuccess('');

    try {
      const res = await fetch('/api/auth/register/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newAdminName, email: newAdminEmail, password: newAdminPassword })
      });

      if (res.ok) {
        setAdminSuccess(`Admin ${newAdminName} added successfully.`);
        setNewAdminName('');
        setNewAdminEmail('');
        setNewAdminPassword('');
        fetchAdmins();
      } else {
        const data = await res.json();
        setAdminError(data.detail || 'Failed to add admin');
      }
    } catch (err) {
      setAdminError('Connection error');
    } finally {
      setAdminLoading(false);
    }
  };

  const handleRevokeAdmin = async (id: string) => {
    if (id === user.uid) return;

    try {
      const res = await fetch(`/api/auth/admins/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        fetchAdmins();
        setRevokeConfirmId(null);
      } else {
        const data = await res.json();
        alert(data.detail || "Failed to revoke privileges");
      }
    } catch (err) {
      console.error("Revoke failed:", err);
    }
  };

  const handleDeleteLog = async (logId: string) => {
    if (!confirm("Are you sure you want to delete this log?")) return;
    try {
      const res = await fetch(`/api/classrooms/logs/${logId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.detail || "Failed to delete log");
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (enrollStream && enrollVideoRef.current) {
      enrollVideoRef.current.srcObject = enrollStream;
    }
  }, [enrollStream]);

  const startEnrollCamera = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true });
      setEnrollStream(s);
    } catch (err) {
      setEnrollError('Camera access denied');
    }
  };

  const stopEnrollCamera = () => {
    if (enrollStream) {
      enrollStream.getTracks().forEach(t => t.stop());
      setEnrollStream(null);
    }
  };

  const captureEnrollPhoto = () => {
    if (enrollVideoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = enrollVideoRef.current.videoWidth;
      canvas.height = enrollVideoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(enrollVideoRef.current, 0, 0);
      setEnrollPhoto(canvas.toDataURL('image/jpeg'));
      stopEnrollCamera();
    }
  };

  const handleEnrollStudent = async (e: any) => {
    e.preventDefault();
    if (!enrollPhoto) return;
    setEnrollLoading(true);
    setEnrollError('');
    setEnrollSuccess('');

    try {
      const res = await fetch('/api/auth/register/student', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name: enrollName,
          college_id: enrollId,
          password: enrollPassword,
          image_base64: enrollPhoto.split(',')[1]
        })
      });

      if (res.ok) {
        setEnrollSuccess(`Student ${enrollName} enrolled successfully.`);
        setEnrollName('');
        setEnrollId('');
        setEnrollPassword('');
        setEnrollPhoto(null);
      } else {
        const data = await res.json();
        setEnrollError(data.detail || 'Enrollment failed');
      }
    } catch (err) {
      setEnrollError('Connection error');
    } finally {
      setEnrollLoading(false);
    }
  };

  const fetchClassrooms = async () => {
    try {
      const res = await fetch('/api/classrooms', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setClassrooms(data);
      }
    } catch (err) {
      console.error("Failed to fetch classrooms:", err);
    }
  };

  useEffect(() => {
    if (token) {
      fetchClassrooms();
      fetchAdmins();
    }
  }, [token]);

  useEffect(() => {
    const q = query(collection(db, 'attendance_logs'), orderBy('timestamp', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setLogs(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as AttendanceLog)));
    });
    return () => unsubscribe();
  }, []);

  const handleMapClick = (lat: number, lng: number) => {
    if (editingClass) {
      setEditingClass({ ...editingClass, latitude: lat, longitude: lng });
    } else {
      setSelectedPos([lat, lng]);
      setNewClass(prev => ({ ...prev, lat, lng }));
      setIsAdding(true);
    }
  };

  const handleAddClassroom = async (e: any) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/classrooms', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name: newClass.name,
          latitude: newClass.lat,
          longitude: newClass.lng,
          radius_meters: newClass.radius
        })
      });

      if (res.ok) {
        setIsAdding(false);
        setSelectedPos(null);
        setNewClass({ name: '', lat: 0, lng: 0, radius: 50 });
        fetchClassrooms();
        setMgmtStatus({ type: 'success', message: 'Classroom added successfully' });
      } else {
        setMgmtStatus({ type: 'error', message: 'Failed to add classroom' });
      }
    } catch (err) {
      console.error("Error adding classroom:", err);
      setMgmtStatus({ type: 'error', message: 'Connection error' });
    }
  };

  const handleUpdateClassroom = async (e: any) => {
    e.preventDefault();
    if (!editingClass) return;

    try {
      const res = await fetch(`/api/classrooms/${editingClass.id}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name: editingClass.name,
          latitude: editingClass.latitude,
          longitude: editingClass.longitude,
          radius_meters: editingClass.radius_meters
        })
      });

      if (res.ok) {
        setEditingClass(null);
        fetchClassrooms();
        setMgmtStatus({ type: 'success', message: 'Classroom updated successfully' });
      } else {
        setMgmtStatus({ type: 'error', message: 'Failed to update classroom' });
      }
    } catch (err) {
      console.error("Error updating classroom:", err);
      setMgmtStatus({ type: 'error', message: 'Connection error' });
    }
  };

  const handleDeleteClassroom = async (id: string) => {
    try {
      const res = await fetch(`/api/classrooms/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        fetchClassrooms();
        setDeleteConfirmId(null);
        setMgmtStatus({ type: 'success', message: 'Classroom deleted successfully' });
      } else {
        setMgmtStatus({ type: 'error', message: 'Failed to delete classroom' });
      }
    } catch (err) {
      console.error("Delete failed:", err);
      setMgmtStatus({ type: 'error', message: 'Connection error' });
    }
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [filterClass, setFilterClass] = useState('');

  const filteredLogs = logs.filter(log => {
    const matchesSearch = log.student_id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesClass = filterClass === '' || log.classroom_id === filterClass;
    return matchesSearch && matchesClass;
  });

  return (
    <div className="space-y-8">
      {/* Tab Navigation */}
      <div className="flex bg-[#0F0F0F] border border-[#1F1F1F] p-1 w-full max-w-xl rounded-lg shadow-inner">
        <button 
          onClick={() => setActiveTab('management')}
          className={cn(
            "flex-1 py-2.5 text-[10px] font-mono uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 rounded-md",
            activeTab === 'management' ? "bg-[#1F1F1F] text-[#FAFAFA] shadow-sm" : "text-[#A1A1AA] hover:text-[#FAFAFA]"
          )}
        >
          <LayoutDashboard className="w-3.5 h-3.5" /> Management
        </button>
        <button 
          onClick={() => setActiveTab('attendance')}
          className={cn(
            "flex-1 py-2.5 text-[10px] font-mono uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 rounded-md",
            activeTab === 'attendance' ? "bg-[#1F1F1F] text-[#FAFAFA] shadow-sm" : "text-[#A1A1AA] hover:text-[#FAFAFA]"
          )}
        >
          <TableIcon className="w-3.5 h-3.5" /> Logs
        </button>
        <button 
          onClick={() => setActiveTab('enrollment')}
          className={cn(
            "flex-1 py-2.5 text-[10px] font-mono uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 rounded-md",
            activeTab === 'enrollment' ? "bg-[#1F1F1F] text-[#FAFAFA] shadow-sm" : "text-[#A1A1AA] hover:text-[#FAFAFA]"
          )}
        >
          <UserPlus className="w-3.5 h-3.5" /> Enrollment
        </button>
        <button 
          onClick={() => setActiveTab('admins')}
          className={cn(
            "flex-1 py-2.5 text-[10px] font-mono uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 rounded-md",
            activeTab === 'admins' ? "bg-[#1F1F1F] text-[#FAFAFA] shadow-sm" : "text-[#A1A1AA] hover:text-[#FAFAFA]"
          )}
        >
          <ShieldCheck className="w-3.5 h-3.5" /> Admins
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'enrollment' ? (
          <motion.div 
            key="enrollment"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-8"
          >
            <div className="lg:col-span-2 border border-[#1F1F1F] p-10 bg-[#0F0F0F] space-y-10 shadow-2xl rounded-2xl relative overflow-hidden h-fit">
              <div className="absolute -top-24 -right-24 w-48 h-48 bg-[#3B82F6]/10 blur-[100px] rounded-full" />
              
              <div className="text-center space-y-3 relative">
                <h2 className="text-3xl font-serif italic">Student Enrollment</h2>
                <p className="text-[10px] font-mono uppercase text-[#A1A1AA] tracking-widest">Capture biometric data and assign credentials</p>
              </div>

              <form onSubmit={handleEnrollStudent} className="space-y-8 relative">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA]">Full Name</label>
                      <input 
                        type="text" required
                        value={enrollName}
                        onChange={e => setEnrollName(e.target.value)}
                        className="w-full bg-[#050505] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                        placeholder="Student Name"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA]">College ID</label>
                      <input 
                        type="text" required
                        value={enrollId}
                        onChange={e => setEnrollId(e.target.value)}
                        className="w-full bg-[#050505] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                        placeholder="2024CS001"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA]">Common Password</label>
                      <input 
                        type="text" required
                        value={enrollPassword}
                        onChange={e => setEnrollPassword(e.target.value)}
                        className="w-full bg-[#050505] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                        placeholder="Set Password"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA] flex items-center gap-2">
                      <Camera className="w-3 h-3 text-[#3B82F6]" /> Biometric Capture
                    </label>
                    <div className="aspect-square bg-[#050505] border border-[#1F1F1F] relative overflow-hidden flex items-center justify-center rounded-xl shadow-inner group">
                      {enrollPhoto ? (
                        <img src={enrollPhoto} className="w-full h-full object-cover" />
                      ) : enrollStream ? (
                        <video ref={enrollVideoRef} autoPlay playsInline className="w-full h-full object-cover grayscale contrast-125" />
                      ) : (
                        <button 
                          type="button"
                          onClick={startEnrollCamera}
                          className="text-[#A1A1AA] hover:text-[#FAFAFA] text-[10px] font-mono uppercase tracking-[0.2em] flex flex-col items-center gap-4 transition-colors"
                        >
                          <div className="w-16 h-16 bg-[#0F0F0F] border border-[#1F1F1F] flex items-center justify-center rounded-2xl group-hover:border-[#3B82F6]/50 transition-colors">
                            <Camera className="w-6 h-6 opacity-20" />
                          </div>
                          Start Camera
                        </button>
                      )}
                      
                      {enrollStream && (
                        <button 
                          type="button"
                          onClick={captureEnrollPhoto}
                          className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-[#FAFAFA] text-[#050505] px-6 py-2.5 text-[10px] font-mono uppercase font-bold tracking-widest rounded-full shadow-lg hover:bg-[#3B82F6] hover:text-white transition-all"
                        >
                          Capture
                        </button>
                      )}
                      
                      {enrollPhoto && (
                        <button 
                          type="button"
                          onClick={() => { setEnrollPhoto(null); startEnrollCamera(); }}
                          className="absolute top-4 right-4 bg-[#050505]/80 backdrop-blur-md text-[#FAFAFA] p-2 rounded-full border border-[#1F1F1F] hover:bg-[#1F1F1F] transition-colors"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      )}
                      <div className="absolute inset-0 bg-scan-line animate-scan opacity-10 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {enrollError && (
                  <motion.p 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-[10px] font-mono uppercase text-red-500 text-center bg-red-500/10 py-2 rounded border border-red-500/20"
                  >
                    {enrollError}
                  </motion.p>
                )}
                {enrollSuccess && (
                  <motion.p 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-[10px] font-mono uppercase text-green-500 text-center bg-green-500/10 py-2 rounded border border-green-500/20"
                  >
                    {enrollSuccess}
                  </motion.p>
                )}

                <button 
                  type="submit" 
                  disabled={enrollLoading || !enrollPhoto}
                  className="w-full bg-[#FAFAFA] text-[#050505] py-4 text-xs font-bold uppercase tracking-[0.2em] hover:bg-[#3B82F6] hover:text-white transition-all flex items-center justify-center gap-2 rounded-md shadow-lg shadow-black/20 disabled:opacity-20"
                >
                  {enrollLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Complete Enrollment'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-1 space-y-6">
              <div className="flex justify-between items-end border-b border-[#1F1F1F] pb-2">
                <h2 className="font-serif italic text-2xl">Registered Students</h2>
                <p className="text-[10px] font-mono uppercase text-[#A1A1AA]">Total: {students.length}</p>
              </div>
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
                {students.map(stu => (
                  <div key={stu.uid} className="p-4 border border-[#1F1F1F] bg-[#0F0F0F] rounded-xl hover:border-[#3B82F6]/50 transition-all flex items-center gap-4 group">
                    <div className="w-10 h-10 bg-[#050505] border border-[#1F1F1F] flex items-center justify-center rounded-lg group-hover:border-[#3B82F6]/30 transition-colors">
                      <UserIcon className="w-5 h-5 text-[#3B82F6]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold uppercase truncate text-[#FAFAFA]">{stu.name}</h3>
                      <p className="text-[10px] font-mono text-[#A1A1AA] uppercase truncate">{stu.identifier}</p>
                    </div>
                  </div>
                ))}
                {students.length === 0 && (
                  <p className="text-[10px] font-mono text-[#A1A1AA] uppercase text-center py-8">No students registered</p>
                )}
              </div>
            </div>
          </motion.div>
        ) : activeTab === 'admins' ? (
          <motion.div 
            key="admins"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-8"
          >
            {/* Left: Add Admin Form */}
            <div className="lg:col-span-1 border border-[#1F1F1F] p-8 bg-[#0F0F0F] space-y-8 shadow-2xl rounded-xl h-fit relative overflow-hidden">
              <div className="absolute -top-12 -left-12 w-24 h-24 bg-[#3B82F6]/5 blur-[60px] rounded-full" />
              
              <div className="text-center space-y-2 relative">
                <h2 className="text-xl font-serif italic">Add New Admin</h2>
                <p className="text-[10px] font-mono uppercase text-[#A1A1AA] tracking-widest">Grant administrative access</p>
              </div>

              <form onSubmit={handleAddAdmin} className="space-y-5 relative">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA]">Full Name</label>
                  <input 
                    type="text" required
                    value={newAdminName}
                    onChange={e => setNewAdminName(e.target.value)}
                    className="w-full bg-[#050505] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                    placeholder="Admin Name"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA]">Email Address</label>
                  <input 
                    type="email" required
                    value={newAdminEmail}
                    onChange={e => setNewAdminEmail(e.target.value)}
                    className="w-full bg-[#050505] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                    placeholder="admin@portal.db"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA]">Password</label>
                  <input 
                    type="password" required
                    value={newAdminPassword}
                    onChange={e => setNewAdminPassword(e.target.value)}
                    className="w-full bg-[#050505] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                    placeholder="••••••••"
                  />
                </div>

                {adminError && <p className="text-[10px] font-mono uppercase text-red-500 text-center bg-red-500/10 py-2 rounded border border-red-500/20">{adminError}</p>}
                {adminSuccess && <p className="text-[10px] font-mono uppercase text-green-500 text-center bg-green-500/10 py-2 rounded border border-green-500/20">{adminSuccess}</p>}

                <button 
                  type="submit" 
                  disabled={adminLoading}
                  className="w-full bg-[#FAFAFA] text-[#050505] py-4 text-[10px] font-bold uppercase tracking-[0.2em] hover:bg-[#3B82F6] hover:text-white transition-all flex items-center justify-center gap-2 rounded-md shadow-lg shadow-black/20 disabled:opacity-20"
                >
                  {adminLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                  Add Administrator
                </button>
              </form>
            </div>

            {/* Right: Admin List */}
            <div className="lg:col-span-2 space-y-6">
              <div className="flex justify-between items-end border-b border-[#1F1F1F] pb-2">
                <h2 className="font-serif italic text-2xl">Active Administrators</h2>
                <p className="text-[10px] font-mono uppercase text-[#A1A1AA]">Total: {admins.length}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {admins.map(adm => (
                  <motion.div 
                    layout
                    key={adm.uid} 
                    className="p-5 border border-[#1F1F1F] bg-[#0F0F0F] group relative rounded-xl hover:border-[#3B82F6]/50 transition-all"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-[#050505] border border-[#1F1F1F] flex items-center justify-center rounded-xl shadow-inner group-hover:border-[#3B82F6]/30 transition-colors">
                        <ShieldCheck className="w-6 h-6 text-[#3B82F6] opacity-80" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-bold uppercase tracking-tight truncate">{adm.name}</h3>
                        <p className="text-[10px] font-mono text-[#A1A1AA] uppercase truncate mt-0.5">{adm.identifier}</p>
                      </div>
                      {adm.uid !== user.uid && (
                        <button 
                          onClick={() => setRevokeConfirmId(adm.uid)}
                          className="p-2.5 text-red-500/50 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                          title="Revoke Privileges"
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {adm.uid === user.uid && (
                      <span className="absolute top-3 right-3 text-[8px] font-mono uppercase bg-[#3B82F6] text-white px-2 py-0.5 rounded shadow-sm">
                        You
                      </span>
                    )}
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        ) : activeTab === 'management' ? (
          <motion.div 
            key="management"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-8"
          >
            {/* Left Column: Map & Management */}
            <div className="lg:col-span-2 space-y-6">
              <div className="flex justify-between items-end border-b border-[#1F1F1F] pb-2">
                <h2 className="font-serif italic text-2xl">Geofence Management</h2>
                <div className="flex items-center gap-4">
                  <AnimatePresence>
                    {mgmtStatus && (
                      <motion.span 
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 10 }}
                        className={cn(
                          "text-[9px] font-mono uppercase px-2 py-0.5 border rounded",
                          mgmtStatus.type === 'success' ? "border-green-500/50 text-green-500 bg-green-500/10" : "border-red-500/50 text-red-500 bg-red-500/10"
                        )}
                      >
                        {mgmtStatus.message}
                      </motion.span>
                    )}
                  </AnimatePresence>
                  <button 
                    onClick={() => { if (editingClass) setEditingClass(null); setIsAdding(!isAdding); }}
                    className="text-[10px] font-mono uppercase border border-[#1F1F1F] px-3 py-1.5 rounded-md hover:bg-[#1F1F1F] hover:text-[#FAFAFA] transition-all flex items-center gap-2 bg-[#0F0F0F]"
                  >
                    <Plus className="w-3 h-3" /> Manual Entry
                  </button>
                </div>
              </div>

              <ClassroomMap 
                classrooms={classrooms} 
                onMapClick={handleMapClick} 
                selectedPos={editingClass ? [editingClass.latitude, editingClass.longitude] : selectedPos}
                newClass={newClass}
                editingClass={editingClass}
              />

              <AnimatePresence>
                {(isAdding || editingClass) && (
                   <motion.div 
                     initial={{ opacity: 0, y: 10 }}
                     animate={{ opacity: 1, y: 0 }}
                     exit={{ opacity: 0, y: 10 }}
                     className="p-6 border border-[#1F1F1F] bg-[#050505] rounded-xl relative overflow-hidden space-y-6 shadow-2xl"
                   >
                     <div className="flex justify-between items-center">
                       <h3 className="text-sm font-bold uppercase flex items-center gap-2 text-[#FAFAFA]">
                         <MapPin className="w-4 h-4 text-[#3B82F6]" /> {editingClass ? 'Edit Geofence' : 'New Geofence'}
                       </h3>
                       <button onClick={() => { setIsAdding(false); setEditingClass(null); setSelectedPos(null); }} className="p-2 border border-[#1F1F1F] bg-[#0F0F0F] rounded-lg hover:bg-[#1F1F1F] hover:text-[#FAFAFA] transition-colors">
                         <X className="w-4 h-4" />
                       </button>
                     </div>

                    <form onSubmit={editingClass ? handleUpdateClassroom : handleAddClassroom} className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-1">
                          <label className="text-[10px] font-mono uppercase opacity-50 tracking-widest">Subject Name (e.g. CS-101)</label>
                          <input 
                            required
                            value={editingClass ? editingClass.name : newClass.name}
                            onChange={e => editingClass ? setEditingClass({...editingClass, name: e.target.value}) : setNewClass({...newClass, name: e.target.value})}
                            className="w-full bg-[#0F0F0F] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                            placeholder="e.g. CS-101"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-mono uppercase opacity-50 tracking-widest">Radius (meters)</label>
                          <input 
                            type="number" required
                            value={editingClass ? editingClass.radius_meters : newClass.radius}
                            onChange={e => editingClass ? setEditingClass({...editingClass, radius_meters: Number(e.target.value)}) : setNewClass({...newClass, radius: Number(e.target.value)})}
                            className="w-full bg-[#0F0F0F] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-1">
                          <label className="text-[10px] font-mono uppercase opacity-50 tracking-widest">Latitude (Decimal)</label>
                          <input 
                            type="number" step="any" required
                            value={editingClass ? editingClass.latitude : newClass.lat}
                            onChange={e => editingClass ? setEditingClass({...editingClass, latitude: Number(e.target.value)}) : setNewClass({...newClass, lat: Number(e.target.value)})}
                            className="w-full bg-[#0F0F0F] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                            placeholder="e.g. 23.8103"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-mono uppercase opacity-50 tracking-widest">Longitude (Decimal)</label>
                          <input 
                            type="number" step="any" required
                            value={editingClass ? editingClass.longitude : newClass.lng}
                            onChange={e => editingClass ? setEditingClass({...editingClass, longitude: Number(e.target.value)}) : setNewClass({...newClass, lng: Number(e.target.value)})}
                            className="w-full bg-[#0F0F0F] border border-[#1F1F1F] p-3 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md"
                            placeholder="e.g. 90.4125"
                          />
                        </div>
                      </div>

                      <button type="submit" className="w-full bg-[#FAFAFA] text-[#050505] py-4 text-xs font-bold uppercase tracking-[0.2em] hover:bg-[#3B82F6] hover:text-white transition-all flex items-center justify-center gap-2 rounded-md shadow-lg shadow-black/20">
                        <Save className="w-4 h-4" /> {editingClass ? 'Update' : 'Save'} Geofence Configuration
                      </button>
                    </form>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {classrooms.map(cls => (
                  <div key={cls.id} className="group p-4 border border-[#141414] hover:bg-[#141414] hover:text-[#E4E3E0] transition-all">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="text-sm font-bold uppercase">{cls.name}</h3>
                        <p className="text-[10px] font-mono opacity-50 uppercase group-hover:opacity-100">
                          {cls.latitude.toFixed(4)}, {cls.longitude.toFixed(4)} • {cls.radius_meters}m
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => setEditingClass(cls)}
                          className="opacity-0 group-hover:opacity-100 p-1 hover:text-blue-400 transition-all"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => setDeleteConfirmId(cls.id)}
                          className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 transition-all"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Mini Logs */}
            <div className="lg:col-span-1 space-y-6">
              <div className="flex justify-between items-end border-b border-[#141414] pb-2">
                <h2 className="font-serif italic text-2xl">Live Feed</h2>
                <button 
                  onClick={() => setActiveTab('attendance')}
                  className="text-[9px] font-mono uppercase opacity-50 hover:opacity-100 transition-opacity underline"
                >
                  View All Records
                </button>
              </div>

              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                {logs.slice(0, 10).map(log => (
                  <div key={log.id} className="p-3 border border-[#141414] bg-white/30 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-[9px] font-mono uppercase opacity-50">
                        {log.timestamp?.toDate ? format(log.timestamp.toDate(), 'HH:mm:ss') : '...'}
                      </span>
                      <span className={cn(
                        "px-1.5 py-0.5 text-[8px] font-mono uppercase border",
                        log.status === 'present' ? "border-green-600 text-green-600" : "border-red-600 text-red-600"
                      )}>
                        {log.status}
                      </span>
                    </div>
                    <p className="text-xs font-bold uppercase">
                      {classrooms.find(c => c.id === log.classroom_id)?.name || 'Unknown'}
                    </p>
                    <p className="text-[9px] font-mono opacity-50 uppercase truncate">
                      {log.student_name || 'Unknown Student'} ({log.student_college_id || log.student_id})
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="attendance"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-8"
          >
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end border-b border-[#1F1F1F] pb-6 gap-6">
              <div>
                <h2 className="font-serif italic text-3xl">Attendance Logs</h2>
                <p className="text-[10px] font-mono uppercase text-[#A1A1AA] tracking-widest">System-wide verification records ({logs.length})</p>
              </div>
              
              <div className="flex flex-col md:flex-row gap-4 w-full md:w-auto">
                <div className="space-y-1.5">
                  <label className="text-[8px] font-mono uppercase tracking-widest text-[#A1A1AA]">Search Student ID</label>
                  <input 
                    type="text"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    placeholder="Search ID..."
                    className="bg-[#0F0F0F] border border-[#1F1F1F] px-3 py-2 text-xs focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md w-full md:w-48"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[8px] font-mono uppercase tracking-widest text-[#A1A1AA]">Filter Classroom</label>
                  <select 
                    value={filterClass}
                    onChange={e => setFilterClass(e.target.value)}
                    className="bg-[#0F0F0F] border border-[#1F1F1F] px-3 py-2 text-xs focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md w-full md:w-48 appearance-none cursor-pointer"
                  >
                    <option value="">All Classrooms</option>
                    {classrooms.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                {filterClass && (
                  <button 
                    onClick={() => window.open(`/api/classrooms/${filterClass}/report?token=${token}`, '_blank')}
                    className="bg-[#FAFAFA] text-[#050505] px-4 py-2 text-[10px] font-bold uppercase tracking-widest hover:bg-[#3B82F6] hover:text-white transition-all flex items-center gap-2 rounded-md shadow-lg shadow-black/20 self-end"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF Report
                  </button>
                )}
              </div>
            </div>

            <div className="border border-[#1F1F1F] overflow-hidden bg-[#0F0F0F] rounded-xl shadow-2xl">
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#050505] text-[#FAFAFA] text-[10px] font-mono uppercase tracking-[0.2em]">
                      <th className="p-5 border-r border-[#1F1F1F]">Timestamp</th>
                      <th className="p-5 border-r border-[#1F1F1F]">Student Name</th>
                      <th className="p-5 border-r border-[#1F1F1F]">College ID</th>
                      <th className="p-5 border-r border-[#1F1F1F]">Subject/Class</th>
                      <th className="p-5 border-r border-[#1F1F1F]">Location</th>
                      <th className="p-5 border-r border-[#1F1F1F]">Status</th>
                      <th className="p-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-mono">
                    {filteredLogs.map(log => (
                      <tr key={log.id} className="border-b border-[#1F1F1F] hover:bg-[#1F1F1F]/30 transition-colors group">
                        <td className="p-5 border-r border-[#1F1F1F] text-[#A1A1AA]">
                          {log.timestamp?.toDate ? format(log.timestamp.toDate(), 'yyyy-MM-dd HH:mm:ss') : 
                           (typeof log.timestamp === 'string' ? format(new Date(log.timestamp), 'yyyy-MM-dd HH:mm:ss') : '...')}
                        </td>
                        <td className="p-5 border-r border-[#1F1F1F] font-bold text-[#FAFAFA]">
                          {log.student_name || 'Unknown Student'}
                        </td>
                        <td className="p-5 border-r border-[#1F1F1F] font-mono text-[#FAFAFA]">
                          {log.student_college_id || log.student_id}
                        </td>
                        <td className="p-5 border-r border-[#1F1F1F] text-[#FAFAFA]">
                          {classrooms.find(c => c.id === log.classroom_id)?.name || 'Unknown'}
                        </td>
                        <td className="p-5 border-r border-[#1F1F1F] text-[#A1A1AA] text-[10px]">
                          {log.lat?.toFixed(4)}, {log.lng?.toFixed(4)}
                        </td>
                        <td className="p-5 border-r border-[#1F1F1F]">
                          <span className={cn(
                            "px-3 py-1 rounded-full text-[9px] font-bold uppercase border",
                            log.status === 'present' ? "border-green-500/50 text-green-500 bg-green-500/10" : "border-red-500/50 text-red-500 bg-red-500/10"
                          )}>
                            {log.status}
                          </span>
                        </td>
                        <td className="p-5 text-right">
                          <button 
                            onClick={() => handleDeleteLog(log.id)}
                            className="p-2 text-[#A1A1AA] hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                            title="Delete Log"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {filteredLogs.length === 0 && (
                <div className="p-24 text-center">
                  <p className="text-[10px] font-mono uppercase text-[#A1A1AA] italic tracking-widest">No matching attendance records found</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Modals */}
      <AnimatePresence>
        {deleteConfirmId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#050505]/80 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-[#0F0F0F] p-10 border border-[#1F1F1F] max-w-sm w-full space-y-8 shadow-2xl rounded-2xl relative overflow-hidden"
            >
              <div className="absolute -top-12 -right-12 w-24 h-24 bg-red-500/5 blur-[60px] rounded-full" />
              
              <div className="space-y-3 text-center relative">
                <div className="w-16 h-16 bg-red-500/10 border border-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Trash2 className="w-8 h-8 text-red-500" />
                </div>
                <h3 className="text-2xl font-serif italic">Confirm Deletion</h3>
                <p className="text-[10px] font-mono uppercase text-[#A1A1AA] tracking-widest leading-relaxed">
                  Are you sure you want to delete this classroom? This action cannot be undone.
                </p>
              </div>
              <div className="flex gap-4 relative">
                <button 
                  onClick={() => setDeleteConfirmId(null)}
                  className="flex-1 border border-[#1F1F1F] py-4 text-[10px] font-mono uppercase tracking-widest hover:bg-[#1F1F1F] transition-all rounded-md text-[#A1A1AA] hover:text-[#FAFAFA]"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => handleDeleteClassroom(deleteConfirmId)}
                  className="flex-1 bg-red-600 text-white py-4 text-[10px] font-mono uppercase tracking-widest hover:bg-red-700 transition-all rounded-md shadow-lg shadow-red-900/20"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {revokeConfirmId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#050505]/80 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-[#0F0F0F] p-10 border border-[#1F1F1F] max-w-sm w-full space-y-8 shadow-2xl rounded-2xl relative overflow-hidden"
            >
              <div className="absolute -top-12 -right-12 w-24 h-24 bg-red-500/5 blur-[60px] rounded-full" />

              <div className="space-y-3 text-center relative">
                <div className="w-16 h-16 bg-red-500/10 border border-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <UserMinus className="w-8 h-8 text-red-500" />
                </div>
                <h3 className="text-2xl font-serif italic">Revoke Privileges</h3>
                <p className="text-[10px] font-mono uppercase text-[#A1A1AA] tracking-widest leading-relaxed">
                  Are you sure you want to revoke admin access for this user? They will no longer be able to manage the system.
                </p>
              </div>
              <div className="flex gap-4 relative">
                <button 
                  onClick={() => setRevokeConfirmId(null)}
                  className="flex-1 border border-[#1F1F1F] py-4 text-[10px] font-mono uppercase tracking-widest hover:bg-[#1F1F1F] transition-all rounded-md text-[#A1A1AA] hover:text-[#FAFAFA]"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => handleRevokeAdmin(revokeConfirmId)}
                  className="flex-1 bg-red-600 text-white py-4 text-[10px] font-mono uppercase tracking-widest hover:bg-red-700 transition-all rounded-md shadow-lg shadow-red-900/20"
                >
                  Revoke
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
