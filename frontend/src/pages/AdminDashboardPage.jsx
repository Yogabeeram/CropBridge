import {
  Activity,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Search,
  ShieldCheck,
  Sprout,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Spinner,
  StatCard,
} from '../components/common';
import { useAuth } from '../context/AuthContext';
import {
  fetchAdminDashboard,
  fetchAdminRecords,
  fetchAdminUserById,
  fetchAdminUsers,
  fetchFarmerVerifications,
  reviewFarmerVerification,
  updateAdminUserRole,
  updateAdminUserStatus,
} from '../services/api';

const EMPTY_STATS = {
  totalUsers: 0,
  farmersCount: 0,
  buyersCount: 0,
  adminsCount: 0,
  pendingFarmersCount: 0,
  verifiedFarmersCount: 0,
  totalCropListings: 0,
  activeCrops: 0,
  soldCrops: 0,
  totalBids: 0,
  totalOrders: 0,
  successfulPaymentsCount: 0,
  failedPaymentsCount: 0,
  transportAssignments: 0,
};

const ROLE_TONES = {
  farmer: 'success',
  buyer: 'info',
  admin: 'forest',
};

const VERIFICATION_TONES = {
  pending: 'warning',
  verified: 'success',
  rejected: 'danger',
};

const RECORD_TYPES = [
  { value: 'crops', label: 'Crop listings' },
  { value: 'bids', label: 'Bids' },
  { value: 'orders', label: 'Orders' },
  { value: 'payments', label: 'Mock payments' },
  { value: 'transports', label: 'Transport' },
];

const RECORD_STATUS_OPTIONS = {
  crops: ['active', 'in_negotiation', 'sold', 'expired', 'draft'],
  bids: ['pending', 'accepted', 'rejected', 'withdrawn'],
  orders: ['confirmed', 'processing', 'ready_for_pickup', 'in_transit', 'delivered', 'cancelled'],
  payments: ['pending', 'paid', 'failed', 'refunded'],
  transports: ['assigned', 'picked_up', 'in_transit', 'delivered'],
};

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : 'Not recorded';

const formatRupees = (value) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`;

function VerificationBadge({ status }) {
  if (!status || status === 'not_applicable') {
    return <span className="text-xs text-gray-400">—</span>;
  }
  return (
    <Badge tone={VERIFICATION_TONES[status] || 'neutral'} className="capitalize">
      {status}
    </Badge>
  );
}

function Pagination({ page, pages, onChange }) {
  return (
    <div className="flex items-center justify-between border-t border-[#E5E7EB] px-4 py-3 text-sm">
      <span className="text-gray-500">
        Page {page} of {Math.max(pages, 1)}
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
        >
          <ChevronLeft className="h-4 w-4" />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange(page + 1)}
          disabled={page >= pages}
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function getRecordCells(type, record) {
  if (type === 'crops') {
    return [
      record.cropName,
      record.farmerId?.name || 'Farmer',
      `${Number(record.quantity).toLocaleString('en-IN')} ${record.unit}`,
      formatRupees(record.expectedPrice),
      record.status,
    ];
  }
  if (type === 'bids') {
    return [
      record.cropId?.cropName || 'Crop',
      record.buyerId?.name || 'Buyer',
      formatRupees(record.bidAmount),
      `${Number(record.quantity).toLocaleString('en-IN')}`,
      record.status,
    ];
  }
  if (type === 'orders') {
    return [
      record.cropId?.cropName || 'Crop',
      `${record.buyerId?.name || 'Buyer'} / ${record.farmerId?.name || 'Farmer'}`,
      formatRupees(record.totalAmount),
      record.paymentStatus || 'pending',
      record.status,
    ];
  }
  if (type === 'payments') {
    return [
      record.orderId?.cropId?.cropName || 'Order',
      record.buyerId?.name || 'Buyer',
      formatRupees(Number(record.amount || 0) / 100),
      record.transactionId || 'No transaction reference',
      record.status,
    ];
  }
  return [
    record.orderId?.cropId?.cropName || 'Order',
    record.transporterName,
    `${record.vehicleNumber} · ${record.vehicleType}`,
    record.deliveryLocation,
    record.status?.replace(/_/g, ' '),
  ];
}

const RECORD_COLUMNS = {
  crops: ['Crop', 'Farmer', 'Quantity', 'Expected price', 'Status'],
  bids: ['Crop', 'Buyer', 'Bid price', 'Quantity', 'Status'],
  orders: ['Crop', 'Buyer / farmer', 'Total', 'Payment', 'Order status'],
  payments: ['Order crop', 'Buyer', 'Amount', 'Demo reference', 'Status'],
  transports: ['Order crop', 'Transporter', 'Vehicle', 'Delivery location', 'Status'],
};

export function AdminDashboardPage() {
  const { user: currentUser } = useAuth();
  const [stats, setStats] = useState(EMPTY_STATS);
  const [recentActivity, setRecentActivity] = useState([]);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');

  const [users, setUsers] = useState([]);
  const [userPage, setUserPage] = useState(1);
  const [userPagination, setUserPagination] = useState({ pages: 0, total: 0 });
  const [roleFilter, setRoleFilter] = useState('all');
  const [accountStatusFilter, setAccountStatusFilter] = useState('all');
  const [searchDraft, setSearchDraft] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState('');

  const [farmers, setFarmers] = useState([]);
  const [verificationPage, setVerificationPage] = useState(1);
  const [verificationPagination, setVerificationPagination] = useState({
    pages: 0,
    total: 0,
  });
  const [verificationLoading, setVerificationLoading] = useState(true);
  const [verificationError, setVerificationError] = useState('');

  const [recordType, setRecordType] = useState('crops');
  const [recordStatus, setRecordStatus] = useState('all');
  const [recordPage, setRecordPage] = useState(1);
  const [records, setRecords] = useState([]);
  const [recordPagination, setRecordPagination] = useState({ pages: 0, total: 0 });
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [recordsError, setRecordsError] = useState('');

  const [actionError, setActionError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [statusTarget, setStatusTarget] = useState(null);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError('');
    try {
      const response = await fetchAdminDashboard();
      setStats({ ...EMPTY_STATS, ...response.data.stats });
      setRecentActivity(response.data.recentActivity || []);
    } catch (error) {
      setDashboardError(error.message || 'Unable to load platform analytics.');
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError('');
    try {
      const response = await fetchAdminUsers({
        page: userPage,
        limit: 10,
        role: roleFilter,
        accountStatus: accountStatusFilter,
        search: searchTerm,
      });
      setUsers(response.data.users || []);
      setUserPagination(response.data.pagination);
    } catch (error) {
      setUsersError(error.message || 'Unable to load user accounts.');
    } finally {
      setUsersLoading(false);
    }
  }, [accountStatusFilter, roleFilter, searchTerm, userPage]);

  const loadVerifications = useCallback(async () => {
    setVerificationLoading(true);
    setVerificationError('');
    try {
      const response = await fetchFarmerVerifications({
        status: 'pending',
        page: verificationPage,
        limit: 10,
      });
      setFarmers(response.data.farmers || []);
      setVerificationPagination(response.data.pagination);
      if (
        response.data.pagination.pages > 0 &&
        verificationPage > response.data.pagination.pages
      ) {
        setVerificationPage(response.data.pagination.pages);
      }
    } catch (error) {
      setVerificationError(error.message || 'Unable to load farmer verification requests.');
    } finally {
      setVerificationLoading(false);
    }
  }, [verificationPage]);

  const loadRecords = useCallback(async () => {
    setRecordsLoading(true);
    setRecordsError('');
    try {
      const response = await fetchAdminRecords(recordType, {
        page: recordPage,
        limit: 10,
        status: recordStatus,
      });
      setRecords(response.data.records || []);
      setRecordPagination(response.data.pagination);
    } catch (error) {
      setRecordsError(error.message || 'Unable to load platform records.');
    } finally {
      setRecordsLoading(false);
    }
  }, [recordPage, recordStatus, recordType]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    void loadVerifications();
  }, [loadVerifications]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const refreshAdminData = () => {
    void loadDashboard();
    void loadUsers();
    void loadVerifications();
    void loadRecords();
  };

  const handleUserSearch = (event) => {
    event.preventDefault();
    setUserPage(1);
    setSearchTerm(searchDraft.trim());
  };

  const handleRoleChange = async (userId, newRole) => {
    setUpdatingId(userId);
    setActionError('');
    setFeedback('');
    try {
      const response = await updateAdminUserRole(userId, newRole);
      setFeedback(response.message);
      await Promise.all([loadDashboard(), loadUsers(), loadVerifications()]);
    } catch (error) {
      setActionError(error.message || 'Unable to update user role.');
    } finally {
      setUpdatingId('');
    }
  };

  const handleAccountStatus = async (account) => {
    const newStatus = account.accountStatus === 'inactive' ? 'active' : 'inactive';
    setUpdatingId(account._id);
    setActionError('');
    setFeedback('');
    try {
      const response = await updateAdminUserStatus(account._id, newStatus);
      setFeedback(response.message);
      setStatusTarget(null);
      await Promise.all([loadDashboard(), loadUsers()]);
    } catch (error) {
      setActionError(error.message || 'Unable to update account status.');
    } finally {
      setUpdatingId('');
    }
  };

  const handleReviewFarmer = async (farmer, status, reason = '') => {
    setUpdatingId(farmer._id);
    setActionError('');
    setFeedback('');
    try {
      const response = await reviewFarmerVerification(farmer._id, status, reason);
      setFeedback(response.message);
      setRejectTarget(null);
      setRejectionReason('');
      await Promise.all([loadDashboard(), loadUsers(), loadVerifications()]);
    } catch (error) {
      setActionError(error.message || 'Unable to update farmer verification.');
    } finally {
      setUpdatingId('');
    }
  };

  const openUserProfile = async (userId) => {
    setSelectedUser(null);
    setProfileLoading(true);
    setActionError('');
    try {
      const response = await fetchAdminUserById(userId);
      setSelectedUser(response.data.user);
    } catch (error) {
      setActionError(error.message || 'Unable to load user details.');
    } finally {
      setProfileLoading(false);
    }
  };

  const statsCards = [
    ['Registered users', stats.totalUsers, Users],
    ['Farmers', stats.farmersCount, Sprout],
    ['Buyers', stats.buyersCount, Building2],
    ['Pending verification', stats.pendingFarmersCount, ShieldCheck],
    ['Verified farmers', stats.verifiedFarmersCount, Check],
    ['Crop listings', stats.totalCropListings, Sprout],
    ['Active crops', stats.activeCrops, Activity],
    ['Sold crops', stats.soldCrops, Check],
    ['Bids', stats.totalBids, Activity],
    ['Orders', stats.totalOrders, Building2],
    ['Successful demo payments', stats.successfulPaymentsCount, Check],
    ['Failed demo payments', stats.failedPaymentsCount, X],
    ['Transport assignments', stats.transportAssignments, Truck],
  ];

  return (
    <div className="min-h-full bg-[#F0FDF4]/45">
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs sm:flex-row sm:items-center">
          <div>
            <Badge tone="forest">
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin Control Center
            </Badge>
            <h1 className="mt-2 font-display text-2xl font-bold text-[#1F2937] sm:text-3xl">
              Platform verification &amp; analytics
            </h1>
            <p className="text-sm text-gray-600">
              Signed in as {currentUser?.name}. Monitoring is read-only except for account and farmer verification controls.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={refreshAdminData}
            disabled={dashboardLoading || usersLoading || verificationLoading}
          >
            <RefreshCw
              className={`h-4 w-4 ${
                dashboardLoading || usersLoading || verificationLoading
                  ? 'animate-spin'
                  : ''
              }`}
            />
            Refresh dashboard
          </Button>
        </div>

        {actionError && (
          <Alert variant="error">
            {actionError}
          </Alert>
        )}
        {feedback && (
          <Alert variant="success">
            {feedback}
          </Alert>
        )}

        <section>
          <h2 className="mb-4 font-display text-xl font-bold text-[#1F2937]">
            Platform overview
          </h2>
          {dashboardError && <Alert variant="error" className="mb-4">{dashboardError}</Alert>}
          {dashboardLoading ? (
            <div className="flex justify-center rounded-2xl border border-[#E5E7EB] bg-white py-10">
              <Spinner label="Loading analytics..." />
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {statsCards.map(([label, value, icon]) => (
                <StatCard
                  key={label}
                  label={label}
                  value={value}
                  icon={icon}
                  helper="Live MongoDB count"
                />
              ))}
            </div>
          )}
        </section>

        <section className="grid gap-6 lg:grid-cols-5">
          <Card
            title="Pending farmer verifications"
            subtitle="Review the farmer profile information already on file. No documents are collected."
            className="lg:col-span-3"
            bodyClassName="p-0"
          >
            {verificationError && (
              <Alert variant="error" className="m-4">{verificationError}</Alert>
            )}
            {verificationLoading ? (
              <div className="flex justify-center py-10">
                <Spinner label="Loading verification requests..." />
              </div>
            ) : farmers.length ? (
              <>
                <ul className="divide-y divide-[#E5E7EB]">
                  {farmers.map((farmer) => (
                    <li
                      key={farmer._id}
                      className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#1F2937]">{farmer.name}</p>
                        <p className="truncate text-sm text-gray-600">{farmer.email}</p>
                        <p className="mt-1 text-xs text-gray-500">
                          Submitted {formatDate(farmer.verificationSubmittedAt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void openUserProfile(farmer._id)}
                        >
                          <Eye className="h-4 w-4" />
                          Review profile
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => void handleReviewFarmer(farmer, 'verified')}
                          disabled={updatingId === farmer._id}
                        >
                          <Check className="h-4 w-4" />
                          Approve
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setRejectTarget(farmer)}
                          disabled={updatingId === farmer._id}
                        >
                          <X className="h-4 w-4" />
                          Reject
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
                <Pagination
                  page={verificationPage}
                  pages={verificationPagination.pages}
                  onChange={setVerificationPage}
                />
                <p className="px-4 pb-3 text-xs text-gray-500">
                  {verificationPagination.total} pending requests
                </p>
              </>
            ) : (
              <p className="px-5 py-10 text-center text-sm text-gray-500">
                No pending farmer verification requests.
              </p>
            )}
          </Card>

          <Card
            title="Recent platform activity"
            subtitle="Latest changes across marketplace records"
            className="lg:col-span-2"
          >
            {recentActivity.length ? (
              <ol className="space-y-4">
                {recentActivity.map((item) => (
                  <li key={item._id} className="flex gap-3">
                    <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#15803D]" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1F2937]">{item.title}</p>
                      <p className="truncate text-xs text-gray-600">{item.description}</p>
                      <p className="mt-1 text-xs text-gray-500">{formatDate(item.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-6 text-center text-sm text-gray-500">
                No recent platform activity.
              </p>
            )}
          </Card>
        </section>

        <section>
          <Card
            title="User management"
            subtitle="Search profiles, filter role/account state, and view account details"
            bodyClassName="p-0"
          >
            <div className="grid gap-3 border-b border-[#E5E7EB] p-4 md:grid-cols-[minmax(12rem,1fr)_12rem_12rem_auto]">
              <form onSubmit={handleUserSearch} className="flex gap-2">
                <Input
                  aria-label="Search users by name or email"
                  placeholder="Search name or email"
                  value={searchDraft}
                  onChange={(event) => setSearchDraft(event.target.value)}
                />
                <Button type="submit" size="sm" aria-label="Search users">
                  <Search className="h-4 w-4" />
                  Search
                </Button>
              </form>
              <Select
                aria-label="Filter users by role"
                value={roleFilter}
                onChange={(event) => {
                  setUserPage(1);
                  setRoleFilter(event.target.value);
                }}
                options={[
                  { value: 'all', label: 'All roles' },
                  { value: 'farmer', label: 'Farmers' },
                  { value: 'buyer', label: 'Buyers' },
                  { value: 'admin', label: 'Admins' },
                ]}
              />
              <Select
                aria-label="Filter users by account status"
                value={accountStatusFilter}
                onChange={(event) => {
                  setUserPage(1);
                  setAccountStatusFilter(event.target.value);
                }}
                options={[
                  { value: 'all', label: 'All account states' },
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Inactive' },
                ]}
              />
              <Button
                variant="outline"
                onClick={() => {
                  setSearchDraft('');
                  setSearchTerm('');
                  setRoleFilter('all');
                  setAccountStatusFilter('all');
                  setUserPage(1);
                }}
              >
                Clear filters
              </Button>
            </div>

            {usersError && <Alert variant="error" className="m-4">{usersError}</Alert>}
            {usersLoading ? (
              <div className="flex justify-center py-10">
                <Spinner label="Loading user accounts..." />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left text-sm">
                    <thead className="border-b border-[#E5E7EB] bg-[#F0FDF4] text-xs font-semibold uppercase tracking-wide text-gray-600">
                      <tr>
                        <th className="px-4 py-3">User</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Verification</th>
                        <th className="px-4 py-3">Account</th>
                        <th className="px-4 py-3">Joined</th>
                        <th className="px-4 py-3">Details</th>
                        <th className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {users.map((account) => {
                        const isSelf = account._id === currentUser?._id;
                        return (
                          <tr key={account._id} className="hover:bg-[#F0FDF4]/40">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#1F2937]">
                                {account.name} {isSelf && <span className="text-xs text-[#15803D]">(You)</span>}
                              </p>
                              <p className="text-xs text-gray-500">{account.email}</p>
                            </td>
                            <td className="px-4 py-3">
                              <Badge tone={ROLE_TONES[account.role] || 'neutral'} className="capitalize">
                                {account.role}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <VerificationBadge status={account.verificationStatus} />
                            </td>
                            <td className="px-4 py-3">
                              <Badge tone={account.accountStatus === 'inactive' ? 'danger' : 'success'}>
                                {account.accountStatus || 'active'}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-xs text-gray-500">
                              {new Date(account.createdAt).toLocaleDateString('en-IN')}
                            </td>
                            <td className="px-4 py-3">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => void openUserProfile(account._id)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </Button>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <select
                                  aria-label={`Role for ${account.name}`}
                                  value={account.role}
                                  disabled={isSelf || updatingId === account._id}
                                  onChange={(event) =>
                                    void handleRoleChange(account._id, event.target.value)
                                  }
                                  className="rounded-lg border border-[#E5E7EB] bg-white px-2 py-1.5 text-xs disabled:opacity-50"
                                >
                                  <option value="farmer">Farmer</option>
                                  <option value="buyer">Buyer</option>
                                  <option value="admin">Admin</option>
                                </select>
                                <Button
                                  variant={account.accountStatus === 'inactive' ? 'secondary' : 'outline'}
                                  size="sm"
                                  disabled={isSelf || updatingId === account._id}
                                  onClick={() =>
                                    account.accountStatus === 'inactive'
                                      ? void handleAccountStatus(account)
                                      : setStatusTarget(account)
                                  }
                                >
                                  {account.accountStatus === 'inactive' ? 'Activate' : 'Deactivate'}
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {!users.length && (
                        <tr>
                          <td colSpan="7" className="px-4 py-10 text-center text-sm text-gray-500">
                            No users match these filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={userPage}
                  pages={userPagination.pages}
                  onChange={setUserPage}
                />
                <p className="px-4 pb-3 text-xs text-gray-500">
                  {userPagination.total || 0} matching accounts
                </p>
              </>
            )}
          </Card>
        </section>

        <section>
          <Card
            title="Platform records"
            subtitle="Read-only monitoring of crops, bids, orders, demo payments, and transport"
            action={
              <div className="flex flex-wrap gap-1">
                {RECORD_TYPES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => {
                      setRecordPage(1);
                      setRecordType(item.value);
                      setRecordStatus('all');
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      recordType === item.value
                        ? 'bg-[#15803D] text-white'
                        : 'bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            }
            bodyClassName="p-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] p-4">
              <p className="text-sm text-gray-600">
                {recordPagination.total || 0} {RECORD_TYPES.find((item) => item.value === recordType)?.label.toLowerCase()}
              </p>
              <Select
                aria-label="Filter platform records by status"
                value={recordStatus}
                onChange={(event) => {
                  setRecordPage(1);
                  setRecordStatus(event.target.value);
                }}
                options={[
                  { value: 'all', label: 'All statuses' },
                  ...RECORD_STATUS_OPTIONS[recordType].map((status) => ({
                    value: status,
                    label: status.replace(/_/g, ' '),
                  })),
                ]}
                className="min-w-48"
              />
            </div>
            {recordsError && <Alert variant="error" className="m-4">{recordsError}</Alert>}
            {recordsLoading ? (
              <div className="flex justify-center py-10">
                <Spinner label="Loading platform records..." />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[850px] text-left text-sm">
                    <thead className="border-b border-[#E5E7EB] bg-[#F0FDF4] text-xs font-semibold uppercase tracking-wide text-gray-600">
                      <tr>
                        {RECORD_COLUMNS[recordType].map((column) => (
                          <th key={column} className="px-4 py-3">{column}</th>
                        ))}
                        <th className="px-4 py-3">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {records.map((record) => {
                        const cells = getRecordCells(recordType, record);
                        return (
                          <tr key={record._id}>
                            {cells.map((value, index) => (
                              <td key={`${record._id}-${index}`} className="max-w-64 truncate px-4 py-3">
                                {index === cells.length - 1 ? (
                                  <Badge
                                    tone={
                                      ['paid', 'delivered', 'sold', 'accepted'].includes(value)
                                        ? 'success'
                                        : ['failed', 'cancelled', 'rejected'].includes(value)
                                          ? 'danger'
                                          : 'neutral'
                                    }
                                    className="capitalize"
                                  >
                                    {value}
                                  </Badge>
                                ) : value}
                              </td>
                            ))}
                            <td className="px-4 py-3 text-xs text-gray-500">
                              {formatDate(record.createdAt)}
                            </td>
                          </tr>
                        );
                      })}
                      {!records.length && (
                        <tr>
                          <td
                            colSpan={RECORD_COLUMNS[recordType].length + 1}
                            className="px-4 py-10 text-center text-sm text-gray-500"
                          >
                            No matching records.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={recordPage}
                  pages={recordPagination.pages}
                  onChange={setRecordPage}
                />
              </>
            )}
          </Card>
        </section>
      </div>

      <Modal
        open={profileLoading || Boolean(selectedUser)}
        onClose={() => {
          setSelectedUser(null);
          setProfileLoading(false);
        }}
        title={profileLoading ? 'Loading profile' : selectedUser?.name || 'User profile'}
        subtitle="Account and farmer verification information"
      >
        {profileLoading ? (
          <div className="flex justify-center py-8"><Spinner label="Loading user profile..." /></div>
        ) : selectedUser ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              ['Email', selectedUser.email],
              ['Phone', selectedUser.phone],
              ['Address', selectedUser.address],
              ['Role', selectedUser.role],
              ['Account status', selectedUser.accountStatus || 'active'],
              ['Verification status', selectedUser.verificationStatus || 'Not applicable'],
              ['Submitted', formatDate(selectedUser.verificationSubmittedAt)],
              ['Reviewed', formatDate(selectedUser.verificationReviewedAt)],
              ['Rejection reason', selectedUser.verificationRejectionReason || '—'],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-medium text-gray-500">{label}</dt>
                <dd className="mt-1 break-words text-sm text-[#1F2937]">{value}</dd>
              </div>
            ))}
            {selectedUser.verificationReviewedBy?.name && (
              <div>
                <dt className="text-xs font-medium text-gray-500">Reviewed by</dt>
                <dd className="mt-1 text-sm text-[#1F2937]">
                  {selectedUser.verificationReviewedBy.name}
                </dd>
              </div>
            )}
          </dl>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => {
          setRejectTarget(null);
          setRejectionReason('');
        }}
        title="Reject farmer verification"
        subtitle={`Provide a clear reason for ${rejectTarget?.name || 'this farmer'}.`}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (rejectTarget) {
              void handleReviewFarmer(rejectTarget, 'rejected', rejectionReason);
            }
          }}
        >
          <label className="block space-y-1.5 text-sm font-medium text-[#1F2937]">
            <span>Reason (required)</span>
            <textarea
              required
              minLength={3}
              maxLength={500}
              rows={4}
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-sm focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setRejectTarget(null);
                setRejectionReason('');
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={Boolean(updatingId)}>
              Reject farmer
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title="Deactivate account?"
        subtitle="The user will no longer be able to sign in or use authenticated APIs."
      >
        <p className="text-sm text-gray-600">
          Deactivate <strong>{statusTarget?.name}</strong>?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setStatusTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={!statusTarget || updatingId === statusTarget?._id}
            onClick={() => statusTarget && void handleAccountStatus(statusTarget)}
          >
            Deactivate account
          </Button>
        </div>
      </Modal>
    </div>
  );
}
