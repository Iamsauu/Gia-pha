// Copy to firebase-config.js for local testing; that file is not committed.
// On GitHub Pages the deploy workflow writes it from the repository secrets
// APIKEY, AUTHDOMAIN, PROJECTID, STORAGEBUCKET, MESSAGINGSENDERID, APPID.
// Without them the site shows the embedded data read-only.
window.GIAPHA_FIREBASE_CONFIG = {
  apiKey: "YOUR_API_KEY",
  authDomain: "gia-pha-nguyen-van-39a75.firebaseapp.com",
  projectId: "gia-pha-nguyen-van-39a75",
  storageBucket: "gia-pha-nguyen-van-39a75.firebasestorage.app",
  messagingSenderId: "292410971168",
  appId: "1:292410971168:web:127795cf465a227c6c1845"
};
