import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Handshake,
  Leaf,
  ShieldCheck,
  Sprout,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Badge, Button, SectionHeading, Spinner } from '../components/common';
import { CropCard } from '../components/marketplace/CropCard';
import { PLATFORM_STATS } from '../data/mockData';
import { fetchMarketplaceCrops } from '../services/api';

const FARMER_STEPS = [
  {
    step: '01',
    title: 'List Harvest & Quality Specs',
    description:
      'Upload lot quantity, expected price, quality grade, and bidding deadline in under 3 minutes.',
  },
  {
    step: '02',
    title: 'Receive Direct Buyer Bids',
    description:
      'Verified mills, exporters, and retailers send transparent offers straight to your dashboard.',
  },
  {
    step: '03',
    title: 'Confirm Pickup & Get Paid',
    description:
      'Accept the best offer with zero brokerage deductions and fast direct settlement at dispatch.',
  },
];

const BUYER_STEPS = [
  {
    step: '01',
    title: 'Discover Traceable Farm Lots',
    description:
      'Filter verified harvests by grade, origin region, category, and expected price range.',
  },
  {
    step: '02',
    title: 'Bid Directly Before Deadline',
    description:
      'Submit bids directly to farmers or FPOs without mandi agent fees or hidden markups.',
  },
  {
    step: '03',
    title: 'Schedule Verified Dispatch',
    description:
      'Coordinate bagging, quality inspection, and direct farm-to-warehouse transport seamlessly.',
  },
];

export function HomePage() {
  const [featuredCrops, setFeaturedCrops] = useState([]);
  const [loadingCrops, setLoadingCrops] = useState(true);
  const [cropsError, setCropsError] = useState('');
  const [workflowTab, setWorkflowTab] = useState('farmers');

  useEffect(() => {
    let active = true;
    setLoadingCrops(true);

    fetchMarketplaceCrops({ sort: 'newest' })
      .then((res) => {
        if (active) {
          setFeaturedCrops((res.data?.crops || []).slice(0, 6));
          setCropsError('');
        }
      })
      .catch((err) => {
        if (active) {
          setCropsError(err.message || 'Unable to load live marketplace listings.');
        }
      })
      .finally(() => {
        if (active) setLoadingCrops(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E5E7EB] bg-gradient-to-b from-white via-[#F0FDF4]/60 to-[#F0FDF4]">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:px-8">
          <div className="space-y-6 lg:col-span-6">
            <Badge tone="success" className="px-3 py-1">
              <Leaf className="h-3.5 w-3.5" />
              Direct Farmer-to-Buyer Agricultural Trade
            </Badge>

            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#14532D] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.1]">
              Fresh Harvests Traded Directly.{' '}
              <span className="text-[#15803D]">Zero Middlemen.</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-gray-600 sm:text-lg">
              CropBridge connects verified Indian farmers and producer collectives directly with
              food processors, retailers, and bulk buyers. Farmers earn up to 21% more while buyers
              source traceable, grade-verified produce straight from the farm gate.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link to="/marketplace">
                <Button size="lg">
                  Explore Marketplace
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/register">
                <Button variant="outline" size="lg">
                  Start Selling or Buying
                </Button>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-gray-600 sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                Verified Farm Origins
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                0% Broker Commission
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                Direct Bid Negotiation
              </span>
            </div>
          </div>

          {/* Hero Visual Showcase */}
          <div className="relative lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white p-3 shadow-[0_20px_60px_rgba(20,83,45,0.10)]">
              <img
                src="/images/hero-harvest.svg"
                alt="Direct agricultural harvest ready for farm-to-buyer delivery"
                className="w-full rounded-2xl object-cover"
              />

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="flex items-center gap-3 rounded-2xl border border-[#DCFCE7] bg-[#F0FDF4] p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#15803D] text-white">
                    <TrendingUp className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-medium text-gray-500">Avg. Farmer Uplift</p>
                    <p className="font-display text-base font-bold text-[#14532D]">
                      +21% vs Mandi Rate
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-[#DCFCE7] bg-[#F0FDF4] p-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#15803D] ring-1 ring-[#BBF7D0]">
                    <BadgeCheck className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-medium text-gray-500">Live Active Lots</p>
                    <p className="font-display text-sm font-bold text-[#1F2937]">
                      {loadingCrops ? 'Loading...' : `${featuredCrops.length}+ Verified Crops`}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Metrics Bar */}
      <section className="border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-10 sm:px-6 lg:grid-cols-4 lg:px-8">
          {PLATFORM_STATS.map((stat) => (
            <div key={stat.label} className="space-y-1">
              <p className="font-display text-2xl font-extrabold text-[#15803D] sm:text-3xl">
                {stat.value}
              </p>
              <p className="text-sm font-semibold text-[#1F2937]">{stat.label}</p>
              <p className="text-xs text-gray-500">{stat.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Live Marketplace Crops */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <SectionHeading
          eyebrow="Live Harvest Lots"
          title="Direct from Verified Farms Across India"
          description="Explore active grains, spices, vegetables, and fruits fetched live from MongoDB. Click any listing to inspect quality specs and place a direct bid."
          action={
            <Link to="/marketplace">
              <Button variant="outline">
                Explore Full Marketplace
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          }
        />

        {cropsError && (
          <Alert variant="error" className="mt-6">
            {cropsError}
          </Alert>
        )}

        {loadingCrops ? (
          <div className="flex justify-center py-14">
            <Spinner size="lg" label="Loading live crop listings..." />
          </div>
        ) : featuredCrops.length > 0 ? (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredCrops.map((crop) => (
              <CropCard key={crop._id} crop={crop} />
            ))}
          </div>
        ) : (
          <div className="mt-10 rounded-2xl border border-dashed border-[#E5E7EB] bg-[#F0FDF4] p-10 text-center text-sm text-gray-600">
            No active crop listings available right now. Check back soon or sign in as a farmer to
            list a harvest!
          </div>
        )}
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-y border-[#E5E7EB] bg-[#F0FDF4] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            align="center"
            eyebrow="How CropBridge Works"
            title="Built for Both Sides of the Harvest"
            description="A structured, transparent workflow that replaces multi-tier middlemen with direct farm-to-buyer agreements."
          />

          <div className="mt-8 flex justify-center">
            <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setWorkflowTab('farmers')}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  workflowTab === 'farmers'
                    ? 'bg-[#15803D] text-white shadow-xs'
                    : 'text-[#1F2937] hover:bg-[#F0FDF4] hover:text-[#15803D]'
                }`}
              >
                <Sprout className="h-4 w-4" />
                For Farmers &amp; FPOs
              </button>
              <button
                type="button"
                onClick={() => setWorkflowTab('buyers')}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  workflowTab === 'buyers'
                    ? 'bg-[#15803D] text-white shadow-xs'
                    : 'text-[#1F2937] hover:bg-[#F0FDF4] hover:text-[#15803D]'
                }`}
              >
                <Building2 className="h-4 w-4" />
                For Bulk Buyers
              </button>
            </div>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {(workflowTab === 'farmers' ? FARMER_STEPS : BUYER_STEPS).map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs transition-all hover:border-[#15803D] hover:shadow-md"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#14532D] font-display text-sm font-bold text-white">
                  {item.step}
                </span>
                <h3 className="mt-4 text-lg font-bold text-[#1F2937]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <Badge tone="mint">About CropBridge</Badge>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#1F2937] sm:text-4xl">
              Rebuilding Agricultural Supply Chains Around Trust &amp; Transparency
            </h2>
            <p className="text-base leading-relaxed text-gray-600">
              In traditional mandi supply chains, crops change hands 3 to 5 times before reaching a
              processor or retailer—shrinking farmer margins and inflating procurement costs.
              CropBridge replaces guesswork with direct digital trade, verified lot grading, and
              predictable farm-gate logistics.
            </p>
            <div className="grid gap-4 pt-2 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
                <ShieldCheck className="h-6 w-6 text-[#15803D]" />
                <h3 className="mt-2.5 text-sm font-bold text-[#1F2937]">Verified Quality Lots</h3>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">
                  Every lot carries quality grade, volume, and origin transparency before bidding.
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
                <Handshake className="h-6 w-6 text-[#15803D]" />
                <h3 className="mt-2.5 text-sm font-bold text-[#1F2937]">Direct Price Discovery</h3>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">
                  Farmers set fair asking prices and evaluate direct buyer bids before deadline.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-3xl bg-[#14532D] p-7 text-white shadow-xl sm:p-10">
              <div className="flex items-center gap-3 text-emerald-300">
                <Truck className="h-6 w-6" />
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Dedicated Role Workspaces
                </span>
              </div>
              <h3 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">
                Trade Directly With Role-Protected Portals
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-emerald-100/85 sm:text-base">
                Sign in as a Farmer to publish harvest lots and manage incoming bids, or as a
                Buyer to browse active listings and place direct offers.
              </p>

              <div className="mt-7 grid gap-3 sm:grid-cols-2">
                <Link to="/register?role=farmer">
                  <Button variant="secondary" className="w-full justify-between">
                    Join as Farmer
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/register?role=buyer">
                  <Button
                    variant="outline"
                    className="w-full justify-between border-emerald-500/40 bg-[#15803D] text-white hover:border-white hover:bg-[#166534] hover:text-white"
                  >
                    Join as Buyer
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
