const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Message = require('../models/Message');
const Chat = require('../models/Chat');

const onlineUsers = new Map();

const verifyToken = (token) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET not configured');
  return jwt.verify(token, secret);
};

const initSocket = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const decoded = verifyToken(token);
      socket.user = await User.findById(decoded.id).select('-password');
      if (!socket.user) return next(new Error('User not found'));
      next();
    } catch (err) {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user._id.toString();
    onlineUsers.set(userId, socket.id);

    await User.findByIdAndUpdate(userId, { isOnline: true, lastSeen: new Date() });
    socket.broadcast.emit('user:online', { userId, isOnline: true });

    const userChats = await Chat.find({ members: socket.user._id }).select('_id').lean();
    userChats.forEach((chat) => socket.join(chat._id.toString()));

    // ─── MESSAGES ────────────────────────────────────────────────
    socket.on('message:send', async (data, callback) => {
      try {
        const { chatId, content, type = 'text', fileUrl, fileName, fileSize, duration, replyTo } = data;

        const chat = await Chat.findOne({ _id: chatId, members: socket.user._id });
        if (!chat) return callback?.({ error: 'Access denied' });

        const message = await Message.create({
          chat: chatId,
          sender: socket.user._id,
          content: content || '',
          type,
          fileUrl: fileUrl || null,
          fileName: fileName || null,
          fileSize: fileSize || null,
          duration: duration || null,
          replyTo: replyTo || null,
          readBy: [socket.user._id],
        });

        await Chat.findByIdAndUpdate(chatId, { lastMessage: message._id, updatedAt: new Date() });

        const populated = await message.populate([
          { path: 'sender', select: 'username avatar' },
          { path: 'replyTo', populate: { path: 'sender', select: 'username' } },
        ]);

        io.to(chatId).emit('message:new', populated);
        callback?.({ success: true, message: populated });
      } catch (err) {
        console.error('message:send error:', err);
        callback?.({ error: 'Failed to send message' });
      }
    });

    socket.on('message:delete', async ({ messageId, chatId }, callback) => {
      try {
        const message = await Message.findOne({
          _id: messageId,
          sender: socket.user._id,
          chat: chatId,
          isDeleted: false,
        });
        if (!message) return callback?.({ error: 'Message not found' });

        message.isDeleted = true;
        message.content = '';
        await message.save();

        io.to(chatId).emit('message:deleted', { messageId, chatId });
        callback?.({ success: true });
      } catch (err) {
        console.error('message:delete error:', err);
        callback?.({ error: 'Delete failed' });
      }
    });

    socket.on('message:react', async ({ messageId, chatId, emoji }, callback) => {
      try {
        if (!emoji) return callback?.({ error: 'Emoji required' });

        const message = await Message.findOne({ _id: messageId, chat: chatId, isDeleted: false });
        if (!message) return callback?.({ error: 'Message not found' });

        const existing = message.reactions.find((r) => r.emoji === emoji);
        if (existing) {
          const idx = existing.users.map(String).indexOf(userId);
          if (idx === -1) {
            existing.users.push(socket.user._id);
          } else {
            existing.users.splice(idx, 1);
            if (existing.users.length === 0)
              message.reactions = message.reactions.filter((r) => r.emoji !== emoji);
          }
        } else {
          message.reactions.push({ emoji, users: [socket.user._id] });
        }

        await message.save();
        io.to(chatId).emit('message:reaction', {
          messageId,
          chatId,
          reactions: message.reactions,
        });
        callback?.({ success: true });
      } catch (err) {
        console.error('message:react error:', err);
        callback?.({ error: 'Reaction failed' });
      }
    });

    socket.on('message:read', async ({ chatId }) => {
      try {
        const chat = await Chat.findOne({ _id: chatId, members: socket.user._id });
        if (!chat) return;
        await Message.updateMany(
          { chat: chatId, readBy: { $ne: socket.user._id } },
          { $addToSet: { readBy: socket.user._id } }
        );
        socket.to(chatId).emit('message:read', { chatId, userId });
      } catch (err) {
        console.error('message:read error:', err);
      }
    });

    // ─── TYPING ──────────────────────────────────────────────────
    const typingChats = new Set();

    socket.on('typing:start', ({ chatId }) => {
      typingChats.add(chatId);
      socket.to(chatId).emit('typing:start', { chatId, userId, username: socket.user.username });
    });

    socket.on('typing:stop', ({ chatId }) => {
      typingChats.delete(chatId);
      socket.to(chatId).emit('typing:stop', { chatId, userId });
    });

    // ─── WebRTC SIGNALING ─────────────────────────────────────────
    const emitToUser = (targetUserId, event, data) => {
      const targetSocketId = onlineUsers.get(targetUserId);
      if (targetSocketId) io.to(targetSocketId).emit(event, data);
    };

    socket.on('call:offer', ({ targetUserId, offer, callType }) =>
      emitToUser(targetUserId, 'call:incoming', {
        from: userId,
        fromUser: { _id: userId, username: socket.user.username, avatar: socket.user.avatar },
        offer,
        callType,
      })
    );

    socket.on('call:answer', ({ targetUserId, answer }) =>
      emitToUser(targetUserId, 'call:answer', { from: userId, answer })
    );

    socket.on('call:ice-candidate', ({ targetUserId, candidate }) =>
      emitToUser(targetUserId, 'call:ice-candidate', { from: userId, candidate })
    );

    socket.on('call:end', ({ targetUserId }) =>
      emitToUser(targetUserId, 'call:end', { from: userId })
    );

    socket.on('call:reject', ({ targetUserId }) =>
      emitToUser(targetUserId, 'call:rejected', { from: userId })
    );

    // ─── DISCONNECT ───────────────────────────────────────────────
    socket.on('disconnect', async () => {
      onlineUsers.delete(userId);

      // Stop typing in all active chats
      typingChats.forEach((chatId) =>
        socket.to(chatId).emit('typing:stop', { chatId, userId })
      );

      await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: new Date() });
      socket.broadcast.emit('user:online', { userId, isOnline: false, lastSeen: new Date() });
    });
  });
};

module.exports = initSocket;
