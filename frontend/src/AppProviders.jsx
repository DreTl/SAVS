import { useEffect } from 'react';
import { NotificationProvider, useNotifications } from './context/NotificationContext';
import { bindNotifier } from './utils/alerts';

function NotificationBridge({ children }) {
  const { notify } = useNotifications();

  useEffect(() => {
    bindNotifier(notify);
    return () => bindNotifier(null);
  }, [notify]);

  return children;
}

export default function AppProviders({ children }) {
  return (
    <NotificationProvider>
      <NotificationBridge>{children}</NotificationBridge>
    </NotificationProvider>
  );
}
