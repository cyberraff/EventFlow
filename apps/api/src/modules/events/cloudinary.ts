/**
 * Cloudinary image upload utility.
 * Handles file upload with type/size validation and returns a secure URL.
 */

import { v2 as cloudinary } from 'cloudinary';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';

// ---------------------------------------------------------------------------
// Cloudinary configuration
// ---------------------------------------------------------------------------

cloudinary.config({
  cloud_name: getEnv().CLOUDINARY_CLOUD_NAME,
  api_key: getEnv().CLOUDINARY_API_KEY,
  api_secret: getEnv().CLOUDINARY_API_SECRET,
});

// ---------------------------------------------------------------------------
// Upload limits
// ---------------------------------------------------------------------------

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_MIMETYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

// ---------------------------------------------------------------------------
// Upload a file buffer to Cloudinary
// ---------------------------------------------------------------------------

export async function uploadToCloudinary(
  fileBuffer: Buffer,
  filename: string,
  mimetype: string,
): Promise<{ url: string; publicId: string }> {
  if (!ALLOWED_MIMETYPES.includes(mimetype)) {
    throw new Error(`Unsupported file type: ${mimetype}. Allowed: ${ALLOWED_MIMETYPES.join(', ')}`);
  }

  if (fileBuffer.length > MAX_FILE_SIZE) {
    throw new Error(
      `File too large: ${(fileBuffer.length / 1024 / 1024).toFixed(1)} MB. Max: 5 MB.`,
    );
  }

  try {
    const result = await cloudinary.uploader.upload(
      `data:${mimetype};base64,${fileBuffer.toString('base64')}`,
      {
        folder: 'eventflow/events',
        public_id: filename,
        resource_type: 'image',
        transformation: [
          { quality: 'auto', fetch_format: 'auto' },
          { width: 1200, crop: 'limit' },
        ],
      },
    );

    logger.info(
      { publicId: result.public_id, url: result.secure_url },
      'Image uploaded to Cloudinary',
    );

    return {
      url: result.secure_url,
      publicId: result.public_id,
    };
  } catch (err) {
    logger.error({ err }, 'Cloudinary upload failed');
    throw new Error('Image upload failed');
  }
}

// ---------------------------------------------------------------------------
// Delete an image from Cloudinary
// ---------------------------------------------------------------------------

export async function deleteFromCloudinary(publicId: string): Promise<void> {
  try {
    await cloudinary.uploader.destroy(publicId);
    logger.info({ publicId }, 'Image deleted from Cloudinary');
  } catch (err) {
    logger.error({ err, publicId }, 'Cloudinary delete failed');
  }
}
