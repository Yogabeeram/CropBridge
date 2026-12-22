import { Mail, MapPin, Phone, Sprout } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-[#E5E7EB] bg-[#14532D] text-emerald-100">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5 text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#15803D] text-white">
                <Sprout className="h-5 w-5" />
              </span>
              <span className="font-display text-lg font-bold tracking-tight">CropBridge</span>
            </Link>
            <p className="text-sm leading-relaxed text-emerald-100/80">
              Connecting verified farmers and FPOs directly with food processors, retailers, and
              bulk buyers with zero middlemen.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Platform</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/marketplace" className="transition-colors hover:text-white">
                  Browse Marketplace
                </Link>
              </li>
              <li>
                <Link to="/farmer/dashboard" className="transition-colors hover:text-white">
                  Farmer Dashboard
                </Link>
              </li>
              <li>
                <Link to="/buyer/dashboard" className="transition-colors hover:text-white">
                  Buyer Dashboard
                </Link>
              </li>
              <li>
                <Link to="/register" className="transition-colors hover:text-white">
                  Join CropBridge
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Company</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a href="/#how-it-works" className="transition-colors hover:text-white">
                  How It Works
                </a>
              </li>
              <li>
                <a href="/#about" className="transition-colors hover:text-white">
                  About Us
                </a>
              </li>
              <li>
                <Link to="/login" className="transition-colors hover:text-white">
                  Account Login
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Contact</h3>
            <ul className="mt-4 space-y-3 text-sm text-emerald-100/85">
              <li className="flex items-center gap-2.5">
                <MapPin className="h-4 w-4 shrink-0 text-emerald-300" />
                Bengaluru &amp; Indore Agri Hubs
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-emerald-300" />
                trade@cropbridge.ag
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-emerald-300" />
                +91 1800-202-4800
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/15 pt-6 text-xs text-emerald-100/70 sm:flex-row">
          <p>© {new Date().getFullYear()} CropBridge Technologies. All rights reserved.</p>
          <p>Transparent Farm-Gate Pricing • Verified Harvest Lots</p>
        </div>
      </div>
    </footer>
  );
}
