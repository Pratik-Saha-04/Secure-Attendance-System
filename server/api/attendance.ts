import { Router } from 'express';
import multer from 'multer';
import { getCurrentUser } from './auth.js';
import { classroomsCollection, attendanceLogsCollection } from '../core/database.js';
import { calculateHaversine } from '../utils/geo.js';
import { verifyAttendanceBiometrics } from '../services/biometrics.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// POST /api/attendance/mark - Secured by get_current_user (student)
router.post('/mark', getCurrentUser, upload.single('video_blob'), async (req: any, res) => {
  const { classroom_id, live_lat, live_lng } = req.body;
  const user = req.user;
  const videoFile = req.file;

  if (user.role !== 'student') {
    return res.status(403).json({ detail: "Only students can mark attendance" });
  }

  if (!classroom_id || !live_lat || !live_lng || !videoFile) {
    return res.status(400).json({ detail: "Missing required fields or video blob" });
  }

  try {
    // 1. Fetch Classroom
    const classroomDoc = await classroomsCollection.doc(classroom_id).get();
    if (!classroomDoc.exists) {
      return res.status(404).json({ detail: "Classroom not found" });
    }
    const classroom = classroomDoc.data();

    // 2. Calculate Haversine Distance
    const distance = calculateHaversine(
      Number(live_lat), 
      Number(live_lng), 
      classroom?.latitude, 
      classroom?.longitude
    );

    if (distance > classroom?.radius_meters) {
      return res.status(400).json({ 
        detail: `Outside geofence. Distance: ${Math.round(distance)}m, Limit: ${classroom?.radius_meters}m` 
      });
    }

    // 3. Biometric Verification (Liveness + Face Match)
    const videoBase64 = videoFile.buffer.toString('base64');
    const { liveness, faceMatch } = await verifyAttendanceBiometrics(videoBase64, user.face_encoding);

    if (!liveness) {
      return res.status(400).json({ detail: "Liveness check failed. Please ensure you are moving naturally." });
    }

    if (!faceMatch) {
      return res.status(400).json({ detail: "Face match failed. Identity could not be verified." });
    }

    // 4. Success - Insert Record
    const log = {
      student_id: user.id,
      student_college_id: user.identifier,
      student_name: user.name,
      classroom_id,
      timestamp: new Date().toISOString(),
      lat: Number(live_lat),
      lng: Number(live_lng),
      status: "present"
    };

    await attendanceLogsCollection.add(log);
    res.status(201).json({ message: "Attendance marked successfully", log });

  } catch (error) {
    console.error("Attendance marking error:", error);
    res.status(500).json({ detail: "Internal server error during attendance validation" });
  }
});

export default router;
