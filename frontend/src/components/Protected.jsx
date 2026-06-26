import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

export default function Protected({ children, adminOnly = false }) {
  const { status, user } = useAuth();
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#05050a]">
        <div className="data-label">Initialising Earth OS…</div>
      </div>
    );
  }
  if (status !== "authed") return <Navigate to="/login" replace />;
  if (adminOnly && user?.role !== "admin") return <Navigate to="/app" replace />;
  return children;
}
