import { MapPin, Search, SlidersHorizontal, Sprout } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, SectionHeading, Spinner } from '../components/common';
import { CropCard } from '../components/marketplace/CropCard';
import { fetchMarketplaceCrops } from '../services/api';

const MARKETPLACE_CATEGORIES = [
  'All',
  'Grains & Cereals',
  'Vegetables',
  'Fruits',
  'Spices',
  'Pulses & Oilseeds',
  'Coffee & Tea',
  'Other',
];

export function MarketplacePage() {
  const [crops, setCrops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [locationFilter, setLocationFilter] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');

  const loadCrops = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMarketplaceCrops({
        search,
        category,
        location: locationFilter,
        minPrice,
        maxPrice,
        sort,
      });
      setCrops(res.data?.crops || []);
    } catch (err) {
      setError(err.message || 'Unable to load crop listings.');
    } finally {
      setLoading(false);
    }
  }, [search, category, locationFilter, minPrice, maxPrice, sort]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCrops();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadCrops]);

  const resetFilters = () => {
    setSearch('');
    setCategory('All');
    setLocationFilter('');
    setMinPrice('');
    setMaxPrice('');
    setSort('newest');
  };

  return (
    <div className="min-h-full bg-[#F0FDF4]/45">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <SectionHeading
          eyebrow="Live MongoDB Marketplace"
          title="Verified Harvest Lots Open for Bidding"
          description="Search active crops directly from verified farmers. Filter by category, region, and price range, then inspect full lot details to place your bid."
          action={
            <Badge tone="success" className="px-3 py-1.5">
              <Sprout className="h-3.5 w-3.5" />
              {crops.length} Active {crops.length === 1 ? 'Lot' : 'Lots'}
            </Badge>
          }
        />

        {/* Search & Filter Controls */}
        <div className="mt-8 space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5">
          <div className="grid gap-3 md:grid-cols-12">
            {/* Search by crop name */}
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by crop name..."
                aria-label="Search by crop name"
                className="w-full rounded-xl border border-[#E5E7EB] bg-white py-2.5 pr-4 pl-10 text-sm text-[#1F2937] placeholder-gray-400 transition-colors hover:border-gray-300 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
              />
            </div>

            {/* Filter by location */}
            <div className="relative md:col-span-3">
              <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                placeholder="Filter by location..."
                aria-label="Filter by location"
                className="w-full rounded-xl border border-[#E5E7EB] bg-white py-2.5 pr-4 pl-10 text-sm text-[#1F2937] placeholder-gray-400 transition-colors hover:border-gray-300 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
              />
            </div>

            {/* Price Range */}
            <div className="grid grid-cols-2 gap-2 md:col-span-3">
              <input
                type="number"
                min="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="Min ₹"
                aria-label="Minimum price"
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm text-[#1F2937] placeholder-gray-400 transition-colors hover:border-gray-300 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
              />
              <input
                type="number"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max ₹"
                aria-label="Maximum price"
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm text-[#1F2937] placeholder-gray-400 transition-colors hover:border-gray-300 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
              />
            </div>

            {/* Sort */}
            <div className="flex items-center gap-2 md:col-span-2">
              <SlidersHorizontal className="hidden h-4 w-4 shrink-0 text-gray-500 xl:block" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                aria-label="Sort crops"
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm text-[#1F2937] transition-colors hover:border-gray-300 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
              >
                <option value="newest">Newest Listings</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          {/* Category Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {MARKETPLACE_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                      active
                        ? 'bg-[#15803D] text-white shadow-xs'
                        : 'bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {(search || category !== 'All' || locationFilter || minPrice || maxPrice || sort !== 'newest') && (
              <button
                type="button"
                onClick={resetFilters}
                className="cursor-pointer text-xs font-semibold text-[#15803D] hover:text-[#14532D] hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        {error && (
          <Alert variant="error" className="mt-6">
            {error}
          </Alert>
        )}

        {/* Results Grid */}
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" label="Loading live crop listings..." />
          </div>
        ) : crops.length > 0 ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {crops.map((crop) => (
              <CropCard key={crop._id} crop={crop} />
            ))}
          </div>
        ) : (
          <div className="mt-10 rounded-2xl border border-dashed border-[#E5E7EB] bg-white px-6 py-14 text-center">
            <p className="font-display text-lg font-bold text-[#1F2937]">
              No matching crop listings found
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Try adjusting your search term, location, price range, or category filters.
            </p>
            <Button variant="outline" className="mt-5" onClick={resetFilters}>
              Reset All Filters
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
