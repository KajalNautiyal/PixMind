const mongoose = require('mongoose');
const axios = require('axios');
const Photo = require('../models/Photo');
const Face = require('../models/Face');
const User = require('../models/User');
const { triggerAIScan, _helpers } = require('./privacyFaceController');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:5001';
const MIN_SEMANTIC_SCORE = Number(process.env.SEARCH_MIN_SCORE) || 0.18;

/**
 * Pure hybrid search scoring helper for a single candidate photo.
 * Exported for unit testing.
 */
function scoreSearchCandidate({
  photo,
  queryText = '',
  queryEmbedding = null,
  personNamesForPhoto = [],
  personFilterPhotoIds = null,
  tagFilter = '',
}) {
  if (personFilterPhotoIds && !personFilterPhotoIds.has(String(photo._id))) {
    return null;
  }

  const aiTags = Array.isArray(photo.aiTags) ? photo.aiTags : [];
  if (tagFilter) {
    const cleanTag = tagFilter.trim().toLowerCase();
    const hasTag = aiTags.some((t) => String(t).toLowerCase() === cleanTag);
    if (!hasTag) return null;
  }

  const trimmedQuery = String(queryText || '').trim().toLowerCase();
  if (!trimmedQuery) {
    const reasons = [];
    if (tagFilter) reasons.push(`Tag: ${tagFilter}`);
    if (personFilterPhotoIds) reasons.push('Person match');
    return { score: 1, reasons };
  }

  const tokens = trimmedQuery.split(/\s+/).filter((w) => w.length >= 2);
  let score = 0;
  const reasons = [];

  // 1. CLIP semantic cosine similarity
  let semanticSim = 0;
  if (
    Array.isArray(queryEmbedding) &&
    queryEmbedding.length > 0 &&
    Array.isArray(photo.clipEmbedding) &&
    photo.clipEmbedding.length === queryEmbedding.length
  ) {
    semanticSim = _helpers.cosineSimilarity(queryEmbedding, photo.clipEmbedding);
    if (semanticSim > 0) {
      score += semanticSim;
      if (semanticSim >= MIN_SEMANTIC_SCORE) {
        reasons.push(`Semantic (${Math.round(Math.min(semanticSim / 0.35, 1) * 100)}%)`);
      }
    }
  }

  // 2. Detected YOLO object tags boost
  const matchedTags = aiTags.filter((tag) => {
    const tl = String(tag).toLowerCase();
    return trimmedQuery.includes(tl) || tokens.some((tok) => tl.includes(tok));
  });
  if (matchedTags.length > 0) {
    score += 0.35 + Math.min(matchedTags.length * 0.05, 0.15);
    matchedTags.slice(0, 3).forEach((t) => reasons.push(`Object: ${t}`));
  }

  // 3. Labeled person name boost
  const matchedPeople = personNamesForPhoto.filter((name) => {
    const nl = String(name).toLowerCase();
    return nl !== 'unknown' && (trimmedQuery.includes(nl) || tokens.some((tok) => nl.includes(tok)));
  });
  if (matchedPeople.length > 0) {
    score += 0.3;
    matchedPeople.slice(0, 2).forEach((p) => reasons.push(`Person: ${p}`));
  }

  // 4. Privacy document label / filename / metadata fallback match
  const privacyLabels = (photo.privacyFindings || []).map((f) => String(f.label || '').toLowerCase());
  const metadataBlob = [
    photo.filename || '',
    photo.metadata?.camera || '',
    photo.metadata?.location || '',
    ...privacyLabels,
  ]
    .join(' ')
    .toLowerCase();

  const metaMatched = tokens.some((tok) => metadataBlob.includes(tok));
  if (metaMatched) {
    score += 0.15;
    reasons.push('Metadata match');
  }

  const hasKeywordHit = matchedTags.length > 0 || matchedPeople.length > 0 || metaMatched;
  if (!hasKeywordHit && semanticSim < MIN_SEMANTIC_SCORE) {
    return null;
  }

  return { score: Number(score.toFixed(4)), reasons };
}

exports._helpers = { scoreSearchCandidate };

/**
 * GET /api/v1/search?q=...&personId=...&tag=...&from=...&to=...
 * Hybrid semantic (CLIP) + object-tag (YOLO) + face/metadata search scoped to logged-in user
 */
exports.searchPhotos = async (req, res) => {
  try {
    const { q = '', personId = '', tag = '', from = '', to = '' } = req.query;
    const queryText = String(q || '').trim();

    const mongoFilter = {
      user: req.userId,
      isPrivate: { $ne: true },
      isDeleted: { $ne: true },
    };

    if (from || to) {
      mongoFilter.createdAt = {};
      if (from) {
        const fromDate = new Date(from);
        if (!Number.isNaN(fromDate.getTime())) mongoFilter.createdAt.$gte = fromDate;
      }
      if (to) {
        const toDate = new Date(to);
        if (!Number.isNaN(toDate.getTime())) {
          toDate.setHours(23, 59, 59, 999);
          mongoFilter.createdAt.$lte = toDate;
        }
      }
      if (Object.keys(mongoFilter.createdAt).length === 0) {
        delete mongoFilter.createdAt;
      }
    }

    // Fetch user's face links for person filter and name boosting
    const userFaces = await Face.find({ user: req.userId })
      .select('photo personId personName isLabeled')
      .lean();

    const photoToPeople = new Map();
    const personFilterSet = personId ? new Set() : null;

    for (const face of userFaces) {
      const pid = String(face.photo);
      if (face.isLabeled && face.personName) {
        if (!photoToPeople.has(pid)) photoToPeople.set(pid, []);
        const existing = photoToPeople.get(pid);
        if (!existing.includes(face.personName)) existing.push(face.personName);
      }
      if (personId && face.personId === personId) {
        personFilterSet.add(pid);
      }
    }

    if (personId && personFilterSet.size === 0) {
      return res.json({ success: true, count: 0, aiSemanticActive: true, data: [] });
    }

    // Encode natural-language query into CLIP text embedding if query text is provided
    let queryEmbedding = null;
    let aiSemanticActive = false;

    if (queryText) {
      try {
        const textRes = await axios.post(
          `${AI_SERVICE_URL}/ai/encode-text`,
          { query: queryText },
          { timeout: 30000 }
        );
        if (Array.isArray(textRes.data?.embedding) && textRes.data.embedding.length > 0) {
          queryEmbedding = textRes.data.embedding;
          aiSemanticActive = true;
        }
      } catch (err) {
        console.error('[Search] AI text encoding failed, falling back to tag/metadata match:', err.message);
      }
    }

    const candidates = await Photo.find(mongoFilter)
      .select('+clipEmbedding')
      .sort({ createdAt: -1 })
      .limit(300);

    const ranked = [];
    for (const photoDoc of candidates) {
      const result = scoreSearchCandidate({
        photo: photoDoc,
        queryText,
        queryEmbedding,
        personNamesForPhoto: photoToPeople.get(String(photoDoc._id)) || [],
        personFilterPhotoIds: personFilterSet,
        tagFilter: tag,
      });

      if (!result) continue;

      const obj = photoDoc.toObject();
      delete obj.clipEmbedding; // Never leak vector embedding array to client
      ranked.push({
        ...obj,
        matchScore: result.score,
        matchedReasons: result.reasons,
      });
    }

    if (queryText) {
      ranked.sort((a, b) => b.matchScore - a.matchScore);
    }

    return res.json({
      success: true,
      count: ranked.length,
      aiSemanticActive,
      data: ranked,
    });
  } catch (error) {
    console.error('Search error:', error);
    return res.status(500).json({ success: false, message: 'Search failed' });
  }
};

/**
 * GET /api/v1/search/tags
 * Return detected object tag counts for user's visible photos
 */
exports.getSearchTags = async (req, res) => {
  try {
    const userObjectId = new mongoose.Types.ObjectId(String(req.userId));

    const tags = await Photo.aggregate([
      {
        $match: {
          user: userObjectId,
          isPrivate: { $ne: true },
          isDeleted: { $ne: true },
          'aiTags.0': { $exists: true },
        },
      },
      { $unwind: '$aiTags' },
      { $group: { _id: '$aiTags', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 30 },
    ]);

    res.json({
      success: true,
      data: tags.map((t) => ({ tag: t._id, count: t.count })),
    });
  } catch (error) {
    console.error('Get search tags error:', error);
    res.status(500).json({ success: false, message: 'Failed to load object tags' });
  }
};

/**
 * POST /api/v1/search/reindex
 * Queue background AI re-indexing for existing photos missing search embeddings or face scans
 */
exports.reindexPhotos = async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('biometricConsent');
    const biometricAllowed = !user || user.biometricConsent !== false;
    const staleCutoff = new Date(Date.now() - 2 * 60 * 1000);

    const filter = {
      user: req.userId,
      isDeleted: { $ne: true },
      $and: [
        {
          $or: [
            { aiScanStatus: { $ne: 'processing' } },
            { updatedAt: { $lt: staleCutoff } },
          ],
        },
        {
          $or: [
            { searchIndexed: { $ne: true } },
            ...(biometricAllowed ? [{ facesDetected: 0 }] : []),
          ],
        },
      ],
    };

    const photosToScan = await Photo.find(filter)
      .select('_id')
      .sort({ createdAt: -1 })
      .limit(20);

    if (photosToScan.length === 0) {
      return res.json({
        success: true,
        queuedCount: 0,
        message: 'All your photos are already indexed.',
      });
    }

    // Run scans sequentially in background to avoid CPU/RAM spike on laptop
    (async () => {
      for (const p of photosToScan) {
        await triggerAIScan(p._id, req.userId, null);
      }
    })().catch((err) => console.error('[Reindex] Background error:', err.message));

    return res.json({
      success: true,
      queuedCount: photosToScan.length,
      message: `Indexing started for ${photosToScan.length} photo(s). Refresh in a moment.`,
    });
  } catch (error) {
    console.error('Reindex error:', error);
    return res.status(500).json({ success: false, message: 'Failed to start re-indexing' });
  }
};
