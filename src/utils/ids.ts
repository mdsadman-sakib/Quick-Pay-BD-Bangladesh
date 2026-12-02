import { customAlphabet } from 'nanoid';
const num = customAlphabet('0123456789', 10);
export const txId     = () => `QP${Date.now()}${num().slice(0, 6)}`;
export const walletId = () => `WAL${num()}`;
export const userId   = () => `USR${num()}`;
export const otpCode  = () => customAlphabet('0123456789', 6)();