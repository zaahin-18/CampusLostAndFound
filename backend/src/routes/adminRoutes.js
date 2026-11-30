const express = require('express');
const protect = require('../middleware/authMiddleware');
const adminOnly = require('../middleware/adminMiddleware');
const {
  getStats,
  getItems,
  getClaims,
  getUsers
} = require('../controllers/adminController');

const adminRouter = express.Router();

adminRouter.get('/stats', protect, adminOnly, getStats);
adminRouter.get('/items', protect, adminOnly, getItems);
adminRouter.get('/claims', protect, adminOnly, getClaims);
adminRouter.get('/users', protect, adminOnly, getUsers);

module.exports = adminRouter;
