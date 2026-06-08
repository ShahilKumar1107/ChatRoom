// middleware/auth.js — Protects routes from unauthenticated access

const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
  try {
    // Step 1: Get the token from the request header
    const authHeader = req.headers.authorization;
    // Why headers: Tokens are sent in the Authorization header
    // The format is: "Bearer eyJhbGciOiJIUzI1NiIs..."
    // "Bearer" is just a standard prefix meaning "I'm bearing this token"

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token, authorization denied' });
    }
    // Why 401: This means "Unauthorized" — you need to prove who you are

    // Step 2: Extract just the token (remove "Bearer " prefix)
    const token = authHeader.split(' ')[1];
    // Why split: "Bearer abc123".split(' ') gives ["Bearer", "abc123"]
    // [1] gets the second element — the actual token

    // Step 3: Verify the token is valid and not expired
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    // Why verify: This checks two things:
    // 1. The token was signed with OUR secret key (not forged)
    // 2. The token hasn't expired (we set 7d expiry on creation)
    // If either check fails, jwt.verify throws an error
    // which gets caught by our catch block below

    // Step 4: Attach the userId to the request object
    req.userId = decoded.userId;
    // Why: Now any route that comes after this middleware
    // can access req.userId to know WHO is making the request
    // without hitting the database again

    // Step 5: Pass control to the next function (the actual route)
    next();
    // Why next(): Middleware doesn't send a response itself.
    // It either blocks the request (sends 401) or passes it
    // forward with next(). Without next(), the request hangs forever.

  } catch (error) {
    res.status(401).json({ message: 'Token is not valid' });
    // Why here: jwt.verify throws if token is fake or expired
    // We catch that and tell the client their token is bad
  }
};

module.exports = authMiddleware;