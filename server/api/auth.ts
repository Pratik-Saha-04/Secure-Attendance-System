import { Router, Request, Response, NextFunction } from 'express';
import { hashPassword, verifyPassword, createAccessToken, decodeToken } from '../core/security.js';
import { usersCollection } from '../core/database.js';
import { GoogleGenAI } from "@google/genai";

const router = Router();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

// Dependency: Get Current User
export const getCurrentUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    let token = '';
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.query.token) {
      token = req.query.token as string;
    }

    if (!token) {
      return res.status(401).json({ detail: "Not authenticated" });
    }

    const payload = decodeToken(token);

    if (!payload || !payload.sub) {
      return res.status(401).json({ detail: "Invalid token" });
    }

    const userDoc = await usersCollection.doc(payload.sub).get();
    if (!userDoc.exists) {
      return res.status(401).json({ detail: "User not found" });
    }

    (req as any).user = { id: userDoc.id, ...userDoc.data() };
    next();
  } catch (error) {
    res.status(401).json({ detail: "Authentication failed" });
  }
};

// Dependency: Get Admin User
export const getAdminUser = [
  getCurrentUser,
  (req: Request, res: Response, next: NextFunction) => {
    const user = (req as any).user;
    if (user.role !== 'admin') {
      return res.status(403).json({ detail: "Admin privileges required" });
    }
    next();
  }
];

// POST /api/auth/register/admin
router.post('/register/admin', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ detail: "Missing fields" });
    }

    const existingUser = await usersCollection.where('identifier', '==', email).get();
    if (!existingUser.empty) {
      return res.status(400).json({ detail: "Email already registered" });
    }

    const hashedPassword = await hashPassword(password);
    const newUser = {
      name,
      role: 'admin',
      identifier: email,
      hashed_password: hashedPassword,
      created_at: new Date().toISOString()
    };

    const docRef = await usersCollection.add(newUser);
    res.status(201).json({ id: docRef.id, message: "Admin registered successfully" });
  } catch (error) {
    console.error("Admin registration error:", error);
    res.status(500).json({ detail: "Internal server error during registration" });
  }
});

// POST /api/auth/register/student
// Note: Using JSON for simplicity in this environment, but handling Base64 image
router.post('/register/student', ...getAdminUser, async (req, res) => {
  try {
    const { name, college_id, password, image_base64 } = req.body;

    if (!name || !college_id || !password || !image_base64) {
      return res.status(400).json({ detail: "Missing fields" });
    }

    const existingUser = await usersCollection.where('identifier', '==', college_id).get();
    if (!existingUser.empty) {
      return res.status(400).json({ detail: "College ID already registered" });
    }

    // Extract face encoding using Gemini (simulating the 128-point vector)
    let faceEncoding: number[] = [];
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            parts: [
              { text: "Analyze this face and return a 128-point numerical vector representing the facial features. Return ONLY the JSON array of 128 floats." },
              { inlineData: { mimeType: "image/jpeg", data: image_base64 } }
            ]
          }
        ]
      });
      
      const text = response.text?.trim() || "[]";
      faceEncoding = JSON.parse(text.match(/\[.*\]/)?.[0] || "[]");
    } catch (error) {
      console.error("Face encoding extraction failed:", error);
      // Fallback or error
    }

    const hashedPassword = await hashPassword(password);
    const newUser = {
      name,
      role: 'student',
      identifier: college_id,
      hashed_password: hashedPassword,
      face_encoding: faceEncoding,
      created_at: new Date().toISOString()
    };

    const docRef = await usersCollection.add(newUser);
    res.status(201).json({ id: docRef.id, message: "Student registered successfully" });
  } catch (error) {
    console.error("Student registration error:", error);
    res.status(500).json({ detail: "Internal server error during student enrollment" });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body; // username is email or college_id

    const userQuery = await usersCollection.where('identifier', '==', username).get();
    if (userQuery.empty) {
      return res.status(401).json({ detail: "Invalid credentials" });
    }

    const userDoc = userQuery.docs[0];
    const userData = userDoc.data() as any;

    const isValid = await verifyPassword(password, userData.hashed_password);
    if (!isValid) {
      return res.status(401).json({ detail: "Invalid credentials" });
    }

    const token = createAccessToken({ sub: userDoc.id, role: userData.role });
    res.json({ access_token: token, token_type: "bearer" });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ detail: "Internal server error during login" });
  }
});

// GET /api/auth/me
router.get('/me', getCurrentUser, async (req, res) => {
  const user = (req as any).user;
  res.json({
    uid: user.id,
    name: user.name,
    role: user.role,
    identifier: user.identifier,
    photoURL: user.photoURL
  });
});

// GET /api/auth/admins - List all admin users (Admin only)
router.get('/admins', ...getAdminUser, async (req, res) => {
  try {
    const snapshot = await usersCollection.where('role', '==', 'admin').get();
    const admins = snapshot.docs.map(doc => {
      const data = doc.data() as any;
      return {
        uid: doc.id,
        name: data.name,
        identifier: data.identifier,
        created_at: data.created_at
      };
    });
    res.json(admins);
  } catch (error) {
    res.status(500).json({ detail: "Failed to fetch admins" });
  }
});

// DELETE /api/auth/admins/:id - Revoke admin privileges (Admin only)
router.delete('/admins/:id', ...getAdminUser, async (req, res) => {
  const { id } = req.params;
  const currentUser = (req as any).user;

  if (id === currentUser.id) {
    return res.status(400).json({ detail: "You cannot revoke your own admin privileges" });
  }

  try {
    const userDoc = await usersCollection.doc(id).get();
    if (!userDoc.exists) {
      return res.status(404).json({ detail: "User not found" });
    }

    if ((userDoc.data() as any).role !== 'admin') {
      return res.status(400).json({ detail: "User is not an admin" });
    }

    await usersCollection.doc(id).delete();
    res.json({ message: "Admin privileges revoked successfully" });
  } catch (error) {
    res.status(500).json({ detail: "Failed to revoke admin privileges" });
  }
});

export default router;
