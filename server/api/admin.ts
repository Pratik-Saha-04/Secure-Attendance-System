import { Router } from 'express';
import { getAdminUser } from './auth.js';
import { classroomsCollection, attendanceLogsCollection } from '../core/database.js';

import { generateAttendanceReport } from '../services/pdfGenerator.js';

const router = Router();

// GET /api/classrooms/public - List all available classrooms (public)
router.get('/public', async (req, res) => {
  try {
    const snapshot = await classroomsCollection.get();
    const classrooms = snapshot.docs.map(doc => ({ 
      id: doc.id, 
      name: doc.data().name,
      latitude: doc.data().latitude,
      longitude: doc.data().longitude,
      radius_meters: doc.data().radius_meters
    }));
    res.json(classrooms);
  } catch (error) {
    res.status(500).json({ detail: "Failed to fetch public classrooms" });
  }
});

// Secure all endpoints with get_admin_user
router.use(getAdminUser);

// POST /api/classrooms - Create class
router.post('/', async (req, res) => {
  const { name, latitude, longitude, radius_meters } = req.body;
  const user = (req as any).user;

  if (!name || latitude === undefined || longitude === undefined || !radius_meters) {
    return res.status(400).json({ detail: "Missing fields" });
  }

  try {
    const newClassroom = {
      name,
      latitude: Number(latitude),
      longitude: Number(longitude),
      radius_meters: Number(radius_meters),
      admin_id: user.id,
      created_at: new Date().toISOString()
    };

    const docRef = await classroomsCollection.add(newClassroom);
    res.status(201).json({ id: docRef.id, ...newClassroom });
  } catch (error) {
    res.status(500).json({ detail: "Failed to create classroom" });
  }
});

// GET /api/classrooms - List admin's classes
router.get('/', async (req, res) => {
  const user = (req as any).user;

  try {
    const snapshot = await classroomsCollection.where('admin_id', '==', user.id).get();
    const classrooms = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() as any }));
    res.json(classrooms);
  } catch (error) {
    res.status(500).json({ detail: "Failed to fetch classrooms" });
  }
});

// PUT /api/classrooms/:id - Update classroom
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, latitude, longitude, radius_meters } = req.body;
  const user = (req as any).user;

  try {
    const docRef = classroomsCollection.doc(id);
    const doc = await docRef.get();

    if (!doc.exists) {
      return res.status(404).json({ detail: "Classroom not found" });
    }

    if (doc.data()?.admin_id !== user.id) {
      return res.status(403).json({ detail: "Not authorized to update this classroom" });
    }

    const updates: any = {};
    if (name) updates.name = name;
    if (latitude !== undefined) updates.latitude = Number(latitude);
    if (longitude !== undefined) updates.longitude = Number(longitude);
    if (radius_meters) updates.radius_meters = Number(radius_meters);

    await docRef.update(updates);
    res.json({ id, ...updates });
  } catch (error) {
    res.status(500).json({ detail: "Failed to update classroom" });
  }
});

// DELETE /api/classrooms/:id - Delete classroom
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  const user = (req as any).user;

  try {
    const docRef = classroomsCollection.doc(id);
    const doc = await docRef.get();

    if (!doc.exists) {
      return res.status(404).json({ detail: "Classroom not found" });
    }

    if (doc.data()?.admin_id !== user.id) {
      return res.status(403).json({ detail: "Not authorized to delete this classroom" });
    }

    await docRef.delete();

    // Cascade delete associated logs
    try {
      const logsSnapshot = await attendanceLogsCollection.where('classroom_id', '==', id).get();
      for (const logDoc of logsSnapshot.docs) {
        await attendanceLogsCollection.doc(logDoc.id).delete();
      }
    } catch (logErr) {
      console.error("Failed to delete associated logs:", logErr);
      // We still return success for classroom deletion
    }

    res.json({ message: "Classroom and associated logs deleted" });
  } catch (error) {
    res.status(500).json({ detail: "Failed to delete classroom" });
  }
});

// DELETE /api/classrooms/logs/:logId - Delete a single attendance log
router.delete('/logs/:logId', async (req, res) => {
  const { logId } = req.params;
  
  try {
    const docRef = attendanceLogsCollection.doc(logId);
    const doc = await docRef.get();
    
    if (!doc.exists) {
      return res.status(404).json({ detail: "Log not found" });
    }
    
    await docRef.delete();
    res.json({ message: "Attendance log deleted" });
  } catch (error) {
    res.status(500).json({ detail: "Failed to delete log" });
  }
});

// GET /api/classrooms/:id/report - Generate and download PDF report
router.get('/:id/report', async (req, res) => {
  const { id } = req.params;
  const user = (req as any).user;

  try {
    const classroomDoc = await classroomsCollection.doc(id).get();
    if (!classroomDoc.exists) {
      return res.status(404).json({ detail: "Classroom not found" });
    }

    if (classroomDoc.data()?.admin_id !== user.id) {
      return res.status(403).json({ detail: "Not authorized to access this report" });
    }

    const filePath = await generateAttendanceReport(id) as string;
    res.download(filePath);
  } catch (error) {
    console.error("Report generation error:", error);
    res.status(500).json({ detail: "Failed to generate report" });
  }
});

export default router;
