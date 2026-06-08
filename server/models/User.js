// models/User.js — Defines what a User looks like in our database

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true, 
      // Why: Every user must have a name, 
      // Mongoose will throw an error if it's missing
      trim: true, 
      // Why: Removes accidental spaces e.g. " John " becomes "John"
    },

    email: {
      type: String,
      required: true,
      unique: true,
      // Why unique: Two users can't have the same email
      // MongoDB creates an index on this field automatically
      lowercase: true,
      // Why: Stores all emails in lowercase so
      // "John@gmail.com" and "john@gmail.com" are treated as same
      trim: true,
    },

    password: {
      type: String,
      required: true,
      // Why: We'll store the HASHED version of the password here
      // Never the plain text password
    },
  },
  {
    timestamps: true,
    // Why: Automatically adds two fields to every document:
    // createdAt — when the user registered
    // updatedAt — when the user was last modified
    // We get this for free just by setting timestamps: true
  }
);

// Export the model so other files can use it
module.exports = mongoose.model('User', userSchema);
// Why: mongoose.model('User', userSchema) creates a 'users'
// collection in MongoDB (automatically lowercased + pluralized)