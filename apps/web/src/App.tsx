import Institutions from "./pages/Institutions";
import StudentDetails from "./pages/StudentDetails";
import ImportHistory from "./pages/ImportHistory";
import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import "./App.css";

import { Routes, Route, Navigate } from "react-router-dom";
import DashboardLayout from "./layouts/DashboardLayout";

import Dashboard from "./pages/Dashboard";
import Students from "./pages/Students";
import Companies from "./pages/Companies";
import PlacementDrives from "./pages/PlacementDrives";
import Interviews from "./pages/Interviews";
import Offers from "./pages/Offers";
import ImportExcel from "./pages/ImportExcel";
import Settings from "./pages/Settings";

type Profile = {
  id: string;
  full_name: string;
  email: string;
};

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Check existing login and listen for authentication changes
  useEffect(() => {
    let mounted = true;

    const initializeAuth = async () => {
      const { data, error } = await supabase.auth.getSession();

      if (!mounted) return;

      if (error) {
        setError(error.message);
      }

      setSession(data.session);
      setCheckingSession(false);
    };

    initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Fetch the logged-in user's profile
  useEffect(() => {
    let active = true;

    const fetchProfile = async () => {
      if (!session?.user) {
        setProfile(null);
        return;
      }

      setProfileLoading(true);

      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .eq("id", session.user.id)
        .single();

      if (!active) return;

      if (error) {
        setProfile(null);
        setError("Unable to load your profile. Please contact the administrator.");
      } else {
        setProfile(data);
        setError("");
      }

      setProfileLoading(false);
    };

    fetchProfile();

    return () => {
      active = false;
    };
  }, [session]);

  // Login
  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      setSuccess("Login successful!");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  // Logout
  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setError(error.message);
    }
  };

  // Loading screen
  if (checkingSession || (session && profileLoading)) {
    return (
      <div className="auth-loading">
        <p>Loading Student Portal...</p>
      </div>
    );
  }

  // Login screen
  if (!session) {
    return (
      <main className="login-page">
        <section className="welcome-panel">
          <header className="brand">
            <div className="brand-logo">SP</div>

            <div className="brand-text">
              <h1>Student Portal</h1>
              <p>Placement Management System</p>
            </div>
          </header>

          <div className="welcome-content">
            <h2>
              Your placement journey, in
              <br />
              one place.
            </h2>

            <p className="welcome-description">
              Track drives, applications, and interview schedules
              <br className="desktop-break" />
              from a single calm dashboard.
            </p>

            <div className="feature-pills">
              <span>Drives</span>
              <span>Interviews</span>
              <span>Offers</span>
            </div>
          </div>
        </section>

        <section className="form-panel">
          <div className="form-content">
            <div className="form-heading">
              <h2>Welcome back</h2>
              <p>Sign in to access your placement dashboard.</p>
            </div>

            <form onSubmit={handleLogin}>
              <div className="form-group">
                <label htmlFor="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>

              {error && (
                <div className="form-message error">{error}</div>
              )}

              {success && (
                <div className="form-message success">{success}</div>
              )}

              <button type="submit" disabled={loading}>
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>
          </div>
        </section>
      </main>
    );
  }

  // Profile loading/error handling
  if (!profile) {
    return (
      <div className="auth-loading">
        <p>{error || "Unable to load your profile."}</p>
        <button onClick={handleLogout}>Sign out</button>
      </div>
    );
  }

  // Authenticated dashboard
  return (
    <Routes>
      <Route
        element={
          <DashboardLayout
            profile={profile}
            onLogout={handleLogout}
          />
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/institutions" element={<Institutions />} />
        <Route path="/students" element={<Students />} />
        <Route path="/students/:id" element={<StudentDetails />} />
        <Route path="/companies" element={<Companies />} />
        <Route path="/drives" element={<PlacementDrives />} />
        <Route path="/interviews" element={<Interviews />} />
        <Route path="/offers" element={<Offers />} />
        <Route path="/import" element={<ImportExcel />} />
        <Route path="/import-history" element={<ImportHistory />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>


        
  );
}

export default App;
