const mongoose = require('mongoose');

const claimRequestSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true
    },
    claimedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    message: {
      type: String,
      required: [true, 'Claim message is required'],
      trim: true,
      maxlength: [500, 'Message cannot exceed 500 characters']
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'item_claimed', 'item_resolved'],
      default: 'pending'
    }
  },
  {
    timestamps: true
  }
);

claimRequestSchema.statics.closePendingForItem = function (itemId, itemStatus, excludeClaimId) {
  const claimStatusByItemStatus = {
    claimed: 'item_claimed',
    resolved: 'item_resolved'
  };
  const claimStatus = claimStatusByItemStatus[itemStatus];

  if (!claimStatus) {
    throw new Error(`Cannot close claims for item status '${itemStatus}'`);
  }

  const query = { item: itemId, status: 'pending' };
  if (excludeClaimId) {
    query._id = { $ne: excludeClaimId };
  }

  return this.updateMany(query, { $set: { status: claimStatus } });
};

// Ensure only one pending claim per item
claimRequestSchema.index({ item: 1, status: 1 });

const ClaimRequest = mongoose.model('ClaimRequest', claimRequestSchema);

module.exports = ClaimRequest;
