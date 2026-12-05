// src/routes/index.ts
import { Router } from 'express';

import auth from './authRoutes';
import adminAuth from './adminAuthRoutes';
import wallet from './walletRoutes';
import addMoney from './addMoneyRoutes';
import recharge from './rechargeRoutes';
import drivePack from './drivePackRoutes';
import billPayment from './billPaymentRoutes';
import banking from './bankingRoutes';
import akashBill from './akashBillRoutes';
import ecommerce from './ecommerceRoutes';
import notification from './notificationRoutes';
import adminNotification from './adminNotificationRoutes';   // 👈 NEW
import support from './supportRoutes';
import content from './contentRoutes';
import admin from './adminRoutes';
import transactionRoutes from './transactionRoutes';
import push from './pushRoutes';
import exchangeRateRoutes from './exchangeRateRoutes';
import giftBox from './giftBoxRoutes';
import bannerRoutes from './../routes/bannerroute';                  // 👈 NEW

const r = Router();

// ── PUBLIC / AUTH ──
r.use('/auth', auth);
r.use('/admin/auth', adminAuth);

// ── USER ──
r.use('/wallet', wallet);
r.use('/add-money', addMoney);
r.use('/transactions', transactionRoutes);
r.use('/recharge', recharge);
r.use('/drive-pack', drivePack);
r.use('/bill-payments', billPayment);
r.use('/banking', banking);
r.use('/akash-bill', akashBill);
r.use('/ecommerce', ecommerce);
r.use('/notifications', notification);       // 👈 user notification
r.use('/support', support);
r.use('/exchange-rates', exchangeRateRoutes);
r.use('/gift-box', giftBox);
r.use('/content', content);
r.use('/push', push);
r.use('/banners', bannerRoutes);             // 👈 NEW (public + /admin subroutes)

// ── ADMIN ──
// ⚠️ ORDER: specific route আগে
r.use('/admin/notifications', adminNotification);   // 👈 admin notification
r.use('/admin', admin);                             // /admin/users, /admin/transactions

export default r;