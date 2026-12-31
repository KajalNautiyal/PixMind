const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const ctrl = require('../controllers/searchController');

router.use(protect);

router.get('/', ctrl.searchPhotos);
router.get('/tags', ctrl.getSearchTags);
router.post('/reindex', ctrl.reindexPhotos);

module.exports = router;
