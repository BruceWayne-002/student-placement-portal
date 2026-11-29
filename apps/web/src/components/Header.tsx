
type HeaderProps = {
  name: string;
  onLogout: () => void;
};

export default function Header({ name, onLogout }: HeaderProps) {
  return (
    <header className="top-header">
      <div>
        <h2>Placement Management</h2>
        <p>Manage your college placement activities</p>
      </div>

      <div className="header-actions">
        <div className="user-avatar">
          {name.charAt(0).toUpperCase()}
        </div>

        <div className="user-info">
          <strong>{name}</strong>
          <span>Placement Team</span>
        </div>

        <button className="logout-button" onClick={onLogout}>
          Logout
        </button>
      </div>
    </header>
  );
}
