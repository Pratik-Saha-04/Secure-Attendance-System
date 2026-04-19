import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where,
  orderBy,
  limit,
  Timestamp
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

// Wrapper to mimic Admin SDK / Firestore v8 style for easier integration
const createCollectionWrapper = (collectionName: string) => {
  const colRef = collection(db, collectionName);
  
  const createQueryWrapper = (q: any) => {
    return {
      where: (field: string, op: any, value: any) => {
        return createQueryWrapper(query(q, where(field, op === '==' ? '==' : op, value)));
      },
      orderBy: (field: string, direction: 'asc' | 'desc' = 'asc') => {
        return createQueryWrapper(query(q, orderBy(field, direction)));
      },
      limit: (n: number) => {
        return createQueryWrapper(query(q, limit(n)));
      },
      get: async () => {
        const snapshot = await getDocs(q);
        return {
          empty: snapshot.empty,
          size: snapshot.size,
          docs: snapshot.docs.map(d => ({
            id: d.id,
            data: () => d.data()
          }))
        };
      }
    };
  };

  return {
    doc: (docId: string) => {
      const docRef = doc(db, collectionName, docId);
      return {
        get: async () => {
          const snapshot = await getDoc(docRef);
          return {
            exists: snapshot.exists(),
            id: snapshot.id,
            data: () => snapshot.data()
          };
        },
        set: (data: any) => setDoc(docRef, data),
        update: (data: any) => updateDoc(docRef, data),
        delete: () => deleteDoc(docRef)
      };
    },
    add: async (data: any) => {
      const docRef = await addDoc(colRef, data);
      return { id: docRef.id };
    },
    get: async () => {
      const snapshot = await getDocs(colRef);
      return {
        empty: snapshot.empty,
        size: snapshot.size,
        docs: snapshot.docs.map(d => ({
          id: d.id,
          data: () => d.data()
        }))
      };
    },
    where: (field: string, op: any, value: any) => {
      return createQueryWrapper(query(colRef, where(field, op === '==' ? '==' : op, value)));
    },
    orderBy: (field: string, direction: 'asc' | 'desc' = 'asc') => {
      return createQueryWrapper(query(colRef, orderBy(field, direction)));
    },
    limit: (n: number) => {
      return createQueryWrapper(query(colRef, limit(n)));
    }
  };
};

export const usersCollection = createCollectionWrapper('users');
export const classroomsCollection = createCollectionWrapper('classrooms');
export const attendanceLogsCollection = createCollectionWrapper('attendance_logs');
