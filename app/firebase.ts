import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDwTiTGYdqeyHPVRFHD4X8imkSv9uosNIU",
  authDomain: "ms-chat-1c523.firebaseapp.com",
  projectId: "ms-chat-1c523",
  storageBucket: "ms-chat-1c523.appspot.com",
  messagingSenderId: "780674373445",
  appId: "1:780674373445:web:0eedff2a8556136fb8502c"
};

// Initialize Firebase (safeguarded against multiple initializations during Next.js reloads)
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize services to use across your chat app
export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
