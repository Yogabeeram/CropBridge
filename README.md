# CropBridge

**CropBridge** is a production-style full-stack web application that connects farmers directly with buyers without middlemen.

## Live Demo

- **Frontend:** [https://crop-bridge-theta.vercel.app/](https://crop-bridge-theta.vercel.app/)
- **Backend API:** [https://cropbridge-6sat.onrender.com/](https://cropbridge-6sat.onrender.com/)
- **Backend Health Check:** [https://cropbridge-6sat.onrender.com/api/health](https://cropbridge-6sat.onrender.com/api/health)

The payment system is simulated for educational demonstration. Mock payments are disabled in production, and no real payment gateway is integrated.

## Deployment Architecture

- **Frontend:** Vercel
- **Backend:** Render
- **Database:** MongoDB Atlas
- **Image storage:** Cloudinary

## Tech Stack

- **Frontend:** React.js, Vite, Tailwind CSS, React Router, Axios, Socket.IO Client, Lucide Icons
- **Backend:** Node.js, Express.js, Mongoose (MongoDB), Socket.IO, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS, Morgan

## Project Structure

```text
CropBridge/
├── backend/
│   ├── src/
│   │   ├── config/         # Environment validation, MongoDB connection, Socket.IO setup
│   │   ├── controllers/    # Request handlers (health check, etc.)
│   │   ├── middleware/     # Async wrapper, 404 handler, centralized error handler
│   │   ├── routes/         # Express API routes
│   │   ├── utils/          # Custom AppError class and helpers
│   │   ├── app.js          # Express application configuration
│   │   └── server.js       # HTTP server, Socket.IO, DB boot & graceful shutdown
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── common/     # Reusable UI components (Alert, Badge, Button, Card, Input, Spinner, ErrorBoundary)
│   │   │   └── layout/     # App shell (Navbar, Footer, Layout)
│   │   ├── hooks/          # Custom hooks (useHealthCheck, useSocketStatus)
│   │   ├── pages/          # Route pages (HomePage)
│   │   ├── services/       # Axios API client and Socket.IO client
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── vite.config.js
│   └── package.json
└── README.md
```

## Architecture Overview

- **Frontend:** React 19 single-page application built with Vite. Route protection is enforced by role-aware React components, API calls use Axios, and Socket.IO provides private real-time notifications.
- **Backend:** Node.js/Express REST API with JWT authentication, bcrypt password hashing, role authorization, centralized validation/error handling, Multer image upload, and Socket.IO.
- **Data:** MongoDB/Mongoose models define users, crop listings, bids, orders, mock payments, transport assignments, and notifications. Transactions protect bid acceptance and payment simulation.
- **External services:** Cloudinary is optional for crop image storage; development mode has a local upload fallback. MongoDB is required for all normal application workflows.
- **Security boundaries:** JWTs identify the authenticated user, server-side role checks authorize actions, and controller ownership filters prevent buyer/farmer cross-account access.

## Prerequisites

- **Node.js** `>= 20.19.0` (Mongoose 9 requires Node.js 20.19.0 or newer; tested with `v24.18.1`)
- **npm** `>= 10.x`
- **MongoDB** (local MongoDB instance or MongoDB Atlas connection URI)

## Installation & Setup

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd CropBridge
```

### 2. Configure Backend

```bash
cd backend
npm install
```

Copy `backend/.env.example` to `backend/.env`, then replace every placeholder with your local values:

```bash
cd backend
cp .env.example .env
```

On Windows PowerShell, use:

```powershell
Copy-Item .env.example .env
```

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=your_mongodb_atlas_or_local_connection_string
JWT_SECRET=replace_with_a_strong_random_secret_at_least_32_chars
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
ADMIN_INVITE_CODE=replace_with_a_private_admin_invite_code
CROPBRIDGE_DNS_SERVERS=8.8.8.8,8.8.4.4
CLOUDINARY_CLOUD_NAME=optional_cloudinary_cloud_name
CLOUDINARY_API_KEY=optional_cloudinary_api_key
CLOUDINARY_API_SECRET=optional_cloudinary_api_secret
```

### 3. Configure Frontend

From the project root, install frontend dependencies and copy `frontend/.env.example` to `frontend/.env`:

```bash
cd frontend
npm install
cp .env.example .env
```

On Windows PowerShell, use:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
```

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
VITE_APP_NAME=CropBridge
```

## Local Development / Running the Application

Open two terminals from the project root:

**Terminal 1 — Backend (http://localhost:5000):**

```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend (http://localhost:5173):**

```bash
cd frontend
npm run dev
```

## Health-Check API

- `GET /api/health` (and `GET /api/v1/health`)
- Returns service status, environment, uptime, timestamp, MongoDB connection state, and Socket.IO client count.

## Authentication & Role-Based Access Control

CropBridge implements bcrypt password hashing, role-based access control (`farmer`, `buyer`, `admin`), and authenticated sessions.

- Authentication tokens are stored in an HttpOnly, Secure-in-production cookie instead of browser `localStorage`.
- State-changing API requests require a CSRF token in the `X-CSRF-Token` header.
- Login attempts are limited to 5 per 15-minute window per IP.
- Registration attempts are limited to 10 per 15-minute window per IP.
- Logout increments the user's server-side token version, revoking previously issued JWTs.
- Socket.IO connections use the authenticated cookie and join only the user's private notification room.

### Auth Endpoints

- `POST /api/auth/register` — Register a new user (`name`, `email`, `password`, `phone`, `address`, `role`)
- `POST /api/auth/login` — Authenticate and set the HttpOnly session cookie (`email`, `password`)
- `POST /api/auth/logout` — Sign out current session
- `GET /api/auth/me` — Get current authenticated user profile

### Role-Protected Endpoints

- `GET /api/farmer/dashboard` — Requires `farmer` role
- `GET /api/buyer/dashboard` — Requires `buyer` role
- `GET /api/admin/dashboard` — Requires `admin` role (returns live platform analytics and recent activity)
- `PATCH /api/admin/users/:id/role` — Requires `admin` role

### Seeded Development Accounts (Optional)

To auto-seed sample Farmer, Buyer, and Admin accounts in development mode, set `SEED_ADMIN_PASSWORD`, `SEED_FARMER_PASSWORD`, and `SEED_BUYER_PASSWORD` in your local `backend/.env` file (never commit `.env` to version control).

## Admin Verification and Platform Monitoring

New farmer registrations start with a **Pending** verification status. Admins review the farmer's existing profile information; CropBridge does not request or store identity documents. Verification decisions record the reviewing admin and timestamp. Rejection requires a reason. Verification details are restricted to the farmer and admins, and are not included in buyer profile responses. Older farmers without a stored verification status are treated as pending for review. Admins can also search and filter users, activate or deactivate accounts, and inspect platform records without modifying them. Admins cannot change their own role or deactivate their own account.

Admin API endpoints require an authenticated `admin` account:

- `GET /api/admin/dashboard` — Live user, verification, crop, bid, order, mock payment, and transport totals plus recent activity.
- `GET /api/admin/farmers/verifications?status=pending&page=1&limit=20` — List farmer verification requests.
- `PATCH /api/admin/farmers/:id/verification` — Approve with `{ "status": "verified" }` or reject with `{ "status": "rejected", "reason": "..." }`.
- `GET /api/admin/users?search=&role=&accountStatus=&page=1&limit=20` — Search/filter users by name, email, role, or account status.
- `GET /api/admin/users/:id` — View an individual user profile and verification details where applicable.
- `PATCH /api/admin/users/:id/status` — Activate or deactivate an account with `{ "accountStatus": "active" }` or `{ "accountStatus": "inactive" }`.
- `GET /api/admin/records/:type?page=1&limit=20` — Read-only paginated records; `type` is `crops`, `bids`, `orders`, `payments`, or `transports`.

To try admin verification locally:

1. Start the backend and frontend. Sign in as an existing admin account, or register an admin using the locally configured admin invite code. Do not share or commit the invite code.
2. In a separate browser profile, register or sign in as a farmer. Newly registered farmers appear as pending in the admin dashboard.
3. In the admin dashboard, review the profile and approve or reject the farmer. A rejection requires a reason.
4. Sign in again as the farmer to see the current verification state. Buyer sessions do not receive private verification details.
5. Use the dashboard's user search and read-only record views to inspect accounts and platform activity. Deactivating a user blocks new logins, existing authenticated API access, and their active Socket.IO connections.

### Running Backend Integration Tests

```bash
cd backend
npm test
```

The suite uses isolated MongoDB memory servers and covers authentication, crop ownership, bidding, order/payment flow, transport, notifications, admin controls, and security authorization.

### Frontend Test Status

The frontend currently does not configure an automated test runner or `test` script. Use `npm run build` for production compilation and perform browser/UI validation manually until frontend tests are added.

## Development DNS Override

`npm run dev` loads a development-only DNS bootstrap before `src/server.js`. This is intended for Windows environments where the default Node.js DNS resolver cannot reach MongoDB Atlas SRV records.

- Set `CROPBRIDGE_DNS_SERVERS` to a comma-separated list of DNS servers.
- The default development value is `8.8.8.8,8.8.4.4`.
- The override is applied only when `NODE_ENV=development`.
- Production, staging, and test startup do not apply the override.
- Do not set this variable to a production DNS override unless your deployment specifically requires it.

## Deployment Preparation

Before deployment:

1. Set `NODE_ENV=production`, a strong unique `JWT_SECRET`, a real `MONGODB_URI`, a private `ADMIN_INVITE_CODE`, and the exact deployed frontend origin in `CLIENT_URL`.
2. Configure Cloudinary credentials if crop image uploads are required. The production backend does not use the local upload fallback.
3. Restrict `CLIENT_URL` to trusted frontend origins. Do not use wildcard CORS for authenticated APIs.
4. Provision MongoDB with authenticated network access, backups, monitoring, and least-privilege database credentials.
5. Build the frontend with `npm run build` and serve the generated `frontend/dist` directory from a static host or reverse proxy.
6. Run `npm test` in the backend and `npm run build` in the frontend. Resolve all failures before release.
7. Keep `.env` files out of source control and use the hosting platform's secret manager.
8. Confirm the mock payment gateway remains disabled in production (`NODE_ENV=production`) and do not expose real payment credentials or card data.

CropBridge is deployed on Vercel (frontend) and Render (backend), with MongoDB Atlas for data storage and Cloudinary for production crop images. Deployment changes should continue to be performed only after the release environment and secrets have been reviewed.

## Farmer Crop Management & Marketplace API

- `GET /api/crops` — List active, non-expired marketplace crop listings (supports `search`, `category`, `location`, `minPrice`, `maxPrice`, `sort`)
- `GET /api/crops/:id` — Get detailed crop listing with populated farmer details and `biddingMeta`
- `GET /api/crops/my` — List crops owned by the authenticated farmer (`farmer` role)
- `POST /api/crops/upload-images` — Upload up to 5 crop images via Multer & Cloudinary (`farmer` role)
- `POST /api/crops` — Create a new crop listing (`farmer` role)
- `PUT /api/crops/:id` / `PATCH /api/crops/:id` — Edit a crop listing (owner only)
- `DELETE /api/crops/:id` — Delete a crop listing (owner only)
- `POST /api/bids` — Place a bid on an active, non-expired crop listing (`buyer` role)
- `GET /api/bids/my` — List bids placed by the authenticated buyer (`buyer` role)
- `GET /api/bids/farmer` — List incoming buyer bids for the authenticated farmer (`farmer` role)
- `PATCH /api/bids/:id/status` — Accept or reject a bid (`farmer` listing owner only)
- `GET /api/orders/my` — List orders belonging to the authenticated buyer or farmer
- `GET /api/orders/:id` — Get order details (associated buyer or farmer only)
- `PATCH /api/orders/:id/status` — Advance an order to its next status (associated farmer only)
- `POST /api/payments/orders/:orderId/create` — Create a buyer-owned demo payment attempt (`UPI` or `CARD`)
- `POST /api/payments/:paymentId/simulate` — Simulate `SUCCESS` or `FAILURE` for the owning buyer
- `GET /api/payments/orders/:orderId` — View safe payment attempts (associated buyer or farmer only)
- `POST /api/transports/orders/:orderId` — Assign transport to an eligible paid order (associated farmer only)
- `GET /api/transports/orders/:orderId` — View delivery details and tracking (associated buyer or farmer only)
- `PATCH /api/transports/:transportId/status` — Record the next forward-only delivery milestone (associated farmer only)
- `GET /api/notifications?page=1&limit=20` — List only the authenticated user’s notifications and unread count
- `PATCH /api/notifications/:id/read` — Mark one owned notification as read
- `PATCH /api/notifications/read-all` — Mark all of the authenticated user’s notifications as read
- `DELETE /api/notifications/:id` — Delete one owned notification

Crop listing lifecycle protections prevent farmers from setting `sold` or `expired` directly. Quantity and unit cannot be changed while pending bids exist; listings with accepted bids or orders cannot be edited, and listings with bid or order history cannot be deleted. Bid acceptance also verifies that the crop is still open, its deadline has not passed, and the bid still covers the full current quantity.

Order statuses progress from `confirmed` to `processing`, `ready_for_pickup`, `in_transit`, and `delivered`. Each status change records its timestamp and acting farmer; existing orders retain their creation timestamps and are not rewritten by this workflow.

New bid acceptances create the order, accepted bid reference, owner references, crop reference, and calculated total together in one MongoDB transaction. Historical accepted bids without an order are not backfilled automatically; they remain visible in bid history but do not appear in My Orders.

## Mock Buyer Payments

CropBridge includes a development-only simulated checkout for learning and demonstration. **DEMO PAYMENT – NO REAL MONEY IS CHARGED.** It does not connect to a payment provider, bank, UPI network, or card processor. Never enter real card numbers, CVV, UPI PINs, OTPs, or banking credentials.

Payments are simulated only. CropBridge does not process real money, charge a bank or card, or submit information to a real payment provider. The checkout UI and API are for development/testing demonstrations.

The buyer starts checkout from an unpaid confirmed order, selects the UPI or card simulation, then chooses a simulated success or failure. The server calculates the amount from the saved order total and stores it in integer paise. Successful attempts receive a server-generated `CBDEMO-...` reference and mark only the order's separate `paymentStatus` as `paid`; failed attempts remain in the history and can be retried with a new attempt. A failed attempt cannot later be changed to success. Paid orders cannot be paid again, and farmers cannot advance an unpaid order to `processing`.

The simulation endpoint rejects requests when `NODE_ENV=production`. Existing orders are not migrated or rewritten automatically; payment status is defaulted when read and becomes `paid` only after a successful simulated checkout.

To try it locally:

1. Run the backend and frontend in development mode, then sign in as a buyer.
2. Have a farmer accept one of the buyer's bids so that a confirmed order is created.
3. Open **My Orders** and select **Pay Now**.
4. Choose **UPI simulation** or **Card simulation**, then continue to checkout.
5. Select **Simulate Success** to see a demo transaction reference, or **Simulate Failure** and then retry with a new attempt.

Payment API paths are also available under `/api/v1`:

- `POST /api/payments/orders/:orderId/create` — Authenticated buyer; body: `{ "paymentMethod": "UPI" }` or `{ "paymentMethod": "CARD" }`. Any client amount is ignored.
- `POST /api/payments/:paymentId/simulate` — Owning buyer; body: `{ "outcome": "SUCCESS" }` or `{ "outcome": "FAILURE" }`. Simulation is disabled in production.
- `GET /api/payments/orders/:orderId` — Associated buyer or farmer; returns safe attempt status and transaction information.

## Transport and Delivery Tracking

Transport is separate from the order and payment lifecycles. The associated farmer can assign one transporter to an order only after its demo payment is successful. Each order has at most one transport assignment. The farmer records milestones in order: `assigned` → `picked_up` → `in_transit` → `delivered`. Pickup and delivery timestamps are set by the server, and each milestone is appended to the tracking history. Transport updates do not change the order status.

The buyer and associated farmer can view transporter name and phone, vehicle details, route, estimated delivery date, actual pickup/delivery times, and the tracking timeline. Other users cannot view or update the assignment. Orders with no assignment show a clear tracking empty state.

Transport API paths are also available under `/api/v1`:

- `POST /api/transports/orders/:orderId` — Authenticated farmer; body includes `transporterName`, `transporterPhone`, `vehicleNumber`, `vehicleType`, `pickupLocation`, `deliveryLocation`, and a future `estimatedDeliveryDate`.
- `GET /api/transports/orders/:orderId` — Associated buyer or farmer; returns the safe assignment and tracking history, or `transport: null` if it has not been assigned.
- `PATCH /api/transports/:transportId/status` — Associated farmer; body includes the next `status`, current `location`, and optional `note`. Only the next valid milestone can be recorded.

To try delivery tracking locally:

1. Sign in as a buyer, place a bid, and have the farmer accept it.
2. Complete a successful demo payment as the buyer. No real money is charged.
3. Sign in as the associated farmer and open the Farmer Dashboard. In that order's **Transport & delivery** panel, enter the transporter, vehicle, route, and estimated delivery date, then assign transport.
4. Record the milestones in order, entering a current location and optional note at each step.
5. Sign in as the buyer and open **My Orders** → **Track Delivery** or the order details page. Refresh to see the latest status and timeline.

## Real-Time Notifications

CropBridge stores notifications for the intended user before emitting them through the existing Socket.IO server. Socket connections authenticate with the current JWT and automatically join only that user’s private room. The client cannot request arbitrary room membership. Events cover new bids, accepted bids, rejected sibling bids, successful and failed demo payments, transport assignment, and transport status updates. Event keys prevent duplicate records when the same business event is retried.

Notification endpoints are available under `/api` and `/api/v1`:

- `GET /api/notifications?page=1&limit=20` — Returns the authenticated user’s latest notifications, pagination metadata, and unread count. The page size is limited to 50.
- `PATCH /api/notifications/:id/read` — Marks one notification as read; only its recipient can do so.
- `PATCH /api/notifications/read-all` — Marks all unread notifications belonging to the authenticated user as read.
- `DELETE /api/notifications/:id` — Deletes a notification only when the requester is its recipient.

To test real-time notifications locally:

1. Run the backend and frontend as usual. Open two separate browser profiles (or one regular and one private window) so each can keep a different account signed in.
2. Sign in as a farmer in one window and as a buyer in the other. Confirm each notification bell reports **Live updates on**.
3. From the buyer window, place a bid on the farmer’s crop. The farmer’s bell should update without refreshing.
4. Accept the bid as the farmer. The buyer should receive an accepted-bid notification; any other buyer with a pending bid on that crop receives a rejection notification.
5. From the buyer window, simulate both a failed payment and a successful payment on separate eligible orders to see the corresponding payment notifications. Assign transport and advance a milestone as the farmer to test delivery notifications.
6. Open each bell to mark individual notifications read, mark all as read, or delete an item. Refreshing the page should retain the server-persisted notification state.

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in `backend/.env` to upload crop photos directly to Cloudinary.

- Development mode can use a local `/uploads/crops/` fallback when Cloudinary credentials are omitted.
- Production startup requires complete Cloudinary credentials because the local upload fallback is disabled.
- Never commit real Cloudinary credentials.

Example response:

```json
{
  "success": true,
  "service": "CropBridge API",
  "status": "healthy",
  "environment": "development",
  "uptimeSeconds": 12,
  "timestamp": "2026-12-06T14:00:00.000Z",
  "database": {
    "connected": true,
    "state": "connected",
    "name": "cropbridge",
    "host": "127.0.0.1"
  },
  "realtime": {
    "initialized": true,
    "connectedClients": 1
  }
}
```
