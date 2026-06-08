// routes/rooms.js — Handles all room-related API endpoints

const express = require('express');
const router = express.Router();
const Room = require('../models/Room');
const authMiddleware = require('../middleware/auth');

// Helper function to generate a unique invite code
const generateInviteCode = () => {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
  // Why this works:
  // Math.random() → 0.4fzyo82mvyr
  // .toString(36) → converts to base36 (letters + numbers)
  // .substring(2, 8) → takes 6 characters after "0."
  // .toUpperCase() → "FZY082" — clean invite code
};

// ─────────────────────────────────────────
// POST /api/rooms/create
// Protected — must be logged in
// ─────────────────────────────────────────
router.post('/create', authMiddleware, async (req, res) => {
  try {
    const { name } = req.body;
    // Why: User only needs to send the room name
    // Everything else (inviteCode, createdBy, members) we handle

    if (!name) {
      return res.status(400).json({ message: 'Room name is required' });
    }

    // Generate a unique invite code
    let inviteCode = generateInviteCode();

    // Make sure the code doesn't already exist in DB
    let codeExists = await Room.findOne({ inviteCode });
    while (codeExists) {
      inviteCode = generateInviteCode();
      codeExists = await Room.findOne({ inviteCode });
    }
    // Why this loop: Extremely unlikely but two rooms could
    // theoretically get the same random code. We keep generating
    // until we find one that's truly unique.

    // Create the room
    const room = new Room({
      name,
      inviteCode,
      createdBy: req.userId,
      // Why req.userId: Remember our JWT middleware attaches
      // the userId to req. So we know exactly who is creating this room.
      members: [req.userId],
      // Why add creator to members: The person who creates
      // the room should automatically be in it
    });

    await room.save();

    res.status(201).json({
      message: 'Room created successfully',
      room: {
        id: room._id,
        name: room.name,
        inviteCode: room.inviteCode,
        createdBy: room.createdBy,
        members: room.members,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────
// POST /api/rooms/join
// Protected — must be logged in
// ─────────────────────────────────────────
router.post('/join', authMiddleware, async (req, res) => {
  try {
    const { inviteCode } = req.body;

    if (!inviteCode) {
      return res.status(400).json({ message: 'Invite code is required' });
    }

    // Find the room with this invite code
    const room = await Room.findOne({ inviteCode: inviteCode.toUpperCase() });
    // Why toUpperCase: User might type "abc123" but we store "ABC123"
    // This makes joining case-insensitive and more user friendly

    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
      // Why 404: "Not Found" — no room exists with that invite code
    }

    // Check if user is already a member
    if (room.members.includes(req.userId)) {
      return res.status(400).json({ message: 'You are already in this room' });
    }
    // Why check: We don't want duplicate entries in the members array

    // Add user to members
    room.members.push(req.userId);
    await room.save();

    res.json({
      message: 'Joined room successfully',
      room: {
        id: room._id,
        name: room.name,
        inviteCode: room.inviteCode,
        members: room.members,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─────────────────────────────────────────
// GET /api/rooms/my-rooms
// Protected — must be logged in
// ─────────────────────────────────────────
router.get('/my-rooms', authMiddleware, async (req, res) => {
  try {
    const rooms = await Room.find({ members: req.userId })
      .populate('createdBy', 'name email')
      .populate('members', 'name email');
    // Why .find({ members: req.userId }):
    // MongoDB checks if req.userId exists anywhere in the members array
    // This is how you query array fields in MongoDB

    // Why .populate():
    // Remember members stores ObjectIds (references), not full user data
    // .populate('members', 'name email') replaces each ObjectId
    // with the actual User document, but only returns name and email
    // (the second argument controls which fields come back)

    res.json({ rooms });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;