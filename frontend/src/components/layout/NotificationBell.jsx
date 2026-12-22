import { Bell, Check, CheckCheck, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteNotification,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/api';
import { connectSocket, disconnectSocket } from '../../services/socket';

const formatTimestamp = (value) => {
  const date = new Date(value);
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

export function NotificationBell({ userId }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liveConnected, setLiveConnected] = useState(false);
  const [workingId, setWorkingId] = useState('');
  const seenIds = useRef(new Set());
  const liveNotifications = useRef(new Map());
  const hasConnectedBefore = useRef(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchNotifications({ page: 1, limit: 20 });
      const pageNotifications = response.data.notifications || [];
      const pageIds = new Set(pageNotifications.map((item) => item._id));
      const extraLiveNotifications = [...liveNotifications.current.values()].filter(
        (item) => !pageIds.has(item._id)
      );
      pageNotifications.forEach((item) => seenIds.current.add(item._id));
      setNotifications([...extraLiveNotifications, ...pageNotifications].slice(0, 20));
      setUnreadCount(
        response.data.unreadCount +
          extraLiveNotifications.filter((item) => !item.isRead).length
      );
    } catch (err) {
      setError(err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!userId) {
      setNotifications([]);
      setUnreadCount(0);
      setLiveConnected(false);
      setLoading(false);
      disconnectSocket();
      return undefined;
    }

    let active = true;
    seenIds.current = new Set();
    liveNotifications.current = new Map();
    hasConnectedBefore.current = false;
    setNotifications([]);
    setUnreadCount(0);
    setLoading(true);

    const socket = connectSocket();
    const onNotification = (notification) => {
      if (!active || !notification?._id) return;
      liveNotifications.current.set(notification._id, notification);
      if (seenIds.current.has(notification._id)) return;
      seenIds.current.add(notification._id);
      setNotifications((current) => [notification, ...current].slice(0, 20));
      if (!notification.isRead) {
        setUnreadCount((current) => current + 1);
      }
    };
    const onConnect = () => {
      setLiveConnected(true);
      if (hasConnectedBefore.current) {
        void loadNotifications();
      } else {
        hasConnectedBefore.current = true;
      }
    };
    const onDisconnect = () => setLiveConnected(false);

    socket?.on('notification:new', onNotification);
    socket?.on('connect', onConnect);
    socket?.on('disconnect', onDisconnect);
    socket?.on('connect_error', onDisconnect);
    if (socket?.connected) onConnect();
    void loadNotifications();

    return () => {
      active = false;
      socket?.off('notification:new', onNotification);
      socket?.off('connect', onConnect);
      socket?.off('disconnect', onDisconnect);
      socket?.off('connect_error', onDisconnect);
      disconnectSocket();
    };
  }, [loadNotifications, userId]);

  const handleMarkRead = async (notification) => {
    if (notification.isRead) return;
    setWorkingId(notification._id);
    setError('');
    try {
      const response = await markNotificationRead(notification._id);
      const updated = response.data.notification;
      setNotifications((current) =>
        current.map((item) => (item._id === updated._id ? updated : item))
      );
      liveNotifications.current.set(updated._id, updated);
      seenIds.current.add(updated._id);
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (err) {
      setError(err.message || 'Unable to mark notification as read.');
    } finally {
      setWorkingId('');
    }
  };

  const handleMarkAllRead = async () => {
    setWorkingId('all');
    setError('');
    try {
      await markAllNotificationsRead();
      const readAt = new Date().toISOString();
      setNotifications((current) =>
        current.map((item) => ({ ...item, isRead: true, readAt }))
      );
      liveNotifications.current = new Map(
        [...liveNotifications.current].map(([id, item]) => [
          id,
          { ...item, isRead: true, readAt },
        ])
      );
      setUnreadCount(0);
    } catch (err) {
      setError(err.message || 'Unable to mark notifications as read.');
    } finally {
      setWorkingId('');
    }
  };

  const handleDelete = async (notification) => {
    setWorkingId(notification._id);
    setError('');
    try {
      await deleteNotification(notification._id);
      setNotifications((current) =>
        current.filter((item) => item._id !== notification._id)
      );
      liveNotifications.current.delete(notification._id);
      if (!notification.isRead) {
        setUnreadCount((current) => Math.max(0, current - 1));
      }
    } catch (err) {
      setError(err.message || 'Unable to delete notification.');
    } finally {
      setWorkingId('');
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#14532D] transition-colors hover:bg-[#F0FDF4]"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-5 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          aria-label="Notifications"
          className="fixed top-[4.75rem] right-4 left-4 z-50 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl sm:absolute sm:top-full sm:right-0 sm:left-auto sm:mt-2 sm:w-[min(90vw,24rem)]"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
            <div>
              <h2 className="font-display font-bold text-[#1F2937]">Notifications</h2>
              <p className="text-xs text-gray-500">
                {liveConnected ? 'Live updates on' : 'Live updates reconnecting'}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={workingId === 'all'}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4] disabled:opacity-50"
                >
                  <CheckCheck className="h-4 w-4" />
                  Read all
                </button>
              )}
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mx-3 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
              {!notifications.length && (
                <button
                  type="button"
                  onClick={() => void loadNotifications()}
                  className="ml-2 font-semibold underline"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div className="max-h-[min(65vh,28rem)] overflow-y-auto">
            {loading ? (
              <p className="px-5 py-10 text-center text-sm text-gray-500">
                Loading notifications…
              </p>
            ) : notifications.length ? (
              <ul className="divide-y divide-[#E5E7EB]">
                {notifications.map((notification) => (
                  <li
                    key={notification._id}
                    className={`flex gap-3 px-4 py-3 ${
                      notification.isRead ? 'bg-white' : 'bg-[#F0FDF4]/60'
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        notification.isRead ? 'bg-transparent' : 'bg-[#15803D]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#1F2937]">
                        {notification.title}
                      </p>
                      <p className="mt-0.5 text-sm leading-5 text-gray-600">
                        {notification.message}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {formatTimestamp(notification.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-start gap-1">
                      {!notification.isRead && (
                        <button
                          type="button"
                          aria-label="Mark as read"
                          onClick={() => void handleMarkRead(notification)}
                          disabled={workingId === notification._id}
                          className="rounded-lg p-1.5 text-[#15803D] hover:bg-[#DCFCE7] disabled:opacity-50"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label="Delete notification"
                        onClick={() => void handleDelete(notification)}
                        disabled={workingId === notification._id}
                        className="rounded-lg p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-5 py-10 text-center">
                <Bell className="mx-auto h-7 w-7 text-gray-300" />
                <p className="mt-2 font-semibold text-[#1F2937]">You’re all caught up</p>
                <p className="mt-1 text-sm text-gray-500">New marketplace updates will appear here.</p>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
