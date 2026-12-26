import React, { useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Sidebar from './Sidebar';
import Header from './Header';
import MobileBottomNav from './MobileBottomNav';
import api from '../services/api';
import { useTheme } from '../context/ThemeContext';
import './layout.css';

export default function MainLayout() {
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('paynest_sidebar_collapsed') === 'true'
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const { setTheme } = useTheme();
  const queryClient = useQueryClient();
  const syncedThemeOnce = useRef(false);

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get('/settings')).data,
    retry: false,
  });

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/calendar/notifications')).data,
    retry: false,
    refetchInterval: 60000,
  });

  // Sync saved DB theme ONCE on initial login/load so it never fights user's instant toggle
  useEffect(() => {
    if (settingsData?.theme && !syncedThemeOnce.current) {
      syncedThemeOnce.current = true;
      setTheme(settingsData.theme);
    }
    if (typeof settingsData?.sidebar_collapsed === 'boolean') {
      setCollapsed(settingsData.sidebar_collapsed);
    }
  }, [settingsData?.theme, settingsData?.sidebar_collapsed, setTheme]);

  const toggleCollapse = async () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem('paynest_sidebar_collapsed', String(next));
    try {
      await api.put('/settings', { sidebar_collapsed: next });
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    } catch {
      // Keep local collapse preference even if network fails temporarily
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.put('/calendar/notifications/read-all');
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch {
      // silent
    }
  };

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        visibleItems={settingsData?.visible_sidebar_items}
      />
      <div className={`main-area ${collapsed ? 'sidebar-collapsed' : ''}`}>
        <Header
          onOpenMobileMenu={() => setMobileOpen(true)}
          unreadCount={notifData?.unread_count || 0}
          notifications={notifData?.items || []}
          onMarkAllRead={handleMarkAllRead}
          settingsData={settingsData}
        />
        <main className="main-content page-enter">
          <Outlet />
        </main>
      </div>
      <MobileBottomNav onOpenMore={() => setMobileOpen(true)} />
    </div>
  );
}
