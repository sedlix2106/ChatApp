import React, { useState } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  StyleSheet, SafeAreaView, ActivityIndicator, Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useDispatch } from 'react-redux';
import { AppDispatch } from '../store';
import { addChat } from '../store/slices/chatSlice';
import { userAPI, chatAPI } from '../services/api';
import { useTheme } from '../context/ThemeContext';
import { User, RootStackParamList } from '../types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function CreateGroupScreen() {
  const navigation = useNavigation<Nav>();
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const [groupName, setGroupName] = useState('');
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<User[]>([]);
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);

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

  const toggleUser = (user: User) => {
    setSelected((prev) =>
      prev.some((u) => u._id === user._id)
        ? prev.filter((u) => u._id !== user._id)
        : [...prev, user]
    );
  };

  const createGroup = async () => {
    if (!groupName.trim()) return Alert.alert('Ошибка', 'Введите название группы');
    if (selected.length < 2) return Alert.alert('Ошибка', 'Выберите хотя бы 2 участников');
    setCreating(true);
    try {
      const { data } = await chatAPI.createGroup(groupName.trim(), selected.map((u) => u._id));
      dispatch(addChat(data));
      navigation.navigate('Chat', { chat: data });
    } catch (err: any) {
      Alert.alert('Ошибка', err.response?.data?.message || 'Не удалось создать группу');
    } finally {
      setCreating(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={[styles.back, { color: colors.primary }]}>← Назад</Text>
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Новая группа</Text>
        <TouchableOpacity onPress={createGroup} disabled={creating}>
          {creating
            ? <ActivityIndicator size="small" color={colors.primary} />
            : <Text style={[styles.createBtn, { color: colors.primary }]}>Создать</Text>
          }
        </TouchableOpacity>
      </View>

      <TextInput
        style={[styles.nameInput, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
        placeholder="Название группы"
        placeholderTextColor={colors.placeholder}
        value={groupName}
        onChangeText={setGroupName}
        maxLength={60}
      />

      {selected.length > 0 && (
        <View style={styles.selectedBar}>
          {selected.map((u) => (
            <TouchableOpacity key={u._id} style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.primary }]} onPress={() => toggleUser(u)}>
              <Text style={[styles.chipText, { color: colors.primary }]}>{u.username} ✕</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <TextInput
        style={[styles.search, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
        placeholder="Поиск участников…"
        placeholderTextColor={colors.placeholder}
        value={query}
        onChangeText={search}
      />

      {searching && <ActivityIndicator color={colors.primary} style={{ marginTop: 8 }} />}

      <FlatList
        data={users}
        keyExtractor={(item) => item._id}
        renderItem={({ item }) => {
          const isSelected = selected.some((u) => u._id === item._id);
          return (
            <TouchableOpacity
              style={[styles.userRow, { borderBottomColor: colors.border }, isSelected && { backgroundColor: colors.surface }]}
              onPress={() => toggleUser(item)}
            >
              <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
                <Text style={styles.avatarLetter}>{item.username[0].toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.username, { color: colors.text }]}>{item.username}</Text>
                <Text style={[styles.email, { color: colors.textSecondary }]}>{item.email}</Text>
              </View>
              {isSelected && <Text style={[styles.check, { color: colors.primary }]}>✓</Text>}
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          query.length >= 2 && !searching
            ? <Text style={[styles.empty, { color: colors.textSecondary }]}>Пользователи не найдены</Text>
            : null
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
  createBtn: { fontSize: 15, fontWeight: '700' },
  nameInput: { margin: 12, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15 },
  selectedBar: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 6, marginBottom: 8 },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 13 },
  search: { marginHorizontal: 12, marginBottom: 8, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15 },
  userRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: 0.5 },
  avatar: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  avatarLetter: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  username: { fontSize: 16, fontWeight: '600' },
  email: { fontSize: 13, marginTop: 2 },
  check: { fontSize: 22, fontWeight: 'bold' },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 15 },
});
