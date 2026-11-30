const express = require('express');
const protect = require('../middleware/authMiddleware');
const {
  getItems,
  getMyItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
  claimItem,
  resolveItem
} = require('../controllers/itemController');

const itemRouter = express.Router();

/**
 * Public routes - Item listing and individual retrieval
 */
itemRouter.get('/', getItems);
itemRouter.get('/my', protect, getMyItems);
itemRouter.get('/:id', protect.optional, getItemById);

/**
 * Protected routes - Create, Update, Delete, Claim, Resolve
 */
itemRouter.post('/', protect, createItem);
itemRouter.put('/:id', protect, updateItem);
itemRouter.delete('/:id', protect, deleteItem);
itemRouter.patch('/:id/claim', protect, claimItem);
itemRouter.patch('/:id/resolve', protect, resolveItem);

module.exports = itemRouter;
