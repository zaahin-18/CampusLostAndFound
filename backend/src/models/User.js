const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [50, 'Name cannot be more than 50 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email']
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user'
    }
  },
  {
    timestamps: true
  }
);

userSchema.statics.hashPassword = function (password) {
  return bcrypt.hash(password, 10);
};

// Promise-based Mongoose 6+ compatible pre-save hook
userSchema.pre('save', async function () {
  // Skip hashing if password is not modified or is empty
  if (!this.isModified('password') || !this.password) {
    return;
  }

  this.password = await this.constructor.hashPassword(this.password);
});

// Method to compare password for login
userSchema.methods.isPasswordMatch = async function (candidatePassword) {
  if (!this.password || !candidatePassword) {
    return false;
  }
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    return false;
  }
};

const User = mongoose.model('User', userSchema);

module.exports = User;
