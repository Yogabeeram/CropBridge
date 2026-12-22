import { ImagePlus, Trash2, UploadCloud } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, Button, Input, Modal, Select, Spinner } from '../common';
import { uploadCropImages } from '../../services/api';

const CROP_CATEGORIES = [
  'Grains & Cereals',
  'Vegetables',
  'Fruits',
  'Spices',
  'Pulses & Oilseeds',
  'Coffee & Tea',
  'Other',
];

const CROP_UNITS = [
  { value: 'kg', label: 'Kilogram (kg)' },
  { value: 'quintal', label: 'Quintal (100 kg)' },
  { value: 'ton', label: 'Metric Ton' },
  { value: 'crate', label: 'Crate' },
  { value: 'bag', label: 'Bag' },
];

const QUALITY_GRADES = [
  'Grade A',
  'Export Quality',
  'Organic Certified',
  'FAQ Standard',
];

const CROP_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'in_negotiation', label: 'In Negotiation' },
  { value: 'sold', label: 'Sold' },
  { value: 'draft', label: 'Draft' },
];

const toLocalDatetimeInput = (isoOrDate) => {
  const d = isoOrDate ? new Date(isoOrDate) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const offsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
};

export function CropFormModal({
  open,
  onClose,
  initialCrop = null,
  defaultLocation = '',
  onSubmit,
}) {
  const isEditing = Boolean(initialCrop);

  const [cropName, setCropName] = useState('');
  const [category, setCategory] = useState('Grains & Cereals');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('kg');
  const [quality, setQuality] = useState('Grade A');
  const [expectedPrice, setExpectedPrice] = useState('');
  const [location, setLocation] = useState('');
  const [biddingEndTime, setBiddingEndTime] = useState('');
  const [status, setStatus] = useState('active');
  const [images, setImages] = useState([]);

  const [uploadingImages, setUploadingImages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [errorDetails, setErrorDetails] = useState([]);

  useEffect(() => {
    if (!open) return;

    setError('');
    setErrorDetails([]);
    if (initialCrop) {
      setCropName(initialCrop.cropName || '');
      setCategory(initialCrop.category || 'Grains & Cereals');
      setDescription(initialCrop.description || '');
      setQuantity(String(initialCrop.quantity ?? ''));
      setUnit(initialCrop.unit || 'kg');
      setQuality(initialCrop.quality || 'Grade A');
      setExpectedPrice(String(initialCrop.expectedPrice ?? ''));
      setLocation(initialCrop.location || '');
      setBiddingEndTime(toLocalDatetimeInput(initialCrop.biddingEndTime));
      setStatus(initialCrop.status || 'active');
      setImages(Array.isArray(initialCrop.images) ? initialCrop.images : []);
    } else {
      setCropName('');
      setCategory('Grains & Cereals');
      setDescription('');
      setQuantity('');
      setUnit('kg');
      setQuality('Grade A');
      setExpectedPrice('');
      setLocation(defaultLocation || '');
      setBiddingEndTime(toLocalDatetimeInput());
      setStatus('active');
      setImages([]);
    }
  }, [open, initialCrop, defaultLocation]);

  const handleFileUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (images.length + files.length > 5) {
      setError('You can attach a maximum of 5 images per crop listing.');
      return;
    }

    setUploadingImages(true);
    setError('');
    try {
      const res = await uploadCropImages(files);
      const uploadedUrls = res.data?.images || [];
      setImages((prev) => [...prev, ...uploadedUrls].slice(0, 5));
    } catch (err) {
      setError(err.message || 'Image upload failed. Please try again.');
    } finally {
      setUploadingImages(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = (indexToRemove) => {
    setImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setErrorDetails([]);

    if (cropName.trim().length < 2) {
      setError('Crop name must be at least 2 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Description must be at least 10 characters.');
      return;
    }
    if (!Number(quantity) || Number(quantity) <= 0) {
      setError('Quantity must be greater than 0.');
      return;
    }
    if (!Number(expectedPrice) || Number(expectedPrice) <= 0) {
      setError('Expected price must be greater than 0.');
      return;
    }
    if (location.trim().length < 2) {
      setError('Please enter your farm or dispatch location.');
      return;
    }
    const endDate = new Date(biddingEndTime);
    if (!biddingEndTime || Number.isNaN(endDate.getTime()) || endDate.getTime() <= Date.now()) {
      setError('Bidding end time must be a valid future date and time.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        cropName: cropName.trim(),
        category,
        description: description.trim(),
        quantity: Number(quantity),
        unit,
        quality,
        expectedPrice: Number(expectedPrice),
        location: location.trim(),
        biddingEndTime: endDate.toISOString(),
        images,
        ...(isEditing ? { status } : {}),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to save crop listing.');
      if (Array.isArray(err.details)) {
        setErrorDetails(err.details);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Crop Listing' : 'Add New Crop Listing'}
      subtitle="Stored directly in MongoDB with Cloudinary image hosting"
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <Alert variant="error" title={error}>
            {errorDetails.length > 0 && (
              <ul className="mt-1 list-disc pl-4 text-xs">
                {errorDetails.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            id="crop-name"
            label="Crop Name"
            placeholder="e.g. Sharbati Wheat (MP Gold)"
            value={cropName}
            onChange={(e) => setCropName(e.target.value)}
            required
          />
          <Select
            id="crop-category"
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={CROP_CATEGORIES}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="crop-description" className="block text-sm font-medium text-[#1F2937]">
            Description &amp; Harvest Specs
          </label>
          <textarea
            id="crop-description"
            rows={3}
            placeholder="Describe harvest quality, moisture content, packaging, and pickup readiness..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#1F2937] placeholder-gray-400 transition-colors hover:border-gray-300 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            id="crop-quantity"
            label="Quantity"
            type="number"
            min="0.01"
            step="any"
            placeholder="e.g. 5000"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
          <Select
            id="crop-unit"
            label="Unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            options={CROP_UNITS}
          />
          <Select
            id="crop-quality"
            label="Quality Grade"
            value={quality}
            onChange={(e) => setQuality(e.target.value)}
            options={QUALITY_GRADES}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            id="crop-price"
            label={`Expected Price (₹ / ${unit})`}
            type="number"
            min="0.01"
            step="any"
            placeholder="e.g. 32"
            value={expectedPrice}
            onChange={(e) => setExpectedPrice(e.target.value)}
            required
          />
          <Input
            id="crop-location"
            label="Farm / Dispatch Location"
            placeholder="e.g. Sehore, Madhya Pradesh"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            required
          />
        </div>

        <div className={`grid gap-4 ${isEditing ? 'sm:grid-cols-2' : 'sm:grid-cols-1'}`}>
          <Input
            id="crop-bidding-end"
            label="Bidding End Time"
            type="datetime-local"
            value={biddingEndTime}
            onChange={(e) => setBiddingEndTime(e.target.value)}
            required
          />
          {isEditing && (
            <Select
              id="crop-status"
              label="Listing Status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              options={CROP_STATUS_OPTIONS}
            />
          )}
        </div>

        {/* Cloudinary Image Upload */}
        <div className="space-y-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#1F2937]">Crop Photos ({images.length}/5)</p>
              <p className="text-xs text-gray-500">
                Upload JPEG, PNG, or WebP photos (max 5 MB each) via Cloudinary
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#15803D] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#DCFCE7]">
              <UploadCloud className="h-4 w-4" />
              {uploadingImages ? 'Uploading...' : 'Upload Images'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleFileUpload}
                disabled={uploadingImages || images.length >= 5}
                className="sr-only"
              />
            </label>
          </div>

          {uploadingImages && <Spinner size="sm" label="Uploading images..." />}

          {images.length > 0 ? (
            <div className="grid grid-cols-3 gap-2.5 pt-2 sm:grid-cols-5">
              {images.map((imgUrl, index) => (
                <div
                  key={`${imgUrl}-${index}`}
                  className="group relative aspect-square overflow-hidden rounded-lg border border-[#E5E7EB] bg-white"
                >
                  <img
                    src={imgUrl}
                    alt={`Crop preview ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(index)}
                    aria-label="Remove image"
                    className="absolute top-1 right-1 cursor-pointer rounded-md bg-[#1F2937]/80 p-1 text-white opacity-90 hover:bg-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 pt-1 text-xs text-gray-500">
              <ImagePlus className="h-4 w-4 text-[#15803D]" />
              No photos uploaded yet.
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[#E5E7EB] pt-4">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || uploadingImages}>
            {submitting
              ? isEditing
                ? 'Saving Changes...'
                : 'Publishing Listing...'
              : isEditing
                ? 'Save Changes'
                : 'Publish Crop Listing'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
