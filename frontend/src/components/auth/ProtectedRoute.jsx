import { ShieldAlert } from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Alert, Button, Spinner } from '../common';
import { getDashboardPathByRole, useAuth } from '../../context/AuthContext';

export function ProtectedRoute({ allowedRoles, children }) {
  const { user, initializing, isAuthenticated } = useAuth();
  const location = useLocation();

  if (initializing) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center">
        <Spinner size="lg" label="Verifying session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const homeDashboard = getDashboardPathByRole(user.role);
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-[#1F2937]">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Your account is signed in with the{' '}
            <strong className="capitalize text-[#1F2937]">{user.role}</strong> role and does not
            have permission to open this workspace.
          </p>
          <Alert variant="warning" className="mt-4">
            Role-based access control requires:{' '}
            <strong className="capitalize">{allowedRoles.join(' or ')}</strong>.
          </Alert>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to={homeDashboard}>
              <Button>Go to My {user.role} Dashboard</Button>
            </Link>
            <Link to="/marketplace">
              <Button variant="outline">Browse Marketplace</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
