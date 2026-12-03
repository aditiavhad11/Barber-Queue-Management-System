import { Router } from "express";
import { auth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { updateProfileSchema } from "../schemas/index.js";
import { getProfile, updateProfile } from "../controllers/profileController.js";

const router = Router();
router.get("/", auth, requireRole("customer", "owner"), getProfile);
router.patch("/", auth, requireRole("customer", "owner"), validate(updateProfileSchema), updateProfile);
export default router;
