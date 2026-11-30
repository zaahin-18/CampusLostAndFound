const User = require('../models/User');
const Item = require('../models/Item');
const ClaimRequest = require('../models/ClaimRequest');

const itemTypes = ['lost', 'found'];
const itemCategories = ['electronics', 'clothing', 'documents', 'books', 'keys', 'other'];
const itemStatuses = ['open', 'claimed', 'resolved'];
const claimStatuses = ['pending', 'approved', 'rejected', 'item_claimed', 'item_resolved'];

function getPagination(query) {
  const pageValue = query.page === undefined ? '1' : query.page;
  const limitValue = query.limit === undefined ? '10' : query.limit;

  if (typeof pageValue !== 'string' || !/^[1-9]\d*$/.test(pageValue)) {
    return { error: 'Page must be a positive integer.' };
  }

  if (typeof limitValue !== 'string' || !/^[1-9]\d*$/.test(limitValue)) {
    return { error: 'Limit must be a positive integer.' };
  }

  const page = Number(pageValue);
  const limit = Number(limitValue);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(page) || !Number.isSafeInteger(limit) ||
      !Number.isSafeInteger(skip) || limit > 100) {
    return { error: 'Page must be a positive integer and limit must be between 1 and 100.' };
  }

  return { page, limit, skip };
}

function paginationInfo(page, limit, totalItems) {
  return {
    currentPage: page,
    totalPages: Math.ceil(totalItems / limit),
    totalItems,
    itemsPerPage: limit
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function addSearchFilter(query, search, fields) {
  if (search === undefined || search === '') return null;
  if (typeof search !== 'string') return 'Search must be a string.';

  const escapedSearch = escapeRegex(search.trim());
  if (escapedSearch) {
    query.$or = fields.map(field => ({ [field]: { $regex: escapedSearch, $options: 'i' } }));
  }
  return null;
}

exports.getStats = async (req, res) => {
  try {
    const [
      totalUsers,
      totalItems,
      lostItems,
      foundItems,
      openItems,
      claimedItems,
      resolvedItems,
      pendingClaims
    ] = await Promise.all([
      User.countDocuments(),
      Item.countDocuments(),
      Item.countDocuments({ type: 'lost' }),
      Item.countDocuments({ type: 'found' }),
      Item.countDocuments({ status: 'open' }),
      Item.countDocuments({ status: 'claimed' }),
      Item.countDocuments({ status: 'resolved' }),
      ClaimRequest.countDocuments({ status: 'pending' })
    ]);

    res.json({
      stats: {
        totalUsers,
        totalItems,
        lostItems,
        foundItems,
        openItems,
        claimedItems,
        resolvedItems,
        pendingClaims
      }
    });
  } catch (error) {
    console.error('Error fetching admin statistics:', error);
    res.status(500).json({ error: 'Server error while fetching admin statistics' });
  }
};

exports.getItems = async (req, res) => {
  try {
    const pagination = getPagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ error: pagination.error });
    }

    const query = {};
    const searchError = addSearchFilter(query, req.query.search, ['title', 'description', 'location']);
    if (searchError) return res.status(400).json({ error: searchError });

    for (const [field, allowedValues] of [
      ['type', itemTypes],
      ['category', itemCategories],
      ['status', itemStatuses]
    ]) {
      const value = req.query[field];
      if (value === undefined || value === '') continue;
      if (typeof value !== 'string' || !allowedValues.includes(value)) {
        return res.status(400).json({ error: `Invalid ${field} filter.` });
      }
      query[field] = value;
    }

    const [items, totalItems] = await Promise.all([
      Item.find(query)
        .select('title description category type location date image status reportedBy createdAt')
        .populate('reportedBy', 'name')
        .sort({ createdAt: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .lean(),
      Item.countDocuments(query)
    ]);

    res.json({
      items,
      pagination: paginationInfo(pagination.page, pagination.limit, totalItems)
    });
  } catch (error) {
    console.error('Error fetching admin items:', error);
    res.status(500).json({ error: 'Server error while fetching admin items' });
  }
};

exports.getClaims = async (req, res) => {
  try {
    const pagination = getPagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ error: pagination.error });
    }

    const query = {};
    const status = req.query.status;
    if (status !== undefined && status !== '') {
      if (typeof status !== 'string' || !claimStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid claim status filter.' });
      }
      query.status = status;
    }

    const [claims, totalItems] = await Promise.all([
      ClaimRequest.find(query)
        .populate('item', 'title type category location date status')
        .populate('claimedBy', 'name')
        .sort({ createdAt: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .lean(),
      ClaimRequest.countDocuments(query)
    ]);

    res.json({
      claims,
      pagination: paginationInfo(pagination.page, pagination.limit, totalItems)
    });
  } catch (error) {
    console.error('Error fetching admin claims:', error);
    res.status(500).json({ error: 'Server error while fetching admin claims' });
  }
};

exports.getUsers = async (req, res) => {
  try {
    const pagination = getPagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ error: pagination.error });
    }

    const query = {};
    const searchError = addSearchFilter(query, req.query.search, ['name', 'email']);
    if (searchError) return res.status(400).json({ error: searchError });

    const [users, totalItems] = await Promise.all([
      User.find(query)
        .select('_id name email role createdAt')
        .sort({ createdAt: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .lean(),
      User.countDocuments(query)
    ]);

    res.json({
      users,
      pagination: paginationInfo(pagination.page, pagination.limit, totalItems)
    });
  } catch (error) {
    console.error('Error fetching admin users:', error);
    res.status(500).json({ error: 'Server error while fetching admin users' });
  }
};
