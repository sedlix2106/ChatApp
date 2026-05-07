const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const Message = require('../models/Message');
const Chat = require('../models/Chat');
const auth = require('../middleware/auth');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'video/mp4', 'video/quicktime', 'video/webm',
  'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/mp4', 'audio/x-m4a',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'application/zip',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp',
  '.mp4', '.mov', '.webm',
  '.mp3', '.ogg', '.wav', '.m4a',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.txt', '.zip',
]);

const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (req, file, cb) => cb(null, `file-${Date.now()}${path.extname(file.originalname)}`),
});

const upload = multer({
  storage,
  limits: { fileSize: Number(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_MIME_TYPES.has(file.mimetype) && ALLOWED_EXTENSIONS.has(ext))
      return cb(null, true);
    cb(new Error(`File type not allowed: ${file.mimetype}`));
  },
});

const getChatOrFail = async (chatId, userId) =>
  Chat.findOne({ _id: chatId, members: userId });

router.get('/:chatId', auth, async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const chat = await getChatOrFail(req.params.chatId, req.user._id);
    if (!chat) return res.status(403).json({ message: 'Access denied' });

    const messages = await Message.find({ chat: req.params.chatId, isDeleted: false })
      .populate('sender', 'username avatar')
      .populate({ path: 'replyTo', populate: { path: 'sender', select: 'username' } })
      .sort({ createdAt: -1 })
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit))
      .lean();

    res.json(messages.reverse());
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to fetch messages' });
  }
});

router.get('/:chatId/search', auth, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) return res.json([]);

    const chat = await getChatOrFail(req.params.chatId, req.user._id);
    if (!chat) return res.status(403).json({ message: 'Access denied' });

    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const messages = await Message.find({
      chat: req.params.chatId,
      type: 'text',
      isDeleted: false,
      content: { $regex: escaped, $options: 'i' },
    })
      .populate('sender', 'username avatar')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    res.json(messages);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Search failed' });
  }
});

router.post('/:chatId/upload', auth, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message });
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });

    const mime = req.file.mimetype;
    let type = 'file';
    if (mime.startsWith('image/')) type = 'image';
    else if (mime.startsWith('video/')) type = 'video';
    else if (mime.startsWith('audio/')) type = 'audio';

    const serverUrl = process.env.SERVER_URL || `http://localhost:${process.env.PORT || 5000}`;
    res.json({
      fileUrl: `${serverUrl}/uploads/${req.file.filename}`,
      fileName: req.file.originalname,
      fileSize: req.file.size,
      type,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Upload failed' });
  }
});

router.delete('/:messageId', auth, async (req, res) => {
  try {
    const message = await Message.findOne({
      _id: req.params.messageId,
      sender: req.user._id,
      isDeleted: false,
    });
    if (!message) return res.status(404).json({ message: 'Message not found or already deleted' });

    message.isDeleted = true;
    message.content = '';
    await message.save();

    res.json({ messageId: message._id, chatId: message.chat });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Delete failed' });
  }
});

module.exports = router;
