import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyB-wG8-XQT54pXFjhilpVWo3tiurRhERHw",
  authDomain: "sr-producoes-eventos.firebaseapp.com",
  projectId: "sr-producoes-eventos",
  storageBucket: "sr-producoes-eventos.firebasestorage.app",
  messagingSenderId: "955535661032",
  appId: "1:955535661032:web:e8c21262c2d9a0936d365d",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
