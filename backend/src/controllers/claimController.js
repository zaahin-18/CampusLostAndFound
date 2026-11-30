const mongoose = require('mongoose');
const ClaimRequest = require('../models/ClaimRequest');
const Item = require('../models/Item');

/**
 * Submit a claim request for an item
 */
exports.submitClaimRequest = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate item ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Item not found' });
    }

    const existingClaim = await ClaimRequest.findOne({ item: id, claimedBy: req.user.id });
    
    // User cannot submit multiple pending claims for the same item
    if (existingClaim && existingClaim.status === 'pending') {
      return res.status(400).json({ error: 'You already have a pending claim request for this item' });
    }

    const item = await Item.findById(id);

    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }

    if (item.reportedBy.toString() === req.user.id) {
      return res.status(403).json({ error: 'You cannot claim your own item' });
    }

    if (item.status !== 'open') {
      return res.status(400).json({ error: `Cannot submit claim for item with status '${item.status}'` });
    }

    const { message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Claim message is required' });
    }

    if (message.length > 500) {
      return res.status(400).json({ error: 'Message cannot exceed 500 characters' });
    }

    const claimRequest = await ClaimRequest.create({
      item: id,
      claimedBy: req.user.id,
      message: message.trim()
    });

    let responseClaim = claimRequest;
    const currentItem = await Item.findById(id).select('status');

    // Close this claim if the item changed status while the claim was being created.
    if (currentItem && currentItem.status !== 'open') {
      await ClaimRequest.closePendingForItem(id, currentItem.status);
      responseClaim = await ClaimRequest.findById(claimRequest._id) || claimRequest;
    }

    res.status(201).json(responseClaim);
  } catch (error) {
    console.error('Error submitting claim request:', error);
    
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ error: messages.join(', ') });
    }

    if (error.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid item ID' });
    }

    res.status(500).json({ error: 'Server error while submitting claim request' });
  }
};

/**
 * Get all claim requests submitted by the current user
 */
exports.getUserClaimRequests = async (req, res) => {
  try {
    const claims = await ClaimRequest.find({ claimedBy: req.user.id })
      .populate('item', 'title description category type location date image status')
      .sort({ createdAt: -1 });

    res.json(claims);
  } catch (error) {
    console.error('Error fetching user claim requests:', error);
    res.status(500).json({ error: 'Server error while fetching claim requests' });
  }
};

/**
 * Get claim requests for items reported by the current user
 */
exports.getReceivedClaimRequests = async (req, res) => {
  try {
    const items = await Item.find({ reportedBy: req.user.id }).select('_id');
    const claims = await ClaimRequest.find({
      item: { $in: items.map(item => item._id) }
    })
      .populate('item', 'title type category location date')
      .populate('claimedBy', 'name')
      .sort({ createdAt: -1 });

    res.json(claims);
  } catch (error) {
    console.error('Error fetching received claim requests:', error);
    res.status(500).json({ error: 'Server error while fetching received claim requests' });
  }
};

/**
 * Get all claim requests for a specific item (for item reporter to review)
 */
exports.getItemClaimRequests = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate MongoDB ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Item not found' });
    }

    const item = await Item.findById(id);

    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }

    // Only the reporter of this item can view and manage its claim requests
    if (item.reportedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to view claim requests for this item' });
    }

    const claims = await ClaimRequest.find({ item: id })
      .populate('claimedBy', 'name')
      .sort({ createdAt: -1 });

    res.json(claims);
  } catch (error) {
    console.error('Error fetching item claim requests:', error);
    res.status(500).json({ error: 'Server error while fetching claim requests' });
  }
};

/**
 * Approve a claim request
 */
exports.approveClaimRequest = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate MongoDB ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Claim request not found' });
    }

    const claimRequest = await ClaimRequest.findById(id);

    if (!claimRequest) {
      return res.status(404).json({ error: 'Claim request not found' });
    }

    // Only item reporter or admin can approve claims
    const item = await Item.findById(claimRequest.item);
    
    if (item.reportedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to approve this claim request' });
    }

    // Can only approve pending claims
    if (claimRequest.status !== 'pending') {
      return res.status(400).json({ error: `Cannot approve claim with status '${claimRequest.status}'` });
    }

    // Check if item already has an approved claim
    const existingApprovedClaim = await ClaimRequest.findOne({ item: claimRequest.item, status: 'approved' });
    
    if (existingApprovedClaim && existingApprovedClaim._id.toString() !== claimRequest._id.toString()) {
      return res.status(400).json({ error: 'This item already has an approved claim request' });
    }

    // Atomically claim the open item so concurrent approvals cannot approve multiple claims.
    const updatedItem = await Item.findOneAndUpdate(
      { _id: claimRequest.item, status: 'open' },
      { status: 'claimed' },
      { returnDocument: 'after' }
    );

    if (!updatedItem) {
      return res.status(400).json({ error: 'This item is no longer open for claims' });
    }

    claimRequest.status = 'approved';
    await claimRequest.save();
    await ClaimRequest.closePendingForItem(claimRequest.item, 'claimed', claimRequest._id);

    res.json(claimRequest);
  } catch (error) {
    console.error('Error approving claim request:', error);
    
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ error: messages.join(', ') });
    }

    res.status(500).json({ error: 'Server error while approving claim request' });
  }
};

/**
 * Reject a claim request
 */
exports.rejectClaimRequest = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate MongoDB ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Claim request not found' });
    }

    const claimRequest = await ClaimRequest.findById(id);

    if (!claimRequest) {
      return res.status(404).json({ error: 'Claim request not found' });
    }

    // Only item reporter or admin can reject claims
    const item = await Item.findById(claimRequest.item);
    
    if (item.reportedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to reject this claim request' });
    }

    // Can only reject pending claims
    if (claimRequest.status !== 'pending') {
      return res.status(400).json({ error: `Cannot reject claim with status '${claimRequest.status}'` });
    }

    // Rejecting doesn't change the item status - other claims can still be submitted
    
    claimRequest.status = 'rejected';
    await claimRequest.save();

    res.json(claimRequest);
  } catch (error) {
    console.error('Error rejecting claim request:', error);
    
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ error: messages.join(', ') });
    }

    res.status(500).json({ error: 'Server error while rejecting claim request' });
  }
};

/**
 * Get a single claim request by ID (for user to view their own)
 */
exports.getClaimRequestById = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate MongoDB ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Claim request not found' });
    }

    const claimRequest = await ClaimRequest.findById(id)
      .populate('item', 'title type location date')
      .populate('claimedBy', 'name');

    if (!claimRequest) {
      return res.status(404).json({ error: 'Claim request not found' });
    }

    // Return only public fields and reporter's name (not email)
    claimRequest._id = claimRequest._id.toString();
    claimRequest.item = claimRequest.item ? claimRequest.item.toObject() : null;
    delete claimRequest.item.password;
    
    res.json(claimRequest);
  } catch (error) {
    console.error('Error fetching claim request:', error);
    res.status(500).json({ error: 'Server error while fetching claim request' });
  }
};
