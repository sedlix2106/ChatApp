export interface User {
  _id: string;
  username: string;
  email: string;
  avatar: string | null;
  bio: string;
  isOnline: boolean;
  lastSeen: string;
}

export interface Reaction {
  emoji: string;
  users: string[];
}

export interface Message {
  _id: string;
  chat: string;
  sender: User;
  type: 'text' | 'image' | 'video' | 'audio' | 'file';
  content: string;
  fileUrl: string | null;
  fileName: string | null;
  fileSize: number | null;
  duration: number | null;
  readBy: string[];
  replyTo: Message | null;
  reactions: Reaction[];
  isDeleted: boolean;
  createdAt: string;
}

export interface Chat {
  _id: string;
  name: string | null;
  isGroup: boolean;
  avatar: string | null;
  members: User[];
  admins: string[];
  lastMessage: Message | null;
  createdAt: string;
  updatedAt: string;
  unreadCount?: number;
}

export type Theme = 'light' | 'dark';

export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  Main: undefined;
  Chat: { chat: Chat };
  Profile: { userId?: string };
  NewChat: undefined;
  CreateGroup: undefined;
  Call: {
    targetUser: User;
    callType: 'audio' | 'video';
    isIncoming?: boolean;
    offer?: RTCSessionDescriptionInit;
  };
};
