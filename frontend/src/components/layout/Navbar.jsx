import { LayoutDashboard, LogOut, Menu, Sprout, X } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { getDashboardPathByRole, useAuth } from '../../context/AuthContext';
import { Button } from '../common';

const NotificationBell = lazy(() =>
  import('./NotificationBell').then((module) => ({
    default: module.NotificationBell,
  }))
);

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Marketplace', to: '/marketplace' },
  { label: 'How It Works', to: '/#how-it-works', hash: '#how-it-works' },
  { label: 'About', to: '/#about', hash: '#about' },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleNavClick = (item) => {
    setMobileOpen(false);
    if (!item.hash) return;

    if (location.pathname === '/') {
      const target = document.querySelector(item.hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    } else {
      navigate('/');
      setTimeout(() => {
        const target = document.querySelector(item.hash);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth' });
        }
      }, 120);
    }
  };

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/login');
  };

  const dashboardPath = user ? getDashboardPathByRole(user.role) : '/login';

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#15803D] text-white shadow-sm">
            <Sprout className="h-5 w-5" />
          </span>
          <div>
            <span className="font-display text-lg font-extrabold tracking-tight text-[#14532D]">
              CropBridge
            </span>
            <span className="block text-[11px] font-medium text-gray-500">
              Direct Farm Trade
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
          {NAV_LINKS.map((item) =>
            item.hash ? (
              <a
                key={item.label}
                href={item.to}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(item);
                }}
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-[#1F2937] transition-colors hover:bg-[#F0FDF4] hover:text-[#15803D]"
              >
                {item.label}
              </a>
            ) : (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#F0FDF4] font-semibold text-[#15803D]'
                      : 'text-[#1F2937] hover:bg-[#F0FDF4] hover:text-[#15803D]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            )
          )}
        </nav>

        {/* Desktop Auth Actions */}
        <div className="hidden items-center gap-2.5 lg:flex">
          {user ? (
            <div className="flex items-center gap-2.5">
              <Link
                to={dashboardPath}
                className="inline-flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2 text-sm font-semibold text-[#14532D] capitalize transition-colors hover:bg-[#DCFCE7]"
              >
                <LayoutDashboard className="h-4 w-4 text-[#15803D]" />
                {user.role} Dashboard
              </Link>
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4" />
                Logout
              </Button>
            </div>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-xl px-4 py-2 text-sm font-semibold text-[#14532D] transition-colors hover:bg-[#F0FDF4] hover:text-[#15803D]"
              >
                Login
              </Link>
              <Link to="/register">
                <Button size="sm">Get Started</Button>
              </Link>
            </>
          )}
        </div>

        {user && (
          <Suspense fallback={<span className="h-10 w-10" aria-hidden="true" />}>
            <NotificationBell userId={user._id} />
          </Suspense>
        )}

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-[#E5E7EB] bg-white p-2 text-[#1F2937] transition-colors hover:bg-[#F0FDF4] hover:text-[#15803D] lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#E5E7EB] bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col space-y-1">
            {NAV_LINKS.map((item) =>
              item.hash ? (
                <a
                  key={item.label}
                  href={item.to}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item);
                  }}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#1F2937] hover:bg-[#F0FDF4] hover:text-[#15803D]"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#1F2937] hover:bg-[#F0FDF4] hover:text-[#15803D]"
                >
                  {item.label}
                </Link>
              )
            )}
          </div>

          <div className="mt-4 flex flex-col gap-2 border-t border-[#E5E7EB] pt-4">
            {user ? (
              <>
                <Link to={dashboardPath} onClick={() => setMobileOpen(false)}>
                  <Button variant="secondary" className="w-full capitalize">
                    <LayoutDashboard className="h-4 w-4" />
                    {user.role} Dashboard ({user.name.split(' ')[0]})
                  </Button>
                </Link>
                <Button variant="outline" onClick={handleLogout}>
                  <LogOut className="h-4 w-4" />
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="w-full">
                    Login
                  </Button>
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full">Create Account</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
