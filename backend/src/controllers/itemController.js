const mongoose = require('mongoose');
const Item = require('../models/Item');
const User = require('../models/User');
const ClaimRequest = require('../models/ClaimRequest');

/**
 * Get all items with search, filter, and pagination
 */
exports.getItems = async (req, res) => {
  try {
    const { search, type, category, status, location, page = 1, limit = 10 } = req.query;

    // Validate pagination - accept only positive integers, reject strings like "10abc" and decimals
    if (!/^(\d+)$/.test(page)) {
      return res.status(400).json({ error: 'Invalid page number. Must be a positive integer.' });
    }

    const pageNum = parseInt(page, 10);
    if (pageNum < 1) {
      return res.status(400).json({ error: 'Page number must be at least 1.' });
    }

    if (!/^(\d+)$/.test(limit)) {
      return res.status(400).json({ error: 'Limit must be a positive integer.' });
    }

    const limitNum = parseInt(limit, 10);
    if (limitNum < 1 || limitNum > 100) {
      return res.status(400).json({ error: 'Limit must be between 1 and 100.' });
    }

    // Build query object
    const query = {};

    if (search) {
      query.$or = [
        { title: { $regex: new RegExp(search, 'i') } },
        { description: { $regex: new RegExp(search, 'i') } }
      ];
    }

    if (type) {
      const validTypes = ['lost', 'found'];
      if (!validTypes.includes(type)) {
        return res.status(400).json({ error: `Invalid type. Must be one of: ${validTypes.join(', ')}` });
      }
      query.type = type;
    }

    if (category) {
      const validCategories = ['electronics', 'clothing', 'documents', 'books', 'keys', 'other'];
      if (!validCategories.includes(category)) {
        return res.status(400).json({ error: `Invalid category. Must be one of: ${validCategories.join(', ')}` });
      }
      query.category = category;
    }

    if (status) {
      const validStatuses = ['open', 'claimed', 'resolved'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
      }
      query.status = status;
    }

    if (location) {
      query.location = { $regex: new RegExp(location.trim(), 'i') };
    }

    const skip = (pageNum - 1) * limitNum;

    // Execute query
    const [items, total] = await Promise.all([
      Item.find(query).select('title description category type location date image reportedBy status').skip(skip).limit(limitNum).sort({ createdAt: -1 }),
      Item.countDocuments(query)
    ]);

    // Populate reporter's name only (not email) and handle null case
    items.forEach(item => {
      if (!item.reportedBy || !mongoose.Types.ObjectId.isValid(item.reportedBy)) {
        item.reportedBy = 'Anonymous';
      } else {
        const userPromise = User.findById(item.reportedBy).select('name').exec();
        Promise.all([userPromise]).then(([user]) => {
          item.reportedBy = user ? user.name : 'Anonymous';
        }).catch(() => {
          item.reportedBy = 'Anonymous';
        });
      }
    });

    const totalPages = Math.ceil(total / limitNum);

    res.json({
      items,
      pagination: {
        currentPage: pageNum,
        totalPages,
        totalItems: total,
        itemsPerPage: limitNum
      }
    });
  } catch (error) {
    console.error('Error fetching items:', error);
    res.status(500).json({ error: 'Server error while fetching items' });
  }
};

/**
 * Get all items reported by the current user
 */
exports.getMyItems = async (req, res) => {
  try {
    const items = await Item.find({ reportedBy: req.user.id })
      .select('title description category type location date image status')
      .sort({ createdAt: -1 });

    res.json({ items });
  } catch (error) {
    console.error('Error fetching user reports:', error);
    res.status(500).json({ error: 'Server error while fetching user reports' });
  }
};

/**
 * Get a single item by ID
 */
exports.getItemById = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate MongoDB ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ error: 'Item not found' });
    }

    const item = await Item.findById(id).select('title description category type location date image reportedBy status');

    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }

    const isReporter = Boolean(
      req.user && item.reportedBy && item.reportedBy.toString() === req.user.id
    );
    let reporterName = 'Anonymous';

    // Populate reporter's name only (not email) and handle null case
    if (item.reportedBy && mongoose.Types.ObjectId.isValid(item.reportedBy)) {
      try {
        const user = await User.findById(item.reportedBy).select('name');
        reporterName = user ? user.name : 'Anonymous';
      } catch (err) {
        reporterName = 'Anonymous';
      }
    }

    const itemData = item.toObject();
    itemData.reportedBy = reporterName;
    itemData.isReporter = isReporter;

    res.json(itemData);
  } catch (error) {
    console.error('Error fetching item:', error);
    res.status(500).json({ error: 'Server error while fetching item' });
  }
};

/**
 * Create a new item (authenticated user only)
 */
exports.createItem = async (req, res) => {
  try {
    const allowedFields = ['title', 'description', 'category', 'type', 'location', 'date', 'image'];
    const itemData = {};

    // Extract only allowed fields to prevent mass assignment
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        itemData[field] = req.body[field];
      }
    }

    // Validate required fields
    const requiredFields = ['title', 'description', 'category', 'type', 'location', 'date'];
    for (const field of requiredFields) {
      if (!itemData[field]) {
        return res.status(400).json({ error: `${field} is required` });
      }
    }

    // Validate category
    const validCategories = ['electronics', 'clothing', 'documents', 'books', 'keys', 'other'];
    if (!validCategories.includes(itemData.category)) {
      return res.status(400).json({ error: `Invalid category. Must be one of: ${validCategories.join(', ')}` });
    }

    // Validate type
    const validTypes = ['lost', 'found'];
    if (!validTypes.includes(itemData.type)) {
      return res.status(400).json({ error: `Invalid type. Must be one of: ${validTypes.join(', ')}` });
    }

    // Set reporterBy to current user
    itemData.reportedBy = req.user.id;

    try {
      const item = await Item.create(itemData);
      
      // Remove password from response (already handled by schema, but double-check)
      delete item.password;
      
      res.status(201).json(item);
    } catch (createError) {
      if (createError.name === 'ValidationError') {
        const messages = Object.values(createError.errors).map(err => err.message);
        return res.status(400).json({ error: messages.join(', ') });
      }
      throw createError;
    }
  } catch (error) {
    console.error('Error creating item:', error);
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ error: messages.join(', ') });
    }
    res.status(500).json({ error: 'Server error while creating item' });
  }
};

/**
 * Update an item (owner or admin only)
 */
exports.updateItem = async (req, res) => {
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

    // Check ownership or admin status
    if (item.reportedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to update this item' });
    }

    const allowedFields = ['title', 'description', 'category', 'type', 'location', 'date', 'image', 'status'];
    
    // Reject if no allowed fields are provided
    const providedFields = Object.keys(req.body);
    const allowedFieldNames = new Set(allowedFields);
    
    for (const field of providedFields) {
      if (!allowedFieldNames.has(field)) {
        return res.status(400).json({ error: `Field '${field}' is not allowed for update` });
      }
      
      // Validate category
      if (field === 'category') {
        const validCategories = ['electronics', 'clothing', 'documents', 'books', 'keys', 'other'];
        if (!validCategories.includes(req.body[field])) {
          return res.status(400).json({ error: `Invalid category value: '${req.body[field]}'. Must be one of: ${validCategories.join(', ')}` });
        }
      }
      
      // Validate type
      if (field === 'type') {
        const validTypes = ['lost', 'found'];
        if (!validTypes.includes(req.body[field])) {
          return res.status(400).json({ error: `Invalid type value: '${req.body[field]}'. Must be one of: ${validTypes.join(', ')}` });
        }
      }
      
      // Validate status
      if (field === 'status') {
        const validStatuses = ['open', 'claimed', 'resolved'];
        if (!validStatuses.includes(req.body[field])) {
          return res.status(400).json({ error: `Invalid status value: '${req.body[field]}'. Must be one of: ${validStatuses.join(', ')}` });
        }
      }
    }

    // Build update object only with valid fields
    const updateData = {};
    for (const field of providedFields) {
      if (allowedFieldNames.has(field)) {
        updateData[field] = req.body[field];
      }
    }

    try {
      const updatedItem = await Item.findByIdAndUpdate(id, updateData, {
        returnDocument: 'after',
        runValidators: true
      });

      if (updatedItem && ['claimed', 'resolved'].includes(updateData.status)) {
        await ClaimRequest.closePendingForItem(id, updateData.status);
      }

      res.json(updatedItem);
    } catch (updateError) {
      if (updateError.name === 'ValidationError') {
        const messages = Object.values(updateError.errors).map(err => err.message);
        return res.status(400).json({ error: messages.join(', ') });
      }
      throw updateError;
    }
  } catch (error) {
    console.error('Error updating item:', error);
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ error: messages.join(', ') });
    }
    res.status(500).json({ error: 'Server error while updating item' });
  }
};

/**
 * Delete an item (owner or admin only)
 */
exports.deleteItem = async (req, res) => {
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

    // Check ownership or admin status
    if (item.reportedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to delete this item' });
    }

    await Item.findByIdAndDelete(id);

    res.json({ message: 'Item deleted successfully' });
  } catch (error) {
    console.error('Error deleting item:', error);
    if (error.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid item ID' });
    }
    res.status(500).json({ error: 'Server error while deleting item' });
  }
};

/**
 * Claim a lost item (set status to claimed)
 */
exports.claimItem = async (req, res) => {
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

    // Only owner can claim their own item
    if (item.reportedBy.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to claim this item' });
    }

    if (item.type !== 'lost') {
      return res.status(400).json({ error: 'Can only claim lost items' });
    }

    if (item.status !== 'open') {
      return res.status(400).json({ error: 'Can only claim open items' });
    }

    const updatedItem = await Item.findOneAndUpdate(
      { _id: id, status: 'open' },
      { $set: { status: 'claimed' } },
      { returnDocument: 'after' }
    );

    if (!updatedItem) {
      return res.status(400).json({ error: 'Can only claim open items' });
    }

    await ClaimRequest.closePendingForItem(id, 'claimed');

    res.json(updatedItem);
  } catch (error) {
    console.error('Error claiming item:', error);
    res.status(500).json({ error: 'Server error while claiming item' });
  }
};

/**
 * Resolve an item (set status to resolved)
 */
exports.resolveItem = async (req, res) => {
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

    // Only owner or admin can resolve
    if (item.reportedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to resolve this item' });
    }

    item.status = 'resolved';
    await item.save();
    await ClaimRequest.closePendingForItem(id, 'resolved');

    res.json(item);
  } catch (error) {
    console.error('Error resolving item:', error);
    res.status(500).json({ error: 'Server error while resolving item' });
  }
};
