import { ArrowUpRight, BadgeCheck, Clock, MapPin, Package } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button } from '../common';

const formatTimeLeft = (biddingEndTime) => {
  const diffMs = new Date(biddingEndTime).getTime() - Date.now();
  if (Number.isNaN(diffMs) || diffMs <= 0) return 'Expired';

  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(hours / 24);
  if (days >= 1) return `${days}d ${hours % 24}h left`;
  if (hours >= 1) return `${hours}h left`;
  const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
  return `${mins}m left`;
};

const getStatusBadge = (crop) => {
  const expired = new Date(crop.biddingEndTime).getTime() <= Date.now();
  if (crop.status === 'sold') return { label: 'Sold', tone: 'neutral' };
  if (expired || crop.status === 'expired') return { label: 'Expired', tone: 'danger' };
  if (crop.status === 'in_negotiation') return { label: 'In Negotiation', tone: 'warning' };
  return { label: formatTimeLeft(crop.biddingEndTime), tone: 'success' };
};

export function CropCard({ crop }) {
  const imageSrc =
    crop.images && crop.images.length > 0 ? crop.images[0] : '/images/crop-wheat.svg';
  const farmerName = crop.farmerId?.name || 'Verified Farmer';
  const statusMeta = getStatusBadge(crop);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_2px_10px_rgba(20,83,45,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#15803D] hover:shadow-[0_12px_28px_rgba(21,128,61,0.12)]">
      {/* Image Header */}
      <Link to={`/marketplace/${crop._id}`} className="relative aspect-[16/10] overflow-hidden bg-[#F0FDF4]">
        <img
          src={imageSrc}
          alt={crop.cropName}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          loading="lazy"
        />
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <Badge tone={crop.quality?.toLowerCase().includes('organic') ? 'forest' : 'mint'}>
            {crop.quality}
          </Badge>
          <Badge tone={statusMeta.tone}>
            <Clock className="h-3 w-3" />
            {statusMeta.label}
          </Badge>
        </div>
      </Link>

      {/* Content */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#15803D]">
            {crop.category}
          </p>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#14532D]">
            <BadgeCheck className="h-3.5 w-3.5 text-[#15803D]" />
            {farmerName}
          </span>
        </div>

        <Link to={`/marketplace/${crop._id}`} className="mt-1">
          <h3 className="text-lg font-bold leading-snug text-[#1F2937] transition-colors group-hover:text-[#15803D]">
            {crop.cropName}
          </h3>
        </Link>

        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-gray-600">
          {crop.description}
        </p>

        {/* Key Trade Specs */}
        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#DCFCE7] bg-[#F0FDF4] p-3 text-xs">
          <div>
            <dt className="flex items-center gap-1 text-gray-500">
              <Package className="h-3.5 w-3.5 text-[#15803D]" />
              Quantity
            </dt>
            <dd className="mt-0.5 text-sm font-bold text-[#1F2937]">
              {Number(crop.quantity).toLocaleString('en-IN')} {crop.unit}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-gray-500">
              <MapPin className="h-3.5 w-3.5 text-[#15803D]" />
              Location
            </dt>
            <dd className="mt-0.5 truncate text-sm font-semibold text-[#1F2937]" title={crop.location}>
              {crop.location}
            </dd>
          </div>
        </dl>

        {/* Price & Action */}
        <div className="mt-5 flex items-end justify-between gap-3 border-t border-[#E5E7EB] pt-4">
          <div>
            <span className="text-xs font-medium text-gray-500">Expected Price</span>
            <div className="flex items-baseline gap-1">
              <span className="font-display text-2xl font-extrabold text-[#15803D]">
                ₹{Number(crop.expectedPrice).toLocaleString('en-IN')}
              </span>
              <span className="text-xs font-medium text-gray-500">/ {crop.unit}</span>
            </div>
          </div>

          <Link to={`/marketplace/${crop._id}`}>
            <Button size="sm">
              View &amp; Bid
              <ArrowUpRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </article>
  );
}
