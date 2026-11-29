
import { Outlet } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";

type Props = {
  profile: {
    id: string;
    full_name: string;
    email: string;
  };
  onLogout: () => void;
};

export default function DashboardLayout({ profile, onLogout }: Props) {
  return (
    <div className="dashboard-layout">
      <Sidebar />

      <div className="dashboard-main">
        <Header
          name={profile.full_name}
          onLogout={onLogout}
        />

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
