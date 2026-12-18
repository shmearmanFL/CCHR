import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

// Replace these values with your own Firebase project config (Spark free tier).
// In Vercel, set them as Environment Variables: VITE_FIREBASE_API_KEY, etc.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "YOUR_API_KEY",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "YOUR_AUTH_DOMAIN",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "YOUR_PROJECT_ID",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "YOUR_STORAGE_BUCKET",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "YOUR_MESSAGING_SENDER_ID",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "YOUR_APP_ID",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
```[span_2](start_span)[span_2](end_span)

### Quick Check
* **Path:** Save it as lowercase `src/firebase.js`[span_3](start_span)[span_3](end_span)[span_4](start_span)[span_4](end_span).
* **Verify:** After committing, `firebase.js` appears in `src/`[span_5](start_span)[span_5](end_span)[span_6](start_span)[span_6](end_span)—leaving only `src/CatsClawDatabase.jsx`[span_7](start_span)[span_7](end_span)[span_8](start_span)[span_8](end_span) before you import `CCHR` into Vercel[span_9](start_span)[span_9](end_span)[span_10](start_span)[span_10](end_span).
