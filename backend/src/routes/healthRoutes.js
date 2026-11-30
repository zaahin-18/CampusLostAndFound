const express = require('express');
const router = express.Router();

/**
 * @route   GET /api/health
 * @desc    Check if backend is running
 * @access  Public
 */
router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Backend is running',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
