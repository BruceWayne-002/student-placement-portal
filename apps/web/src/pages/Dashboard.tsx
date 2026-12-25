
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import "./Dashboard.css";

type DashboardStats = {
  total_students: number;
  placed_students: number;
  unplaced_students: number;
  total_companies: number;
};

type DepartmentData = {
  department_name: string;
  total_students: number;
  placed_students: number;
  unplaced_students: number;
  placement_rate: number;
};
const COLORS = ["#2563eb", "#0d9488", "#8b5cf6", "#f59e0b", "#ec4899"];

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [departments, setDepartments] = useState<DepartmentData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError("");

      try {
        const [statsResult, departmentResult, offersResult] = await Promise.all([
  supabase.rpc("get_dashboard_stats"),

  supabase
    .from("students")
    .select("id, department_id, departments(department_name)"),

  supabase
    .from("placement_offers")
    .select("student_id, offer_status"),
]);

if (statsResult.error) throw statsResult.error;
if (departmentResult.error) throw departmentResult.error;
if (offersResult.error) throw offersResult.error;

if (!statsResult.data?.length) {
  throw new Error("Dashboard statistics were not returned.");
}

const placedStudentIds = new Set(
  (offersResult.data ?? [])
    .filter((offer) =>
      ["accepted", "joined"].includes(
        (offer.offer_status ?? "").toLowerCase()
      )
    )
    .map((offer) => offer.student_id)
);

const grouped = new Map<string, DepartmentData>();

for (const student of departmentResult.data ?? []) {
  const relation = student.departments as
    | { department_name: string }
    | { department_name: string }[]
    | null;

  const department = Array.isArray(relation)
    ? relation[0]?.department_name
    : relation?.department_name;

  const name = department || "Unassigned";

  const current = grouped.get(name) ?? {
    department_name: name,
    total_students: 0,
    placed_students: 0,
    unplaced_students: 0,
    placement_rate: 0,
  };

  current.total_students += 1;

  if (placedStudentIds.has(student.id)) {
    current.placed_students += 1;
  } else {
    current.unplaced_students += 1;
  }

  current.placement_rate =
    current.total_students > 0
      ? (current.placed_students / current.total_students) * 100
      : 0;

  grouped.set(name, current);
}

if (active) {
  setStats(statsResult.data[0] as DashboardStats);

  setDepartments(
    Array.from(grouped.values()).sort(
      (a, b) => b.total_students - a.total_students
    )
  );
}
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load dashboard."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();

    return () => {
      active = false;
    };
  }, []);

  const placementRate =
    stats && stats.total_students > 0
      ? (stats.placed_students / stats.total_students) * 100
      : 0;

  const cards = [
    {
      label: "Total Students",
      value: stats?.total_students,
      detail: "Registered students",
      icon: "users",
      color: "blue",
    },
    {
      label: "Placed Students",
      value: stats?.placed_students,
      detail: "Successfully placed",
      icon: "graduation-cap",
      color: "green",
    },
    {
      label: "Unplaced Students",
      value: stats?.unplaced_students,
      detail: "Awaiting placement",
      icon: "user-search",
      color: "orange",
    },
    {
      label: "Partner Companies",
      value: stats?.total_companies,
      detail: "Registered companies",
      icon: "building-2",
      color: "purple",
    },
  ];

  return (
    <main className="analytics-dashboard">
      <header className="analytics-header">
        <div>
          <span className="analytics-eyebrow">PLACEMENT CELL</span>
          <h1>Placement Analytics</h1>
          <p>Monitor student performance and placement progress.</p>
        </div>

        <div className="dashboard-live">
          <span />
          Live database
        </div>
      </header>

      {error && <div className="dashboard-error">{error}</div>}

      <section className="analytics-kpis">
        {cards.map((card) => (
          <article className="analytics-kpi" key={card.label}>
            <div className="kpi-top">
              <span>{card.label}</span>
              <div className={`kpi-icon ${card.color}`}>
                <span>{card.icon === "users" ? "◉" :
                  card.icon === "graduation-cap" ? "◆" :
                  card.icon === "user-search" ? "⌕" : "▦"}</span>
              </div>
            </div>

            <h2>{loading ? "—" : card.value?.toLocaleString("en-IN") ?? "—"}</h2>
            <p>{card.detail}</p>
          </article>
        ))}
      </section>

      <section className="analytics-middle">
        <article className="analytics-panel placement-panel">
          <div className="panel-heading">
            <div>
              <h2>Placement Overview</h2>
              <p>Current student placement status</p>
            </div>
            <span className="panel-tag">Overall</span>
          </div>

          {loading ? (
            <div className="chart-empty">Loading placement data...</div>
          ) : stats && stats.total_students > 0 ? (
            <div className="placement-overview">
              <div className="placement-donut">
                <ResponsiveContainer width="100%" height={210}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: "Placed", value: stats.placed_students },
                        { name: "Unplaced", value: stats.unplaced_students },
                      ]}
                      dataKey="value"
                      innerRadius={65}
                      outerRadius={88}
                      paddingAngle={3}
                    >
                      <Cell fill="#16a34a" />
                      <Cell fill="#e5e7eb" />
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-label">
                  <strong>{placementRate.toFixed(1)}%</strong>
                  <span>Placement rate</span>
                </div>
              </div>

              <div className="placement-legend">
                <div>
                  <span className="legend-dot placed" />
                  <span>Placed students</span>
                  <strong>{stats.placed_students}</strong>
                </div>
                <div>
                  <span className="legend-dot unplaced" />
                  <span>Unplaced students</span>
                  <strong>{stats.unplaced_students}</strong>
                </div>
                <div className="legend-total">
                  <span>Total students</span>
                  <strong>{stats.total_students}</strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="chart-empty">No placement data available.</div>
          )}
        </article>

      
        <article className="analytics-panel department-panel">
          <div className="panel-heading">
            <div>
              <h2>Department Placement Performance</h2>
              <p>Placement status across all departments</p>
            </div>
          </div>

          {loading ? (
            <div className="chart-empty">
              Loading department performance...
            </div>
          ) : departments.length ? (
            <>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart
                  data={departments}
                  layout="vertical"
                  margin={{ left: 15, right: 20 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                  <XAxis type="number" />
                  <YAxis
                    type="category"
                    dataKey="department_name"
                    width={120}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="placed_students"
                    name="Placed"
                    fill="#16a34a"
                    barSize={12}
                  />
                  <Bar
                    dataKey="unplaced_students"
                    name="Unplaced"
                    fill="#2563eb"
                    barSize={12}
                  />
                </BarChart>
              </ResponsiveContainer>

              <div className="department-table">
                <table>
                  <thead>
                    <tr>
                      <th>Department</th>
                      <th>Total</th>
                      <th>Placed</th>
                      <th>Unplaced</th>
                      <th>Placement %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {departments.map((department) => (
                      <tr key={department.department_name}>
                        <td>{department.department_name}</td>
                        <td>{department.total_students}</td>
                        <td>{department.placed_students}</td>
                        <td>{department.unplaced_students}</td>
                        <td>
                          {department.placement_rate.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="chart-empty">
              No department data available.
            </div>
          )}
        </article>
      </section>

    </main>
  );
}
