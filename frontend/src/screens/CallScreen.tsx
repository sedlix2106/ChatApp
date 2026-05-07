import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Alert, SafeAreaView,
} from 'react-native';
import { RTCPeerConnection, RTCIceCandidate, RTCSessionDescription, mediaDevices } from 'react-native-webrtc';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { getSocket } from '../services/socket';
import { RootStackParamList } from '../types';
import { useSelector } from 'react-redux';
import { RootState } from '../store';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'Call'>;
  route: RouteProp<RootStackParamList, 'Call'>;
};

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

type CallStatus = 'calling' | 'incoming' | 'connected' | 'ended';

export default function CallScreen({ navigation, route }: Props) {
  const { targetUser, callType, isIncoming, offer } = route.params;
  const { user } = useSelector((s: RootState) => s.auth);
  const [status, setStatus] = useState<CallStatus>(isIncoming ? 'incoming' : 'calling');
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [duration, setDuration] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setup();
    return () => cleanup();
  }, []);

  useEffect(() => {
    if (status === 'connected') {
      timerRef.current = setInterval(() => setDuration((d) => d + 1), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
  }, [status]);

  const setup = async () => {
    const socket = getSocket();
    if (!socket) return;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    try {
      const stream = await mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'video',
      });
      localStreamRef.current = stream;
      stream.getTracks().forEach((track: any) => pc.addTrack(track, stream));
    } catch {
      Alert.alert('Нет доступа к камере/микрофону');
      navigation.goBack();
      return;
    }

    pc.onicecandidate = ({ candidate }: any) => {
      if (candidate) {
        socket.emit('call:ice-candidate', { targetUserId: targetUser._id, candidate });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setStatus('connected');
      if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) endCall();
    };

    socket.on('call:answer', async ({ answer }: any) => {
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      setStatus('connected');
    });

    socket.on('call:ice-candidate', async ({ candidate }: any) => {
      try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch {}
    });

    socket.on('call:end', endCall);
    socket.on('call:rejected', () => {
      Alert.alert('Звонок отклонён');
      cleanup();
      navigation.goBack();
    });

    if (isIncoming && offer) {
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
    } else {
      const offerSdp = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: callType === 'video' });
      await pc.setLocalDescription(offerSdp);
      socket.emit('call:offer', {
        targetUserId: targetUser._id,
        offer: offerSdp,
        callType,
      });
    }
  };

  const accept = async () => {
    const pc = pcRef.current;
    if (!pc) return;
    setStatus('connected');
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    getSocket()?.emit('call:answer', { targetUserId: targetUser._id, answer });
  };

  const reject = () => {
    getSocket()?.emit('call:reject', { targetUserId: targetUser._id });
    cleanup();
    navigation.goBack();
  };

  const endCall = () => {
    setStatus('ended');
    getSocket()?.emit('call:end', { targetUserId: targetUser._id });
    cleanup();
    navigation.goBack();
  };

  const cleanup = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    localStreamRef.current?.getTracks().forEach((t: any) => t.stop());
    pcRef.current?.close();
    pcRef.current = null;
    const socket = getSocket();
    socket?.off('call:answer');
    socket?.off('call:ice-candidate');
    socket?.off('call:end');
    socket?.off('call:rejected');
  };

  const toggleMute = () => {
    localStreamRef.current?.getAudioTracks().forEach((t: any) => { t.enabled = muted; });
    setMuted(!muted);
  };

  const toggleCamera = () => {
    localStreamRef.current?.getVideoTracks().forEach((t: any) => { t.enabled = cameraOff; });
    setCameraOff(!cameraOff);
  };

  const formatDuration = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const statusText = {
    calling: 'Вызов...',
    incoming: `Входящий ${callType === 'video' ? 'видео' : 'голосовой'} звонок`,
    connected: formatDuration(duration),
    ended: 'Звонок завершён',
  }[status];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarLetter}>{targetUser.username[0].toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{targetUser.username}</Text>
        <Text style={styles.status}>{statusText}</Text>
      </View>

      <View style={styles.controls}>
        {status === 'incoming' ? (
          <>
            <TouchableOpacity style={[styles.btn, styles.reject]} onPress={reject}>
              <Text style={styles.btnIcon}>✕</Text>
              <Text style={styles.btnLabel}>Отклонить</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.accept]} onPress={accept}>
              <Text style={styles.btnIcon}>📞</Text>
              <Text style={styles.btnLabel}>Принять</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TouchableOpacity style={[styles.btn, muted && styles.btnActive]} onPress={toggleMute}>
              <Text style={styles.btnIcon}>{muted ? '🔇' : '🎙️'}</Text>
              <Text style={styles.btnLabel}>{muted ? 'Включить' : 'Микрофон'}</Text>
            </TouchableOpacity>
            {callType === 'video' && (
              <TouchableOpacity style={[styles.btn, cameraOff && styles.btnActive]} onPress={toggleCamera}>
                <Text style={styles.btnIcon}>{cameraOff ? '📷' : '📹'}</Text>
                <Text style={styles.btnLabel}>{cameraOff ? 'Включить' : 'Камера'}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[styles.btn, styles.reject]} onPress={endCall}>
              <Text style={styles.btnIcon}>📵</Text>
              <Text style={styles.btnLabel}>Завершить</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a2e', justifyContent: 'space-between' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatarCircle: { width: 120, height: 120, borderRadius: 60, backgroundColor: '#0a7ea4', justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  avatarLetter: { color: '#fff', fontSize: 48, fontWeight: 'bold' },
  name: { fontSize: 28, fontWeight: 'bold', color: '#fff', marginBottom: 8 },
  status: { fontSize: 16, color: 'rgba(255,255,255,0.7)' },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 20, padding: 40 },
  btn: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 40, padding: 16, minWidth: 80 },
  btnActive: { backgroundColor: 'rgba(255,255,255,0.3)' },
  reject: { backgroundColor: '#ef4444' },
  accept: { backgroundColor: '#22c55e' },
  btnIcon: { fontSize: 28, marginBottom: 4 },
  btnLabel: { color: '#fff', fontSize: 11 },
});
