import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Gavel,
  MapPin,
  Package,
  Phone,
  ShieldAlert,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Badge, Button, Card, Input, Spinner } from '../components/common';
import { useAuth } from '../context/AuthContext';
import { fetchCropById, fetchMyBids, placeBid } from '../services/api';

const formatCountdown = (endTime) => {
  const diff = new Date(endTime).getTime() - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return 'Bidding Closed (Expired)';
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (days > 0) return `${days}d ${hours}h remaining`;
  if (hours > 0) return `${hours}h ${mins}m remaining`;
  return `${Math.max(1, mins)}m remaining`;
};

const getBiddingStatusMeta = (crop, biddingMeta) => {
  const expired =
    biddingMeta?.isExpired ?? new Date(crop.biddingEndTime).getTime() <= Date.now();

  if (crop.status === 'sold') {
    return { label: 'Sold / Unavailable', tone: 'neutral', open: false };
  }
  if (crop.status === 'draft') {
    return { label: 'Draft / Unavailable', tone: 'neutral', open: false };
  }
  if (expired || crop.status === 'expired') {
    return { label: 'Bidding Expired', tone: 'danger', open: false };
  }
  if (crop.status === 'in_negotiation') {
    return { label: 'In Negotiation (Open)', tone: 'warning', open: true };
  }
  return { label: 'Open for Bidding', tone: 'success', open: true };
};

export function CropDetailPage() {
  const { id } = useParams();
  const { user, isAuthenticated } = useAuth();

  const [crop, setCrop] = useState(null);
  const [biddingMeta, setBiddingMeta] = useState(null);
  const [selectedImage, setSelectedImage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showBidForm, setShowBidForm] = useState(false);
  const [bidAmount, setBidAmount] = useState('');
  const [quantity, setQuantity] = useState('');
  const [message, setMessage] = useState('');
  const [submittingBid, setSubmittingBid] = useState(false);
  const [bidError, setBidError] = useState('');
  const [bidSuccess, setBidSuccess] = useState('');
  const [existingPendingBid, setExistingPendingBid] = useState(null);

  const loadCrop = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchCropById(id);
      const loadedCrop = res.data.crop;
      setCrop(loadedCrop);
      setBiddingMeta(res.data.biddingMeta || null);
      const imgs = loadedCrop.images?.length ? loadedCrop.images : ['/images/crop-wheat.svg'];
      setSelectedImage(imgs[0]);
      setBidAmount(String(loadedCrop.expectedPrice));
      setQuantity(String(loadedCrop.quantity));

      if (isAuthenticated && user?.role === 'buyer') {
        try {
          const myBidsRes = await fetchMyBids();
          const pending = (myBidsRes.data?.bids || []).find(
            (b) =>
              (b.cropId?._id || b.cropId) === loadedCrop._id &&
              b.status === 'pending'
          );
          setExistingPendingBid(pending || null);
        } catch {
          setExistingPendingBid(null);
        }
      } else {
        setExistingPendingBid(null);
      }
    } catch (err) {
      setError(err.message || 'Unable to load crop details.');
    } finally {
      setLoading(false);
    }
  }, [id, isAuthenticated, user?.role]);

  useEffect(() => {
    loadCrop();
  }, [loadCrop]);

  const handleBidSubmit = async (e) => {
    e.preventDefault();
    setBidError('');
    setBidSuccess('');

    if (!statusMeta.open) {
      setBidError('Bidding is closed for this crop listing.');
      return;
    }

    const numAmount = Number(bidAmount);
    const fullLotQuantity = Number(crop.quantity);

    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setBidError('Bid price must be a positive number greater than 0.');
      return;
    }

    setSubmittingBid(true);
    try {
      const res = await placeBid({
        cropId: crop._id,
        bidAmount: numAmount,
        quantity: fullLotQuantity,
        message,
      });
      setBidSuccess(res.message || 'Full-lot bid placed successfully.');
      setShowBidForm(false);
      setMessage('');
      await loadCrop();
    } catch (err) {
      setBidError(
        err.status === 409
          ? err.message || 'You already have a pending bid for this crop listing.'
          : err.message || 'Failed to place bid.'
      );
    } finally {
      setSubmittingBid(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner size="lg" label="Loading crop details..." />
      </div>
    );
  }

  if (error || !crop) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <Alert variant="error" title="Unable to Load Crop Listing">
          {error || 'Crop listing could not be found.'}
        </Alert>
        <div className="mt-4">
          <Link to="/marketplace">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" />
              Back to Marketplace
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const galleryImages = crop.images?.length ? crop.images : ['/images/crop-wheat.svg'];
  const statusMeta = getBiddingStatusMeta(crop, biddingMeta);
  const canPlaceBid = statusMeta.open && isAuthenticated && user?.role === 'buyer';
  const totalBidEstimate =
    Number(bidAmount || 0) > 0 && Number(quantity || 0) > 0
      ? Number(bidAmount) * Number(quantity)
      : 0;

  return (
    <div className="min-h-full bg-[#F0FDF4]/45">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="mb-6">
          <Link
            to="/marketplace"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] hover:text-[#14532D] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Marketplace
          </Link>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Image Gallery */}
          <div className="space-y-4 lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white p-2 shadow-sm">
              <img
                src={selectedImage || galleryImages[0]}
                alt={crop.cropName}
                className="aspect-[4/3] w-full rounded-2xl bg-[#F0FDF4] object-cover"
              />
            </div>

            {galleryImages.length > 1 && (
              <div className="grid grid-cols-5 gap-2.5">
                {galleryImages.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setSelectedImage(imgUrl)}
                    className={`cursor-pointer overflow-hidden rounded-xl border-2 transition-all ${
                      selectedImage === imgUrl
                        ? 'border-[#15803D] ring-2 ring-[#DCFCE7]'
                        : 'border-[#E5E7EB] opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img src={imgUrl} alt={`Thumbnail ${idx + 1}`} className="aspect-square w-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Farmer Info Card */}
            <Card title="Verified Farmer Information" subtitle="Direct farm-gate contact & origin">
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-semibold text-[#1F2937]">
                    <User className="h-4 w-4 text-[#15803D]" />
                    {crop.farmerId?.name || 'Verified Farmer'}
                  </span>
                  <Badge tone="success">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Verified Seller
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-gray-600">
                  <MapPin className="h-4 w-4 shrink-0 text-[#15803D]" />
                  <span>{crop.farmerId?.address || crop.location}</span>
                </div>
                {crop.farmerId?.phone && (
                  <div className="flex items-center gap-2 text-gray-600">
                    <Phone className="h-4 w-4 shrink-0 text-[#15803D]" />
                    <span>{crop.farmerId.phone}</span>
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Details & Bidding Column */}
          <div className="space-y-6 lg:col-span-6">
            <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="mint">{crop.category}</Badge>
                <Badge tone="forest">{crop.quality}</Badge>
                <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
              </div>

              <h1 className="mt-4 font-display text-3xl font-extrabold text-[#1F2937]">
                {crop.cropName}
              </h1>

              <p className="mt-3 text-base leading-relaxed text-gray-600">{crop.description}</p>

              {/* Price & Quantity Highlight */}
              <div className="mt-6 grid gap-4 rounded-2xl border border-[#DCFCE7] bg-[#F0FDF4] p-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Expected Price
                  </p>
                  <p className="mt-1 font-display text-3xl font-extrabold text-[#15803D]">
                    ₹{Number(crop.expectedPrice).toLocaleString('en-IN')}
                    <span className="text-sm font-medium text-gray-500"> / {crop.unit}</span>
                  </p>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Available Quantity
                  </p>
                  <p className="mt-1 flex items-center gap-2 font-display text-2xl font-bold text-[#1F2937]">
                    <Package className="h-5 w-5 text-[#15803D]" />
                    {Number(crop.quantity).toLocaleString('en-IN')} {crop.unit}
                  </p>
                </div>
              </div>

              {/* Bidding Deadline & Activity */}
              <div className="mt-5 space-y-3 rounded-2xl border border-[#E5E7EB] p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-medium text-[#1F2937]">
                    <CalendarClock className="h-4 w-4 text-[#15803D]" />
                    Bidding Deadline
                  </span>
                  <span className="font-semibold text-[#1F2937]">
                    {new Date(crop.biddingEndTime).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-gray-500">Time Remaining</span>
                  <span className={`font-bold ${statusMeta.open ? 'text-[#15803D]' : 'text-red-600'}`}>
                    {formatCountdown(crop.biddingEndTime)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-2.5 text-xs">
                  <span className="text-gray-500">
                    Bids Received: <strong className="text-[#1F2937]">{biddingMeta?.bidCount ?? 0}</strong>
                  </span>
                  {biddingMeta?.highestBid && (
                    <span className="text-gray-500">
                      Highest Bid:{' '}
                      <strong className="text-[#15803D]">
                        ₹{Number(biddingMeta.highestBid).toLocaleString('en-IN')}/{crop.unit}
                      </strong>
                    </span>
                  )}
                </div>
              </div>

              {/* Alerts for Unavailable / Auth / Bid Result */}
              {!statusMeta.open && (
                <Alert variant="error" className="mt-5" title="Bidding Unavailable">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>
                      This listing is <strong>{statusMeta.label}</strong>. Buyers cannot place bids
                      on expired or unavailable listings.
                    </p>
                  </div>
                </Alert>
              )}

              {bidSuccess && (
                <Alert variant="success" className="mt-5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{bidSuccess}</span>
                  </div>
                </Alert>
              )}

              {bidError && (
                <Alert variant="error" className="mt-5">
                  {bidError}
                </Alert>
              )}

              {/* Place Bid CTA & Form */}
              <div className="mt-6">
                {!statusMeta.open ? (
                  <Button size="lg" className="w-full" disabled>
                    <Gavel className="h-4 w-4" />
                    Place Bid (Closed)
                  </Button>
                ) : !isAuthenticated ? (
                  <div className="space-y-3">
                    <Link to="/login">
                      <Button size="lg" className="w-full">
                        <Gavel className="h-4 w-4" />
                        Sign In as Buyer to Place Bid
                      </Button>
                    </Link>
                  </div>
                ) : user?.role !== 'buyer' ? (
                  <Alert variant="warning">
                    Signed in as <strong className="capitalize">{user.role}</strong>. Switch to a
                    Buyer account to place bids on marketplace crops.
                  </Alert>
                ) : existingPendingBid ? (
                  <Alert variant="warning" title="Pending Bid Already Exists">
                    You already have a pending full-lot bid of{' '}
                    <strong>
                      ₹{Number(existingPendingBid.bidAmount).toLocaleString('en-IN')}/{crop.unit}
                    </strong>{' '}
                    for <strong>{Number(existingPendingBid.quantity).toLocaleString('en-IN')} {crop.unit}</strong>{' '}
                    on this crop. Each buyer can submit only one pending bid per crop.
                  </Alert>
                ) : !showBidForm ? (
                  <Button
                    size="lg"
                    className="w-full"
                    disabled={!canPlaceBid}
                    onClick={() => setShowBidForm(true)}
                  >
                    <Gavel className="h-4 w-4" />
                    Place Bid
                  </Button>
                ) : (
                  <form
                    onSubmit={handleBidSubmit}
                    className="space-y-4 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-5"
                  >
                    <h3 className="font-display text-base font-bold text-[#1F2937]">
                      Submit Full-Lot Direct Bid
                    </h3>
                    <Alert variant="info">
                      Full-lot bidding is required: your bid applies to the entire available crop
                      quantity of{' '}
                      <strong>
                        {Number(crop.quantity).toLocaleString('en-IN')} {crop.unit}
                      </strong>
                      .
                    </Alert>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input
                        id="bid-amount"
                        label={`Bid Price (₹ / ${crop.unit})`}
                        type="number"
                        min="0.01"
                        step="any"
                        value={bidAmount}
                        onChange={(e) => setBidAmount(e.target.value)}
                        required
                      />
                      <Input
                        id="bid-quantity"
                        label={`Full-Lot Quantity (${crop.unit})`}
                        type="number"
                        value={quantity}
                        readOnly
                        disabled
                        helperText="Locked to full available lot quantity"
                        className="cursor-not-allowed bg-gray-100 text-gray-600"
                      />
                    </div>
                    <Input
                      id="bid-message"
                      label="Pickup / Quality Note (Optional)"
                      placeholder="e.g. Ready for farm-gate pickup within 48 hours"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div>
                        <span className="text-xs text-gray-500">Total Bid Value</span>
                        <p className="font-display text-lg font-bold text-[#14532D]">
                          ₹{totalBidEstimate.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          onClick={() => setShowBidForm(false)}
                          disabled={submittingBid}
                        >
                          Cancel
                        </Button>
                        <Button type="submit" disabled={submittingBid || !canPlaceBid}>
                          {submittingBid ? 'Submitting...' : 'Confirm Bid'}
                        </Button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
