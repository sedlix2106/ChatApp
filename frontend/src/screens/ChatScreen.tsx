import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, FlatList, TextInput, TouchableOpacity, StyleSheet,
  SafeAreaView, KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
} from 'react-native';
import { Audio } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import { Socket } from 'socket.io-client';
import { AppDispatch, RootState } from '../store';
import { fetchMessages, addMessage, deleteMessage, updateReactions, markChatRead, setTyping } from '../store/slices/chatSlice';
import { getSocket } from '../services/socket';
import { messageAPI } from '../services/api';
import { useTheme } from '../context/ThemeContext';
import MessageBubble from '../components/MessageBubble';
import { Message, RootStackParamList, User } from '../types';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'Chat'>;
  route: RouteProp<RootStackParamList, 'Chat'>;
};

export default function ChatScreen({ navigation, route }: Props) {
  const { chat } = route.params;
  const dispatch = useDispatch<AppDispatch>();
  const messages = useSelector((s: RootState) => s.chats.messages[chat._id] || []);
  const typingUsers = useSelector((s: RootState) => s.chats.typingUsers[chat._id] || []);
  const { user } = useSelector((s: RootState) => s.auth);
  const { colors } = useTheme();

  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [searchMode, setSearchMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Message[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);

  const flatListRef = useRef<FlatList>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const isMounted = useRef(true);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const recordingTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const otherUser: User | null = !chat.isGroup
    ? (chat.members.find((m) => m._id !== user?._id) || null)
    : null;

  useEffect(() => {
    dispatch(fetchMessages({ chatId: chat._id }));
    dispatch(markChatRead(chat._id));
    setupSocketListeners();

    return () => {
      isMounted.current = false;
      const socket = socketRef.current;
      if (socket) {
        socket.off('message:new');
        socket.off('message:deleted');
        socket.off('message:reaction');
        socket.off('message:read');
        socket.off('typing:start');
        socket.off('typing:stop');
      }
      if (typingTimer.current) clearTimeout(typingTimer.current);
      stopRecording(true);
    };
  }, [chat._id]);

  const setupSocketListeners = () => {
    const socket = getSocket();
    if (!socket) return;
    socketRef.current = socket;

    socket.emit('message:read', { chatId: chat._id });

    socket.on('message:new', (msg: Message) => {
      if (!isMounted.current || msg.chat !== chat._id) return;
      dispatch(addMessage({ message: msg, currentUserId: user!._id }));
      socket.emit('message:read', { chatId: chat._id });
    });

    socket.on('message:deleted', ({ messageId, chatId }: { messageId: string; chatId: string }) => {
      if (!isMounted.current || chatId !== chat._id) return;
      dispatch(deleteMessage({ chatId, messageId }));
    });

    socket.on('message:reaction', ({ chatId, messageId, reactions }: any) => {
      if (!isMounted.current || chatId !== chat._id) return;
      dispatch(updateReactions({ chatId, messageId, reactions }));
    });
  };

  const sendMessage = () => {
    const content = text.trim();
    if (!content) return;
    const socket = getSocket();
    if (!socket) return;

    socket.emit('message:send', {
      chatId: chat._id,
      content,
      type: 'text',
      replyTo: replyTo?._id || null,
    });

    setText('');
    setReplyTo(null);
    stopTyping();
  };

  const startTyping = () => {
    getSocket()?.emit('typing:start', { chatId: chat._id });
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(stopTyping, 3000);
  };

  const stopTyping = () => {
    getSocket()?.emit('typing:stop', { chatId: chat._id });
    if (typingTimer.current) clearTimeout(typingTimer.current);
  };

  // ─── MEDIA & FILES ─────────────────────────────────────────────
  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return Alert.alert('Нет доступа к галерее');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      await uploadFile(asset.uri, asset.mimeType || 'image/jpeg', asset.fileName || 'media');
    }
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      await uploadFile(asset.uri, asset.mimeType || 'application/octet-stream', asset.name);
    }
  };

  const uploadFile = async (uri: string, mimeType: string, fileName: string) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', { uri, name: fileName, type: mimeType } as any);
      const { data } = await messageAPI.uploadFile(chat._id, formData);

      getSocket()?.emit('message:send', {
        chatId: chat._id,
        content: data.fileName || '',
        type: data.type,
        fileUrl: data.fileUrl,
        fileName: data.fileName,
        fileSize: data.fileSize,
        replyTo: replyTo?._id || null,
      });
      setReplyTo(null);
    } catch {
      Alert.alert('Ошибка', 'Не удалось загрузить файл');
    } finally {
      setUploading(false);
    }
  };

  // ─── VOICE RECORDING ──────────────────────────────────────────
  const startRecording = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') return Alert.alert('Нет доступа к микрофону');

      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      recordingRef.current = recording;
      setIsRecording(true);
      setRecordingDuration(0);
      recordingTimer.current = setInterval(() => setRecordingDuration((d) => d + 1), 1000);
    } catch {
      Alert.alert('Ошибка', 'Не удалось начать запись');
    }
  };

  const stopRecording = async (cancel = false) => {
    if (recordingTimer.current) clearInterval(recordingTimer.current);
    setIsRecording(false);
    setRecordingDuration(0);

    const recording = recordingRef.current;
    if (!recording) return;
    recordingRef.current = null;

    try {
      await recording.stopAndUnloadAsync();
      if (cancel) return;

      const uri = recording.getURI();
      if (!uri) return;

      const status = await recording.getStatusAsync();
      const duration = status.durationMillis ? status.durationMillis / 1000 : 0;

      setUploading(true);
      const formData = new FormData();
      formData.append('file', { uri, name: 'voice.m4a', type: 'audio/x-m4a' } as any);
      const { data } = await messageAPI.uploadFile(chat._id, formData);

      getSocket()?.emit('message:send', {
        chatId: chat._id,
        content: '',
        type: 'audio',
        fileUrl: data.fileUrl,
        fileName: data.fileName,
        fileSize: data.fileSize,
        duration,
      });
    } catch {
      Alert.alert('Ошибка', 'Не удалось отправить голосовое сообщение');
    } finally {
      setUploading(false);
    }
  };

  // ─── SEARCH ────────────────────────────────────────────────────
  const runSearch = async (q: string) => {
    setSearchQuery(q);
    if (q.trim().length < 2) { setSearchResults([]); return; }
    try {
      const { data } = await messageAPI.searchMessages(chat._id, q.trim());
      setSearchResults(data);
    } catch {
      setSearchResults([]);
    }
  };

  // ─── ACTIONS ───────────────────────────────────────────────────
  const onLongPressMessage = (msg: Message) => {
    const actions: any[] = [
      { text: 'Ответить', onPress: () => setReplyTo(msg) },
      ...(msg.sender._id === user?._id
        ? [{
          text: 'Удалить', style: 'destructive', onPress: () => {
            const socket = getSocket();
            socket?.emit('message:delete', { messageId: msg._id, chatId: chat._id }, (res: any) => {
              if (res?.error) Alert.alert('Ошибка', res.error);
            });
          },
        }]
        : []),
      { text: 'Отмена', style: 'cancel' },
    ];
    Alert.alert('', '', actions);
  };

  const onReact = (messageId: string, emoji: string) => {
    getSocket()?.emit('message:react', { messageId, chatId: chat._id, emoji });
  };

  const showAttachMenu = () => {
    Alert.alert('Прикрепить', '', [
      { text: 'Фото / Видео', onPress: pickImage },
      { text: 'Документ', onPress: pickDocument },
      { text: 'Отмена', style: 'cancel' },
    ]);
  };

  const startCall = (callType: 'audio' | 'video') => {
    if (!otherUser) return Alert.alert('Звонки доступны только в личных чатах');
    navigation.navigate('Call', { targetUser: otherUser, callType });
  };

  const chatName = chat.isGroup ? chat.name : otherUser?.username;
  const displayMessages = searchMode && searchQuery.length >= 2 ? searchResults : messages;
  const typingText = typingUsers.length > 0
    ? (typingUsers.length === 1 ? 'печатает…' : `${typingUsers.length} чел. печатают…`)
    : null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.surface }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.headerBg, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={[styles.backText, { color: colors.primary }]}>←</Text>
        </TouchableOpacity>
        {searchMode ? (
          <TextInput
            style={[styles.searchInput, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
            placeholder="Поиск в чате…"
            placeholderTextColor={colors.placeholder}
            value={searchQuery}
            onChangeText={runSearch}
            autoFocus
          />
        ) : (
          <View style={styles.headerInfo}>
            <Text style={[styles.headerName, { color: colors.text }]}>{chatName}</Text>
            <Text style={[styles.headerStatus, { color: typingText ? colors.primary : colors.textSecondary }]}>
              {typingText || (!chat.isGroup
                ? (otherUser?.isOnline ? '🟢 Онлайн' : 'Не в сети')
                : `${chat.members.length} участников`
              )}
            </Text>
          </View>
        )}
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={() => { setSearchMode(!searchMode); setSearchQuery(''); setSearchResults([]); }} style={styles.headerBtn}>
            <Text style={{ fontSize: 18 }}>{searchMode ? '✕' : '🔍'}</Text>
          </TouchableOpacity>
          {!searchMode && !chat.isGroup && (
            <>
              <TouchableOpacity onPress={() => startCall('audio')} style={styles.headerBtn}>
                <Text style={{ fontSize: 18 }}>📞</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => startCall('video')} style={styles.headerBtn}>
                <Text style={{ fontSize: 18 }}>📹</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <FlatList
          ref={flatListRef}
          data={displayMessages}
          keyExtractor={(item) => item._id}
          renderItem={({ item }) => (
            <MessageBubble
              message={item}
              isMine={item.sender._id === user?._id}
              currentUserId={user!._id}
              onLongPress={() => onLongPressMessage(item)}
              onReact={(emoji) => onReact(item._id, emoji)}
            />
          )}
          onContentSizeChange={() => !searchMode && flatListRef.current?.scrollToEnd({ animated: false })}
          contentContainerStyle={{ paddingVertical: 8 }}
          ListEmptyComponent={
            searchMode ? (
              <Text style={[styles.searchEmpty, { color: colors.textSecondary }]}>
                {searchQuery.length >= 2 ? 'Ничего не найдено' : 'Введите 2+ символа'}
              </Text>
            ) : null
          }
        />

        {/* Reply bar */}
        {replyTo && (
          <View style={[styles.replyBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.replyBarLabel, { color: colors.primary }]}>↩ Ответ</Text>
              <Text style={[styles.replyBarText, { color: colors.textSecondary }]} numberOfLines={1}>
                {replyTo.content || '[медиа]'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setReplyTo(null)} style={styles.replyClose}>
              <Text style={{ color: colors.textSecondary, fontSize: 18 }}>✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Input bar */}
        <View style={[styles.inputBar, { backgroundColor: colors.headerBg, borderTopColor: colors.border }]}>
          {isRecording ? (
            <>
              <View style={styles.recordingIndicator}>
                <View style={styles.recordingDot} />
                <Text style={[styles.recordingText, { color: colors.text }]}>
                  {Math.floor(recordingDuration / 60)}:{String(recordingDuration % 60).padStart(2, '0')}
                </Text>
              </View>
              <TouchableOpacity onPress={() => stopRecording(true)} style={styles.cancelRecord}>
                <Text style={{ color: '#ef4444', fontSize: 14 }}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => stopRecording(false)} style={[styles.sendBtn, { backgroundColor: '#22c55e' }]}>
                <Text style={styles.sendIcon}>✓</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity onPress={showAttachMenu} style={styles.attachBtn}>
                {uploading ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Text style={{ fontSize: 22 }}>📎</Text>
                )}
              </TouchableOpacity>
              <TextInput
                style={[styles.input, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
                placeholder="Сообщение…"
                placeholderTextColor={colors.placeholder}
                value={text}
                onChangeText={(v) => { setText(v); startTyping(); }}
                multiline
                maxLength={2000}
              />
              {text.trim() ? (
                <TouchableOpacity onPress={sendMessage} style={[styles.sendBtn, { backgroundColor: colors.primary }]}>
                  <Text style={styles.sendIcon}>➤</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity onPress={startRecording} style={[styles.sendBtn, { backgroundColor: colors.primary }]}>
                  <Text style={styles.sendIcon}>🎙</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 10, borderBottomWidth: 0.5 },
  backBtn: { padding: 4, marginRight: 6 },
  backText: { fontSize: 26 },
  headerInfo: { flex: 1 },
  headerName: { fontSize: 17, fontWeight: '600' },
  headerStatus: { fontSize: 12, marginTop: 1 },
  headerActions: { flexDirection: 'row' },
  headerBtn: { padding: 6 },
  searchInput: { flex: 1, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6, fontSize: 15 },
  searchEmpty: { textAlign: 'center', marginTop: 60, fontSize: 15 },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', padding: 8, borderTopWidth: 0.5 },
  attachBtn: { padding: 8 },
  input: { flex: 1, maxHeight: 120, minHeight: 40, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, fontSize: 15, marginHorizontal: 6 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  sendIcon: { color: '#fff', fontSize: 16 },
  replyBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: 0.5 },
  replyBarLabel: { fontSize: 12, fontWeight: '700', marginBottom: 2 },
  replyBarText: { fontSize: 13 },
  replyClose: { padding: 4, marginLeft: 8 },
  recordingIndicator: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  recordingDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#ef4444' },
  recordingText: { fontSize: 16, fontWeight: '600' },
  cancelRecord: { paddingHorizontal: 12, paddingVertical: 8 },
});
