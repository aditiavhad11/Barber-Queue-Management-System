import { Router } from "express";
import { auth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { adminMessageSchema, complaintEmailSchema, suspendShopSchema } from "../schemas/index.js";
import { listAdmin } from "../controllers/shopController.js";
import * as admin from "../controllers/adminController.js";

const router = Router();
router.use(auth, requireRole("admin"));

router.get("/shops", listAdmin);
router.get("/overview", admin.overview);
router.get("/payments", admin.listPayments);
router.get("/refunds", admin.listRefunds);
router.get("/reviews", admin.listReviews);
router.get("/customers", admin.listCustomers);
router.get("/audit-logs", admin.listAuditLogs);

router.get("/messages", admin.listMessages);
router.post("/messages", validate(adminMessageSchema), admin.sendMessage);

router.post("/complaints/:id/draft-email", admin.draftOwnerEmail);
router.post("/complaints/:id/send-owner-email", validate(complaintEmailSchema), admin.sendOwnerEmail);

router.post("/shops/:id/suspend", validate(suspendShopSchema), admin.suspend);
router.post("/shops/:id/unsuspend", admin.unsuspend);

export default router;
