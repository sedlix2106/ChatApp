import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Chat, User } from '../types';

interface Props {
  chat: Chat;
  currentUserId: string;
  unreadCount: number;
  onPress: () => void;
}

const getOtherUser = (chat: Chat, myId: string): User | null =>
  !chat.isGroup ? (chat.members.find((m) => m._id !== myId) || null) : null;

const formatTime = (dateStr?: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  if (diffMs < 86_400_000) return d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
  if (diffMs < 604_800_000) return d.toLocaleDateString('ru', { weekday: 'short' });
  return d.toLocaleDateString('ru', { day: '2-digit', month: '2-digit' });
};

export default function ChatListItem({ chat, currentUserId, unreadCount, onPress }: Props) {
  const { colors } = useTheme();
  const other = getOtherUser(chat, currentUserId);
  const name = chat.isGroup ? chat.name : other?.username;
  const avatar = chat.isGroup ? chat.avatar : other?.avatar;
  const isOnline = !chat.isGroup && other?.isOnline;

  const lastMsgPreview = () => {
    const lm = chat.lastMessage;
    if (!lm) return 'Нет сообщений';
    if (lm.isDeleted) return '🚫 Сообщение удалено';
    const typeEmoji: Record<string, string> = { image: '🖼', video: '📹', audio: '🎵', file: '📎' };
    if (lm.type !== 'text') return `${typeEmoji[lm.type] || '📎'} ${lm.fileName || lm.type}`;
    return lm.content.length > 45 ? lm.content.slice(0, 45) + '…' : lm.content;
  };

  return (
    <TouchableOpacity
      style={[styles.container, { backgroundColor: colors.background, borderBottomColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.avatarWrap}>
        {avatar ? (
          <Image source={{ uri: avatar }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Text style={styles.avatarLetter}>{(name || '?')[0].toUpperCase()}</Text>
          </View>
        )}
        {isOnline && <View style={styles.onlineDot} />}
      </View>

      <View style={styles.info}>
        <View style={styles.row}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{name || 'Чат'}</Text>
          <Text style={[styles.time, { color: colors.textSecondary }]}>
            {formatTime(chat.lastMessage?.createdAt || chat.updatedAt)}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.lastMsg, { color: colors.textSecondary }]} numberOfLines={1}>
            {lastMsgPreview()}
          </Text>
          {unreadCount > 0 && (
            <View style={[styles.badge, { backgroundColor: colors.primary }]}>
              <Text style={styles.badgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 0.5 },
  avatarWrap: { position: 'relative', marginRight: 12 },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  avatarLetter: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  onlineDot: { position: 'absolute', bottom: 2, right: 2, width: 12, height: 12, borderRadius: 6, backgroundColor: '#22c55e', borderWidth: 2, borderColor: '#fff' },
  info: { flex: 1, gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 16, fontWeight: '600', flex: 1 },
  time: { fontSize: 12, marginLeft: 8 },
  lastMsg: { fontSize: 14, flex: 1 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, justifyContent: 'center', alignItems: 'center', marginLeft: 8 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
