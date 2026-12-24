import React, { createContext, useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase.js';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("ampolleta_user");
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const userRef = useRef(user);
  userRef.current = user;
  const lastVerifiedRef = useRef({ userId: null, at: 0 });

  const login = (userInfo) => {
    setUser(userInfo);
    localStorage.setItem("ampolleta_user", JSON.stringify(userInfo));
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("ampolleta_user");
    supabase.auth.signOut().catch(e => console.error("Error signing out:", e));
  };

  const updateUser = (newUser) => {
    setUser(newUser);
    localStorage.setItem("ampolleta_user", JSON.stringify(newUser));
  };

  // Dynamic status & session verification
  useEffect(() => {
    if (!user?.id || user.id === "demo-viewer-id") return;

    const verifyUserStatus = async (force = false) => {
      const currentUser = userRef.current;
      if (!currentUser?.id) return;

      const now = Date.now();
      if (!force && lastVerifiedRef.current.userId === currentUser.id && now - lastVerifiedRef.current.at < 15000) {
        return;
      }
      lastVerifiedRef.current = { userId: currentUser.id, at: now };

      try {
        const { data: profile, error } = await supabase
          .from('profiles')
          .select('status, system_role, role, name, avatar_url, cuenta_destino, codigo_banco_destino')
          .eq('id', currentUser.id)
          .single();

        if (error) throw error;

        // If inactive or pending approval, log out immediately (exempting the system superadmin)
        if ((profile?.status === 'Inactivo' || profile?.status === 'Pendiente') && currentUser.email !== 'admin@laampolleta.tv') {
          console.warn("🔒 [SECURITY]: User account is not active (Inactivo or Pendiente). Logging out.");
          logout();
          return;
        }

        // Compare normalized values so "" vs null never triggers unnecessary re-renders
        if (profile) {
          const nextSystemRole = profile.system_role || (currentUser.email === 'admin@laampolleta.tv' ? 'admin' : 'worker');
          const nextRole = profile.role || 'Staff';
          const nextName = profile.name || currentUser.name;
          const nextAvatar = profile.avatar_url || null;
          const nextCuenta = profile.cuenta_destino || null;
          const nextBanco = profile.codigo_banco_destino || null;

          const currAvatar = currentUser.avatar || null;
          const currCuenta = currentUser.cuenta_destino || null;
          const currBanco = currentUser.codigo_banco_destino || null;

          if (
            nextSystemRole !== currentUser.systemRole ||
            nextRole !== currentUser.role ||
            nextName !== currentUser.name ||
            nextAvatar !== currAvatar ||
            nextCuenta !== currCuenta ||
            nextBanco !== currBanco
          ) {
            console.log("🔒 [SECURITY]: Profile updated in database. Syncing session.");
            updateUser({
              ...currentUser,
              systemRole: nextSystemRole,
              role: nextRole,
              name: nextName,
              avatar: nextAvatar,
              cuenta_destino: nextCuenta,
              codigo_banco_destino: nextBanco
            });
          }
        }
      } catch (err) {
        console.error("🔒 [SECURITY] Failed to verify user profile:", err);
      }
    };

    verifyUserStatus(true);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        localStorage.removeItem("ampolleta_user");
      } else if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
        if (session?.user) {
          verifyUserStatus(false);
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [user?.id]);

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};
