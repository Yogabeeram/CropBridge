import { BadgeCheck, Calendar, Droplets, MapPin, Package, CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Input, Modal } from '../common';

export function CropDetailModal({ crop, onClose, onOfferSubmitted }) {
  const [quantityKg, setQuantityKg] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (crop) {
      setQuantityKg(String(crop.minOrderKg));
      setOfferPrice(String(crop.expectedPrice));
      setNote('');
      setSubmitted(false);
    }
  }, [crop]);

  if (!crop) return null;

  const totalEstimate =
    Number(quantityKg || 0) > 0 && Number(offerPrice || 0) > 0
      ? Number(quantityKg) * Number(offerPrice)
      : 0;

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);
    onOfferSubmitted?.({
      crop,
      quantityKg: Number(quantityKg),
      offeredPrice: Number(offerPrice),
      note,
    });
  };

  return (
    <Modal
      open={Boolean(crop)}
      onClose={onClose}
      title={crop.name}
      subtitle={`${crop.farmName} • ${crop.location}`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-5">
          <div className="overflow-hidden rounded-xl bg-[#F0FDF4] sm:col-span-2">
            <img src={crop.image} alt={crop.name} className="h-full w-full object-cover" />
          </div>
          <div className="space-y-3 sm:col-span-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="forest">{crop.grade}</Badge>
              {crop.organic && <Badge tone="success">Organic</Badge>}
              {crop.verified && (
                <Badge tone="cream">
                  <BadgeCheck className="h-3.5 w-3.5 text-emerald-700" />
                  Verified Farmer
                </Badge>
              )}
            </div>
            <p className="text-sm leading-relaxed text-gray-600">{crop.description}</p>

            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#DCFCE7] bg-[#F0FDF4] p-3 text-xs">
              <div className="flex items-center gap-2 text-[#1F2937]">
                <Package className="h-4 w-4 text-[#15803D]" />
                <span>
                  Available: <strong>{crop.quantityLabel}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#1F2937]">
                <Droplets className="h-4 w-4 text-[#15803D]" />
                <span>
                  Moisture: <strong>{crop.moisture}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#1F2937]">
                <Calendar className="h-4 w-4 text-[#15803D]" />
                <span>{crop.harvestWindow}</span>
              </div>
              <div className="flex items-center gap-2 text-[#1F2937]">
                <MapPin className="h-4 w-4 text-[#15803D]" />
                <span>Min lot: {crop.minOrderKg} kg</span>
              </div>
            </div>
          </div>
        </div>

        {submitted ? (
          <Alert variant="success" title="Direct Offer Sent (Sample Mode)">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <p>
                Your bid of <strong>₹{offerPrice}/kg</strong> for{' '}
                <strong>{Number(quantityKg).toLocaleString()} kg</strong> of {crop.name} has been
                logged to the Buyer Dashboard preview.
              </p>
            </div>
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 border-t border-[#E5E7EB] pt-4">
            <h4 className="text-sm font-bold text-[#1F2937]">Submit Direct Buyer Offer</h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="offer-qty"
                label={`Quantity (${crop.unit})`}
                type="number"
                min={crop.minOrderKg}
                max={crop.quantityKg}
                required
                value={quantityKg}
                onChange={(e) => setQuantityKg(e.target.value)}
                helperText={`Min ${crop.minOrderKg} kg • Max ${crop.quantityKg} kg`}
              />
              <Input
                id="offer-price"
                label={`Your Offer Price (₹ / ${crop.unit})`}
                type="number"
                min={1}
                required
                value={offerPrice}
                onChange={(e) => setOfferPrice(e.target.value)}
                helperText={`Farmer asking price: ₹${crop.expectedPrice}/${crop.unit}`}
              />
            </div>

            <Input
              id="offer-note"
              label="Pickup & Packaging Note (Optional)"
              placeholder="e.g. Need 50 kg PP bags and farm-gate loading on Friday"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3">
              <div>
                <span className="text-xs font-medium text-gray-600">Estimated Lot Value</span>
                <p className="font-display text-lg font-bold text-[#14532D]">
                  ₹{totalEstimate.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit">Send Direct Offer</Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
