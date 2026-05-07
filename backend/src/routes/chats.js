const router = require('express').Router();
const Chat = require('../models/Chat');
const auth = require('../middleware/auth');

router.get('/', auth, async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const chats = await Chat.find({ members: req.user._id })
      .populate('members', 'username avatar isOnline lastSeen')
      .populate({ path: 'lastMessage', populate: { path: 'sender', select: 'username' } })
      .sort({ updatedAt: -1 })
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit))
      .lean();
    res.json(chats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to fetch chats' });
  }
});

router.post('/private', auth, async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ message: 'userId required' });
    if (userId === req.user._id.toString())
      return res.status(400).json({ message: 'Cannot create chat with yourself' });

    // Fix: $size cannot combine with $all — use $expr instead
    let chat = await Chat.findOne({
      isGroup: false,
      $expr: { $eq: [{ $size: '$members' }, 2] },
      members: { $all: [req.user._id, userId] },
    }).populate('members', 'username avatar isOnline lastSeen');

    if (!chat) {
      chat = await Chat.create({ isGroup: false, members: [req.user._id, userId] });
      chat = await chat.populate('members', 'username avatar isOnline lastSeen');
    }
    res.json(chat);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to create chat' });
  }
});

router.post('/group', auth, async (req, res) => {
  try {
    const { name, members } = req.body;
    if (!name?.trim()) return res.status(400).json({ message: 'Group name required' });
    if (!Array.isArray(members) || members.length < 2)
      return res.status(400).json({ message: 'At least 2 members required' });

    const allMembers = [...new Set([req.user._id.toString(), ...members])];
    const chat = await Chat.create({
      name: name.trim(),
      isGroup: true,
      members: allMembers,
      admins: [req.user._id],
      createdBy: req.user._id,
    });
    const populated = await chat.populate('members', 'username avatar isOnline lastSeen');
    res.status(201).json(populated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to create group' });
  }
});

router.post('/:id/members', auth, async (req, res) => {
  try {
    const chat = await Chat.findOne({ _id: req.params.id, members: req.user._id });
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!chat.admins.map(String).includes(req.user._id.toString()))
      return res.status(403).json({ message: 'Not an admin' });

    const { userIds } = req.body;
    if (!Array.isArray(userIds) || !userIds.length)
      return res.status(400).json({ message: 'userIds required' });

    chat.members = [...new Set([...chat.members.map(String), ...userIds])];
    await chat.save();
    const updated = await chat.populate('members', 'username avatar isOnline lastSeen');
    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to add members' });
  }
});

router.delete('/:id/leave', auth, async (req, res) => {
  try {
    const chat = await Chat.findOne({ _id: req.params.id, members: req.user._id });
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!chat.isGroup) return res.status(400).json({ message: 'Cannot leave a private chat' });

    chat.members = chat.members.filter((m) => m.toString() !== req.user._id.toString());
    chat.admins = chat.admins.filter((a) => a.toString() !== req.user._id.toString());
    if (chat.members.length === 0) {
      await chat.deleteOne();
      return res.json({ message: 'Group deleted (no members left)' });
    }
    if (chat.admins.length === 0) chat.admins = [chat.members[0]];
    await chat.save();
    res.json({ message: 'Left chat' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to leave chat' });
  }
});

module.exports = router;
