
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type DashboardStats = {
  total_students: number;
  placed_students: number;
  unplaced_students: number;
  total_companies: number;
};

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const fetchDashboardStats = async () => {
      setLoading(true);
      setError("");

      try {
        const { data, error } = await supabase.rpc("get_dashboard_stats");

        if (error) throw error;

        if (!data || data.length === 0) {
          throw new Error("No dashboard statistics were returned.");
        }

        if (active) {
          setStats(data[0] as DashboardStats);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load dashboard statistics."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchDashboardStats();

    return () => {
      active = false;
    };
  }, []);

  const dashboardCards = [
    {
      title: "Total Students",
      value: stats?.total_students,
      description: "Registered students",
    },
    {
      title: "Placed Students",
      value: stats?.placed_students,
      description: "Successfully placed",
    },
    {
      title: "Unplaced Students",
      value: stats?.unplaced_students,
      description: "Seeking opportunities",
    },
    {
      title: "Companies",
      value: stats?.total_companies,
      description: "Registered companies",
    },
  ];

  return (
    <div className="overview-page">
      <div className="page-heading">
        <div>
          <h1>Overview</h1>
          <p>Here's what's happening with your placements.</p>
        </div>
      </div>

      {error && (
        <div className="form-message error">
          {error}
        </div>
      )}

      <section className="stats-grid">
        {dashboardCards.map((stat) => (
          <div className="stat-card" key={stat.title}>
            <p>{stat.title}</p>

            <h2>
              {loading
                ? "..."
                : stat.value?.toLocaleString("en-IN") ?? "—"}
            </h2>

            <span>{stat.description}</span>
          </div>
        ))}
      </section>

      <section className="activity-section">
        <h2>Recent Activity</h2>
        <p>Placement activities will appear here.</p>
      </section>
    </div>
  );
}
