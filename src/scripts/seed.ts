import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../config/db';
import Admin from '../models/Admin';
import User from '../models/User';
import Wallet from '../models/Wallet';
import TransactionLimit from '../models/TransactionLimit';
import Service from '../models/Service';
import PaymentMethod from '../models/PaymentMethod';
import Commission from '../models/Commission';
import ExchangeRate from '../models/ExchangeRate';

import { TAKA } from '../utils/money';
import { userId as newUserId, walletId } from '../utils/ids';
import { SERVICES } from '../config/constants';

(async () => {
    try {
        await connectDB();

        // ─────────────────────────────────────────────────────────────
        // 🧹 0. CLEANUP
        // ─────────────────────────────────────────────────────────────
        try {
            await mongoose.connection.collection('admins').drop();
            await mongoose.connection.collection('users').drop();
            await mongoose.connection.collection('wallets').drop();
            console.log('🧹 পুরনো admins, users, wallets collection drop হয়েছে');
        } catch {
            console.log('ℹ️ Collections empty ছিল, drop skip করা হলো।');
        }

        // ─────────────────────────────────────────────────────────────
        // 👑 1. ADMIN SEED (country code ছাড়া)
        // ─────────────────────────────────────────────────────────────
        const adminPhone = '+8801700000000'; // ✅ country code ছাড়া
        await Admin.create({
            fullName: 'Super Admin',
            phone: adminPhone,
            passwordHash: await bcrypt.hash('ChangeMe!12345', 12),
            adminPinHash: await bcrypt.hash('2580', 12), // ✅ শক্তিশালী PIN
            pinSet: true,
            role: 'SUPER_ADMIN',
            status: 'ACTIVE',
        });
        console.log(
            `✅ Admin Created -> Phone: ${adminPhone} | Pass: ChangeMe!12345 | PIN: 2580`
        );

        // ─────────────────────────────────────────────────────────────
        // 🛠️ 2. SERVICES
        // ─────────────────────────────────────────────────────────────
        for (const key of SERVICES) {
            await Service.updateOne(
                { key },
                {
                    $setOnInsert: {
                        key,
                        name: key.replace(/_/g, ' '),
                        enabled: true,
                    },
                },
                { upsert: true }
            );
        }
        console.log('✅ Services seeded');

        // ─────────────────────────────────────────────────────────────
        // 💳 3. PAYMENT METHODS
        // ─────────────────────────────────────────────────────────────
        for (const name of ['bKash', 'Nagad', 'Rocket', 'Upay', 'Bank']) {
            await PaymentMethod.updateOne(
                { name },
                {
                    $setOnInsert: {
                        name,
                        type: name === 'Bank' ? 'BANK' : 'MOBILE_BANKING',
                        enabled: true,
                    },
                },
                { upsert: true }
            );
        }
        console.log('✅ Payment methods seeded');

        // ─────────────────────────────────────────────────────────────
        // 📊 4. TRANSACTION LIMITS
        // ─────────────────────────────────────────────────────────────
        await TransactionLimit.updateOne(
            { scope: 'GLOBAL' },
            {
                $setOnInsert: {
                    scope: 'GLOBAL',
                    limits: {
                        addMoneyMin: TAKA(100),
                        addMoneyMax: TAKA(50_000),
                        sendMoneyMin: TAKA(10),
                        sendMoneyMax: TAKA(25_000),
                        rechargeMin: TAKA(10),
                        rechargeMax: TAKA(1_000),
                        dailyLimit: TAKA(100_000),
                        monthlyLimit: TAKA(1_000_000),
                        dailyCount: 50,
                        monthlyCount: 1_000,
                    },
                },
            },
            { upsert: true }
        );
        console.log('✅ Transaction limits seeded');

        // ─────────────────────────────────────────────────────────────
        // 💰 5. COMMISSIONS
        // ─────────────────────────────────────────────────────────────
        for (const service of ['SEND_MONEY', 'RECHARGE']) {
            await Commission.updateOne(
                { service, userSpecific: { $exists: false } },
                {
                    $setOnInsert: {
                        service,
                        type: 'FIXED',
                        value: 0,
                        feeType: 'PER_THOUSAND',
                        feeValue: 5,
                        enabled: true,
                    },
                },
                { upsert: true }
            );
        }
        console.log('✅ Commissions seeded');

        // ─────────────────────────────────────────────────────────────
        // 💱 6. EXCHANGE RATES
        // ─────────────────────────────────────────────────────────────
        for (const [currency, buy, sell] of [
            ['MYR', 2500, 2600],
            ['SAR', 2900, 3000],
        ] as const) {
            await ExchangeRate.updateOne(
                { currency },
                {
                    $setOnInsert: {
                        currency,
                        buyRate: buy,
                        sellRate: sell,
                        enabled: true,
                    },
                },
                { upsert: true }
            );
        }
        console.log('✅ Exchange rates seeded');

        // ─────────────────────────────────────────────────────────────
        // 👤 7. DEMO USER (country code ছাড়া)
        // ─────────────────────────────────────────────────────────────
        const demoPhone = '+8801800000000'; // ✅ country code ছাড়া
        const user = await User.create({
            fullName: 'Demo User',
            phone: demoPhone,
            division: 'Dhaka',
            passwordHash: await bcrypt.hash('Demo@12345', 12),
            transactionPinHash: await bcrypt.hash('2580', 12), // ✅ শক্তিশালী PIN
            userId: newUserId(),
            status: 'ACTIVE',
            kycStatus: 'VERIFIED',
        });

        await Wallet.create({
            userId: user._id,
            walletId: walletId(),
            availableBalance: TAKA(5_000), // 5000 Taka balance
        });
        console.log(
            `✅ Demo User Created -> Phone: ${demoPhone} | Pass: Demo@12345 | PIN: 2580`
        );

        console.log('🎉 Seed complete successfully!');
        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error('❌ Seed failed:', error);
        await mongoose.disconnect();
        process.exit(1);
    }
})();