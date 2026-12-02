export const USER_STATUS = ['PENDING', 'ACTIVE', 'SUSPENDED', 'BLOCKED'] as const;
export type UserStatus = typeof USER_STATUS[number];

// ✅ সব রোল যোগ করা — অ্যাডমিন প্যানেলের সাথে মিলিয়ে
export const ADMIN_ROLES = [
  'SUPER_ADMIN',
  'MANAGER',
  'ACCOUNTANT',
  'SUPPORT_ADMIN',
  'TRANSACTION_MANAGER',
] as const;
export type AdminRole = typeof ADMIN_ROLES[number];

export const ADMIN_STATUS = ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'BLOCKED'] as const;
export type AdminStatus = typeof ADMIN_STATUS[number];

export const PERMISSIONS: Record<AdminRole, string[]> = {
  SUPER_ADMIN: ['*'],
  MANAGER: [
    'users:read','users:write',
    'addmoney:read','addmoney:approve','addmoney:reject',
    'wallets:read','wallets:adjust',
    'limits:write','reports:read','services:write',
    'banking:read','banking:approve','banking:reject','banking:reverse','banking:update',
    'admins:read','admins:write','admins:delete',       // ✅ ম্যানেজার অ্যাডমিন ম্যানেজ করতে পারবে
  ],
  ACCOUNTANT: [
    'addmoney:read','addmoney:approve','addmoney:reject',
    'wallets:read','reports:read',
    'commissions:write','exchange-rates:write',
    'banking:read','banking:approve','banking:reject',
  ],
  SUPPORT_ADMIN: [
    'users:read','support:read','support:write',
    'notifications:write','notices:write','banners:write',
    'banking:read',
  ],
  TRANSACTION_MANAGER: [
    'addmoney:read','addmoney:approve','addmoney:reject',
    'transactions:read',
    'banking:read','banking:approve','banking:reject','banking:reverse','banking:update',
  ],
};

// ✅ SUPER_ADMIN ট্রান্সফার-প্রুফ — শুধু এই ID ছাড়া অন্য কেউ SUPER_ADMIN কে ছুঁতে পারবে না
export const SUPER_ADMIN_PROTECTED = true;

export const TX_STATUS = ['PENDING','PROCESSING','COMPLETED','FAILED','REJECTED','REVERSED'] as const;
export const TX_TYPE = ['ADD_MONEY','SEND_MONEY','RECHARGE','DRIVE_PACK','BILL_PAYMENT','BANKING',
  'AKASH_BILL','ECOMMERCE','MOBILE_BANKING','COMMISSION','ADJUSTMENT'] as const;
export const ADD_MONEY_STATUS = ['PENDING','UNDER_REVIEW','APPROVED','REJECTED'] as const;

export const SERVICES = ['ADD_MONEY','SEND_MONEY','DRIVE_PACK','RECHARGE','PAY_BILL','BANKING',
  'AKASH_BILL','ECOMMERCE','BKASH','NAGAD','ROCKET','UPAY','SELFIN','M_CASH','SURECASH','TAP'] as const;
export type ServiceKey = typeof SERVICES[number];

export const MOBILE_OPERATORS = ['GRAMEENPHONE','ROBI','AIRTEL','BANGLALINK','TELETALK'] as const;
export const BILL_CATEGORIES = ['ELECTRICITY','GAS','WATER','INTERNET'] as const;
export const CURRENCIES = ['MYR','SAR','MVR','AED','QAR','OMR','KWD'] as const;

export const BANKING_PERMISSIONS = [
  'banking:read','banking:approve','banking:reject','banking:reverse','banking:update',
] as const;
export type BankingPermission = typeof BANKING_PERMISSIONS[number];