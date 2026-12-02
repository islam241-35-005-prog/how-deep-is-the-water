import NavBar from './NavBar.jsx';

/** Coordinator page frame. Volunteer pages use layout: 'bare' and skip this. */
export default function Layout({ navItems, children }) {
  return (
    <div className="app-shell">
      <NavBar items={navItems} />
      <main className="page">{children}</main>
    </div>
  );
}
