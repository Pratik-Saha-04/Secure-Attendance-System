import { useState, useEffect, useRef } from 'react';
import { UserProfile, Classroom, AttendanceLog } from '../types';
import { Camera, MapPin, CheckCircle2, AlertCircle, Loader2, Scan, RefreshCw, History, ArrowRight, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot, where, orderBy, limit } from 'firebase/firestore';
import { cn } from '../lib/utils';
import { format } from 'date-fns';

export default function StudentDashboard({ user }: { user: UserProfile }) {
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [status, setStatus] = useState<'idle' | 'recording' | 'verifying' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    const fetchPublicClassrooms = async () => {
      try {
        const res = await fetch('/api/classrooms/public');
        if (res.ok) {
          const data = await res.json();
          setClassrooms(data);
        }
      } catch (err) {
        console.error("Failed to fetch public classrooms:", err);
      }
    };
    fetchPublicClassrooms();
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, 'attendance_logs'), 
      where('student_id', '==', user.uid),
      orderBy('timestamp', 'desc'),
      limit(5)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setLogs(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as AttendanceLog)));
    });
    return () => unsubscribe();
  }, [user.uid]);

  const [geoError, setGeoError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const fetchLocation = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError("Geolocation is not supported by your browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoError(null);
      },
      (err) => {
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setGeoError("Location access denied. Please enable GPS permissions in your browser settings.");
            break;
          case err.POSITION_UNAVAILABLE:
            setGeoError("Location information is unavailable. Check your signal.");
            break;
          case err.TIMEOUT:
            // Fallback to low accuracy instead of outright failing
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                setGeoError(null);
              },
              () => setGeoError("Location request timed out. Please check your signal."),
              { timeout: 15000, enableHighAccuracy: false }
            );
            break;
          default:
            setGeoError("An unknown location error occurred.");
            break;
        }
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  useEffect(() => {
    fetchLocation();
  }, []);

  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      setStream(s);
    } catch (err: any) {
      if (err.name === 'NotAllowedError') {
        setCameraError("Camera access denied. Please allow camera permissions in your browser.");
      } else if (err.name === 'NotFoundError') {
        setCameraError("No camera found on this device.");
      } else if (err.name === 'NotReadableError') {
        setCameraError("Camera is already in use by another application.");
      } else {
        setCameraError("Failed to access camera. Please check your hardware.");
      }
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const handleMarkAttendance = async () => {
    if (!selectedClassId || !location || !stream) return;

    setStatus('recording');
    setMessage("Please blink now...");
    chunksRef.current = [];
    
    const mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    mediaRecorderRef.current = mediaRecorder;

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      await submitAttendance(blob);
    };

    mediaRecorder.start();
    
    // Visual countdown/prompt
    let seconds = 2;
    const interval = setInterval(() => {
      seconds -= 1;
      if (seconds <= 0) {
        clearInterval(interval);
        mediaRecorder.stop();
      }
    }, 1000);
  };

  const submitAttendance = async (videoBlob: Blob) => {
    setStatus('verifying');
    setMessage("Verifying location and biometrics...");

    try {
      const formData = new FormData();
      formData.append('classroom_id', selectedClassId);
      formData.append('live_lat', location!.lat.toString());
      formData.append('live_lng', location!.lng.toString());
      formData.append('video_blob', videoBlob, 'liveness.webm');

      const res = await fetch('/api/attendance/mark', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token') || ''}` 
        },
        body: formData
      });

      const data = await res.json();

      if (res.ok) {
        setStatus('success');
        setMessage("Attendance marked successfully.");
        stopCamera();
      } else {
        setStatus('error');
        setMessage(data.detail || "Verification failed.");
      }
    } catch (err) {
      setStatus('error');
      setMessage("Connection error. Please try again.");
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end border-b border-[#1F1F1F] pb-4 gap-4">
        <div>
          <h2 className="font-serif italic text-3xl">Student Portal</h2>
          <p className="text-[10px] font-mono uppercase text-[#A1A1AA] tracking-widest">Identity: {user.identifier}</p>
        </div>
        <div className="flex items-center gap-4 text-[10px] font-mono uppercase tracking-widest">
          <div className="flex items-center gap-2 bg-[#0F0F0F] px-3 py-1.5 rounded-full border border-[#1F1F1F]">
            <div className={cn(
              "w-2 h-2 rounded-full", 
              location ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]" : (geoError ? "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]" : "bg-yellow-500 animate-pulse")
            )} />
            {location ? (
              <span className="text-[#FAFAFA]">GPS: {location.lat.toFixed(4)}, {location.lng.toFixed(4)}</span>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-[#A1A1AA]">{geoError || 'Awaiting Signal'}</span>
                {geoError && (
                  <button 
                    onClick={fetchLocation}
                    className="p-1 hover:text-[#FAFAFA] transition-colors"
                    title="Retry GPS"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Camera View */}
        <div className="lg:col-span-2 space-y-4">
          <div className="relative aspect-video bg-[#050505] border border-[#1F1F1F] overflow-hidden group rounded-xl shadow-2xl">
            {stream ? (
              <>
                <video 
                  ref={videoRef} 
                  autoPlay 
                  muted 
                  playsInline 
                  className="w-full h-full object-cover grayscale contrast-125"
                />
                <div className="absolute inset-0 pointer-events-none">
                  <div className="absolute inset-0 border-[40px] border-[#050505]/40" />
                  {/* Pulsating Guide */}
                  <motion.div 
                    animate={{ scale: [1, 1.05, 1], opacity: [0.2, 0.5, 0.2] }}
                    transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 border border-[#FAFAFA]/40 rounded-full" 
                  />
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 border border-[#FAFAFA]/20 rounded-full" />
                  {/* Center Gaze Point */}
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-[#FAFAFA]/30 rounded-full blur-[1px]" />
                  <div className="absolute inset-0 bg-scan-line animate-scan opacity-20" />
                  <button 
                    onClick={stopCamera}
                    className="absolute top-4 right-4 pointer-events-auto bg-[#050505]/80 backdrop-blur-md text-[#FAFAFA] p-2 rounded-lg border border-[#1F1F1F] hover:bg-[#1F1F1F] transition-colors"
                    title="Turn Off Camera"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 text-[#A1A1AA] p-6 text-center">
                {cameraError ? (
                  <>
                    <AlertCircle className="w-12 h-12 text-red-500" />
                    <p className="text-[10px] font-mono uppercase max-w-xs tracking-widest">{cameraError}</p>
                    <button 
                      onClick={startCamera}
                      className="text-[10px] font-mono uppercase tracking-[0.2em] border border-red-500/30 px-6 py-3 hover:bg-red-500 hover:text-white transition-all rounded-md"
                    >
                      Retry Camera Access
                    </button>
                  </>
                ) : (
                  <>
                    <div className="w-20 h-20 bg-[#0F0F0F] border border-[#1F1F1F] flex items-center justify-center rounded-2xl shadow-lg">
                      <Camera className="w-10 h-10 opacity-20" />
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-bold uppercase tracking-[0.2em]">Optical Sensor Offline</p>
                      <p className="text-[9px] font-mono uppercase opacity-40">Identity verification requires visual link</p>
                    </div>
                    <button 
                      onClick={startCamera}
                      className="text-[10px] font-mono uppercase tracking-[0.2em] bg-[#FAFAFA] text-[#050505] px-8 py-4 hover:bg-[#3B82F6] hover:text-white transition-all rounded-md shadow-lg shadow-black/20"
                    >
                      Initialize Optical Sensor
                    </button>
                  </>
                )}
              </div>
            )}
            
            {status === 'recording' && (
              <div className="absolute top-6 right-6 flex items-center gap-3 bg-red-600/10 border border-red-600/20 px-3 py-1.5 rounded-full backdrop-blur-md">
                <div className="w-2 h-2 bg-red-600 rounded-full animate-pulse shadow-[0_0_8px_rgba(220,38,38,0.5)]" />
                <span className="text-[10px] font-mono uppercase text-red-500 font-bold tracking-widest">Recording</span>
              </div>
            )}
          </div>

          <div className="p-8 border border-[#1F1F1F] bg-[#0F0F0F] grid grid-cols-1 md:grid-cols-2 gap-8 items-end rounded-xl shadow-xl">
            <div className="space-y-2">
              <label className="text-[10px] font-mono uppercase tracking-widest text-[#A1A1AA] flex items-center gap-2">
                <MapPin className="w-3 h-3 text-[#3B82F6]" /> Select Classroom Geofence
              </label>
              <div className="relative">
                <select 
                  value={selectedClassId}
                  onChange={e => setSelectedClassId(e.target.value)}
                  className="w-full bg-[#050505] border border-[#1F1F1F] p-4 text-sm focus:outline-none focus:border-[#3B82F6] transition-colors rounded-md appearance-none cursor-pointer"
                >
                  <option value="">-- Select Active Session --</option>
                  {classrooms.map(cls => (
                    <option key={cls.id} value={cls.id}>{cls.name}</option>
                  ))}
                </select>
                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none opacity-40">
                  <ArrowRight className="w-4 h-4 rotate-90" />
                </div>
              </div>
            </div>

            <button 
              onClick={handleMarkAttendance}
              disabled={!selectedClassId || !location || !stream || status === 'verifying' || status === 'recording'}
              className="w-full bg-[#FAFAFA] text-[#050505] py-4 text-xs font-bold uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-[#3B82F6] hover:text-white disabled:opacity-20 transition-all rounded-md shadow-lg shadow-black/20"
            >
              {status === 'verifying' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing Biometrics
                </>
              ) : (
                <>
                  <Scan className="w-4 h-4" />
                  Mark Attendance
                </>
              )}
            </button>
          </div>

          <AnimatePresence mode="wait">
            {status !== 'idle' && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className={cn(
                  "p-4 border text-[10px] font-mono uppercase font-bold text-center rounded-lg",
                  status === 'success' ? "border-green-500/50 text-green-500 bg-green-500/10" : 
                  status === 'error' ? "border-red-500/50 text-red-500 bg-red-500/10" : "border-[#1F1F1F] bg-[#0F0F0F]"
                )}
              >
                {message}
                {status === 'error' && (
                  <button onClick={() => setStatus('idle')} className="ml-4 underline underline-offset-4 hover:text-white transition-colors">Retry</button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: History */}
        <div className="lg:col-span-1 space-y-6">
          <div className="flex justify-between items-end border-b border-[#1F1F1F] pb-2">
            <h2 className="font-serif italic text-2xl">Recent Activity</h2>
            <History className="w-4 h-4 text-[#A1A1AA]" />
          </div>

          <div className="space-y-3">
            {logs.map(log => (
              <motion.div 
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                key={log.id} 
                className="p-4 border border-[#1F1F1F] bg-[#0F0F0F] space-y-3 rounded-lg"
              >
                <div className="flex justify-between items-center">
                  <span className="text-[9px] font-mono uppercase text-[#A1A1AA]">
                    {log.timestamp?.toDate ? format(log.timestamp.toDate(), 'MMM dd, HH:mm') : '...'}
                  </span>
                  <span className="px-2 py-0.5 text-[8px] font-mono uppercase border border-green-500/50 text-green-500 bg-green-500/10 rounded">
                    {log.status}
                  </span>
                </div>
                <p className="text-xs font-bold uppercase tracking-tight">
                  {classrooms.find(c => c.id === log.classroom_id)?.name || 'Unknown Room'}
                </p>
              </motion.div>
            ))}
            {logs.length === 0 && (
              <div className="text-center py-12 border border-[#1F1F1F] border-dashed rounded-lg">
                <p className="text-[10px] font-mono uppercase text-[#A1A1AA] italic">No recent logs found</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
