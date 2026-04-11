import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, getDoc, getDocs, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, getDocFromServer, writeBatch, runTransaction } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL, uploadBytesResumable } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const logout = () => signOut(auth);

// Error handling
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Test connection
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration. ");
    }
  }
}
testConnection();

export const logActivity = async (area: 'today' | 'customers' | 'schedule' | 'invoices' | 'business' | 'portal' | 'crew_dashboard') => {
  if (!auth.currentUser && area !== 'portal') return;
  try {
    await addDoc(collection(db, 'activity'), {
      userId: auth.currentUser?.uid || 'anonymous',
      area,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Error logging activity:', err);
  }
};

export const getGeocode = async (address: string): Promise<{ lat: number; lng: number } | null> => {
  if (!address || address === 'No address') return null;
  
  const cacheId = address.toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
  try {
    const cacheRef = doc(db, 'geocodes', cacheId);
    const cacheSnap = await getDoc(cacheRef);
    
    if (cacheSnap.exists()) {
      return cacheSnap.data() as { lat: number; lng: number };
    }

    const googleApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    if (googleApiKey) {
      try {
        const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${googleApiKey}`);
        const data = await res.json();
        
        if (data.status === 'OK' && data.results[0]) {
          const location = data.results[0].geometry.location;
          await setDoc(cacheRef, {
            lat: location.lat,
            lng: location.lng,
            address: address,
            createdAt: new Date().toISOString()
          });
          return location;
        } else if (data.status === 'REQUEST_DENIED') {
          console.error('Google Maps Geocoding API request denied. Check your API key and billing status.');
          // Fall through to Open-Meteo
        }
      } catch (gErr) {
        console.warn('Google Geocoding failed, falling back to Open-Meteo:', gErr);
      }
    }

    // Fallback to Open-Meteo
    const cleanAddress = address.split('(')[0].split('-')[0].trim();
    // Try full address first, then fallback to just city/state if it fails
    const tryGeocode = async (query: string) => {
      const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`);
      const geoData = await geoRes.json();
      if (geoData.results && geoData.results.length > 0) {
        return {
          lat: geoData.results[0].latitude,
          lng: geoData.results[0].longitude
        };
      }
      return null;
    };

    let location = await tryGeocode(cleanAddress);
    
    if (!location) {
      // Try stripping street number and street name, just keep city/state/zip
      const parts = cleanAddress.split(',');
      if (parts.length > 1) {
        const cityState = parts.slice(1).join(',').trim();
        location = await tryGeocode(cityState);
      }
    }

    if (location) {
      await setDoc(cacheRef, {
        lat: location.lat,
        lng: location.lng,
        address: address,
        createdAt: new Date().toISOString()
      });
      return location;
    }

    return null;
  } catch (err) {
    console.error('Geocoding error:', err);
    return null;
  }
};

export {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  where,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocFromServer,
  onAuthStateChanged,
  writeBatch,
  runTransaction
};
