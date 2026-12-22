import {
  ArrowRight,
  CalendarClock,
  CreditCard,
  Package,
  Truck,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card } from '../common';

export const ORDER_STATUS_FLOW = [
  'confirmed',
  'processing',
  'ready_for_pickup',
  'in_transit',
  'delivered',
];

const ORDER_STATUS_LABELS = {
  confirmed: 'Confirmed',
  processing: 'Processing',
  ready_for_pickup: 'Ready for Pickup',
  in_transit: 'In Transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const ORDER_STATUS_TONES = {
  confirmed: 'info',
  processing: 'warning',
  ready_for_pickup: 'warning',
  in_transit: 'forest',
  delivered: 'success',
  cancelled: 'neutral',
};

export const getNextOrderStatus = (status) => {
  const currentIndex = ORDER_STATUS_FLOW.indexOf(status);
  return currentIndex >= 0 ? ORDER_STATUS_FLOW[currentIndex + 1] || null : null;
};

export const getOrderStatusLabel = (status) =>
  ORDER_STATUS_LABELS[status] || status.replace(/_/g, ' ');

export function OrderStatusBadge({ status }) {
  return (
    <Badge tone={ORDER_STATUS_TONES[status] || 'neutral'}>
      {getOrderStatusLabel(status)}
    </Badge>
  );
}

export function OrderCard({
  order,
  viewerRole,
  onAdvance,
  updating = false,
}) {
  const nextStatus = getNextOrderStatus(order.status);
  const counterparty = viewerRole === 'buyer' ? order.farmerId : order.buyerId;
  const paymentIsPaid =
    order.paymentStatus === 'paid' || order.paymentSummary?.status === 'paid';
  const paymentFailed = !paymentIsPaid && order.paymentSummary?.status === 'failed';
  const paymentLabel = paymentIsPaid
    ? 'Payment Successful (Demo)'
    : paymentFailed
      ? 'Payment Failed'
      : 'Payment Pending';
  const paymentTone = paymentIsPaid ? 'success' : paymentFailed ? 'danger' : 'warning';
  const canPay =
    viewerRole === 'buyer' &&
    order.status === 'confirmed' &&
    !paymentIsPaid;
  const canAdvance =
    viewerRole === 'farmer' &&
    nextStatus &&
    (nextStatus !== 'processing' || paymentIsPaid);

  return (
    <Card className="h-full">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#15803D]">
            Order #{order._id.slice(-8)}
          </p>
          <h2 className="mt-1 text-lg font-bold text-[#1F2937]">
            {order.cropId?.cropName || 'Crop order'}
          </h2>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-gray-500">Quantity</p>
          <p className="mt-0.5 inline-flex items-center gap-1 font-semibold text-[#1F2937]">
            <Package className="h-3.5 w-3.5 text-[#15803D]" />
            {Number(order.quantity).toLocaleString('en-IN')} {order.unit}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Agreed price</p>
          <p className="mt-0.5 font-semibold text-[#1F2937]">
            ₹{Number(order.agreedPrice).toLocaleString('en-IN')}/{order.unit}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Total amount</p>
          <p className="mt-0.5 font-semibold text-[#15803D]">
            ₹{Number(order.totalAmount).toLocaleString('en-IN')}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Order date</p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[#1F2937]">
            <CalendarClock className="h-3.5 w-3.5 text-[#15803D]" />
            {new Date(order.createdAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
        </div>
        {counterparty?.name && (
          <div>
            <p className="text-xs text-gray-500">
              {viewerRole === 'buyer' ? 'Farmer' : 'Buyer'}
            </p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-[#1F2937]">
              <UserRound className="h-3.5 w-3.5 text-[#15803D]" />
              {counterparty.name}
            </p>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge tone={paymentTone}>
          <CreditCard className="h-3.5 w-3.5" />
          {paymentLabel}
        </Badge>
        {viewerRole === 'farmer' && paymentIsPaid && order.paymentSummary?.transactionId && (
          <span className="break-all font-mono text-[11px] text-gray-500">
            Demo ref: {order.paymentSummary.transactionId}
          </span>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-4">
        <div className="flex flex-wrap items-center gap-4">
          <Link
            to={`/orders/${order._id}`}
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#15803D] hover:text-[#14532D]"
          >
            View order details
            <ArrowRight className="h-4 w-4" />
          </Link>
          {viewerRole === 'buyer' && (
            <Link
              to={`/orders/${order._id}#delivery`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#15803D] hover:text-[#14532D]"
            >
              <Truck className="h-4 w-4" />
              Track Delivery
            </Link>
          )}
          {canPay && (
            <Link
              to={`/orders/${order._id}?checkout=1`}
              className="inline-flex items-center gap-1 rounded-xl bg-[#15803D] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#14532D] sm:text-sm"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Pay Now
            </Link>
          )}
        </div>
        {canAdvance && (
          <Button
            size="sm"
            onClick={() => onAdvance(order, nextStatus)}
            disabled={updating}
          >
            {updating ? 'Updating...' : `Move to ${ORDER_STATUS_LABELS[nextStatus]}`}
          </Button>
        )}
      </div>
    </Card>
  );
}
