import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, Spinner } from '../components/common';
import { OrderCard } from '../components/orders/OrderCard';
import { fetchMyOrders } from '../services/api';

export function BuyerOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMyOrders();
      setOrders(res.data?.orders || []);
    } catch (err) {
      setError(err.message || 'Unable to load your orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <div className="min-h-full bg-[#F0FDF4]/45">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to="/buyer/dashboard"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#15803D] hover:text-[#14532D]"
            >
              <ArrowLeft className="h-4 w-4" />
              Buyer dashboard
            </Link>
            <h1 className="mt-3 font-display text-3xl font-bold text-[#1F2937]">
              My Orders
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              Track the latest status of your confirmed crop orders.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={loadOrders} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {error && (
          <Alert variant="error" className="mt-6">
            {error}
          </Alert>
        )}

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" label="Loading your orders..." />
          </div>
        ) : error ? null : orders.length > 0 ? (
          <div className="mt-7 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {orders.map((order) => (
              <OrderCard key={order._id} order={order} viewerRole="buyer" />
            ))}
          </div>
        ) : (
          <Card className="mt-7">
            <div className="py-8 text-center">
              <h2 className="font-display text-lg font-bold text-[#1F2937]">
                No orders yet
              </h2>
              <p className="mt-1 text-sm text-gray-600">
                Orders appear here after a farmer accepts one of your bids.
              </p>
              <Link to="/marketplace" className="mt-4 inline-block">
                <Button>Browse marketplace</Button>
              </Link>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
