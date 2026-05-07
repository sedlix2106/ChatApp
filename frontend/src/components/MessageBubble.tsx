import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Modal, Pressable } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Message, Reaction } from '../types';

interface Props {
  message: Message;
  isMine: boolean;
  currentUserId: string;
  onLongPress: () => void;
  onReact: (emoji: string) => void;
}

const REACTION_EMOJIS = ['❤️', '👍', '😂', '😮', '😢', '🔥'];

const formatTime = (dateStr: string) =>
  new Date(dateStr).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });

const formatFileSize = (bytes: number | null) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export default function MessageBubble({ message, isMine, currentUserId, onLongPress, onReact }: Props) {
  const { colors } = useTheme();
  const [showPicker, setShowPicker] = useState(false);

  if (message.isDeleted) {
    return (
      <View style={[styles.row, isMine && styles.rowMine]}>
        <View style={[styles.bubble, { backgroundColor: colors.bubbleOther }, styles.bubbleDeleted]}>
          <Text style={{ color: colors.textSecondary, fontStyle: 'italic', fontSize: 14 }}>
            🚫 Сообщение удалено
          </Text>
        </View>
      </View>
    );
  }

  const bubbleBg = isMine ? colors.bubbleMine : colors.bubbleOther;
  const textColor = isMine ? colors.bubbleTextMine : colors.bubbleTextOther;
  const timeColor = isMine ? 'rgba(255,255,255,0.65)' : colors.textSecondary;

  const renderContent = () => {
    if (message.type === 'image' && message.fileUrl) {
      return (
        <Image source={{ uri: message.fileUrl }} style={styles.mediaImage} resizeMode="cover" />
      );
    }
    if (message.type === 'audio') {
      return (
        <View style={styles.audioContainer}>
          <Text style={styles.audioIcon}>🎵</Text>
          <View style={styles.audioWave}>
            {Array.from({ length: 18 }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.audioBar,
                  { backgroundColor: isMine ? 'rgba(255,255,255,0.7)' : colors.primary, height: 4 + Math.random() * 14 },
                ]}
              />
            ))}
          </View>
          {message.duration ? (
            <Text style={[styles.audioDuration, { color: timeColor }]}>
              {Math.floor(message.duration / 60)}:{String(Math.floor(message.duration % 60)).padStart(2, '0')}
            </Text>
          ) : null}
        </View>
      );
    }
    if (message.type !== 'text') {
      const icons: Record<string, string> = { video: '📹', file: '📎' };
      return (
        <View style={styles.fileContainer}>
          <Text style={styles.fileIcon}>{icons[message.type] || '📎'}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.fileName, { color: textColor }]} numberOfLines={2}>
              {message.fileName || message.type}
            </Text>
            <Text style={[styles.fileSize, { color: timeColor }]}>{formatFileSize(message.fileSize)}</Text>
          </View>
        </View>
      );
    }
    return <Text style={[styles.text, { color: textColor }]}>{message.content}</Text>;
  };

  const handleLongPress = () => {
    setShowPicker(true);
  };

  const renderReactions = () => {
    if (!message.reactions?.length) return null;
    return (
      <View style={[styles.reactionsRow, isMine && { justifyContent: 'flex-end' }]}>
        {message.reactions.map((r: Reaction) => {
          const mine = r.users.includes(currentUserId);
          return (
            <TouchableOpacity
              key={r.emoji}
              style={[styles.reactionChip, mine && { borderColor: colors.primary, borderWidth: 1.5 }]}
              onPress={() => onReact(r.emoji)}
            >
              <Text style={styles.reactionEmoji}>{r.emoji}</Text>
              {r.users.length > 1 && (
                <Text style={styles.reactionCount}>{r.users.length}</Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  return (
    <>
      <View style={[styles.row, isMine && styles.rowMine]}>
        {!isMine && (
          <View style={[styles.avatarSmall, { backgroundColor: colors.primary }]}>
            <Text style={styles.avatarLetter}>{(message.sender.username || '?')[0].toUpperCase()}</Text>
          </View>
        )}
        <View style={{ maxWidth: '75%' }}>
          <TouchableOpacity
            style={[styles.bubble, { backgroundColor: bubbleBg }]}
            onLongPress={handleLongPress}
            activeOpacity={0.85}
          >
            {!isMine && (
              <Text style={[styles.senderName, { color: colors.primary }]}>{message.sender.username}</Text>
            )}
            {message.replyTo && (
              <View style={[
                styles.replyBox,
                { borderLeftColor: isMine ? 'rgba(255,255,255,0.5)' : colors.primary, backgroundColor: isMine ? 'rgba(0,0,0,0.1)' : 'rgba(0,0,0,0.05)' }
              ]}>
                <Text style={[styles.replyAuthor, { color: isMine ? 'rgba(255,255,255,0.8)' : colors.primary }]}>
                  {(message.replyTo as any).sender?.username || 'Сообщение'}
                </Text>
                <Text style={[styles.replyText, { color: isMine ? 'rgba(255,255,255,0.7)' : colors.textSecondary }]} numberOfLines={1}>
                  {(message.replyTo as any).content || '[медиа]'}
                </Text>
              </View>
            )}
            {renderContent()}
            <Text style={[styles.time, { color: timeColor }]}>{formatTime(message.createdAt)}</Text>
          </TouchableOpacity>
          {renderReactions()}
        </View>
      </View>

      <Modal visible={showPicker} transparent animationType="fade" onRequestClose={() => setShowPicker(false)}>
        <Pressable style={styles.pickerOverlay} onPress={() => setShowPicker(false)}>
          <View style={[styles.pickerBox, { backgroundColor: colors.surface }]}>
            <View style={styles.pickerEmojis}>
              {REACTION_EMOJIS.map((emoji) => (
                <TouchableOpacity
                  key={emoji}
                  style={styles.pickerEmoji}
                  onPress={() => { setShowPicker(false); onReact(emoji); }}
                >
                  <Text style={styles.pickerEmojiText}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={styles.pickerLongPress} onPress={() => { setShowPicker(false); onLongPress(); }}>
              <Text style={[styles.pickerActions, { color: colors.text }]}>Ещё действия…</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', marginVertical: 2, paddingHorizontal: 12 },
  rowMine: { justifyContent: 'flex-end' },
  avatarSmall: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginRight: 6, alignSelf: 'flex-end', marginBottom: 4 },
  avatarLetter: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  bubble: { borderRadius: 18, padding: 10, paddingHorizontal: 14 },
  bubbleDeleted: { opacity: 0.6 },
  text: { fontSize: 15, lineHeight: 21 },
  senderName: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  time: { fontSize: 11, marginTop: 4, textAlign: 'right' },
  mediaImage: { width: 210, height: 210, borderRadius: 12 },
  audioContainer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  audioIcon: { fontSize: 20 },
  audioWave: { flexDirection: 'row', alignItems: 'center', gap: 2, flex: 1 },
  audioBar: { width: 3, borderRadius: 2 },
  audioDuration: { fontSize: 12, minWidth: 32 },
  fileContainer: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 220 },
  fileIcon: { fontSize: 28 },
  fileName: { fontSize: 14, fontWeight: '500' },
  fileSize: { fontSize: 11, marginTop: 2 },
  replyBox: { borderLeftWidth: 3, paddingLeft: 8, paddingVertical: 4, marginBottom: 6, borderRadius: 4 },
  replyAuthor: { fontSize: 11, fontWeight: '700', marginBottom: 2 },
  replyText: { fontSize: 12 },
  reactionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4, paddingHorizontal: 4 },
  reactionChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.06)', borderRadius: 12, paddingHorizontal: 7, paddingVertical: 3, gap: 3 },
  reactionEmoji: { fontSize: 15 },
  reactionCount: { fontSize: 12, color: '#666', fontWeight: '600' },
  pickerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
  pickerBox: { borderRadius: 20, padding: 16, width: 300, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 10 },
  pickerEmojis: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  pickerEmoji: { padding: 6 },
  pickerEmojiText: { fontSize: 30 },
  pickerLongPress: { paddingTop: 8, borderTopWidth: 0.5, borderTopColor: '#ccc', width: '100%', alignItems: 'center' },
  pickerActions: { fontSize: 14, paddingVertical: 4 },
});
