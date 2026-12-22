import {
  ArrowLeft,
  CalendarClock,
  CreditCard,
  Package,
  RefreshCw,
  UserRound,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Alert, Badge, Button, Card, Spinner } from '../components/common';
import {
  getNextOrderStatus,
  getOrderStatusLabel,
  ORDER_STATUS_FLOW,
  OrderStatusBadge,
} from '../components/orders/OrderCard';
import { PaymentCheckoutModal } from '../components/orders/PaymentCheckoutModal';
import { TransportPanel } from '../components/orders/TransportPanel';
import { useAuth } from '../context/AuthContext';
import {
  fetchOrderById,
  fetchOrderPayments,
  fetchOrderTransport,
  updateOrderStatus,
} from '../services/api';

export function OrderDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [order, setOrder] = useState(null);
  const [paymentData, setPaymentData] = useState({ order: null, payments: [] });
  const [transport, setTransport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [orderRes, paymentRes, transportRes] = await Promise.all([
        fetchOrderById(id),
        fetchOrderPayments(id),
        fetchOrderTransport(id),
      ]);
      setOrder(orderRes.data.order);
      setPaymentData(paymentRes.data);
      setTransport(transportRes.data.transport);
    } catch (err) {
      setError(err.message || 'Unable to load this order.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    if (!loading && window.location.hash === '#delivery') {
      document.getElementById('delivery')?.scrollIntoView({ block: 'start' });
    }
  }, [loading]);

  useEffect(() => {
    if (
      !loading &&
      user?.role === 'buyer' &&
      order?.status === 'confirmed' &&
      order?.paymentStatus !== 'paid' &&
      searchParams.get('checkout') === '1'
    ) {
      setCheckoutOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('checkout');
      setSearchParams(nextParams, { replace: true });
    }
  }, [loading, order, searchParams, setSearchParams, user]);

  const refreshPaymentDetails = async () => {
    const [orderRes, paymentRes, transportRes] = await Promise.all([
      fetchOrderById(id),
      fetchOrderPayments(id),
      fetchOrderTransport(id),
    ]);
    setOrder(orderRes.data.order);
    setPaymentData(paymentRes.data);
    setTransport(transportRes.data.transport);
  };

  const handleAdvance = async () => {
    const nextStatus = getNextOrderStatus(order?.status);
    if (!nextStatus) return;

    setUpdating(true);
    setActionError('');
    try {
      const res = await updateOrderStatus(order._id, nextStatus);
      setOrder(res.data.order);
    } catch (err) {
      setActionError(err.message || 'Unable to update order status.');
    } finally {
      setUpdating(false);
    }
  };

  const backPath = user?.role === 'buyer' ? '/buyer/orders' : '/farmer/dashboard';

  if (loading) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center">
        <Spinner size="lg" label="Loading order details..." />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <Alert variant="error" title="Unable to Load Order">
          {error || 'Order not found.'}
        </Alert>
        <Link
          to={backPath}
          className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-[#15803D]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to orders
        </Link>
      </div>
    );
  }

  const nextStatus = getNextOrderStatus(order.status);
  const history = order.statusHistory || [];
  const counterparty = user?.role === 'buyer' ? order.farmerId : order.buyerId;
  const payments = paymentData.payments || [];
  const successfulPayment = payments.find((payment) => payment.status === 'paid');
  const latestPayment = payments[0];
  const paymentIsPaid =
    order.paymentStatus === 'paid' || paymentData.order?.paymentStatus === 'paid';
  const paymentFailed = !paymentIsPaid && latestPayment?.status === 'failed';
  const paymentLabel = paymentIsPaid
    ? 'Payment Successful (Demo)'
    : paymentFailed
      ? 'Payment Failed'
      : 'Payment Pending';
  const paymentTone = paymentIsPaid ? 'success' : paymentFailed ? 'danger' : 'warning';
  const canPay =
    user?.role === 'buyer' &&
    order.status === 'confirmed' &&
    !paymentIsPaid;

  return (
    <div className="min-h-full bg-[#F0FDF4]/45">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#15803D] hover:text-[#14532D]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to orders
        </Link>

        <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#15803D]">
              Order #{order._id.slice(-8)}
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold text-[#1F2937]">
              {order.cropId?.cropName || 'Crop order'}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={loadOrder}
              disabled={loading || updating}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <OrderStatusBadge status={order.status} />
          </div>
        </div>

        {actionError && (
          <Alert variant="error" className="mt-5">
            {actionError}
          </Alert>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          <Card
            title="Order summary"
            subtitle="Agreed terms and order details"
            className="lg:col-span-3"
          >
            <dl className="grid gap-5 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-gray-500">Quantity</dt>
                <dd className="mt-1 inline-flex items-center gap-2 font-semibold text-[#1F2937]">
                  <Package className="h-4 w-4 text-[#15803D]" />
                  {Number(order.quantity).toLocaleString('en-IN')} {order.unit}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-gray-500">Agreed price</dt>
                <dd className="mt-1 font-semibold text-[#1F2937]">
                  ₹{Number(order.agreedPrice).toLocaleString('en-IN')}/{order.unit}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-gray-500">Total amount</dt>
                <dd className="mt-1 font-display text-xl font-bold text-[#15803D]">
                  ₹{Number(order.totalAmount).toLocaleString('en-IN')}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-gray-500">Order date</dt>
                <dd className="mt-1 inline-flex items-center gap-2 text-[#1F2937]">
                  <CalendarClock className="h-4 w-4 text-[#15803D]" />
                  {new Date(order.createdAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </dd>
              </div>
              {counterparty?.name && (
                <div>
                  <dt className="text-xs text-gray-500">
                    {user?.role === 'buyer' ? 'Farmer' : 'Buyer'}
                  </dt>
                  <dd className="mt-1 inline-flex items-center gap-2 text-[#1F2937]">
                    <UserRound className="h-4 w-4 text-[#15803D]" />
                    {counterparty.name}
                  </dd>
                </div>
              )}
              {order.updatedAt && (
                <div>
                  <dt className="text-xs text-gray-500">Last updated</dt>
                  <dd className="mt-1 text-sm text-[#1F2937]">
                    {new Date(order.updatedAt).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-6 border-t border-[#E5E7EB] pt-5">
              <p className="text-xs text-gray-500">Payment status</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone={paymentTone}>
                  <CreditCard className="h-3.5 w-3.5" />
                  {paymentLabel}
                </Badge>
                {paymentIsPaid && successfulPayment?.paymentMethod && (
                  <span className="text-xs text-gray-600">
                    Demo {successfulPayment.paymentMethod}
                  </span>
                )}
              </div>
              {paymentIsPaid && successfulPayment?.transactionId && (
                <div className="mt-3">
                  <p className="text-xs text-gray-500">Demo transaction reference</p>
                  <p className="mt-1 break-all font-mono text-sm font-semibold text-[#14532D]">
                    {successfulPayment.transactionId}
                  </p>
                  {successfulPayment.paidAt && (
                    <p className="mt-1 text-xs text-gray-500">
                      Simulated at{' '}
                      {new Date(successfulPayment.paidAt).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  )}
                </div>
              )}
              {paymentFailed && latestPayment?.failureReason && (
                <p className="mt-2 text-sm text-red-700">{latestPayment.failureReason}</p>
              )}
              {canPay && (
                <div className="mt-4">
                  <Button onClick={() => setCheckoutOpen(true)}>
                    <CreditCard className="h-4 w-4" />
                    {paymentFailed ? 'Retry Demo Payment' : 'Pay Now'}
                  </Button>
                  <p className="mt-2 text-xs font-semibold text-amber-800">
                    DEMO PAYMENT – NO REAL MONEY IS CHARGED
                  </p>
                </div>
              )}
            </div>

            {user?.role === 'farmer' &&
              nextStatus &&
              (nextStatus !== 'processing' || paymentIsPaid) && (
              <div className="mt-6 border-t border-[#E5E7EB] pt-5">
                <Button onClick={handleAdvance} disabled={updating}>
                  {updating
                    ? 'Updating status...'
                    : `Advance to ${getOrderStatusLabel(nextStatus)}`}
                </Button>
              </div>
              )}
          </Card>

          <Card
            title="Status history"
            subtitle="Recorded order milestones"
            className="lg:col-span-2"
          >
            {history.length > 0 ? (
              <ol className="space-y-4">
                {history.map((event, index) => {
                  const currentIndex = ORDER_STATUS_FLOW.indexOf(event.status);
                  const isCurrent = event.status === order.status;
                  return (
                    <li key={`${event.status}-${event.changedAt}-${index}`} className="flex gap-3">
                      <span
                        className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                          isCurrent || currentIndex >= 0 ? 'bg-[#15803D]' : 'bg-gray-300'
                        }`}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={isCurrent ? 'success' : 'neutral'}>
                            {getOrderStatusLabel(event.status)}
                          </Badge>
                          {isCurrent && (
                            <span className="text-[11px] font-semibold text-[#15803D]">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-gray-500">
                          {new Date(event.changedAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-sm text-gray-500">
                Status history is unavailable for this existing order.
              </p>
            )}
          </Card>
        </div>
        <div id="delivery" className="mt-6 scroll-mt-24">
          <TransportPanel
            order={order}
            viewerRole={user?.role}
            initialTransport={transport}
            onTransportChange={setTransport}
          />
        </div>
      </div>
      <PaymentCheckoutModal
        order={order}
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        onPaymentComplete={refreshPaymentDetails}
      />
    </div>
  );
}
