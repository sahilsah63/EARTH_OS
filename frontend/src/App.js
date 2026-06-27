import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import Protected from "@/components/Protected";
import Layout from "@/components/Layout";
import { Toaster } from "sonner";

import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import Register from "@/pages/Register";

import Dashboard from "@/pages/Dashboard";
import GlobePage from "@/pages/GlobePage";
import CrisisOS from "@/pages/CrisisOS";
import AIAssistant from "@/pages/AIAssistant";
import CitizenReporting from "@/pages/CitizenReporting";
import Alerts from "@/pages/Alerts";
import Places from "@/pages/Places";
import Settings from "@/pages/Settings";
import Admin from "@/pages/Admin";
import Satellite from "@/pages/Satellite";
import Module from "@/pages/Module";
import Research from "@/pages/Research";
import Analytics from "@/pages/Analytics";
import CommunityThreads from "@/pages/CommunityThreads";
import Organization from "@/pages/Organization";

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route
        path="/app/*"
        element={
          <Protected>
            <Layout>
              <Routes>
                <Route index element={<Dashboard />} />
                <Route path="globe" element={<GlobePage />} />
                <Route path="crisis" element={<CrisisOS />} />
                <Route path="ai" element={<AIAssistant />} />
                <Route path="report" element={<CitizenReporting />} />
                <Route path="alerts" element={<Alerts />} />
                <Route path="places" element={<Places />} />
                <Route path="settings" element={<Settings />} />
                <Route path="satellite" element={<Satellite />} />
                <Route path="research" element={<Research />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="agriculture" element={<Module slug="agriculture" />} />
                <Route path="water" element={<Module slug="water" />} />
                <Route path="forest" element={<Module slug="forest" />} />
                <Route path="energy" element={<Module slug="energy" />} />
                <Route path="supply" element={<Module slug="supply" />} />
                <Route path="ocean" element={<Module slug="ocean" />} />
                <Route path="earth" element={<Module slug="earth" />} />
                <Route path="community" element={<CommunityThreads />} />
                <Route path="organization" element={<Organization />} />
                <Route path="government" element={<Module slug="government" />} />
                <Route
                  path="admin"
                  element={
                    <Protected adminOnly>
                      <Admin />
                    </Protected>
                  }
                />
                <Route path="*" element={<Navigate to="/app" replace />} />
              </Routes>
            </Layout>
          </Protected>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: "#0F1115",
              border: "1px solid #222631",
              color: "#F8F9FA",
              fontFamily: "IBM Plex Mono, monospace",
              borderRadius: 0,
              fontSize: 12,
            },
          }}
        />
      </BrowserRouter>
    </AuthProvider>
  );
}
