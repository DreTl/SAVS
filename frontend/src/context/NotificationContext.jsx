import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import NotificationContainer from '../components/NotificationContainer';

const NotificationContext = createContext(null);

let idCounter = 0;

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);

  const dismiss = useCallback((id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const notify = useCallback(({ type = 'success', title, message, duration = 5000 }) => {
    const id = ++idCounter;
    const normalizedTitle = title != null ? String(title).toLowerCase() : title;
    const normalizedMessage = message != null ? String(message).toLowerCase() : message;
    setNotifications((prev) => [...prev, {
      id, type, title: normalizedTitle, message: normalizedMessage,
    }]);
    if (duration > 0) {
      window.setTimeout(() => dismiss(id), duration);
    }
    return id;
  }, [dismiss]);

  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <NotificationContainer notifications={notifications} onDismiss={dismiss} />
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return ctx;
}
