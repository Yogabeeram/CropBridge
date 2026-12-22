import {
  ArrowRight,
  Building2,
  CheckCircle2,
  PackageCheck,
  PiggyBank,
  RefreshCw,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, Card, Spinner, StatCard } from '../components/common';
import { CropCard } from '../components/marketplace/CropCard';
import { useAuth } from '../context/AuthContext';
import { fetchMarketplaceCrops, fetchMyBids } from '../services/api';

const BID_TABS = ['all', 'pending', 'accepted', 'rejected'];

const BID_STATUS_TONE = {
  pending: 'warning',
  accepted: 'success',
  rejected: 'danger',
  withdrawn: 'neutral',
};

export function BuyerDashboardPage() {
  const { user } = useAuth();

  const [bids, setBids] = useState([]);
  const [recommendedCrops, setRecommendedCrops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('all');

  const loadBuyerData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bidsRes, cropsRes] = await Promise.all([
        fetchMyBids(),
        fetchMarketplaceCrops({ sort: 'newest' }),
      ]);
      setBids(bidsRes.data?.bids || []);
      setRecommendedCrops((cropsRes.data?.crops || []).slice(0, 3));
    } catch (err) {
      setError(err.message || 'Failed to load buyer procurement data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBuyerData();
  }, [loadBuyerData]);

  const visibleBids =
    activeTab === 'all' ? bids : bids.filter((bid) => bid.status === activeTab);

  const pendingCount = bids.filter((b) => b.status === 'pending').length;
  const acceptedCount = bids.filter((b) => b.status === 'accepted').length;
  const totalVolume = bids.reduce((sum, b) => sum + Number(b.quantity || 0), 0);
  const totalBidValue = bids.reduce(
    (sum, b) => sum + Number(b.quantity || 0) * Number(b.bidAmount || 0),
    0
  );

  return (
    <div className="min-h-full bg-[#F0FDF4]/45">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="forest">
                <Building2 className="h-3.5 w-3.5" />
                Buyer Procurement Portal
              </Badge>
              <span className="text-xs font-medium text-gray-500">{user?.address}</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold text-[#1F2937] sm:text-3xl">
              Welcome, {user?.name}
            </h1>
            <p className="text-sm text-gray-600">
              {user?.email} • {user?.phone}
            </p>
          </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={loadBuyerData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Link to="/marketplace">
            <Button size="sm">
              Browse Marketplace
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link to="/buyer/orders">
            <Button variant="outline" size="sm">
              My Orders
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <Alert variant="error" className="mt-5">
          {error}
        </Alert>
      )}

      {/* KPI Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Pending Direct Bids"
          value={pendingCount}
          helper="Awaiting farmer decision"
          icon={ShoppingBag}
        />
        <StatCard
          label="Accepted Bids"
          value={acceptedCount}
          helper="Accepted by farmers"
          icon={Truck}
        />
        <StatCard
          label="Total Requested Volume"
          value={totalVolume.toLocaleString('en-IN')}
          helper="Units across all bids"
          icon={PackageCheck}
        />
        <StatCard
          label="Total Bid Commitment"
          value={`₹${totalBidValue.toLocaleString('en-IN')}`}
          trend="0% broker fee"
          icon={PiggyBank}
        />
      </div>

      {/* Active Bids Pipeline */}
      <div className="mt-8">
        <Card
          title="My Direct Bids"
          subtitle="Live bid history stored in MongoDB"
          action={
            <div className="flex flex-wrap gap-1.5">
              {BID_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                    activeTab === tab
                      ? 'bg-[#15803D] text-white'
                      : 'bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          }
          bodyClassName="p-0"
        >
          {loading ? (
            <div className="flex justify-center py-12">
              <Spinner label="Loading your bids..." />
            </div>
          ) : visibleBids.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="font-display text-base font-bold text-[#1F2937]">
                No bids placed yet
              </p>
              <p className="mt-1 text-sm text-gray-500">
                Browse active crops in the marketplace and place your first direct bid.
              </p>
              <Link to="/marketplace" className="mt-4 inline-block">
                <Button size="sm">Explore Active Crops</Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-[#E5E7EB] bg-[#F0FDF4] text-xs font-semibold uppercase tracking-wider text-gray-600">
                  <tr>
                    <th className="px-6 py-3.5">Crop &amp; Farmer</th>
                    <th className="px-4 py-3.5">Quantity</th>
                    <th className="px-4 py-3.5">Your Bid</th>
                    <th className="px-4 py-3.5">Total Value</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Placed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {visibleBids.map((bid) => {
                    const crop = bid.cropId;
                    const unit = crop?.unit || 'kg';
                    return (
                      <tr key={bid._id} className="hover:bg-[#F0FDF4]/50">
                        <td className="px-6 py-4">
                          {crop?._id ? (
                            <Link
                              to={`/marketplace/${crop._id}`}
                              className="font-bold text-[#1F2937] hover:text-[#15803D] hover:underline"
                            >
                              {crop.cropName}
                            </Link>
                          ) : (
                            <p className="font-bold text-[#1F2937]">Crop Listing</p>
                          )}
                          <p className="text-xs text-gray-500">
                            {bid.farmerId?.name || 'Farmer'} • {crop?.location || ''}
                          </p>
                        </td>
                        <td className="px-4 py-4 font-medium text-[#1F2937]">
                          {Number(bid.quantity).toLocaleString('en-IN')} {unit}
                        </td>
                        <td className="px-4 py-4">
                          <span className="font-bold text-[#15803D]">
                            ₹{Number(bid.bidAmount).toLocaleString('en-IN')}/{unit}
                          </span>
                          {crop?.expectedPrice && (
                            <span className="block text-xs text-gray-400">
                              Ask ₹{crop.expectedPrice}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 font-semibold text-[#1F2937]">
                          ₹{(Number(bid.quantity) * Number(bid.bidAmount)).toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-4">
                          <Badge
                            tone={BID_STATUS_TONE[bid.status] || 'neutral'}
                            className="capitalize"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {bid.status}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-right text-xs text-gray-500">
                          {new Date(bid.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Live Recommended Farm Lots */}
      <section className="mt-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#1F2937]">
              Latest Active Farm Lots
            </h2>
            <p className="text-sm text-gray-600">
              Live listings fetched from MongoDB — click any lot to view specs and place a bid.
            </p>
          </div>
          <Link to="/marketplace" className="text-sm font-semibold text-[#15803D] hover:text-[#14532D] hover:underline">
            Explore all lots →
          </Link>
        </div>

        {recommendedCrops.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recommendedCrops.map((crop) => (
              <CropCard key={crop._id} crop={crop} />
            ))}
          </div>
        ) : null}
      </section>
    </div>
  </div>
  );
}
