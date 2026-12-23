import { fail } from "../../shared/http/errors.js"
export const getCurrentUser=async (req,res) => {
    try {
        return res.status(200).json(req.user)
    } catch (error) {
         return fail(res,"get currentuser error",error)
    }
}