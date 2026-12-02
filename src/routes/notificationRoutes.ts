import { Router } from 'express';
import * as ctrl from '../controllers/notificationController';
import { protect } from '../middlewares/auth';

const r = Router();
r.use(protect);

r.get('/', ctrl.myList);
r.get('/unread-count', ctrl.unreadCount);
r.put('/:id/read', ctrl.markRead);
r.put('/read-all', ctrl.markAllRead);
r.delete('/:id', ctrl.remove);

export default r;