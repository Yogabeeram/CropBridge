import multer from 'multer';
import { AppError } from '../utils/AppError.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const hasValidImageSignature = (file) => {
  const buffer = file?.buffer;
  if (!Buffer.isBuffer(buffer)) return false;

  if (file.mimetype === 'image/jpeg' || file.mimetype === 'image/jpg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (file.mimetype === 'image/png') {
    const pngSignature = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    return buffer.length >= pngSignature.length && buffer.subarray(0, 8).equals(pngSignature);
  }

  if (file.mimetype === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  return false;
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB per image
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new AppError(
          'Unsupported image format. Please upload JPEG, PNG, or WebP images.',
          400
        )
      );
    }
    return cb(null, true);
  },
});

export const uploadCropImagesMiddleware = (req, res, next) => {
  const handler = upload.array('images', 5);
  handler(req, res, (err) => {
    if (!err) {
      const invalidFile = (req.files || []).find(
        (file) => !hasValidImageSignature(file)
      );
      if (invalidFile) {
        return next(
          new AppError(
            'The uploaded file does not contain a valid supported image.',
            400
          )
        );
      }
      return next();
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError('Each image must be 5 MB or smaller.', 400));
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return next(new AppError('You can upload up to 5 images per crop.', 400));
      }
      return next(new AppError(`Image upload error: ${err.message}`, 400));
    }

    return next(err);
  });
};
