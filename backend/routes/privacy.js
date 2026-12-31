const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { requireVaultPin } = require('../middleware/vaultAuth');
const ctrl = require('../controllers/privacyFaceController');

// All routes require authentication
router.use(protect);

// ============ Privacy Vault Routes ============
router.get('/alerts', ctrl.getPrivacyAlerts);
router.get('/vault', requireVaultPin, ctrl.getVaultPhotos);
router.patch('/:photoId/move-to-vault', ctrl.moveToVault);
router.patch('/:photoId/remove-from-vault', requireVaultPin, ctrl.removeFromVault);
router.patch('/:photoId/dismiss', ctrl.dismissAlert);

module.exports = router;
