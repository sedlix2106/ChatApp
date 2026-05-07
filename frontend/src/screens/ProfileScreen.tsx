import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  SafeAreaView, Image, Alert, ActivityIndicator, ScrollView, Switch,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { logout, updateUser } from '../store/slices/authSlice';
import { disconnectSocket } from '../services/socket';
import { userAPI, API_URL } from '../services/api';
import { useTheme } from '../context/ThemeContext';

const resolveAvatar = (avatar: string | null) => {
  if (!avatar) return null;
  if (avatar.startsWith('http')) return avatar;
  return `${API_URL}${avatar}`;
};

export default function ProfileScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { user } = useSelector((s: RootState) => s.auth);
  const { colors, isDark, toggle } = useTheme();
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);

  const saveProfile = async () => {
    if (!username.trim() || username.trim().length < 3)
      return Alert.alert('Ошибка', 'Имя должно быть не менее 3 символов');
    setSaving(true);
    try {
      const { data } = await userAPI.updateMe({ username: username.trim(), bio });
      dispatch(updateUser(data));
      Alert.alert('Готово', 'Профиль обновлён');
    } catch (err: any) {
      Alert.alert('Ошибка', err.response?.data?.message || 'Не удалось сохранить');
    } finally {
      setSaving(false);
    }
  };

  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return Alert.alert('Нет доступа к галерее');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const formData = new FormData();
      formData.append('avatar', {
        uri: result.assets[0].uri,
        name: 'avatar.jpg',
        type: 'image/jpeg',
      } as any);
      try {
        const { data } = await userAPI.uploadAvatar(formData);
        dispatch(updateUser(data));
      } catch {
        Alert.alert('Ошибка', 'Не удалось загрузить аватар');
      }
    }
  };

  const handleLogout = () => {
    Alert.alert('Выход', 'Вы уверены?', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Выйти', style: 'destructive', onPress: () => {
          disconnectSocket();
          dispatch(logout());
        },
      },
    ]);
  };

  const avatarUri = resolveAvatar(user?.avatar || null);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.text }]}>Профиль</Text>

        <TouchableOpacity style={styles.avatarWrap} onPress={pickAvatar}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
              <Text style={styles.avatarLetter}>{user?.username?.[0]?.toUpperCase() || '?'}</Text>
            </View>
          )}
          <View style={[styles.editBadge, { backgroundColor: colors.primary }]}>
            <Text style={styles.editBadgeText}>✏️</Text>
          </View>
        </TouchableOpacity>

        <Text style={[styles.label, { color: colors.textSecondary }]}>Имя пользователя</Text>
        <TextInput
          style={[styles.input, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
          value={username}
          onChangeText={setUsername}
          placeholder="username"
          placeholderTextColor={colors.placeholder}
          autoCapitalize="none"
        />

        <Text style={[styles.label, { color: colors.textSecondary }]}>О себе</Text>
        <TextInput
          style={[styles.input, styles.bioInput, { color: colors.text, backgroundColor: colors.inputBg, borderColor: colors.border }]}
          value={bio}
          onChangeText={setBio}
          placeholder="Расскажите о себе…"
          placeholderTextColor={colors.placeholder}
          multiline
          maxLength={200}
        />
        <Text style={[styles.charCount, { color: colors.textSecondary }]}>{bio.length}/200</Text>

        <Text style={[styles.emailText, { color: colors.textSecondary }]}>📧 {user?.email}</Text>

        {/* Dark mode toggle */}
        <View style={[styles.settingRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.settingLabel, { color: colors.text }]}>🌙 Тёмная тема</Text>
          <Switch
            value={isDark}
            onValueChange={toggle}
            trackColor={{ false: '#ccc', true: colors.primary }}
            thumbColor="#fff"
          />
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: colors.primary }]}
          onPress={saveProfile}
          disabled={saving}
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Сохранить</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>Выйти из аккаунта</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 24, alignItems: 'center' },
  title: { fontSize: 24, fontWeight: 'bold', alignSelf: 'flex-start', marginBottom: 24 },
  avatarWrap: { position: 'relative', marginBottom: 24 },
  avatar: { width: 100, height: 100, borderRadius: 50 },
  avatarLetter: { color: '#fff', fontSize: 40, fontWeight: 'bold' },
  editBadge: { position: 'absolute', bottom: 0, right: 0, borderRadius: 12, padding: 5 },
  editBadgeText: { fontSize: 12 },
  label: { alignSelf: 'flex-start', fontSize: 13, marginBottom: 6, marginTop: 14 },
  input: { width: '100%', borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15 },
  bioInput: { height: 80, textAlignVertical: 'top' },
  charCount: { alignSelf: 'flex-end', fontSize: 11, marginTop: 4 },
  emailText: { fontSize: 14, marginTop: 12, alignSelf: 'flex-start' },
  settingRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 12, padding: 14, marginTop: 20 },
  settingLabel: { fontSize: 15 },
  saveBtn: { width: '100%', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 20 },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  logoutBtn: { marginTop: 12, padding: 12 },
  logoutText: { color: '#ef4444', fontSize: 15 },
});
