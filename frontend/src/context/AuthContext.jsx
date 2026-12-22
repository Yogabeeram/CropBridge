import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  fetchCsrfToken,
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/api';

const AuthContext = createContext(null);

export const getDashboardPathByRole = (role) => {
  if (role === 'farmer') return '/farmer/dashboard';
  if (role === 'admin') return '/admin/dashboard';
  return '/buyer/dashboard';
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  const clearSession = useCallback(() => {
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;

    const hydrateUser = async () => {
      try {
        await fetchCsrfToken();
        const res = await getCurrentUser();
        if (active) {
          setUser(res.data.user);
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) setInitializing(false);
      }
    };

    hydrateUser();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const saveSession = ({ user: newUser }) => {
    setUser(newUser);
  };

  const register = async (payload) => {
    const res = await registerUser(payload);
    saveSession(res.data);
    return res;
  };

  const login = async (credentials) => {
    const res = await loginUser(credentials);
    saveSession(res.data);
    return res;
  };

  const logout = async () => {
    try {
      await logoutUser();
    } catch {
      // Clear local JWT even if network fails
    } finally {
      clearSession();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        isAuthenticated: Boolean(user),
        register,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
