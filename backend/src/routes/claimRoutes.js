const express = require('express');
const protect = require('../middleware/authMiddleware');
const {
  submitClaimRequest,
  getUserClaimRequests,
  getReceivedClaimRequests,
  getItemClaimRequests,
  approveClaimRequest,
  rejectClaimRequest,
  getClaimRequestById
} = require('../controllers/claimController');

const claimRouter = express.Router();

/**
 * Public routes - Get own claims and item's claims (for reporter)
 */
claimRouter.get('/user', protect, getUserClaimRequests);
claimRouter.get('/received', protect, getReceivedClaimRequests);
claimRouter.get('/:id', protect, getItemClaimRequests);

// Note: submitClaimRequest is protected by route definition but only users can submit claims
claimRouter.post('/:id', protect, submitClaimRequest);

/**
 * Admin/Reporter routes - Approve or reject claims
 */
claimRouter.patch('/:id/approve', protect, approveClaimRequest);
claimRouter.patch('/:id/reject', protect, rejectClaimRequest);
claimRouter.get('/my', protect, getClaimRequestById);

module.exports = claimRouter;
