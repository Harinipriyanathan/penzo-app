import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getStoredToken, setStoredToken } from '../services/api';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pendingRecoveryCodes, setPendingRecoveryCodes] = useState(null);
  const queryClient = useQueryClient();

  const loadUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await authService.me();
      setUser(me);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      queryClient.clear();
    };
    window.addEventListener('paynest:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('paynest:unauthorized', handleUnauthorized);
  }, [queryClient]);

  const login = async (credentials) => {
    const data = await authService.login(credentials);
    queryClient.clear();
    setUser(data.user);
    return data;
  };

  const register = async (payload) => {
    const data = await authService.register(payload);
    queryClient.clear();
    setUser(data.user);
    if (data.recovery_codes?.length) {
      setPendingRecoveryCodes(data.recovery_codes);
    }
    return data;
  };

  const logout = async () => {
    await authService.logout();
    setUser(null);
    setPendingRecoveryCodes(null);
    queryClient.clear();
  };

  const refreshUser = async () => {
    const me = await authService.me();
    setUser(me);
    return me;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshUser,
        pendingRecoveryCodes,
        clearPendingRecoveryCodes: () => setPendingRecoveryCodes(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
