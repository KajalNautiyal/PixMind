const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const ctrl = require('../controllers/privacyFaceController');

// All routes require authentication
router.use(protect);

// ============ Biometric Consent & Bulk Deletion ============
router.get('/consent', ctrl.getBiometricConsent);
router.patch('/consent', ctrl.updateBiometricConsent);
router.delete('/all', ctrl.deleteAllBiometricData);

// ============ Face/People Routes ============
router.get('/people', ctrl.getPeople);
router.get('/crop/:faceId', ctrl.getFaceCrop);
router.get('/person/:personId', ctrl.getPersonPhotos);
router.patch('/person/:personId/rename', ctrl.renamePerson);
router.post('/person/merge', ctrl.mergePeople);
router.delete('/person/:personId', ctrl.deletePerson);
router.post('/split', ctrl.splitFaces);
router.patch('/:faceId/reassign', ctrl.reassignFace);

module.exports = router;
