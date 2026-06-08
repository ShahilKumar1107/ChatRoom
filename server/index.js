const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const { createServer } = require('http');
const { Server } = require('socket.io');

dotenv.config();

const app = express();

// Why createServer: Socket.IO can't attach directly to Express
// We need a raw Node HTTP server that both Express AND
// Socket.IO can share. createServer(app) wraps Express
// in a plain HTTP server.
const httpServer = createServer(app);

// Create the Socket.IO server attached to the HTTP server
const io = new Server(httpServer, {
  cors: {
    origin: 'http://localhost:3000',
    // Why: Our React frontend will run on port 3000
    // Socket.IO needs its own CORS config separate from Express
    methods: ['GET', 'POST'],
  },
});

app.use(cors());
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch((err) => console.log('❌ MongoDB connection error:', err));

// --- Routes ---
const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);

const roomRoutes = require('./routes/rooms');
app.use('/api/rooms', roomRoutes);

// --- Protected Test Route ---
const authMiddleware = require('./middleware/auth');
app.get('/api/protected', authMiddleware, (req, res) => {
  res.json({ message: `Hello user ${req.userId}, you are authenticated!` });
});


app.use(express.static(__dirname));
// Why: This tells Express to serve any file in the server/
// folder as a static file. So test.html becomes accessible
// at http://localhost:5000/test.html
app.get('/', (req, res) => {
  res.json({ message: 'ChatRoom server is running!' });
});

// ─────────────────────────────────────────
// SOCKET.IO — Real-time engine
// ─────────────────────────────────────────

const jwt = require('jsonwebtoken');
const Message = require('./models/Message');
const Room = require('./models/Room');

// Socket.IO Middleware — Authenticate the WebSocket connection
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  // Why: When the frontend connects via Socket.IO, it sends
  // the JWT token in the handshake. We verify it here
  // BEFORE the connection is established.
  // This means unauthenticated users can't even connect.

  if (!token) {
    return next(new Error('Authentication error'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = decoded.userId;
    // Why attach to socket: Just like req.userId in HTTP middleware,
    // socket.userId lets us know WHO this socket belongs to
    // in all future socket events
    next();
  } catch (err) {
    next(new Error('Authentication error'));
  }
});

// Track online users: { userId: socketId }
const onlineUsers = {};
// Why: We need to know which users are currently connected
// so we can show green dots next to their names

// Socket.IO Connection Handler
io.on('connection', (socket) => {
  console.log(`✅ User connected: ${socket.userId}`);

  // Add user to online users
  onlineUsers[socket.userId] = socket.id;
  io.emit('onlineUsers', Object.keys(onlineUsers));
  // Why io.emit: Broadcasts to ALL connected users
  // so everyone's online list updates immediately

  // ── Join a Room ──
  socket.on('joinRoom', async ({ roomId }) => {
    socket.join(roomId);
    // Why socket.join: Socket.IO has a concept of "rooms"
    // (confusingly same name as our chat rooms)
    // When a socket joins a room, any message emitted
    // TO that room only goes to sockets inside it
    // Perfect for keeping messages isolated per chat room

    console.log(`User ${socket.userId} joined room ${roomId}`);

    // Load last 50 messages for this room
    try {
      const messages = await Message.find({ roomId })
        .populate('sender', 'name email')
        .sort({ createdAt: 1 })
        .limit(50);
      // Why sort createdAt 1: Ascending order — oldest first
      // so messages appear in chronological order
      // Why limit 50: Don't load thousands of messages at once
      // 50 is enough for context when you open a room

      socket.emit('messageHistory', messages);
      // Why socket.emit (not io.emit): We only send history
      // to the user who just joined, not everyone in the room
    } catch (err) {
      console.error(err);
    }
  });

  // ── Send a Message ──
  socket.on('sendMessage', async ({ roomId, content }) => {
    try {
      // Verify user is a member of this room
      const room = await Room.findById(roomId);
      if (!room || !room.members.includes(socket.userId)) {
        return socket.emit('error', { message: 'Not a member of this room' });
      }
      // Why check membership: Security — we can't trust the client
      // Even if someone has a valid JWT, they shouldn't be able
      // to send messages to rooms they haven't joined

      // Save message to MongoDB
      const message = new Message({
        roomId,
        sender: socket.userId,
        content,
      });
      await message.save();

      // Populate sender details before broadcasting
      await message.populate('sender', 'name email');

      // Broadcast to everyone in the room
      io.to(roomId).emit('newMessage', message);
      // Why io.to(roomId): Sends ONLY to sockets that have
      // joined this specific room. Other rooms don't get it.
    } catch (err) {
      console.error(err);
    }
  });

  // ── Typing Indicator ──
  socket.on('typing', ({ roomId, userName }) => {
    socket.to(roomId).emit('userTyping', { userName });
    // Why socket.to (not io.to): socket.to excludes the sender
    // You don't need to see "You are typing..." yourself
    // Only other people in the room see it
  });

 socket.on('stopTyping', ({ roomId, userName }) => {
    socket.to(roomId).emit('userStopTyping', { userName });
  });

  // ── Disconnect ──
  socket.on('disconnect', () => {
    console.log(`❌ User disconnected: ${socket.userId}`);
    delete onlineUsers[socket.userId];
    // Why delete: Remove them from online users map
    io.emit('onlineUsers', Object.keys(onlineUsers));
    // Broadcast updated online list to everyone
  });
});

// ─────────────────────────────────────────
// Start Server — httpServer not app!
// ─────────────────────────────────────────
const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
// Why httpServer.listen instead of app.listen:
// app.listen only starts Express.
// httpServer.listen starts BOTH Express AND Socket.IO
// since they both share the same httpServer instance