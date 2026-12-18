import { Router } from 'express';
import { getOwnProfileHandler, updateOwnProfileHandler } from '../controllers/profileController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { updateStudentProfileSchema } from '../validators/profileValidator.js';

const router = Router();

router.use(authenticate, authorize('student'));

router.get('/profile', getOwnProfileHandler);
router.put('/profile', validateRequest({ body: updateStudentProfileSchema }), updateOwnProfileHandler);

export default router;
