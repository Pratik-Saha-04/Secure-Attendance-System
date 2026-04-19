export type UserRole = 'admin' | 'student';

export interface UserProfile {
  uid: string;
  name: string;
  role: UserRole;
  identifier: string; // email or college_id
  face_encoding?: number[];
  photoURL?: string;
}

export interface Classroom {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  admin_id: string;
}

export interface AttendanceLog {
  id: string;
  student_id: string;
  student_college_id?: string;
  student_name?: string;
  classroom_id: string;
  timestamp: any; // Firestore Timestamp
  lat: number;
  lng: number;
  status: 'present' | 'absent' | 'late';
}
