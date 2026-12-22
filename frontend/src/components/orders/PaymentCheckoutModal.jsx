import { CreditCard, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Modal, Spinner } from '../common';
import { createOrderPayment, simulatePayment } from '../../services/api';

const formatRupees = (paise) =>
  (Number(paise || 0) / 100).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  });

export function PaymentCheckoutModal({
  order,
  open,
  onClose,
  onPaymentComplete,
}) {
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [attempt, setAttempt] = useState(null);
  const [creating, setCreating] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!open) return;
    setPaymentMethod('UPI');
    setAttempt(null);
    setCreating(false);
    setProcessing(false);
    setError('');
    setFeedback('');
  }, [open, order?._id]);

  const handleCreateAttempt = async () => {
    setCreating(true);
    setError('');
    setFeedback('');
    try {
      const response = await createOrderPayment(order._id, paymentMethod);
      setAttempt(response.data.payment);
    } catch (requestError) {
      setError(requestError.message || 'Unable to start demo checkout.');
    } finally {
      setCreating(false);
    }
  };

  const handleSimulate = async (outcome) => {
    if (!attempt) return;
    setProcessing(true);
    setError('');
    setFeedback('');
    try {
      const response = await simulatePayment(attempt._id, outcome);
      setAttempt(response.data.payment);
      setFeedback(response.message);
      await onPaymentComplete();
    } catch (requestError) {
      setError(requestError.message || 'Unable to process the demo result.');
    } finally {
      setProcessing(false);
    }
  };

  const handleRetry = () => {
    setAttempt(null);
    setFeedback('');
    setError('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="CropBridge Demo Checkout"
      subtitle={`Order #${order?._id?.slice(-8) || ''}`}
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        <Alert variant="warning" title="DEMO PAYMENT – NO REAL MONEY IS CHARGED">
          This is a simulated educational checkout. Do not enter real card,
          UPI, OTP, or bank credentials.
        </Alert>

        <div className="rounded-xl border border-[#E5E7EB] bg-[#F0FDF4]/60 p-4">
          <p className="text-xs font-medium text-gray-500">Order amount</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#15803D]">
            ₹{Number(order?.totalAmount || 0).toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Crop order #{order?._id?.slice(-8)}
          </p>
        </div>

        {!attempt && (
          <>
            <fieldset disabled={creating || processing}>
              <legend className="mb-2 text-sm font-semibold text-[#1F2937]">
                Choose a demo method
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { value: 'UPI', label: 'UPI simulation', Icon: Smartphone },
                  { value: 'CARD', label: 'Card simulation', Icon: CreditCard },
                ].map(({ value, label, Icon }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPaymentMethod(value)}
                    aria-pressed={paymentMethod === value}
                    className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${
                      paymentMethod === value
                        ? 'border-[#15803D] bg-[#F0FDF4] text-[#14532D]'
                        : 'border-[#E5E7EB] bg-white text-gray-600 hover:border-[#86EFAC]'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span className="text-sm font-semibold">{label}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            {error && <Alert variant="error">{error}</Alert>}
            <Button
              className="w-full"
              onClick={handleCreateAttempt}
              disabled={creating}
            >
              {creating ? 'Starting demo checkout...' : 'Continue to Demo Checkout'}
            </Button>
          </>
        )}

        {attempt && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone={attempt.status === 'paid' ? 'success' : attempt.status === 'failed' ? 'danger' : 'warning'}>
                {attempt.status === 'paid'
                  ? 'Payment Successful (Demo)'
                  : attempt.status === 'failed'
                    ? 'Payment Failed'
                    : `Demo ${attempt.paymentMethod}`}
              </Badge>
              <span className="text-sm font-bold text-[#1F2937]">
                {formatRupees(attempt.amount)}
              </span>
            </div>

            {attempt.status === 'pending' && (
              <>
                <p className="text-sm text-gray-600">
                  Choose a simulated result. No payment network or financial
                  account is contacted.
                </p>
                {error && <Alert variant="error">{error}</Alert>}
                {processing ? (
                  <div className="flex items-center justify-center gap-3 rounded-xl bg-[#F0FDF4] py-5 text-sm font-medium text-[#14532D]">
                    <Spinner size="sm" label="Processing demo payment..." />
                    Processing simulated result...
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Button onClick={() => handleSimulate('SUCCESS')}>
                      Simulate Success
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleSimulate('FAILURE')}
                    >
                      Simulate Failure
                    </Button>
                  </div>
                )}
              </>
            )}

            {feedback && (
              <Alert variant={attempt.status === 'paid' ? 'success' : 'error'}>
                {feedback}
              </Alert>
            )}
            {attempt.status === 'failed' && (
              <Button variant="outline" onClick={handleRetry} disabled={processing}>
                Retry with a new payment attempt
              </Button>
            )}
            {attempt.status === 'paid' && (
              <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4">
                <p className="text-xs font-medium text-gray-500">
                  Demo transaction reference
                </p>
                <p className="mt-1 break-all font-mono text-sm font-semibold text-[#14532D]">
                  {attempt.transactionId}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
