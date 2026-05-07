import React, { useState } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  StyleSheet, SafeAreaView, ActivityIndicator, Image,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { addChat } from '../store/slices/chatSlice';
import { userAPI, chatAPI, API_URL } from '../services/api';
import { useTheme } from '../context/ThemeContext';
import { User, RootStackParamList } from '../types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function NewChatScreen() {
  const navigation = useNavigation<Nav>();
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [searching, setSearching] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);

  const search = async (q: string) => {
    setQuery(q);
    if (q.trim().length < 2) { setUsers([]); return; }
    setSearching(true);
    try {
      const { data } = await userAPI.searchUsers(q.trim());
      setUsers(data);
    } catch {
      setUsers([]);
    } finally {
      setSearching(false);
    }
  };

  const openChat = async (user: User) => {
    setOpening(user._id);
    try {
      const { data } = await chatAPI.createPrivate(user._id);
      dispatch(addChat(data));
      navigation.navigate('Chat', { chat: data });
    } catch {
    } finally {
      setOpening(null);
    }
  };

  const resolveAvatar = (avatar: string | null) => {
    if (!avatar) return null;
    return avatar.startsWith('http') ? avatar : `${API_URL}${avatar}`;
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={[styles.back, { color: colors.primary }]}>← Назад</Text>
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Новый чат</Text>
        <TouchableOpacity onPress={() => navigation.navigate('CreateGroup')}>
          <Text style={[styles.groupBtn, { color: colors.primary }]}>Группа</Text>
        </TouchableOpacity>
      </View>

      <TextInput
        style={[styles.search, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
        placeholder="Поиск по имени или email…"
        placeholderTextColor={colors.placeholder}
        value={query}
        onChangeText={search}
        autoFocus
      />

      {searching && <ActivityIndicator style={{ marginTop: 20 }} color={colors.primary} />}

      <FlatList
        data={users}
        keyExtractor={(item) => item._id}
        renderItem={({ item }) => {
          const avatarUri = resolveAvatar(item.avatar);
          return (
            <TouchableOpacity
              style={[styles.userRow, { borderBottomColor: colors.border }]}
              onPress={() => openChat(item)}
              disabled={opening === item._id}
            >
              <View style={styles.avatarWrap}>
                {avatarUri ? (
                  <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
                ) : (
                  <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
                    <Text style={styles.avatarLetter}>{item.username[0].toUpperCase()}</Text>
                  </View>
                )}
                {item.isOnline && <View style={styles.onlineDot} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.username, { color: colors.text }]}>{item.username}</Text>
                <Text style={[styles.email, { color: colors.textSecondary }]}>{item.email}</Text>
              </View>
              {opening === item._id
                ? <ActivityIndicator size="small" color={colors.primary} />
                : <Text style={[styles.arrow, { color: colors.textSecondary }]}>›</Text>
              }
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          query.length >= 2 && !searching ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>Пользователи не найдены</Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderBottomWidth: 0.5 },
  back: { fontSize: 15 },
  title: { fontSize: 18, fontWeight: '600' },
  groupBtn: { fontSize: 15, fontWeight: '600' },
  search: { margin: 12, borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 15 },
  userRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: 0.5 },
  avatarWrap: { position: 'relative', marginRight: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23, justifyContent: 'center', alignItems: 'center' },
  avatarImg: { width: 46, height: 46, borderRadius: 23 },
  avatarLetter: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  onlineDot: { position: 'absolute', bottom: 1, right: 1, width: 11, height: 11, borderRadius: 6, backgroundColor: '#22c55e', borderWidth: 2, borderColor: '#fff' },
  username: { fontSize: 16, fontWeight: '600' },
  email: { fontSize: 13, marginTop: 2 },
  arrow: { fontSize: 22 },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 15 },
});
