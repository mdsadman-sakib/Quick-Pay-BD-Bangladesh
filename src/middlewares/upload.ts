import multer from 'multer';
import { AppError } from '../utils/AppError';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/image\/(png|jpe?g|webp)/.test(file.mimetype))
      return cb(new AppError('Only image files allowed', 400) as any);
    cb(null, true);
  },
});