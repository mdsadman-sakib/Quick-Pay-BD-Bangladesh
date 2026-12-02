import { Router } from 'express';
import * as contentController from '../controllers/contentController';
import { adminOnly, protect } from '../middlewares/auth';


const router = Router();

router.get('/contacts', contentController.getContacts);
router.post('/contacts', protect, adminOnly, contentController.createContact);
router.put('/contacts/:id', protect, adminOnly, contentController.updateContact);
router.delete('/contacts/:id', protect, adminOnly, contentController.deleteContact);

export default router;