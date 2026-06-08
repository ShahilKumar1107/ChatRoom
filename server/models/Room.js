// models/Room.js — Defines what a Chat Room looks like in MongoDB

const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      // Why: Every room must have a name like "Study Group" or "Friends"
    },

    inviteCode: {
      type: String,
      required: true,
      unique: true,
      // Why unique: Two rooms can't have the same invite code
      // otherwise joining by code would be ambiguous
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      // Why ObjectId: We store a reference to the User who created
      // the room, not their full data. This is called a "reference"
      // in MongoDB — like a foreign key in SQL.
      // ref: 'User' tells Mongoose which collection to look in
      // when we want to "populate" (fetch) the full user data later
    },

    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        // Why array: A room has many members. Each entry is a
        // reference to a User document. When creator makes a room,
        // they get added here automatically.
      },
    ],
  },
  {
    timestamps: true,
    // Why: Gives us createdAt and updatedAt for free
  }
);

module.exports = mongoose.model('Room', roomSchema);
// Why: Creates a 'rooms' collection in MongoDB