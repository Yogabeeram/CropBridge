import { useEffect, useState } from 'react';
import { Badge, Button, Card } from '../common';
import {
  assignOrderTransport,
  updateTransportStatus,
} from '../../services/api';

const TRANSPORT_STATUS_LABELS = {
  assigned: 'Assigned',
  picked_up: 'Picked Up',
  in_transit: 'In Transit',
  delivered: 'Delivered',
};

const NEXT_TRANSPORT_STATUS = {
  assigned: 'picked_up',
  picked_up: 'in_transit',
  in_transit: 'delivered',
};

const STATUS_TONES = {
  assigned: 'info',
  picked_up: 'warning',
  in_transit: 'forest',
  delivered: 'success',
};

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : 'Not recorded';

const EMPTY_FORM = {
  transporterName: '',
  transporterPhone: '',
  vehicleNumber: '',
  vehicleType: '',
  pickupLocation: '',
  deliveryLocation: '',
  estimatedDeliveryDate: '',
};

export function TransportPanel({
  order,
  viewerRole,
  initialTransport = null,
  onTransportChange,
}) {
  const [transport, setTransport] = useState(initialTransport);
  const [form, setForm] = useState(EMPTY_FORM);
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setTransport(initialTransport || null);
  }, [initialTransport]);

  const canAssign =
    viewerRole === 'farmer' &&
    order.paymentStatus === 'paid' &&
    !['cancelled', 'delivered'].includes(order.status);
  const nextStatus = transport
    ? NEXT_TRANSPORT_STATUS[transport.status]
    : null;

  const publishTransport = (nextTransport) => {
    setTransport(nextTransport);
    onTransportChange?.(nextTransport);
  };

  const handleAssign = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const response = await assignOrderTransport(order._id, form);
      publishTransport(response.data.transport);
      setFeedback('Transport assigned. Delivery tracking is now available.');
    } catch (err) {
      setError(err.message || 'Unable to assign transport.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (event) => {
    event.preventDefault();
    if (!nextStatus) return;
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const response = await updateTransportStatus(transport._id, {
        status: nextStatus,
        location,
        note,
      });
      publishTransport(response.data.transport);
      setLocation('');
      setNote('');
      setFeedback(`Delivery status updated to ${TRANSPORT_STATUS_LABELS[nextStatus]}.`);
    } catch (err) {
      setError(err.message || 'Unable to update delivery status.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Transport & delivery" subtitle="Delivery assignment and tracking">
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}
      {feedback && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          {feedback}
        </div>
      )}

      {!transport && viewerRole === 'farmer' && canAssign ? (
        <form className="space-y-4" onSubmit={handleAssign}>
          <p className="text-sm text-gray-600">
            Add the transporter and route details to make delivery tracking available to the buyer.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ['transporterName', 'Transporter name', 'text'],
              ['transporterPhone', 'Transporter phone', 'tel'],
              ['vehicleNumber', 'Vehicle number', 'text'],
              ['vehicleType', 'Vehicle type', 'text'],
              ['pickupLocation', 'Pickup location', 'text'],
              ['deliveryLocation', 'Delivery location', 'text'],
              ['estimatedDeliveryDate', 'Estimated delivery', 'datetime-local'],
            ].map(([field, label, type]) => (
              <label key={field} className="space-y-1.5 text-sm font-medium text-[#1F2937]">
                <span>{label}</span>
                <input
                  type={type}
                  required
                  value={form[field]}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, [field]: event.target.value }))
                  }
                  className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
                />
              </label>
            ))}
          </div>
          <Button type="submit" disabled={saving}>
            {saving ? 'Assigning...' : 'Assign transport'}
          </Button>
        </form>
      ) : !transport ? (
        <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F0FDF4]/40 px-4 py-5 text-center">
          <p className="font-semibold text-[#1F2937]">No transport assigned yet</p>
          <p className="mt-1 text-sm text-gray-600">
            {viewerRole === 'buyer'
              ? 'The farmer has not added delivery details. Check back later for tracking updates.'
              : order.paymentStatus !== 'paid'
                ? 'Transport can be assigned after the demo payment is successful.'
                : 'Transport assignment is unavailable for this order.'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-gray-500">Current delivery status</p>
              <Badge className="mt-1" tone={STATUS_TONES[transport.status] || 'neutral'}>
                {TRANSPORT_STATUS_LABELS[transport.status] || transport.status}
              </Badge>
            </div>
            {transport.status === 'delivered' && (
              <span className="text-xs font-medium text-green-800">
                Delivery complete
              </span>
            )}
          </div>

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-gray-500">Transporter</dt>
              <dd className="font-semibold text-[#1F2937]">{transport.transporterName}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Contact</dt>
              <dd className="font-semibold text-[#1F2937]">{transport.transporterPhone}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Vehicle</dt>
              <dd className="font-semibold text-[#1F2937]">
                {transport.vehicleNumber} · {transport.vehicleType}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Estimated delivery</dt>
              <dd className="font-semibold text-[#1F2937]">
                {formatDate(transport.estimatedDeliveryDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Pickup location</dt>
              <dd className="font-semibold text-[#1F2937]">{transport.pickupLocation}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Delivery location</dt>
              <dd className="font-semibold text-[#1F2937]">{transport.deliveryLocation}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Actual pickup</dt>
              <dd className="font-semibold text-[#1F2937]">
                {formatDate(transport.actualPickupDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Actual delivery</dt>
              <dd className="font-semibold text-[#1F2937]">
                {formatDate(transport.actualDeliveryDate)}
              </dd>
            </div>
          </dl>

          {viewerRole === 'farmer' && nextStatus && (
            <form
              onSubmit={handleStatusUpdate}
              className="space-y-3 border-t border-[#E5E7EB] pt-4"
            >
              <h3 className="text-sm font-bold text-[#1F2937]">
                Record {TRANSPORT_STATUS_LABELS[nextStatus]} milestone
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 text-sm font-medium text-[#1F2937]">
                  <span>Current location</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={200}
                    value={location}
                    onChange={(event) => setLocation(event.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
                  />
                </label>
                <label className="space-y-1.5 text-sm font-medium text-[#1F2937]">
                  <span>Note (optional)</span>
                  <input
                    type="text"
                    maxLength={500}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
                  />
                </label>
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? 'Updating...' : `Record ${TRANSPORT_STATUS_LABELS[nextStatus]}`}
              </Button>
            </form>
          )}

          <div className="border-t border-[#E5E7EB] pt-4">
            <h3 className="mb-3 text-sm font-bold text-[#1F2937]">Tracking history</h3>
            {transport.trackingHistory?.length ? (
              <ol className="space-y-3">
                {transport.trackingHistory.map((event, index) => (
                  <li
                    key={event._id || `${event.status}-${event.timestamp}-${index}`}
                    className="flex gap-3"
                  >
                    <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#15803D]" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1F2937]">
                        {TRANSPORT_STATUS_LABELS[event.status] || event.status}
                        {event.location ? ` · ${event.location}` : ''}
                      </p>
                      <p className="text-xs text-gray-500">{formatDate(event.timestamp)}</p>
                      {event.note && <p className="mt-1 text-sm text-gray-600">{event.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-gray-500">No delivery updates have been recorded.</p>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
