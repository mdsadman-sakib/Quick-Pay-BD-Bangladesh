import { Router } from 'express';
import { protect, userOnly,checkAccountStatus } from '../middlewares/auth';
import { moneyLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { orderSchema } from '../validators/ecommerce';
import * as ctrl from '../controllers/ecommerceController';

const r = Router();
r.use(protect, userOnly,checkAccountStatus);
r.get('/products', ctrl.listProducts);
r.post('/orders', moneyLimiter, validate(orderSchema), ctrl.placeOrder);
r.get('/orders', ctrl.myOrders);
export default r;