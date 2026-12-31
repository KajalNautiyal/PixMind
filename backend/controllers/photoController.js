const Photo = require('../models/Photo');
const Face = require('../models/Face');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const md5File = require('md5-file');
const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');
const { verifyVaultTokenForUser } = require('../middleware/vaultAuth');
const { triggerAIScan } = require('./privacyFaceController');

const safeUnlink = (filePath) => {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.error(`Failed to delete local temp file ${filePath}:`, err.message);
  }
};

// ===============================
// Upload Multiple Photos
// ===============================
const uploadPhoto = async (req, res) => {
  const handedOffPaths = new Set();

  try {
    // Check if files exist
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please upload at least one image.",
      });
    }

    const uploadedPhotos = [];
    const duplicatePhotos = [];
    const useCloudinary = isCloudinaryConfigured();

    // Loop through uploaded files
    for (const file of req.files) {
      // Read image metadata
      const metadata = await sharp(file.path).metadata();

      // Generate unique hash for image
      const hash = await md5File(file.path);

      // Check duplicate in MongoDB for THIS user
      const existingPhoto = await Photo.findOne({ hash, user: req.userId });

      if (existingPhoto) {
        duplicatePhotos.push(file.originalname);
        safeUnlink(file.path);
        console.log("Duplicate skipped:", file.originalname);
        continue;
      }

      let photoUrl = `/uploads/${file.filename}`;
      let cloudinaryPublicId = null;
      let storageProvider = 'local';

      if (useCloudinary) {
        const uploadResult = await cloudinary.uploader.upload(file.path, {
          folder: `pixmind/users/${req.userId}`,
          resource_type: 'image',
          use_filename: true,
          unique_filename: true,
        });
        photoUrl = uploadResult.secure_url;
        cloudinaryPublicId = uploadResult.public_id;
        storageProvider = 'cloudinary';
      }

      let photo;
      try {
        // Save photo in MongoDB
        photo = await Photo.create({
          user: req.userId, // Connect to logged-in user
          filename: file.filename,
          url: photoUrl,
          cloudinaryPublicId,
          storageProvider,
          mimetype: file.mimetype,
          size: file.size,
          hash, // Save hash
          metadata: {
            width: metadata.width,
            height: metadata.height,
            camera: metadata.model || "Unknown",
            location: "Unknown",
          },
          aiTags: [],
          isArchived: false,
          isFavorite: false,
        });
      } catch (dbErr) {
        if (cloudinaryPublicId) {
          await cloudinary.uploader.destroy(cloudinaryPublicId).catch(() => {});
        }
        safeUnlink(file.path);
        throw dbErr;
      }

      uploadedPhotos.push(photo);

      // Hand local temp file to AI scan so OCR/face detection avoid extra download latency, then clean up
      if (storageProvider === 'cloudinary') {
        handedOffPaths.add(file.path);
      }
      triggerAIScan(photo._id, req.userId, storageProvider === 'cloudinary' ? file.path : null);
    }

    res.status(201).json({
      success: true,
      message: `${uploadedPhotos.length} photo(s) uploaded successfully!`,
      uploaded: uploadedPhotos,
      duplicates: duplicatePhotos,
    });
  } catch (error) {
    for (const file of req.files || []) {
      if (!handedOffPaths.has(file.path)) {
        safeUnlink(file.path);
      }
    }
    console.error("Upload Error:", error);

    res.status(500).json({
      success: false,
      message: "Upload failed",
      error: error.message,
    });
  }
};

// ===============================
// Get All Photos
// ===============================
const getAllPhotos = async (req, res) => {
  try {
    const photos = await Photo.find({ 
      user: req.userId,
      isPrivate: { $ne: true }, // Don't show vault photos in main gallery
      isDeleted: { $ne: true }  // Don't show trashed photos
    }).sort({ createdAt: -1 }).limit(100);

    // Count duplicate hashes (across user's photos)
    const hashCount = {};

    photos.forEach((photo) => {
      if(photo.hash) {
        hashCount[photo.hash] = (hashCount[photo.hash] || 0) + 1;
      }
    });

    // Add isDuplicate field
    const updatedPhotos = photos.map((photo) => ({
      ...photo.toObject(),
      isDuplicate: photo.hash ? (hashCount[photo.hash] > 1) : false,
    }));

    res.status(200).json({
      success: true,
      data: updatedPhotos,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch photos",
      error: error.message,
    });
  }
};

// ===============================
// Move Photos to Trash (Soft Delete)
// ===============================
const deletePhotos = async (req, res) => {
  try {
    const { photoIds } = req.body;
    
    if (!photoIds || !Array.isArray(photoIds) || photoIds.length === 0) {
      return res.status(400).json({ success: false, message: "Provide an array of photoIds to delete" });
    }

    const result = await Photo.updateMany(
      { _id: { $in: photoIds }, user: req.userId },
      { $set: { isDeleted: true, deletedAt: new Date() } }
    );

    res.status(200).json({
      success: true,
      message: `Successfully moved ${result.modifiedCount} photo(s) to trash`,
    });
  } catch (error) {
    console.error("Delete Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete photos",
      error: error.message,
    });
  }
};

// ===============================
// Get Trash Photos
// ===============================
const getTrashPhotos = async (req, res) => {
  try {
    const photos = await Photo.find({ 
      user: req.userId,
      isDeleted: true
    }).sort({ deletedAt: -1 });

    res.status(200).json({
      success: true,
      data: photos,
    });
  } catch (error) {
    console.error("Get Trash Error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch trash photos" });
  }
};

// ===============================
// Restore Photos from Trash
// ===============================
const restorePhotos = async (req, res) => {
  try {
    const { photoIds } = req.body;
    if (!photoIds || !Array.isArray(photoIds) || photoIds.length === 0) {
      return res.status(400).json({ success: false, message: "Provide photoIds to restore" });
    }

    const result = await Photo.updateMany(
      { _id: { $in: photoIds }, user: req.userId },
      { $set: { isDeleted: false, deletedAt: null } }
    );

    res.status(200).json({
      success: true,
      message: `Restored ${result.modifiedCount} photo(s)`,
    });
  } catch (error) {
    console.error("Restore Error:", error);
    res.status(500).json({ success: false, message: "Failed to restore photos" });
  }
};

// ===============================
// Empty Trash (Hard Delete)
// ===============================
const emptyTrash = async (req, res) => {
  try {
    const { photoIds } = req.body;
    let query = { user: req.userId, isDeleted: true };
    if (photoIds && Array.isArray(photoIds) && photoIds.length > 0) {
      query._id = { $in: photoIds };
    }

    const photos = await Photo.find(query);
    if (photos.length === 0) {
      return res.status(200).json({ success: true, message: "Trash is already empty" });
    }

    let deletedCount = 0;

    for (const photo of photos) {
      // Remove associated biometric Face records and crop files before deleting photo
      const associatedFaces = await Face.find({ photo: photo._id, user: req.userId }).select('cropFilename');
      for (const face of associatedFaces) {
        if (face.cropFilename) {
          safeUnlink(path.join(__dirname, '..', 'uploads', 'faces', path.basename(face.cropFilename)));
        }
      }
      await Face.deleteMany({ photo: photo._id, user: req.userId });

      await Photo.findByIdAndDelete(photo._id);

      if (photo.cloudinaryPublicId && isCloudinaryConfigured()) {
        try {
          await cloudinary.uploader.destroy(photo.cloudinaryPublicId);
        } catch (err) {
          console.error(`Failed to delete asset from Cloudinary: ${photo.cloudinaryPublicId}`, err.message);
        }
      }

      if (photo.url && photo.url.startsWith('/uploads/')) {
        safeUnlink(path.join(__dirname, '..', photo.url));
      }
      deletedCount++;
    }

    res.status(200).json({
      success: true,
      message: `Permanently deleted ${deletedCount} photo(s)`,
    });
  } catch (error) {
    console.error("Empty Trash Error:", error);
    res.status(500).json({ success: false, message: "Failed to empty trash" });
  }
};

// ===============================
// Authenticated Local Media Delivery
// ===============================
const getPhotoMedia = async (req, res) => {
  try {
    const safeFilename = path.basename(req.params.filename || '');
    if (!safeFilename) {
      return res.status(400).json({ success: false, message: 'Filename is required' });
    }

    const photo = await Photo.findOne({
      user: req.userId,
      $or: [
        { filename: safeFilename },
        { url: `/uploads/${safeFilename}` },
      ],
    }).select('isPrivate url');

    if (!photo) {
      return res.status(404).json({ success: false, message: 'Media not found' });
    }

    if (photo.isPrivate && !verifyVaultTokenForUser(req.headers['x-vault-token'], req.userId)) {
      return res.status(403).json({
        success: false,
        code: 'VAULT_PIN_REQUIRED',
        message: 'Vault PIN verification required to view private media.',
      });
    }

    const uploadsDir = path.resolve(__dirname, '..', 'uploads');
    const filePath = path.resolve(uploadsDir, safeFilename);
    if (!filePath.startsWith(uploadsDir) || !fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'File not found on disk' });
    }

    return res.sendFile(filePath);
  } catch (error) {
    console.error('Get Photo Media Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve media' });
  }
};

// ===============================
// Export Controllers
// ===============================
module.exports = {
  uploadPhoto,
  getAllPhotos,
  getPhotoMedia,
  deletePhotos,
  getTrashPhotos,
  restorePhotos,
  emptyTrash,
};