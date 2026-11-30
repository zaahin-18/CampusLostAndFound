const mongoose = require('mongoose');
const Item = require('../models/Item');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB connected successfully');
    console.log('MongoDB connection diagnostics:', {
      database: mongoose.connection.name,
      host: mongoose.connection.host,
      itemCollection: Item.collection.name
    });
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    process.exit(1);
  }
};

module.exports = connectDB;