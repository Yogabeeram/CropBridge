import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { AppError } from '../utils/AppError.js';
import { env } from './env.js';

const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'crops');

const isPlaceholder = (value) =>
  !value || value.startsWith('your_') || value.trim() === '';

export const isCloudinaryConfigured = () =>
  !isPlaceholder(env.cloudinary.cloudName) &&
  !isPlaceholder(env.cloudinary.apiKey) &&
  !isPlaceholder(env.cloudinary.apiSecret);

const configureCloudinary = () => {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
  });
};

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const uploadImageBuffer = async (file, uploader = cloudinary.uploader) => {
  if (!file || !file.buffer) {
    throw new AppError('Invalid image file payload.', 400);
  }

  if (isCloudinaryConfigured()) {
    configureCloudinary();

    return new Promise((resolve, reject) => {
      const stream = uploader.upload_stream(
        {
          folder: 'cropbridge/crops',
          resource_type: 'image',
          transformation: [{ width: 1200, crop: 'limit', quality: 'auto' }],
        },
        (error, result) => {
          if (error) {
            return reject(
              new AppError(`Cloudinary upload failed: ${error.message}`, 502)
            );
          }
          return resolve({
            url: result.secure_url,
            publicId: result.public_id,
            provider: 'cloudinary',
          });
        }
      );

      stream.end(file.buffer);
    });
  }

  if (env.isProduction) {
    throw new AppError(
      'Cloudinary credentials are not configured on the server.',
      503
    );
  }

  await fs.mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  const ext = MIME_TO_EXT[file.mimetype] || 'png';
  const filename = `crop-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const targetPath = path.join(LOCAL_UPLOAD_DIR, filename);
  await fs.writeFile(targetPath, file.buffer);

  return {
    url: `/uploads/crops/${filename}`,
    publicId: null,
    provider: 'local-dev-fallback',
  };
};
