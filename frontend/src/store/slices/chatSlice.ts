import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { chatAPI, messageAPI } from '../../services/api';
import { Chat, Message, Reaction } from '../../types';

interface ChatState {
  chats: Chat[];
  messages: Record<string, Message[]>;
  typingUsers: Record<string, string[]>;
  unreadCounts: Record<string, number>;
  loading: boolean;
}

const initialState: ChatState = {
  chats: [],
  messages: {},
  typingUsers: {},
  unreadCounts: {},
  loading: false,
};

export const fetchChats = createAsyncThunk('chats/fetchAll', async () => {
  const { data } = await chatAPI.getChats();
  return data as Chat[];
});

export const fetchMessages = createAsyncThunk(
  'chats/fetchMessages',
  async ({ chatId, page }: { chatId: string; page?: number }) => {
    const { data } = await messageAPI.getMessages(chatId, page);
    return { chatId, messages: data as Message[], page: page || 1 };
  }
);

const chatSlice = createSlice({
  name: 'chats',
  initialState,
  reducers: {
    addMessage: (state, action: PayloadAction<{ message: Message; currentUserId: string }>) => {
      const { message: msg, currentUserId } = action.payload;
      if (!state.messages[msg.chat]) state.messages[msg.chat] = [];
      const exists = state.messages[msg.chat].some((m) => m._id === msg._id);
      if (!exists) state.messages[msg.chat].push(msg);

      const chatIndex = state.chats.findIndex((c) => c._id === msg.chat);
      if (chatIndex !== -1) {
        state.chats[chatIndex].lastMessage = msg;
        if (msg.sender._id !== currentUserId) {
          state.unreadCounts[msg.chat] = (state.unreadCounts[msg.chat] || 0) + 1;
        }
        const chat = state.chats.splice(chatIndex, 1)[0];
        state.chats.unshift(chat);
      }
    },

    addChat: (state, action: PayloadAction<Chat>) => {
      const exists = state.chats.some((c) => c._id === action.payload._id);
      if (!exists) state.chats.unshift(action.payload);
    },

    markChatRead: (state, action: PayloadAction<string>) => {
      state.unreadCounts[action.payload] = 0;
    },

    setTyping: (state, action: PayloadAction<{ chatId: string; userId: string; typing: boolean; username: string }>) => {
      const { chatId, userId, typing } = action.payload;
      if (!state.typingUsers[chatId]) state.typingUsers[chatId] = [];
      if (typing) {
        if (!state.typingUsers[chatId].includes(userId))
          state.typingUsers[chatId].push(userId);
      } else {
        state.typingUsers[chatId] = state.typingUsers[chatId].filter((id) => id !== userId);
      }
    },

    updateUserOnlineStatus: (state, action: PayloadAction<{ userId: string; isOnline: boolean; lastSeen?: string }>) => {
      const { userId, isOnline, lastSeen } = action.payload;
      state.chats.forEach((chat) => {
        chat.members.forEach((member) => {
          if (member._id === userId) {
            member.isOnline = isOnline;
            if (lastSeen) member.lastSeen = lastSeen;
          }
        });
      });
    },

    deleteMessage: (state, action: PayloadAction<{ chatId: string; messageId: string }>) => {
      const { chatId, messageId } = action.payload;
      if (state.messages[chatId]) {
        const msg = state.messages[chatId].find((m) => m._id === messageId);
        if (msg) {
          msg.isDeleted = true;
          msg.content = '';
          msg.fileUrl = null;
        }
      }
    },

    updateReactions: (state, action: PayloadAction<{ chatId: string; messageId: string; reactions: Reaction[] }>) => {
      const { chatId, messageId, reactions } = action.payload;
      if (state.messages[chatId]) {
        const msg = state.messages[chatId].find((m) => m._id === messageId);
        if (msg) msg.reactions = reactions;
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchChats.pending, (state) => { state.loading = true; })
      .addCase(fetchChats.fulfilled, (state, action) => {
        state.chats = action.payload;
        state.loading = false;
      })
      .addCase(fetchChats.rejected, (state) => { state.loading = false; })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        const { chatId, messages, page } = action.payload;
        if (page === 1) {
          state.messages[chatId] = messages;
        } else {
          state.messages[chatId] = [...messages, ...(state.messages[chatId] || [])];
        }
      });
  },
});

export const {
  addMessage, addChat, markChatRead, setTyping,
  updateUserOnlineStatus, deleteMessage, updateReactions,
} = chatSlice.actions;

export default chatSlice.reducer;
