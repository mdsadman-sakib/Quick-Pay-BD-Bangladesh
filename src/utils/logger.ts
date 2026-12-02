export const logger = {
  info:  (...a: any[]) => console.log('[INFO]', new Date().toISOString(), ...a),
  warn:  (...a: any[]) => console.warn('[WARN]', new Date().toISOString(), ...a),
  error: (...a: any[]) => console.error('[ERR ]', new Date().toISOString(), ...a),
};