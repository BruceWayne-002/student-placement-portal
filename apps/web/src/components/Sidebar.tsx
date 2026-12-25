
import { NavLink } from "react-router-dom";

const menuItems = [
  { name: "Overview", path: "/dashboard", icon: "⌂" },
  { name: "Institutions", path: "/institutions", icon: "▦" },
  { name: "Students", path: "/students", icon: "♙" },
  { name: "Companies", path: "/companies", icon: "▣" },
  { name: "Placement Drives", path: "/drives", icon: "▤" },
  { name: "Interviews", path: "/interviews", icon: "▧" },
  { name: "Offers", path: "/offers", icon: "✧" },
  { name: "Excel Import", path: "/import", icon: "⇧" },
  { name: "Import History", path: "/import-history", icon: "↶" },
  { name: "Settings", path: "/settings", icon: "⚙" },
];

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-logo">SP</div>
        <div>
          <h2>Student Portal</h2>
          <p>Placement Management</p>
        </div>
      </div>

      <nav className="sidebar-nav">
        <p className="nav-label">MAIN MENU</p>

        {menuItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/dashboard"}
            className={({ isActive }) =>
              `nav-item ${isActive ? "active" : ""}`
            }
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.name}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <p>Student Placement Portal</p>
        <span>Version 1.0</span>
      </div>
    </aside>
  );
}
