const mongoose = require('mongoose');
const Photo = require('../models/Photo');
const Face = require('../models/Face');
const User = require('../models/User');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { randomUUID } = require('crypto');
const { verifyVaultTokenForUser } = require('../middleware/vaultAuth');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:5001';
const FACE_SIMILARITY_THRESHOLD = Number(process.env.FACE_SIMILARITY_THRESHOLD) || 0.6;
const MIN_FACE_CONFIDENCE = Number(process.env.MIN_FACE_CONFIDENCE) || 0.55;
const FACES_UPLOAD_DIR = path.resolve(__dirname, '..', 'uploads', 'faces');

const safeUnlink = (filePath) => {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.error(`[Face/Privacy] Failed to unlink file ${filePath}:`, err.message);
  }
};

// ============================================================
// Privacy Vault
// ============================================================

/**
 * GET /api/v1/privacy/alerts
 * Get all active (non-dismissed, non-vaulted, non-deleted) photos with privacy findings
 */
exports.getPrivacyAlerts = async (req, res) => {
  try {
    const photos = await Photo.find({
      user: req.userId,
      'privacyFindings.0': { $exists: true },
      isPrivate: false,
      isDismissed: { $ne: true },
      isDeleted: { $ne: true },
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      count: photos.length,
      data: photos,
    });
  } catch (error) {
    console.error('Privacy alerts error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch privacy alerts' });
  }
};

/**
 * GET /api/v1/privacy/vault
 * Get all photos in the privacy vault (gated by requireVaultPin middleware)
 */
exports.getVaultPhotos = async (req, res) => {
  try {
    const photos = await Photo.find({
      user: req.userId,
      isPrivate: true,
      isDeleted: { $ne: true },
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      count: photos.length,
      data: photos,
    });
  } catch (error) {
    console.error('Vault error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch vault photos' });
  }
};

/**
 * PATCH /api/v1/privacy/:photoId/move-to-vault
 * Move a photo to the privacy vault
 */
exports.moveToVault = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.photoId)) {
      return res.status(400).json({ success: false, message: 'Invalid photo ID' });
    }

    const photo = await Photo.findOne({
      _id: req.params.photoId,
      user: req.userId,
    });

    if (!photo) {
      return res.status(404).json({ success: false, message: 'Photo not found' });
    }

    photo.isPrivate = true;
    await photo.save();

    res.json({ success: true, message: 'Photo moved to vault', data: photo });
  } catch (error) {
    console.error('Move to vault error:', error);
    res.status(500).json({ success: false, message: 'Failed to move photo to vault' });
  }
};

/**
 * PATCH /api/v1/privacy/:photoId/remove-from-vault
 * Remove a photo from the privacy vault (back to gallery)
 */
exports.removeFromVault = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.photoId)) {
      return res.status(400).json({ success: false, message: 'Invalid photo ID' });
    }

    const photo = await Photo.findOne({
      _id: req.params.photoId,
      user: req.userId,
    });

    if (!photo) {
      return res.status(404).json({ success: false, message: 'Photo not found' });
    }

    photo.isPrivate = false;
    await photo.save();

    res.json({ success: true, message: 'Photo removed from vault', data: photo });
  } catch (error) {
    console.error('Remove from vault error:', error);
    res.status(500).json({ success: false, message: 'Failed to remove photo from vault' });
  }
};

/**
 * PATCH /api/v1/privacy/:photoId/dismiss
 * Dismiss a privacy alert (keep finding metadata but hide from active alerts)
 */
exports.dismissAlert = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.photoId)) {
      return res.status(400).json({ success: false, message: 'Invalid photo ID' });
    }

    const photo = await Photo.findOne({
      _id: req.params.photoId,
      user: req.userId,
    });

    if (!photo) {
      return res.status(404).json({ success: false, message: 'Photo not found' });
    }

    photo.isDismissed = true;
    await photo.save();

    res.json({ success: true, message: 'Alert dismissed', data: photo });
  } catch (error) {
    console.error('Dismiss alert error:', error);
    res.status(500).json({ success: false, message: 'Failed to dismiss alert' });
  }
};

// ============================================================
// AI Scan (called after photo upload)
// ============================================================

/**
 * Trigger AI scan on a photo (privacy OCR + conditional biometric face detection)
 * Called asynchronously after photo upload.
 */
exports.triggerAIScan = async (photoId, userId, localTempPath = null) => {
  let tempFileToCleanup = localTempPath;

  try {
    const photo = await Photo.findOne({ _id: photoId, user: userId });
    if (!photo) return;

    photo.aiScanStatus = 'processing';
    await photo.save();

    let filePath = localTempPath;

    if (!filePath || !fs.existsSync(filePath)) {
      if (photo.url && /^https?:\/\//i.test(photo.url)) {
        const ext = path.extname(photo.filename || '.jpg') || '.jpg';
        const tempPath = path.join(os.tmpdir(), `pixmind-scan-${photoId}-${Date.now()}${ext}`);
        const response = await axios.get(photo.url, { responseType: 'arraybuffer', timeout: 30000 });
        fs.writeFileSync(tempPath, Buffer.from(response.data));
        filePath = tempPath;
        tempFileToCleanup = tempPath;
      } else {
        filePath = path.join(__dirname, '..', photo.url);
      }
    }

    if (!fs.existsSync(filePath)) {
      console.error(`[AI Scan] File not found: ${filePath}`);
      photo.aiScanStatus = 'failed';
      await photo.save();
      return;
    }

    // --- 1. Privacy Scan (OCR — non-biometric) ---
    try {
      const privacyForm = new FormData();
      privacyForm.append('image', fs.createReadStream(filePath));

      const privacyRes = await axios.post(
        `${AI_SERVICE_URL}/ai/privacy-scan`,
        privacyForm,
        { headers: privacyForm.getHeaders(), timeout: 30000 }
      );

      if (privacyRes.data.is_sensitive) {
        photo.privacyFindings = privacyRes.data.findings.map((f) => ({
          type: f.type,
          label: f.label,
          confidence: f.confidence,
          redacted_text: f.redacted_text,
        }));
      }
    } catch (err) {
      console.error('[AI Scan] Privacy scan failed:', err.message);
    }

    // --- 2. Face Detection & Grouping (gated by User biometricConsent) ---
    const user = await User.findById(userId).select('biometricConsent');
    const biometricAllowed = !user || user.biometricConsent !== false;

    if (biometricAllowed) {
      try {
        const faceForm = new FormData();
        faceForm.append('image', fs.createReadStream(filePath));

        const faceRes = await axios.post(
          `${AI_SERVICE_URL}/ai/detect-faces`,
          faceForm,
          { headers: faceForm.getHeaders(), timeout: 60000 }
        );

        const detectedFaces = Array.isArray(faceRes.data.faces) ? faceRes.data.faces : [];
        const modelVersion = faceRes.data.model_version || 'buffalo_l';
        let savedFaceCount = 0;

        for (const faceData of detectedFaces) {
          const confidence = Number(faceData.confidence) || 0;
          if (confidence < MIN_FACE_CONFIDENCE) {
            // Discard face crop file if AI service saved one below confidence threshold
            if (faceData.crop_filename) {
              safeUnlink(path.join(FACES_UPLOAD_DIR, path.basename(faceData.crop_filename)));
            }
            continue;
          }

          const matchedGroup = await findMatchingPerson(userId, faceData.embedding);

          await Face.create({
            user: userId,
            photo: photoId,
            personId: matchedGroup.personId,
            personName: matchedGroup.personName,
            isLabeled: matchedGroup.isLabeled,
            embedding: faceData.embedding,
            bbox: {
              x1: faceData.bbox[0],
              y1: faceData.bbox[1],
              x2: faceData.bbox[2],
              y2: faceData.bbox[3],
            },
            confidence,
            cropFilename: faceData.crop_filename,
            modelVersion,
          });
          savedFaceCount++;
        }

        photo.facesDetected = savedFaceCount;
      } catch (err) {
        console.error('[AI Scan] Face detection failed:', err.message);
      }
    } else {
      photo.facesDetected = 0;
    }

    // --- 3. Semantic Search & Object Detection Indexing (CLIP + YOLO) ---
    try {
      const searchForm = new FormData();
      searchForm.append('image', fs.createReadStream(filePath));

      const searchRes = await axios.post(
        `${AI_SERVICE_URL}/ai/analyze-search`,
        searchForm,
        { headers: searchForm.getHeaders(), timeout: 60000 }
      );

      if (Array.isArray(searchRes.data.clip_embedding) && searchRes.data.clip_embedding.length > 0) {
        photo.clipEmbedding = searchRes.data.clip_embedding;
        photo.searchIndexed = true;
      }
      if (Array.isArray(searchRes.data.tags)) {
        photo.aiTags = searchRes.data.tags;
      }
      if (Array.isArray(searchRes.data.objects)) {
        photo.detectedObjects = searchRes.data.objects.map((obj) => ({
          label: obj.label,
          confidence: obj.confidence,
        }));
      }
      if (searchRes.data.model_version) {
        photo.searchModelVersion = searchRes.data.model_version;
      }
    } catch (err) {
      console.error('[AI Scan] Search indexing failed:', err.message);
    }

    photo.aiScanStatus = 'completed';
    await photo.save();

    console.log(`[AI Scan] Completed for photo ${photoId}`);
  } catch (error) {
    console.error('[AI Scan] Error:', error.message);
    try {
      await Photo.findByIdAndUpdate(photoId, { aiScanStatus: 'failed' });
    } catch {}
  } finally {
    if (tempFileToCleanup && fs.existsSync(tempFileToCleanup)) {
      safeUnlink(tempFileToCleanup);
    }
  }
};

// ============================================================
// Face Grouping Helpers
// ============================================================

/**
 * Compute mean normalized embedding centroid from a list of face embeddings.
 */
function computeCentroid(embeddings) {
  if (!Array.isArray(embeddings) || embeddings.length === 0) return null;
  const valid = embeddings.filter((emb) => Array.isArray(emb) && emb.length > 0);
  if (valid.length === 0) return null;

  const dims = valid[0].length;
  const sum = new Array(dims).fill(0);
  let count = 0;

  for (const emb of valid) {
    if (emb.length !== dims) continue;
    for (let i = 0; i < dims; i++) {
      sum[i] += emb[i];
    }
    count++;
  }

  if (count === 0) return null;
  return sum.map((v) => v / count);
}

/**
 * Calculate cosine similarity between two vectors.
 */
function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return dotProduct / denominator;
}

/**
 * Find a matching person cluster for this user by comparing embedding against per-person centroids.
 * Properly casts userId to ObjectId for MongoDB aggregation $match.
 */
async function findMatchingPerson(userId, newEmbedding) {
  const userObjectId = new mongoose.Types.ObjectId(String(userId));

  const personGroups = await Face.aggregate([
    { $match: { user: userObjectId, personId: { $ne: null } } },
    { $sort: { confidence: -1, createdAt: -1 } },
    {
      $group: {
        _id: '$personId',
        embeddings: { $push: '$embedding' },
        personName: { $first: '$personName' },
        isLabeled: { $first: '$isLabeled' },
      },
    },
  ]);

  let bestGroup = null;
  let bestScore = -1;

  for (const group of personGroups) {
    const sampleEmbeddings = group.embeddings.slice(0, 25);
    const centroid = computeCentroid(sampleEmbeddings);
    const score = centroid ? cosineSimilarity(newEmbedding, centroid) : 0;

    if (score > bestScore) {
      bestScore = score;
      bestGroup = group;
    }
  }

  if (bestScore >= FACE_SIMILARITY_THRESHOLD && bestGroup) {
    return {
      personId: bestGroup._id,
      personName: bestGroup.personName || 'Unknown',
      isLabeled: Boolean(bestGroup.isLabeled),
    };
  }

  return {
    personId: `person_${randomUUID().slice(0, 8)}`,
    personName: 'Unknown',
    isLabeled: false,
  };
}

/**
 * Delete matching Face documents and unlink their face crop images from disk.
 * Also updates facesDetected count on affected photos.
 */
async function deleteFacesAndCrops(userId, queryFilter) {
  const filter = { user: userId, ...queryFilter };
  const faces = await Face.find(filter).select('_id photo cropFilename');
  if (faces.length === 0) return { deletedCount: 0, affectedPhotoIds: [] };

  const affectedPhotoIds = [...new Set(faces.map((f) => String(f.photo)))];
  for (const face of faces) {
    if (face.cropFilename) {
      safeUnlink(path.join(FACES_UPLOAD_DIR, path.basename(face.cropFilename)));
    }
  }

  const result = await Face.deleteMany(filter);

  // Recalculate facesDetected for affected photos
  for (const pid of affectedPhotoIds) {
    const remaining = await Face.countDocuments({ user: userId, photo: pid });
    await Photo.findOneAndUpdate({ _id: pid, user: userId }, { facesDetected: remaining });
  }

  return { deletedCount: result.deletedCount || 0, affectedPhotoIds };
}

// Export pure helpers for unit testing
exports._helpers = { computeCentroid, cosineSimilarity, findMatchingPerson };

// ============================================================
// Face/People Endpoints
// ============================================================

/**
 * GET /api/v1/faces/people
 * Get all unique people (grouped faces) for the user, excluding vaulted & trashed photos
 */
exports.getPeople = async (req, res) => {
  try {
    const userObjectId = new mongoose.Types.ObjectId(String(req.userId));

    const people = await Face.aggregate([
      { $match: { user: userObjectId, personId: { $ne: null } } },
      {
        $lookup: {
          from: 'photos',
          localField: 'photo',
          foreignField: '_id',
          as: 'photoDoc',
        },
      },
      { $unwind: '$photoDoc' },
      {
        $match: {
          'photoDoc.isPrivate': { $ne: true },
          'photoDoc.isDeleted': { $ne: true },
        },
      },
      { $sort: { confidence: -1, createdAt: -1 } },
      {
        $group: {
          _id: '$personId',
          personName: { $first: '$personName' },
          isLabeled: { $first: '$isLabeled' },
          faceCount: { $sum: 1 },
          photoIds: { $addToSet: '$photo' },
          sampleFaceId: { $first: '$_id' },
          sampleCrop: { $first: '$cropFilename' },
          createdAt: { $min: '$createdAt' },
        },
      },
      {
        $project: {
          _id: 1,
          personName: 1,
          isLabeled: 1,
          faceCount: 1,
          photoCount: { $size: '$photoIds' },
          sampleFaceId: 1,
          sampleCrop: 1,
          createdAt: 1,
        },
      },
      { $sort: { isLabeled: -1, photoCount: -1, createdAt: -1 } },
    ]);

    res.json({ success: true, count: people.length, data: people });
  } catch (error) {
    console.error('Get people error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch people' });
  }
};

/**
 * GET /api/v1/faces/person/:personId
 * Get all non-private, non-deleted photos containing a specific person
 */
exports.getPersonPhotos = async (req, res) => {
  try {
    const faces = await Face.find({
      user: req.userId,
      personId: req.params.personId,
    })
      .select('-embedding')
      .populate('photo')
      .sort({ createdAt: -1 });

    const photos = faces
      .filter((f) => f.photo && f.photo.isPrivate !== true && f.photo.isDeleted !== true)
      .map((f) => ({
        ...f.photo.toObject(),
        faceId: f._id,
        personId: f.personId,
        personName: f.personName,
        isLabeled: f.isLabeled,
        faceBbox: f.bbox,
        faceConfidence: f.confidence,
        cropFilename: f.cropFilename,
      }));

    res.json({ success: true, count: photos.length, data: photos });
  } catch (error) {
    console.error('Get person photos error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch person photos' });
  }
};

/**
 * GET /api/v1/faces/crop/:faceId
 * Authenticated stream for cropped face thumbnail JPEG (blocks unauthorized access)
 */
exports.getFaceCrop = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.faceId)) {
      return res.status(400).json({ success: false, message: 'Invalid face ID' });
    }

    const face = await Face.findOne({
      _id: req.params.faceId,
      user: req.userId,
    })
      .select('cropFilename photo')
      .populate('photo', 'isPrivate isDeleted');

    if (!face || !face.cropFilename) {
      return res.status(404).json({ success: false, message: 'Face crop not found' });
    }

    if (face.photo?.isPrivate && !verifyVaultTokenForUser(req.headers['x-vault-token'], req.userId)) {
      return res.status(403).json({
        success: false,
        code: 'VAULT_PIN_REQUIRED',
        message: 'Vault PIN verification required to view private face crop.',
      });
    }

    const safeFilename = path.basename(face.cropFilename);
    const cropPath = path.resolve(FACES_UPLOAD_DIR, safeFilename);
    if (!cropPath.startsWith(FACES_UPLOAD_DIR) || !fs.existsSync(cropPath)) {
      return res.status(404).json({ success: false, message: 'Face crop file not found on disk' });
    }

    return res.sendFile(cropPath);
  } catch (error) {
    console.error('Get face crop error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load face crop' });
  }
};

/**
 * PATCH /api/v1/faces/person/:personId/rename
 * Rename a person group
 */
exports.renamePerson = async (req, res) => {
  try {
    const trimmed = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!trimmed) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }
    if (trimmed.length > 60) {
      return res.status(400).json({ success: false, message: 'Name must be 60 characters or fewer' });
    }

    const result = await Face.updateMany(
      { user: req.userId, personId: req.params.personId },
      { personName: trimmed, isLabeled: true }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ success: false, message: 'Person group not found' });
    }

    res.json({ success: true, message: `Person renamed to "${trimmed}"` });
  } catch (error) {
    console.error('Rename person error:', error);
    res.status(500).json({ success: false, message: 'Failed to rename person' });
  }
};

/**
 * POST /api/v1/faces/person/merge
 * Merge one or more source person groups into a target person group
 * Body: { targetPersonId, sourcePersonIds: string[] } (or single sourcePersonId)
 */
exports.mergePeople = async (req, res) => {
  try {
    const { targetPersonId, sourcePersonIds, sourcePersonId } = req.body || {};
    const rawSources = Array.isArray(sourcePersonIds)
      ? sourcePersonIds
      : sourcePersonId
      ? [sourcePersonId]
      : [];

    if (!targetPersonId || rawSources.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'targetPersonId and at least one sourcePersonId are required',
      });
    }

    const cleanSources = rawSources.filter((id) => id && id !== targetPersonId);
    if (cleanSources.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Select at least one different source person to merge',
      });
    }

    const targetFace = await Face.findOne({ user: req.userId, personId: targetPersonId }).select(
      'personName isLabeled'
    );
    if (!targetFace) {
      return res.status(404).json({ success: false, message: 'Target person not found' });
    }

    let finalName = targetFace.personName || 'Unknown';
    let finalLabeled = Boolean(targetFace.isLabeled);

    if (!finalLabeled) {
      const labeledSource = await Face.findOne({
        user: req.userId,
        personId: { $in: cleanSources },
        isLabeled: true,
      }).select('personName');

      if (labeledSource && labeledSource.personName) {
        finalName = labeledSource.personName;
        finalLabeled = true;
      }
    }

    const result = await Face.updateMany(
      { user: req.userId, personId: { $in: [...cleanSources, targetPersonId] } },
      { personId: targetPersonId, personName: finalName, isLabeled: finalLabeled }
    );

    res.json({
      success: true,
      message: `Merged into "${finalName}"`,
      data: { targetPersonId, personName: finalName, isLabeled: finalLabeled, updatedFaces: result.modifiedCount },
    });
  } catch (error) {
    console.error('Merge people error:', error);
    res.status(500).json({ success: false, message: 'Failed to merge people' });
  }
};

/**
 * POST /api/v1/faces/split
 * Split selected faces from an existing cluster into a brand-new person group
 * Body: { faceIds: string[], newName?: string }
 */
exports.splitFaces = async (req, res) => {
  try {
    const { faceIds, newName } = req.body || {};
    if (!Array.isArray(faceIds) || faceIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Provide at least one faceId to split' });
    }

    const validIds = faceIds.filter((id) => mongoose.isValidObjectId(id));
    if (validIds.length !== faceIds.length) {
      return res.status(400).json({ success: false, message: 'One or more faceIds are invalid' });
    }

    const trimmedName = typeof newName === 'string' ? newName.trim() : '';
    const newPersonId = `person_${randomUUID().slice(0, 8)}`;

    const result = await Face.updateMany(
      { _id: { $in: validIds }, user: req.userId },
      {
        personId: newPersonId,
        personName: trimmedName || 'Unknown',
        isLabeled: Boolean(trimmedName),
      }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ success: false, message: 'No matching faces found' });
    }

    res.json({
      success: true,
      message: 'Selected face(s) split into a new person group',
      data: { personId: newPersonId, personName: trimmedName || 'Unknown', movedCount: result.modifiedCount },
    });
  } catch (error) {
    console.error('Split faces error:', error);
    res.status(500).json({ success: false, message: 'Failed to split faces' });
  }
};

/**
 * PATCH /api/v1/faces/:faceId/reassign
 * Correct a wrong match by reassigning one face to another personId (or creating a new group)
 * Body: { targetPersonId: string | 'NEW', newName?: string }
 */
exports.reassignFace = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.faceId)) {
      return res.status(400).json({ success: false, message: 'Invalid face ID' });
    }

    const face = await Face.findOne({ _id: req.params.faceId, user: req.userId });
    if (!face) {
      return res.status(404).json({ success: false, message: 'Face record not found' });
    }

    const { targetPersonId, newName } = req.body || {};
    let nextPersonId;
    let nextPersonName = 'Unknown';
    let nextIsLabeled = false;

    if (!targetPersonId || targetPersonId === 'NEW') {
      const trimmed = typeof newName === 'string' ? newName.trim() : '';
      nextPersonId = `person_${randomUUID().slice(0, 8)}`;
      nextPersonName = trimmed || 'Unknown';
      nextIsLabeled = Boolean(trimmed);
    } else {
      const targetSample = await Face.findOne({
        user: req.userId,
        personId: targetPersonId,
      }).select('personName isLabeled');

      if (!targetSample) {
        return res.status(404).json({ success: false, message: 'Target person group not found' });
      }
      nextPersonId = targetPersonId;
      nextPersonName = targetSample.personName || 'Unknown';
      nextIsLabeled = Boolean(targetSample.isLabeled);
    }

    face.personId = nextPersonId;
    face.personName = nextPersonName;
    face.isLabeled = nextIsLabeled;
    await face.save();

    res.json({
      success: true,
      message: `Face moved to "${nextPersonName}"`,
      data: { faceId: face._id, personId: nextPersonId, personName: nextPersonName, isLabeled: nextIsLabeled },
    });
  } catch (error) {
    console.error('Reassign face error:', error);
    res.status(500).json({ success: false, message: 'Failed to reassign face' });
  }
};

/**
 * DELETE /api/v1/faces/person/:personId
 * Delete a person group and all associated biometric Face records + face crop files
 */
exports.deletePerson = async (req, res) => {
  try {
    const { deletedCount } = await deleteFacesAndCrops(req.userId, { personId: req.params.personId });
    if (deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'Person group not found' });
    }

    res.json({
      success: true,
      message: `Deleted person profile and ${deletedCount} biometric face record(s)`,
    });
  } catch (error) {
    console.error('Delete person error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete person' });
  }
};

/**
 * GET /api/v1/faces/consent
 * Get user's biometric face-indexing consent status and current stored face count
 */
exports.getBiometricConsent = async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('biometricConsent biometricConsentUpdatedAt');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const totalFaces = await Face.countDocuments({ user: req.userId });
    res.json({
      success: true,
      data: {
        biometricConsent: user.biometricConsent !== false,
        biometricConsentUpdatedAt: user.biometricConsentUpdatedAt,
        totalFaces,
      },
    });
  } catch (error) {
    console.error('Get biometric consent error:', error);
    res.status(500).json({ success: false, message: 'Failed to get biometric settings' });
  }
};

/**
 * PATCH /api/v1/faces/consent
 * Enable/disable biometric face indexing (optionally wipe existing face data when disabling)
 * Body: { biometricConsent: boolean, wipeExisting?: boolean }
 */
exports.updateBiometricConsent = async (req, res) => {
  try {
    const { biometricConsent, wipeExisting } = req.body || {};
    if (typeof biometricConsent !== 'boolean') {
      return res.status(400).json({ success: false, message: 'biometricConsent boolean is required' });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.biometricConsent = biometricConsent;
    user.biometricConsentUpdatedAt = new Date();
    await user.save();

    let deletedFaces = 0;
    if (!biometricConsent && wipeExisting) {
      const resDel = await deleteFacesAndCrops(req.userId, {});
      deletedFaces = resDel.deletedCount;
    }

    res.json({
      success: true,
      message: biometricConsent
        ? 'Face recognition enabled for future uploads'
        : 'Face recognition disabled',
      data: {
        biometricConsent: user.biometricConsent,
        biometricConsentUpdatedAt: user.biometricConsentUpdatedAt,
        deletedFaces,
      },
    });
  } catch (error) {
    console.error('Update biometric consent error:', error);
    res.status(500).json({ success: false, message: 'Failed to update biometric settings' });
  }
};

/**
 * DELETE /api/v1/faces/all
 * Delete all stored biometric face records and crop files for the logged-in user
 */
exports.deleteAllBiometricData = async (req, res) => {
  try {
    const { deletedCount } = await deleteFacesAndCrops(req.userId, {});
    res.json({
      success: true,
      message: `Cleared ${deletedCount} biometric face record(s)`,
      data: { deletedCount },
    });
  } catch (error) {
    console.error('Delete all biometric data error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete biometric data' });
  }
};
