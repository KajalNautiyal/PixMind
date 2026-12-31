const mongoose = require('mongoose');

process.env.JWT_SECRET = 'test_jwt_secret_for_jest_only';

const Face = require('../models/Face');
const Photo = require('../models/Photo');
const User = require('../models/User');
const { signVaultToken, verifyVaultTokenForUser, requireVaultPin } = require('../middleware/vaultAuth');
const { vaultPinSchema } = require('../middleware/validate');
const ctrl = require('../controllers/privacyFaceController');

describe('Vault PIN Auth Middleware & Validation', () => {
  test('vaultPinSchema accepts strict 4 digits only', () => {
    expect(vaultPinSchema.safeParse({ pin: '1234' }).success).toBe(true);
    expect(vaultPinSchema.safeParse({ pin: '0000' }).success).toBe(true);
    expect(vaultPinSchema.safeParse({ pin: '12.3' }).success).toBe(false);
    expect(vaultPinSchema.safeParse({ pin: ' 123' }).success).toBe(false);
    expect(vaultPinSchema.safeParse({ pin: '12a4' }).success).toBe(false);
    expect(vaultPinSchema.safeParse({ pin: '12345' }).success).toBe(false);
  });

  test('signVaultToken & verifyVaultTokenForUser enforce user scope', () => {
    const token = signVaultToken('507f1f77bcf86cd799439011');
    expect(verifyVaultTokenForUser(token, '507f1f77bcf86cd799439011')).toBe(true);
    expect(verifyVaultTokenForUser(token, '507f1f77bcf86cd799439022')).toBe(false);
    expect(verifyVaultTokenForUser('invalid.token', '507f1f77bcf86cd799439011')).toBe(false);
  });

  test('requireVaultPin blocks requests without valid X-Vault-Token using 403', () => {
    const req = { userId: '507f1f77bcf86cd799439011', headers: {} };
    const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    const next = jest.fn();

    requireVaultPin(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
    expect(res.body.code).toBe('VAULT_PIN_REQUIRED');

    req.headers['x-vault-token'] = signVaultToken(req.userId);
    requireVaultPin(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe('Face Embedding & Grouping Helpers', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('cosineSimilarity computes expected values and guards bad vectors', () => {
    const { cosineSimilarity } = ctrl._helpers;
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity(null, [1, 2])).toBe(0);
  });

  test('computeCentroid averages embeddings accurately', () => {
    const { computeCentroid } = ctrl._helpers;
    expect(computeCentroid([[2, 4], [4, 6]])).toEqual([3, 5]);
    expect(computeCentroid([])).toBeNull();
  });

  test('findMatchingPerson casts userId to ObjectId and matches above threshold', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const aggregateSpy = jest.spyOn(Face, 'aggregate').mockResolvedValue([
      {
        _id: 'person_abc12345',
        personName: 'Vaibhav',
        isLabeled: true,
        embeddings: [[1, 0, 0], [0.99, 0.05, 0]],
      },
    ]);

    const matched = await ctrl._helpers.findMatchingPerson(userId, [0.98, 0.02, 0]);
    expect(aggregateSpy).toHaveBeenCalledTimes(1);
    const pipeline = aggregateSpy.mock.calls[0][0];
    expect(pipeline[0].$match.user).toBeInstanceOf(mongoose.Types.ObjectId);
    expect(String(pipeline[0].$match.user)).toBe(userId);
    expect(matched).toEqual({
      personId: 'person_abc12345',
      personName: 'Vaibhav',
      isLabeled: true,
    });

    const unmatched = await ctrl._helpers.findMatchingPerson(userId, [0, 0, 1]);
    expect(unmatched.personId).toMatch(/^person_/);
    expect(unmatched.personName).toBe('Unknown');
    expect(unmatched.isLabeled).toBe(false);
  });

  test('getPrivacyAlerts filters out dismissed alerts', async () => {
    const sortMock = jest.fn().mockResolvedValue([]);
    const findSpy = jest.spyOn(Photo, 'find').mockReturnValue({ sort: sortMock });

    const req = { userId: '507f1f77bcf86cd799439011' };
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    await ctrl.getPrivacyAlerts(req, res);

    expect(findSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        user: '507f1f77bcf86cd799439011',
        isPrivate: false,
        isDismissed: { $ne: true },
        isDeleted: { $ne: true },
      })
    );
    expect(res.json).toHaveBeenCalledWith({ success: true, count: 0, data: [] });
  });

  test('getPersonPhotos excludes private vault and trashed photos', async () => {
    const fakeFaces = [
      {
        _id: 'f1',
        personId: 'person_1',
        personName: 'Friend',
        isLabeled: true,
        bbox: { x1: 0, y1: 0, x2: 10, y2: 10 },
        confidence: 0.95,
        cropFilename: 'face_1.jpg',
        photo: { toObject: () => ({ _id: 'p1', url: 'https://cdn/1.jpg' }), isPrivate: false, isDeleted: false },
      },
      {
        _id: 'f2',
        personId: 'person_1',
        personName: 'Friend',
        isLabeled: true,
        photo: { toObject: () => ({ _id: 'p2' }), isPrivate: true, isDeleted: false },
      },
      {
        _id: 'f3',
        personId: 'person_1',
        personName: 'Friend',
        isLabeled: true,
        photo: { toObject: () => ({ _id: 'p3' }), isPrivate: false, isDeleted: true },
      },
    ];

    const sortMock = jest.fn().mockResolvedValue(fakeFaces);
    const populateMock = jest.fn().mockReturnValue({ sort: sortMock });
    const selectMock = jest.fn().mockReturnValue({ populate: populateMock });
    jest.spyOn(Face, 'find').mockReturnValue({ select: selectMock });

    const req = { userId: '507f1f77bcf86cd799439011', params: { personId: 'person_1' } };
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() };
    await ctrl.getPersonPhotos(req, res);

    expect(selectMock).toHaveBeenCalledWith('-embedding');
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        count: 1,
        data: [expect.objectContaining({ _id: 'p1', faceId: 'f1' })],
      })
    );
  });

  test('updateBiometricConsent requires boolean', async () => {
    const req = { userId: '507f1f77bcf86cd799439011', body: { biometricConsent: 'yes' } };
    const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    await ctrl.updateBiometricConsent(req, res);
    expect(res.statusCode).toBe(400);
  });
});
