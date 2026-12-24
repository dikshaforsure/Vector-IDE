// Logs the real error for developers and gives the caller a safe message.
export const fail=(res,action,error)=>{
    if(error?.name==="CastError" || error?.name==="ValidationError"){
        return res.status(400).json({message:"The request contains invalid data."})
    }
    console.error(`${action}:`,error?.message || error)
    return res.status(500).json({message:"Something went wrong. Try again."})
}

// Last middleware of every app: turns unexpected errors into JSON instead of an HTML page.
export const errorHandler=(error,req,res,next)=>{
    if(res.headersSent) return next(error)
    if(error.status===413 || error.type==="entity.too.large"){
        return res.status(413).json({message:"That is too large."})
    }
    if(error.status>=400 && error.status<500){
        return res.status(error.status).json({message:"The request is not valid."})
    }
    if(error.code==="ECONNREFUSED" || error.code==="ECONNRESET"){
        return res.status(502).json({message:"The service is starting. Try again in a moment."})
    }
    console.error("unhandled error:",error.message)
    return res.status(500).json({message:"Something went wrong. Try again."})
}

// Express leaves the body undefined when none is sent.
export const defaultBody=(req,res,next)=>{
    req.body??={}
    next()
}
