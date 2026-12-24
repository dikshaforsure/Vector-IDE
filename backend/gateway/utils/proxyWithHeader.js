import proxy from "express-http-proxy"

export const proxyWithHeader=(serviceUrl)=>{
    return proxy(serviceUrl,{
        limit:"2mb",
        proxyReqOptDecorator:(proxyReqOpts,req)=>{
           if(req.user){
              proxyReqOpts.headers["x-user-id"]=req.user?._id
           }
           return proxyReqOpts
        }
    })
}