import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { getAuthToken, setAuthToken, apiFetch } from '../utils/api';

interface AuthContextType {
  user: User | null;
  staffList: User[];
  token: string | null;
  login: (username: string, password: string) => Promise<boolean>;
  switchUser: (userId: number) => Promise<void>;
  logout: () => void;
  hasPermission: (permissionCode: string) => boolean;
  isAdmin: boolean;
  isCashier: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [staffList, setStaffList] = useState<User[]>([]);
  const [token, setToken] = useState<string | null>(getAuthToken());

  useEffect(() => {
    fetchStaffList();
    fetchCurrentUser();
  }, []);

  const fetchStaffList = async () => {
    try {
      const res = await fetch('/api/auth/staff');
      const data = await res.json();
      if (data.success && data.users) {
        setStaffList(data.users);
        const curToken = getAuthToken();
        if (!curToken && data.users.length > 0) {
          // Friction-free boot: auto-select first active staff
          await switchUser(data.users[0].id);
        }
      }
    } catch (e) {
      console.error('Failed to load staff list', e);
    }
  };

  const fetchCurrentUser = async () => {
    try {
      const curToken = getAuthToken();
      if (!curToken) return;

      const res = await apiFetch('/api/auth/me');
      const data = await res.json();
      if (data.success && data.user) {
        setUser(data.user);
      } else {
        // Token was rejected -> auto-recover with refresh endpoint
        const refRes = await fetch('/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: curToken })
        });
        const refData = await refRes.json();
        if (refData.success && refData.token) {
          setAuthToken(refData.token);
          setToken(refData.token);
          setUser(refData.user);
        } else {
          logout();
        }
      }
    } catch (e) {
      console.error('Failed to fetch user', e);
    }
  };

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (data.success) {
        setAuthToken(data.token);
        setToken(data.token);
        setUser(data.user);
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  };

  const switchUser = async (userId: number) => {
    try {
      const res = await fetch('/api/auth/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId })
      });
      const data = await res.json();
      if (data.success) {
        setAuthToken(data.token);
        setToken(data.token);
        setUser(data.user);
      }
    } catch (e) {
      console.error('Failed to switch user', e);
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setAuthToken(null);
  };

  const hasPermission = (permCode: string) => {
    if (!user) return false;
    if (user.role_name === 'OWNER') return true;
    if (user.role_name === 'MANAGER' && !permCode.includes('users.manage')) return true;
    if (user.role_name === 'CASHIER' && (permCode.startsWith('pos.') || permCode.startsWith('timer.'))) return true;
    return false;
  };

  const isAdmin = user?.role_name === 'OWNER' || user?.role_name === 'MANAGER';
  const isCashier = user?.role_name === 'CASHIER' || isAdmin;

  return (
    <AuthContext.Provider value={{
      user, staffList, token, login, switchUser, logout, hasPermission, isAdmin, isCashier
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
