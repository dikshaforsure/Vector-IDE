import { initializeApp } from "firebase-admin/app"

// Verifying ID tokens only needs the project ID, so no service account key is required.
export const app=initializeApp({
    projectId:process.env.FIREBASE_PROJECT_ID || "vector-ide"
})
