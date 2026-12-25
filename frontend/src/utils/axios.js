import axios from "axios";
import { emit } from "./events";

// Empty means the API is on the same domain as the page, as it is on the live site.
export const serverUrl=(import.meta.env.VITE_SERVER_URL || "").replace(/\/+$/,"")

export const api=axios.create({
    baseURL:serverUrl,
    withCredentials:true
})

// Every failed request is shown to the user unless it is marked { quiet: true }.
api.interceptors.response.use((response)=>response,(error)=>{
    if(error.response?.status===401) emit("logged-out")
    else if(!error.config?.quiet){
        const { data }=error.response || {}
        emit("error",data?.message || "Couldn't reach the server. Check your connection and try again.")
    }
    return Promise.reject(error)
})
