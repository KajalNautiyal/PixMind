process.env.JWT_SECRET = 'test_jwt_secret_for_jest_only';

const axios = require('axios');
const Photo = require('../models/Photo');
const Face = require('../models/Face');
const User = require('../models/User');
const searchCtrl = require('../controllers/searchController');

describe('Hybrid Search Scoring Helper', () => {
  const samplePhoto = {
    _id: '65f000000000000000000001',
    filename: 'goa_sunset.jpg',
    aiTags: ['dog', 'beach'],
    clipEmbedding: [1, 0, 0],
    metadata: { camera: 'Pixel', location: 'Goa' },
    privacyFindings: [],
  };

  test('matches CLIP semantic similarity and object/person boosts', () => {
    const res = searchCtrl._helpers.scoreSearchCandidate({
      photo: samplePhoto,
      queryText: 'Rahul with dog at beach',
      queryEmbedding: [0.8, 0.6, 0],
      personNamesForPhoto: ['Rahul'],
    });

    expect(res).not.toBeNull();
    expect(res.score).toBeGreaterThan(1.0);
    expect(res.reasons).toEqual(
      expect.arrayContaining(['Object: dog', 'Object: beach', 'Person: Rahul'])
    );
  });

  test('rejects photo below semantic threshold with no keyword hits', () => {
    const res = searchCtrl._helpers.scoreSearchCandidate({
      photo: samplePhoto,
      queryText: 'snowy mountains',
      queryEmbedding: [0, 1, 0],
      personNamesForPhoto: [],
    });

    expect(res).toBeNull();
  });

  test('enforces personFilterPhotoIds and tagFilter strictly', () => {
    expect(
      searchCtrl._helpers.scoreSearchCandidate({
        photo: samplePhoto,
        queryText: '',
        personFilterPhotoIds: new Set(['other_photo']),
      })
    ).toBeNull();

    expect(
      searchCtrl._helpers.scoreSearchCandidate({
        photo: samplePhoto,
        queryText: '',
        tagFilter: 'cat',
      })
    ).toBeNull();

    expect(
      searchCtrl._helpers.scoreSearchCandidate({
        photo: samplePhoto,
        queryText: '',
        tagFilter: 'DOG',
      })
    ).toEqual({ score: 1, reasons: ['Tag: DOG'] });
  });
});

describe('searchPhotos Controller', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('enforces user/vault/trash scope, strips clipEmbedding, and falls back if AI encode-text fails', async () => {
    const faceLeanMock = jest.fn().mockResolvedValue([
      { photo: 'p1', personId: 'person_1', personName: 'Aarav', isLabeled: true },
    ]);
    const faceSelectMock = jest.fn().mockReturnValue({ lean: faceLeanMock });
    jest.spyOn(Face, 'find').mockReturnValue({ select: faceSelectMock });

    jest.spyOn(axios, 'post').mockRejectedValue(new Error('AI service offline'));

    const fakePhoto = {
      _id: 'p1',
      filename: 'park.jpg',
      url: 'https://res.cloudinary.com/demo/image/upload/park.jpg',
      aiTags: ['dog'],
      clipEmbedding: [0.1, 0.2],
      metadata: { camera: 'Unknown', location: 'Unknown' },
      privacyFindings: [],
      toObject() {
        return {
          _id: this._id,
          filename: this.filename,
          url: this.url,
          aiTags: this.aiTags,
          clipEmbedding: this.clipEmbedding,
          metadata: this.metadata,
          privacyFindings: this.privacyFindings,
        };
      },
    };

    const limitMock = jest.fn().mockResolvedValue([fakePhoto]);
    const sortMock = jest.fn().mockReturnValue({ limit: limitMock });
    const selectMock = jest.fn().mockReturnValue({ sort: sortMock });
    const photoFindSpy = jest.spyOn(Photo, 'find').mockReturnValue({ select: selectMock });

    const req = { userId: '507f1f77bcf86cd799439011', query: { q: 'dog' } };
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };

    await searchCtrl.searchPhotos(req, res);

    expect(photoFindSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        user: '507f1f77bcf86cd799439011',
        isPrivate: { $ne: true },
        isDeleted: { $ne: true },
      })
    );

    const payload = res.json.mock.calls[0][0];
    expect(payload.success).toBe(true);
    expect(payload.aiSemanticActive).toBe(false);
    expect(payload.count).toBe(1);
    expect(payload.data[0].clipEmbedding).toBeUndefined();
    expect(payload.data[0].matchedReasons).toContain('Object: dog');
  });

  test('reindexPhotos recovers stale processing photos', async () => {
    jest.spyOn(User, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({ biometricConsent: true }),
    });
    const limitMock = jest.fn().mockResolvedValue([]);
    const sortMock = jest.fn().mockReturnValue({ limit: limitMock });
    const selectMock = jest.fn().mockReturnValue({ sort: sortMock });
    const findSpy = jest.spyOn(Photo, 'find').mockReturnValue({ select: selectMock });

    const req = { userId: '507f1f77bcf86cd799439011' };
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };

    await searchCtrl.reindexPhotos(req, res);

    expect(findSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        user: '507f1f77bcf86cd799439011',
        isDeleted: { $ne: true },
        $and: expect.any(Array),
      })
    );
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, queuedCount: 0 })
    );
  });
});
