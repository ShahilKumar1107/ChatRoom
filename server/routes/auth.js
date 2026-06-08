// routes/auth.js — Handles /api/auth/register and /api/auth/login

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
// Why: We import the User model so we can
// create and find users in the database

// ─────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    // Why destructure: Clean way to pull these three
    // values out of the request body JSON

    // Step 1: Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'Email already registered' });
    }
    // Why: We don't want two accounts with the same email
    // status 400 means "Bad Request" — the client sent invalid data

    // Step 2: Hash the password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    // Why genSalt(10): Salt is random data added to the password
    // before hashing. The number 10 is the "cost factor" —
    // how many times the hashing runs. Higher = more secure but slower.
    // 10 is the industry standard balance.
    // Why hash: NEVER store plain text passwords. If your database
    // is ever leaked, hashed passwords are useless to attackers.

    // Step 3: Create and save the new user
    const user = new User({
      name,
      email,
      password: hashedPassword, // Store hash, never plain text
    });
    await user.save();
    // Why await: Database operations take time (network/disk).
    // await pauses here until MongoDB confirms the save is done.

    // Step 4: Create a JWT token
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    // Why JWT: Instead of sessions, we give the user a token.
    // They send this token with every future request to prove
    // who they are. No need to hit the database to check login state.
    // userId inside the token lets us know WHO is making the request.
    // expiresIn '7d' means the token stops working after 7 days.

    // Step 5: Send back the token and basic user info
    res.status(201).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
    // Why 201: Status 200 means "OK", 201 means "Created"
    // More accurate since we just created a new resource
    // Why not send password: Never send password data back,
    // even hashed. Only send what the frontend actually needs.

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
    // Why 500: This means something unexpected broke on OUR side
    // The client didn't do anything wrong
  }
});

// ─────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Step 1: Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }
    // Why 'Invalid credentials' instead of 'User not found':
    // Never tell attackers whether the email exists or not.
    // Vague message is intentionally more secure.

    // Step 2: Compare password with stored hash
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }
    // Why bcrypt.compare: You can't "unhash" a password.
    // bcrypt hashes the incoming password the same way and
    // checks if the results match. That's the magic of hashing.

    // Step 3: Create JWT token
    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    // Step 4: Send token and user info
    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;