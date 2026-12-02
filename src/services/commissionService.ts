import Commission from '../models/Commission';

export const calculateCharges = async (service: string, amount: number, userId?: string) => {
  const rule =
    (userId && (await Commission.findOne({ service, userSpecific: userId, enabled: true }))) ||
    (await Commission.findOne({ service, userSpecific: { $exists: false }, enabled: true }));
  if (!rule) return { fee: 0, commission: 0, totalCharge: 0 };

  const apply = (type: string, value: number) => {
    if (type === 'FIXED') return value;
    if (type === 'PERCENTAGE') return Math.round((amount * value) / 100);
    if (type === 'PER_THOUSAND') return Math.round((amount * value) / 1000);
    return 0;
  };
  const fee = apply(rule.feeType, rule.feeValue);
  const commission = apply(rule.type, rule.value);
  return { fee, commission, totalCharge: fee + commission };
};