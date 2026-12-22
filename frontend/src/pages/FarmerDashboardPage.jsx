import {
  CalendarClock,
  Check,
  Edit3,
  IndianRupee,
  MapPin,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  Sprout,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Modal,
  Spinner,
  StatCard,
} from '../components/common';
import { CropFormModal } from '../components/farmer/CropFormModal';
import { OrderCard } from '../components/orders/OrderCard';
import { TransportPanel } from '../components/orders/TransportPanel';
import { useAuth } from '../context/AuthContext';
import {
  createCropListing,
  deleteCropListing,
  fetchMyOrders,
  fetchFarmerIncomingBids,
  fetchMyCrops,
  respondToFarmerBid,
  updateOrderStatus,
  updateCropListing,
} from '../services/api';

const STATUS_BADGE = {
  active: { label: 'Active', tone: 'success' },
  in_negotiation: { label: 'In Negotiation', tone: 'warning' },
  sold: { label: 'Sold', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'danger' },
  draft: { label: 'Draft', tone: 'cream' },
};

const OFFER_STATUS_TONE = {
  pending: 'warning',
  accepted: 'success',
  rejected: 'danger',
  withdrawn: 'neutral',
};

export function FarmerDashboardPage() {
  const { user } = useAuth();
  const verificationStatus = user?.verificationStatus || 'pending';
  const isVerifiedFarmer = verificationStatus === 'verified';

  const [crops, setCrops] = useState([]);
  const [loadingCrops, setLoadingCrops] = useState(true);
  const [offers, setOffers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCrop, setEditingCrop] = useState(null);
  const [cropToDelete, setCropToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadMyCrops = useCallback(async () => {
    setLoadingCrops(true);
    setError('');
    try {
      const [cropsRes, bidsRes, ordersRes] = await Promise.all([
        fetchMyCrops(),
        fetchFarmerIncomingBids(),
        fetchMyOrders(),
      ]);
      setCrops(cropsRes.data?.crops || []);
      setOffers(bidsRes.data?.bids || []);
      setOrders(ordersRes.data?.orders || []);
    } catch (err) {
      setError(err.message || 'Failed to load your crop listings.');
    } finally {
      setLoadingCrops(false);
    }
  }, []);

  useEffect(() => {
    loadMyCrops();
  }, [loadMyCrops]);

  const activeLotsCount = crops.filter(
    (c) => c.status === 'active' || c.status === 'in_negotiation'
  ).length;
  const totalLotValue = crops.reduce(
    (sum, c) => sum + Number(c.quantity || 0) * Number(c.expectedPrice || 0),
    0
  );
  const pendingOffersCount = offers.filter((offer) => offer.status === 'pending').length;

  const handleOpenAddModal = () => {
    setEditingCrop(null);
    setFormOpen(true);
  };

  const handleOpenEditModal = (crop) => {
    setEditingCrop(crop);
    setFormOpen(true);
  };

  const handleSaveCrop = async (payload) => {
    setError('');
    setFeedback('');

    if (editingCrop) {
      const res = await updateCropListing(editingCrop._id, payload);
      setCrops((prev) =>
        prev.map((c) => (c._id === editingCrop._id ? res.data.crop : c))
      );
      setFeedback(res.message || 'Crop listing updated.');
    } else {
      const res = await createCropListing(payload);
      setCrops((prev) => [res.data.crop, ...prev]);
      setFeedback(res.message || 'Crop listing created.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!cropToDelete) return;
    setDeleting(true);
    setError('');
    setFeedback('');

    try {
      const res = await deleteCropListing(cropToDelete._id);
      setCrops((prev) => prev.filter((c) => c._id !== cropToDelete._id));
      setFeedback(res.message || 'Crop listing deleted.');
      setCropToDelete(null);
    } catch (err) {
      setError(err.message || 'Failed to delete crop listing.');
    } finally {
      setDeleting(false);
    }
  };

  const handleOfferAction = async (offerId, status) => {
    setError('');
    setFeedback('');
    try {
      const res = await respondToFarmerBid(offerId, status);
      setOffers((prev) =>
        prev.map((offer) =>
          offer._id === offerId ? { ...offer, status: res.data.bid.status } : offer
        )
      );
      setFeedback(res.message || `Bid ${status}.`);
    } catch (err) {
      setError(err.message || 'Unable to update bid status.');
    }
  };

  const handleAdvanceOrder = async (order, status) => {
    setError('');
    setFeedback('');
    setUpdatingOrderId(order._id);
    try {
      const res = await updateOrderStatus(order._id, status);
      setOrders((prev) =>
        prev.map((item) =>
          item._id === order._id
            ? {
                ...res.data.order,
                paymentSummary: item.paymentSummary,
                transport: item.transport,
              }
            : item
        )
      );
      setFeedback(res.message || 'Order status updated.');
    } catch (err) {
      setError(err.message || 'Unable to update order status.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleTransportChange = (orderId, transport) => {
    setOrders((prev) =>
      prev.map((order) =>
        order._id === orderId ? { ...order, transport } : order
      )
    );
  };

  return (
    <div className="min-h-full bg-[#F0FDF4]/45">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="forest">
                <Sprout className="h-3.5 w-3.5" />
                Farmer Portal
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
          <Button variant="outline" size="sm" onClick={loadMyCrops} disabled={loadingCrops}>
            <RefreshCw className={`h-4 w-4 ${loadingCrops ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={handleOpenAddModal}
            disabled={!isVerifiedFarmer}
          >
            <Plus className="h-4 w-4" />
            Add Crop Listing
          </Button>
        </div>

        {!isVerifiedFarmer && (
          <Alert variant="warning" className="mt-5" title="Farmer verification required">
            Your account is {verificationStatus}. Crop listings and bid responses are
            available after an administrator verifies your farmer profile.
          </Alert>
        )}
      </div>

      {error && (
        <Alert variant="error" className="mt-5">
          {error}
        </Alert>
      )}
      {feedback && (
        <Alert variant="success" className="mt-5">
          {feedback}
        </Alert>
      )}

      {/* KPI Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="My Total Listings"
          value={crops.length}
          helper="Saved in MongoDB"
          icon={Sprout}
        />
        <StatCard
          label="Open for Bidding"
          value={activeLotsCount}
          helper="Active & negotiating lots"
          icon={Package}
        />
        <StatCard
          label="Pending Buyer Offers"
          value={pendingOffersCount}
          trend="Direct Bids"
          helper="0% commission"
          icon={MessageSquare}
        />
        <StatCard
          label="Estimated Portfolio Value"
          value={`₹${totalLotValue.toLocaleString('en-IN')}`}
          trend="Farm-gate pricing"
          icon={IndianRupee}
        />
      </div>

      <section className="mt-8">
        <div className="mb-4">
          <h2 className="font-display text-xl font-bold text-[#1F2937]">
            Crop Orders
          </h2>
          <p className="text-sm text-gray-600">
            Advance confirmed orders through their pickup and delivery milestones.
          </p>
        </div>
        {loadingCrops ? (
          <div className="flex justify-center rounded-2xl border border-[#E5E7EB] bg-white py-8">
            <Spinner label="Loading your orders..." />
          </div>
        ) : error ? null : orders.length > 0 ? (
          <div className="grid gap-5 lg:grid-cols-2">
            {orders.map((order) => (
              <div key={order._id} className="space-y-5">
                <OrderCard
                  order={order}
                  viewerRole="farmer"
                  onAdvance={handleAdvanceOrder}
                  updating={updatingOrderId === order._id}
                />
                <TransportPanel
                  order={order}
                  viewerRole="farmer"
                  initialTransport={order.transport}
                  onTransportChange={(transport) =>
                    handleTransportChange(order._id, transport)
                  }
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white px-6 py-8 text-center">
            <p className="font-semibold text-[#1F2937]">No orders yet</p>
            <p className="mt-1 text-sm text-gray-500">
              Orders appear here after you accept a buyer bid.
            </p>
          </div>
        )}
      </section>

      {/* Main Content Grid */}
      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <Card
            title="My Crop Listings"
            subtitle="Create, edit, and manage your direct-to-buyer harvest lots"
            bodyClassName="p-0"
          >
            {loadingCrops ? (
              <div className="flex justify-center py-12">
                <Spinner label="Loading your crop listings..." />
              </div>
            ) : crops.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="font-display text-base font-bold text-[#1F2937]">
                  No crop listings yet
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  Publish your first harvest lot with photos, quantity, and bidding deadline.
                </p>
                <Button
                  className="mt-4"
                  size="sm"
                  onClick={handleOpenAddModal}
                  disabled={!isVerifiedFarmer}
                >
                  <Plus className="h-4 w-4" />
                  Add Your First Crop
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {crops.map((crop) => {
                  const statusMeta = STATUS_BADGE[crop.status] || {
                    label: crop.status,
                    tone: 'neutral',
                  };
                  const coverImage =
                    crop.images && crop.images.length > 0
                      ? crop.images[0]
                      : '/images/crop-wheat.svg';

                  return (
                    <div
                      key={crop._id}
                      className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-[#F0FDF4]/40 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-4">
                        <img
                          src={coverImage}
                          alt={crop.cropName}
                          className="h-20 w-24 shrink-0 rounded-xl border border-[#E5E7EB] bg-[#F0FDF4] object-cover"
                        />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-[#1F2937]">{crop.cropName}</h3>
                            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                            <Badge tone="mint">{crop.quality}</Badge>
                          </div>

                          <p className="line-clamp-2 text-xs leading-relaxed text-gray-600">
                            {crop.description}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-gray-500">
                            <span className="font-semibold text-[#1F2937]">
                              {Number(crop.quantity).toLocaleString('en-IN')} {crop.unit}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[#15803D]" />
                              {crop.location}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <CalendarClock className="h-3.5 w-3.5 text-[#15803D]" />
                              Ends{' '}
                              {new Date(crop.biddingEndTime).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                        <div className="text-left sm:text-right">
                          <p className="font-display text-lg font-extrabold text-[#15803D]">
                            ₹{Number(crop.expectedPrice).toLocaleString('en-IN')}
                            <span className="text-xs font-medium text-gray-500">/{crop.unit}</span>
                          </p>
                          <p className="text-[11px] text-gray-500">{crop.category}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenEditModal(crop)}
                            disabled={!isVerifiedFarmer}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-red-200 text-red-700 hover:border-red-400 hover:bg-red-50 hover:text-red-800"
                            onClick={() => setCropToDelete(crop)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Incoming Offers */}
        <div className="lg:col-span-4">
          <Card
            title="Incoming Buyer Offers"
            subtitle="Recent direct buyer interest"
            action={
              <Badge tone="mint">
                <TrendingUp className="h-3.5 w-3.5 text-[#15803D]" />
                {offers.length} Total
              </Badge>
            }
          >
            <div className="space-y-4">
              {offers.length === 0 ? (
                <p className="py-6 text-center text-xs text-gray-500">
                  No direct buyer bids received yet.
                </p>
              ) : (
                offers.map((offer) => {
                  const unit = offer.cropId?.unit || 'kg';
                  return (
                    <div
                      key={offer._id}
                      className="rounded-xl border border-[#E5E7EB] bg-[#F0FDF4]/60 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#1F2937]">
                            {offer.buyerId?.name || 'Buyer'}
                          </h3>
                          <p className="text-xs text-gray-500">
                            {offer.buyerId?.address || ''} •{' '}
                            {new Date(offer.createdAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                            })}
                          </p>
                        </div>
                        <Badge
                          tone={OFFER_STATUS_TONE[offer.status] || 'neutral'}
                          className="capitalize"
                        >
                          {offer.status}
                        </Badge>
                      </div>

                      <div className="mt-3 rounded-lg border border-[#E5E7EB] bg-white p-3 text-xs">
                        <p className="font-semibold text-[#1F2937]">
                          {offer.cropId?.cropName || 'Crop Lot'}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-gray-600">
                          <span>
                            Qty: {Number(offer.quantity).toLocaleString('en-IN')} {unit}
                          </span>
                          <span>
                            Bid:{' '}
                            <strong className="text-[#15803D]">
                              ₹{Number(offer.bidAmount).toLocaleString('en-IN')}/{unit}
                            </strong>
                          </span>
                        </div>
                        {offer.message && <p className="mt-2 text-gray-500">“{offer.message}”</p>}
                      </div>

                      {offer.status === 'pending' && (
                        <div className="mt-3 flex gap-2">
                          <Button
                            size="sm"
                            className="flex-1"
                            onClick={() => handleOfferAction(offer._id, 'accepted')}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Accept
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            onClick={() => handleOfferAction(offer._id, 'rejected')}
                          >
                            <X className="h-3.5 w-3.5" />
                            Decline
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Add / Edit Crop Modal */}
      <CropFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingCrop(null);
        }}
        initialCrop={editingCrop}
        defaultLocation={user?.address || ''}
        onSubmit={handleSaveCrop}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(cropToDelete)}
        onClose={() => setCropToDelete(null)}
        title="Delete Crop Listing?"
        subtitle="This action permanently removes the crop lot from MongoDB."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to delete{' '}
            <strong className="text-[#1F2937]">{cropToDelete?.cropName}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCropToDelete(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
              {deleting ? 'Deleting...' : 'Delete Listing'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  </div>
  );
}
