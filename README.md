# ChatApp

Полноценное мобильное приложение для общения на React Native + Node.js.

## Стек технологий

| Слой | Технологии |
|------|-----------|
| Frontend | React Native (Expo), Redux Toolkit, React Navigation |
| Backend | Node.js, Express, Socket.io, MongoDB |
| Реалтайм | WebSocket (Socket.io) |
| Звонки | WebRTC (react-native-webrtc) |
| Аутентификация | JWT |

---

## Функции

- Регистрация и вход (валидация на клиенте и сервере)
- Личные чаты (1 на 1)
- Групповые чаты с ролью администратора
- Сообщения в реальном времени
- Отправка фото, видео, документов
- **Голосовые сообщения** (запись и отправка аудио)
- **Голосовые и видеозвонки** (WebRTC)
- **Реакции на сообщения** (❤️ 👍 😂 😮 😢 🔥)
- **Поиск по сообщениям** в чате
- **Счётчики непрочитанных** сообщений
- **Тёмная тема** (автоматическая + ручное переключение)
- Удаление сообщений (синхронно у всех участников)
- Ответ на сообщения
- Индикатор набора текста
- Статус онлайн / был(а) в сети
- Редактирование профиля и аватара
- Поиск пользователей

---

## Требования

- **Node.js** 18+
- **MongoDB** (локально или [Atlas](https://cloud.mongodb.com))
- **Expo CLI**: `npm install -g expo-cli`
- **Expo Go** на телефоне ИЛИ Android Studio (эмулятор)

---

## Запуск

### 1. Бэкенд

```bash
cd backend
npm install
cp .env.example .env
# Заполните .env:
#   MONGODB_URI=mongodb://localhost:27017/chatapp
#   JWT_SECRET=придумайте_длинный_секрет
npm run dev
```

Сервер запустится на `http://localhost:5000`

### 2. Фронтенд

```bash
cd frontend
npm install
npx expo start
```

- Нажмите `a` для Android-эмулятора
- Отсканируйте QR через **Expo Go** для физического устройства

### Важно: IP сервера

В `frontend/src/services/api.ts` в режиме разработки используется:

| Устройство | IP |
|-----------|-----|
| Android эмулятор | `http://10.0.2.2:5000` (по умолчанию) |
| Физический телефон (Wi-Fi) | `http://192.168.1.XXX:5000` |
| iOS симулятор | `http://localhost:5000` |

Измените `API_URL` в `api.ts` под своё окружение.

---

## Структура проекта

```
ChatApp/
├── backend/
│   ├── server.js                # Express + Socket.io сервер
│   ├── .env.example
│   └── src/
│       ├── config/db.js         # MongoDB подключение
│       ├── middleware/auth.js   # JWT middleware
│       ├── models/
│       │   ├── User.js
│       │   ├── Chat.js
│       │   └── Message.js      # Поддержка реакций
│       ├── routes/
│       │   ├── auth.js          # Регистрация / вход
│       │   ├── users.js         # Профиль, поиск
│       │   ├── chats.js         # Управление чатами
│       │   └── messages.js     # Сообщения, поиск, загрузка файлов
│       └── socket/index.js     # Реалтайм: чат, реакции, WebRTC
│
└── frontend/
    ├── App.tsx
    └── src/
        ├── context/
        │   └── ThemeContext.tsx  # Тёмная / светлая тема
        ├── navigation/           # React Navigation
        ├── screens/
        │   ├── LoginScreen.tsx
        │   ├── RegisterScreen.tsx
        │   ├── ChatListScreen.tsx
        │   ├── ChatScreen.tsx    # Голос, поиск, реакции
        │   ├── ProfileScreen.tsx # Тема, аватар
        │   ├── NewChatScreen.tsx
        │   ├── CreateGroupScreen.tsx
        │   └── CallScreen.tsx    # WebRTC звонки
        ├── components/
        │   ├── MessageBubble.tsx # Реакции, аудио, ответы
        │   └── ChatListItem.tsx  # Бейджи непрочитанных
        ├── services/
        │   ├── api.ts
        │   └── socket.ts
        ├── store/                # Redux Toolkit
        └── types/index.ts
```

---

## Исправленные баги

- MongoDB `$size` запрос (личные чаты не находились)
- Утечки памяти слушателей Socket.io
- JWT secret fallback `'secret'` удалён
- Удаление сообщений теперь синхронизируется у всех
- Стили reply-box для входящих/исходящих сообщений
- Типизация dispatch в CreateGroupScreen
- URL аватаров (относительный → абсолютный)
- Валидация файлов по MIME + расширению
- Rate limiting на API и auth эндпоинтах
- Индексы MongoDB для производительности
- Группа удаляется когда выходит последний участник
- Невозможно создать чат с самим собой
