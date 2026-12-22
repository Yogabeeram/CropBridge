import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { connectSocket, disconnectSocket } from '../services/socket';

export const useSocketStatus = () => {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [socketId, setSocketId] = useState(null);
  const [lastAck, setLastAck] = useState(null);

  useEffect(() => {
    if (!user) {
      setConnected(false);
      setSocketId(null);
      return undefined;
    }

    const socket = connectSocket();
    if (!socket) {
      setConnected(false);
      setSocketId(null);
      return undefined;
    }

    const onConnect = () => {
      setConnected(true);
      setSocketId(socket.id);
    };

    const onDisconnect = () => {
      setConnected(false);
      setSocketId(null);
    };

    const onAck = (payload) => {
      setLastAck(payload);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connection:ack', onAck);

    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connection:ack', onAck);
      disconnectSocket();
    };
  }, [user]);

  return { connected, socketId, lastAck };
};
