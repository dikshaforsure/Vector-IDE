import axios from "axios";

// Empty means the API is on the same domain as the page, as it is on Render.
export const serverUrl=(import.meta.env.VITE_SERVER_URL || "").replace(/\/+$/,"")

export const api=axios.create({
    baseURL:serverUrl,
    withCredentials:true
})