import React, { useEffect, useRef } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  SafeAreaView, ActivityIndicator, RefreshControl,
} from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Socket } from 'socket.io-client';
import { AppDispatch, RootState } from '../store';
import { fetchChats, addMessage, addChat, setTyping, updateUserOnlineStatus } from '../store/slices/chatSlice';
import { connectSocket } from '../services/socket';
import { useTheme } from '../context/ThemeContext';
import ChatListItem from '../components/ChatListItem';
import { Chat, RootStackParamList } from '../types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function ChatListScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { chats, loading, unreadCounts } = useSelector((s: RootState) => s.chats);
  const { user } = useSelector((s: RootState) => s.auth);
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const socketRef = useRef<Socket | null>(null);
  const isMounted = useRef(true);

  useEffect(() => {
    dispatch(fetchChats());
    initSocket();

    return () => {
      isMounted.current = false;
      const socket = socketRef.current;
      if (socket) {
        socket.off('message:new');
        socket.off('chat:new');
        socket.off('typing:start');
        socket.off('typing:stop');
        socket.off('user:online');
        socket.off('call:incoming');
      }
    };
  }, []);

  const initSocket = async () => {
    const socket = await connectSocket();
    socketRef.current = socket;

    socket.on('message:new', (msg) => {
      if (!isMounted.current) return;
      dispatch(addMessage({ message: msg, currentUserId: user!._id }));
    });

    socket.on('chat:new', (chat) => {
      if (!isMounted.current) return;
      dispatch(addChat(chat));
    });

    socket.on('typing:start', ({ chatId, userId, username }) => {
      if (!isMounted.current) return;
      dispatch(setTyping({ chatId, userId, typing: true, username }));
    });

    socket.on('typing:stop', ({ chatId, userId }) => {
      if (!isMounted.current) return;
      dispatch(setTyping({ chatId, userId, typing: false, username: '' }));
    });

    socket.on('user:online', ({ userId, isOnline, lastSeen }) => {
      if (!isMounted.current) return;
      dispatch(updateUserOnlineStatus({ userId, isOnline, lastSeen }));
    });

    socket.on('call:incoming', ({ fromUser, offer, callType }) => {
      if (!isMounted.current) return;
      navigation.navigate('Call', { targetUser: fromUser, callType, isIncoming: true, offer });
    });
  };

  const renderItem = ({ item }: { item: Chat }) => (
    <ChatListItem
      chat={item}
      currentUserId={user!._id}
      unreadCount={unreadCounts[item._id] || 0}
      onPress={() => navigation.navigate('Chat', { chat: item })}
    />
  );

  const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.headerBg, borderBottomColor: colors.border }]}>
        <View>
          <Text style={[styles.title, { color: colors.text }]}>Чаты</Text>
          {totalUnread > 0 && (
            <Text style={[styles.unreadTotal, { color: colors.primary }]}>
              {totalUnread} непрочитанных
            </Text>
          )}
        </View>
        <TouchableOpacity
          style={[styles.newBtn, { backgroundColor: colors.primary }]}
          onPress={() => navigation.navigate('NewChat')}
        >
          <Text style={styles.newBtnText}>＋</Text>
        </TouchableOpacity>
      </View>

      {loading && chats.length === 0 ? (
        <ActivityIndicator style={{ flex: 1 }} color={colors.primary} />
      ) : (
        <FlatList
          data={chats}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={() => dispatch(fetchChats())}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>💬</Text>
              <Text style={[styles.emptyText, { color: colors.text }]}>Нет чатов</Text>
              <Text style={[styles.emptyHint, { color: colors.textSecondary }]}>
                Нажмите + чтобы начать разговор
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 0.5 },
  title: { fontSize: 24, fontWeight: 'bold' },
  unreadTotal: { fontSize: 12, marginTop: 2 },
  newBtn: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  newBtnText: { color: '#fff', fontSize: 20, lineHeight: 24 },
  empty: { alignItems: 'center', paddingTop: 80, gap: 8 },
  emptyIcon: { fontSize: 48 },
  emptyText: { fontSize: 18, fontWeight: '600' },
  emptyHint: { fontSize: 14 },
});
