export const TAKA = (taka: number) => Math.round(taka * 100);
export const toTaka = (poisha: number) => poisha / 100;
export const formatBDT = (poisha: number) =>
  `৳${(poisha / 100).toLocaleString('en-BD', { minimumFractionDigits: 2 })}`;