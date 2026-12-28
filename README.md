# AbarBazar — Backend Server

[![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?style=flat&logo=node.js)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5-black?style=flat&logo=express)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-blue?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?style=flat&logo=mongodb)](https://www.mongodb.com/)
[![Mongoose](https://img.shields.io/badge/Mongoose-ODM-880000?style=flat)](https://mongoosejs.com/)
[![Better Auth](https://img.shields.io/badge/Better_Auth-Authentication-orange?style=flat)](https://www.better-auth.com/)

**AbarBazar Server** is the backend infrastructure powering AbarBazar, a full-stack community marketplace for buying and selling pre-owned products in Bangladesh.

Built with Node.js, Express 5, TypeScript, MongoDB, and Mongoose, the backend provides a modular REST API architecture for authentication, role-based access control, marketplace listings, order processing, payments, seller management, notifications, analytics, and AI-powered assistance.

It is designed to support secure marketplace operations, reliable data management, and scalable communication with the AbarBazar frontend.

**Give Good Things Another Life.**

---

## Project Links

- **Live Website:** [AbarBazar](https://abarbazar-by-asif.vercel.app/)
- **Backend API:** [AbarBazar Server](https://abarbazar-server.onrender.com/)
- **Client Repository:** [AbarBazar Client](https://github.com/asif213067/AbarBazar-Client)
- **Server Repository:** [AbarBazar Server Repository](https://github.com/asif213067/AbarBazar-Server)

---

## Table of Contents

- [Project Overview](#project-overview)
- [Core Backend Features](#core-backend-features)
- [Technology Stack](#technology-stack)
- [Backend Architecture](#backend-architecture)
- [Database Design](#database-design)
- [Authentication and Authorization](#authentication-and-authorization)
- [API Endpoints](#api-endpoints)
- [Payment Architecture](#payment-architecture)
- [Order Processing and Data Integrity](#order-processing-and-data-integrity)
- [AI Shopping Assistant](#ai-shopping-assistant)
- [Notifications and Analytics](#notifications-and-analytics)
- [Installation and Setup](#installation-and-setup)
- [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [Error Handling and Security](#error-handling-and-security)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Author](#author)
- [License](#license)

---

## Project Overview

AbarBazar Server provides the backend services required to operate a multi-role pre-owned marketplace.

It handles business logic, database operations, authentication, authorization, payment processing, listing moderation, order fulfillment, and communication with external services.

The backend supports three primary platform roles:

- **Buyers:** Access marketplace listings, create orders, make payments, manage wishlists, submit reviews, and receive notifications.
- **Sellers:** Apply for seller access, create and manage product listings, handle incoming orders, and monitor marketplace performance.
- **Administrators:** Manage users, approve sellers, moderate listings, manage categories, monitor orders and payments, review refund requests, and access marketplace analytics.

The application follows a modular backend architecture that separates routes, controllers, services, models, middleware, validation, and shared utilities.

---

## Core Backend Features

### Authentication and User Management

- **Better Auth Integration:** Authentication and session management using Better Auth.
- **Email and Password Authentication:** Secure user registration and login.
- **Google OAuth:** Google authentication support.
- **MongoDB Integration:** Better Auth uses the MongoDB adapter for authentication-related persistence.
- **JWT Support:** JWT generation and verification capabilities.
- **Role-Based Access Control:** Separate permissions for buyers, sellers, and administrators.
- **User Profile Management:** Retrieve and update user information.
- **Account Management:** Administrative user status and access controls.
- **Protected API Endpoints:** Authentication and authorization middleware for restricted operations.

### Seller Application Management

- Seller application submission.
- Application status tracking.
- Administrative application review.
- Seller approval and rejection.
- Seller status management.
- Approved seller access to listing management.
- Notifications for seller application decisions.

### Category Management

- Create and manage marketplace categories.
- Retrieve active categories.
- Update category information.
- Activate and deactivate categories.
- Validate category references before listing creation.
- Protect categories referenced by marketplace listings from unsafe deletion.

### Marketplace Listing Management

- Create product listings.
- Update and manage seller-owned listings.
- Retrieve individual listing details.
- Search and filter marketplace products.
- Filter by category, condition, location, and price range.
- Sort by supported marketplace criteria.
- Pagination for listing results.
- Featured and recently added listings.
- Administrative listing moderation.
- Approve or reject submitted listings.
- Manage featured listings.
- Administrative listing inspection and editing.
- Product image upload integration through ImgBB.
- Listing status management.

### Order Management

- Create buyer orders.
- Retrieve buyer order history.
- Retrieve seller order information.
- Administrative order monitoring.
- Order status management.
- Eligible order cancellation.
- Seller order fulfillment.
- Buyer delivery confirmation.
- Server-side product price validation.
- Order ownership verification.
- Atomic listing reservation to prevent multiple buyers from purchasing the same product.
- Order and payment status synchronization.

### Payment Management

- SSLCommerz checkout integration.
- Stripe Checkout Session integration.
- Payment initiation and status tracking.
- Payment success and failure handling.
- Gateway callback processing.
- Stripe webhook signature verification.
- SSLCommerz payment validation.
- Payment transaction records.
- Duplicate payment and fulfillment safeguards.
- Administrative payment monitoring.
- Refund request management.

The current refund request workflow supports internal/demo administrative decisions. It does not perform an actual transfer of money back to a buyer's bank account or payment card.

### Wishlist Management

- Add products to a buyer's wishlist.
- Retrieve saved products.
- Remove products from a wishlist.
- Prevent duplicate wishlist entries.
- Retrieve associated listing and seller information.

### Review and Rating Management

- Submit reviews for eligible completed purchases.
- Validate buyer and order ownership.
- Prevent duplicate reviews for the same order.
- Update personal reviews.
- Delete eligible reviews.
- Retrieve public product and seller reviews.
- Calculate average ratings.
- Administrative review moderation.

### Media Management

- Authenticated product image upload endpoint.
- ImgBB integration for active listing image uploads.
- Image MIME-type validation.
- File-size restrictions.
- Server-side API credential protection.
- ImageKit configuration retained for supported image infrastructure.

### AI Shopping Assistant

- Google Gemini API integration.
- Authenticated AI assistant endpoint.
- Marketplace-aware responses.
- Product recommendations based on approved marketplace listings.
- Restricted conversation history.
- Request rate limiting.
- Backend-only AI API credentials.
- Safe error handling and response processing.

The assistant uses marketplace data as its source of truth and is designed not to invent product prices, availability, or seller information.

### Notifications

- Centralized notification management.
- Buyer, seller, and administrator notifications.
- Paginated notification retrieval.
- Unread notification counts.
- Mark individual notifications as read.
- Mark all notifications as read.
- Delete notifications.
- Notifications for seller applications, listing moderation, orders, and payments.

### Analytics

- Administrative marketplace overview.
- Revenue statistics.
- Order statistics.
- Listing statistics.
- Category performance.
- Seller activity.
- Seller-specific analytics.
- MongoDB aggregation-based reporting.

---

## Technology Stack

| Category | Technology | Purpose |
|---|---|---|
| Runtime | Node.js | Server-side JavaScript runtime |
| Framework | Express 5 | REST API and HTTP request handling |
| Language | TypeScript 7.x | Type safety and maintainability |
| Database | MongoDB | NoSQL database |
| ODM | Mongoose 9 | Database models and queries |
| Authentication | Better Auth | Authentication and session management |
| Database Adapter | Better Auth MongoDB Adapter | Authentication data persistence |
| JWT | Better Auth JWT Plugin / jose | Token support and verification |
| Validation | Zod | Request and environment validation |
| CORS | cors | Cross-origin request configuration |
| Environment | dotenv | Environment configuration |
| Development | tsx | TypeScript development execution |
| AI | Google Gemini | AI shopping assistant |
| Image Hosting | ImgBB / ImageKit | Product image infrastructure |
| Payment Gateway | SSLCommerz | Bangladesh payment integration |
| Payment Gateway | Stripe | Checkout and payment processing |
| Deployment | Render | Backend hosting |
| Database Hosting | MongoDB Atlas | Managed database infrastructure |

---

## Backend Architecture

AbarBazar Server follows a modular, layered backend architecture.

The architecture separates HTTP routing, request handling, business logic, database access, validation, and authorization.

### Main Architectural Layers

| Layer | Responsibility |
|---|---|
| Routes | Define API endpoints and middleware chains |
| Controllers | Handle HTTP requests and responses |
| Services | Implement business logic and application workflows |
| Models | Define MongoDB/Mongoose data structures |
| Middleware | Authentication, authorization, and request processing |
| Validations | Validate incoming request data using Zod |
| Config | Database, authentication, and environment configuration |
| Utilities | Shared helpers and reusable functionality |

### Architectural Principles

- Modular feature-based backend organization.
- Separation of concerns between application layers.
- Reusable middleware and services.
- Centralized error handling.
- Zod-based request validation.
- Server-side ownership and permission checks.
- Database-backed business rules.
- Consistent API response handling.
- Secure environment configuration.
- Atomic operations for critical marketplace workflows.

### Request Processing Flow

```mermaid
flowchart TD
    A[Client Request] --> B[Express Router]
    B --> C[Authentication Middleware]
    C --> D[Authorization Middleware]
    D --> E[Request Validation]
    E --> F[Controller]
    F --> G[Service Layer]
    G --> H[MongoDB / External Services]
    H --> I[Controller Response]
    I --> J[Client]
```

Errors are handled through the centralized error-handling middleware.

---

## Database Design

AbarBazar uses MongoDB for persistent marketplace data and Mongoose for schema modeling and database operations.

### Main Collections

| Collection | Responsibility |
|---|---|
| `user` | User profiles, roles, and account information |
| `account` | Better Auth account records |
| `session` | Better Auth session records |
| `verification` | Authentication verification records |
| `jwks` | JWT signing and verification keys |
| `sellerApplications` | Seller application records |
| `categories` | Marketplace product categories |
| `listings` | Product listings and moderation information |
| `orders` | Buyer orders and fulfillment information |
| `payments` | Payment transactions and gateway information |
| `refund_requests` | Internal refund request and review records |
| `reviews` | Product and seller reviews |
| `wishlists` | Saved buyer listings |
| `notifications` | Marketplace notification records |

### Data Integrity

The backend uses database-level and application-level safeguards, including:

- Unique constraints and indexes.
- Ownership validation.
- Relationship validation.
- Atomic listing reservation.
- Conditional database updates.
- Payment and order status consistency checks.
- Duplicate transaction protection.
- Referential integrity checks where required.

---

## Authentication and Authorization

AbarBazar uses Better Auth with MongoDB integration for authentication and session management.

### Authentication Capabilities

- Email and password registration.
- Email and password login.
- Google OAuth support.
- Secure session management.
- Backend session verification.
- JWT plugin integration.
- Protected API routes.

### Role-Based Access Control

Three primary roles are supported.

**Buyer**
- Browse public listings.
- Place orders.
- Manage personal orders.
- Maintain wishlists.
- Submit eligible reviews.
- Manage personal information.

**Seller**
- Access seller operations after approval.
- Create and manage personal listings.
- Handle incoming orders.
- Access seller analytics.

**Administrator**
- Manage users and seller applications.
- Moderate listings and reviews.
- Manage categories.
- Monitor orders and payments.
- Review refund requests.
- Access administrative analytics.

### Authorization Middleware

Protected endpoints use reusable middleware to enforce:

- Authentication requirements.
- Active account status.
- Administrative permissions.
- Approved seller permissions.
- Resource ownership.

Authorization is enforced on the backend rather than relying only on frontend route restrictions.

---

## API Endpoints

The backend exposes versioned REST APIs under:

```text
/api/v1
```

### Authentication

| Endpoint | Method | Description |
|---|---|---|
| `/api/auth/*` | Various | Better Auth authentication endpoints |

### Users

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/users/me` | GET | Retrieve authenticated user |
| `/api/v1/users/me` | PATCH | Update personal profile |
| `/api/v1/users` | GET | Administrative user listing |
| `/api/v1/users/:id` | GET | Retrieve a specific user |
| `/api/v1/users/:id/ban` | PATCH | Ban a user |
| `/api/v1/users/:id/unban` | PATCH | Unban a user |
| `/api/v1/users/:id/role` | PATCH | Manage user role |

### Seller Applications

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/sellers/applications` | POST | Submit seller application |
| `/api/v1/sellers/applications/me` | GET | Retrieve personal application |
| `/api/v1/sellers/applications` | GET | Administrative application listing |
| `/api/v1/sellers/applications/:id/approve` | PATCH | Approve application |
| `/api/v1/sellers/applications/:id/reject` | PATCH | Reject application |

### Categories

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/categories` | GET | Retrieve public categories |
| `/api/v1/categories/:id` | GET | Retrieve category details |
| `/api/v1/categories/admin` | GET | Administrative category listing |
| `/api/v1/categories` | POST | Create category |
| `/api/v1/categories/:id` | PATCH | Update category |
| `/api/v1/categories/:id/status` | PATCH | Update category status |
| `/api/v1/categories/:id` | DELETE | Delete eligible category |

### Listings

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/listings` | GET | Browse marketplace listings |
| `/api/v1/listings/featured` | GET | Retrieve featured listings |
| `/api/v1/listings/:id` | GET | Retrieve listing details |
| `/api/v1/listings/my-listings` | GET | Retrieve seller listings |
| `/api/v1/listings` | POST | Create listing |
| `/api/v1/listings/:id` | PATCH | Update listing |
| `/api/v1/listings/:id` | DELETE | Delete eligible listing |
| `/api/v1/admin/listings` | GET | Administrative listing management |
| `/api/v1/admin/listings/:id` | PATCH | Edit listing |
| `/api/v1/admin/listings/:id/approve` | PATCH | Approve listing |
| `/api/v1/admin/listings/:id/reject` | PATCH | Reject listing |

### Orders

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/orders` | POST | Create order |
| `/api/v1/orders/my-orders` | GET | Retrieve buyer orders |
| `/api/v1/orders/:id` | GET | Retrieve order details |
| `/api/v1/orders/:id/cancel` | PATCH | Cancel eligible order |
| `/api/v1/orders/seller` | GET | Retrieve seller orders |
| `/api/v1/orders/:id/ship` | PATCH | Update shipment status |
| `/api/v1/orders/:id/deliver` | PATCH | Confirm delivery |

### Payments

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/payments/sslcommerz/initiate` | POST | Initiate SSLCommerz checkout |
| `/api/v1/payments/stripe/checkout` | POST | Create Stripe Checkout Session |
| `/api/v1/payments/stripe/webhook` | POST | Process Stripe webhook events |
| `/api/v1/payments/my-payments` | GET | Retrieve buyer payment history |
| `/api/v1/payments/admin` | GET | Administrative payment records |
| `/api/v1/payments/:id/refund` | PATCH | Administrative refund operation, subject to existing payment rules |

SSLCommerz also uses configured success, failure, cancellation, and IPN callback routes.

### Refund Requests

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/refunds` | POST | Submit refund request |
| `/api/v1/refunds/my-requests` | GET | Retrieve personal refund requests |
| `/api/v1/admin/refunds` | GET | Retrieve administrative refund requests |
| `/api/v1/admin/refunds/:id/approve` | PATCH | Approve refund request |
| `/api/v1/admin/refunds/:id/reject` | PATCH | Reject refund request |

### Wishlist

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/wishlist` | GET | Retrieve wishlist |
| `/api/v1/wishlist/:listingId` | POST | Add listing |
| `/api/v1/wishlist/:listingId` | DELETE | Remove listing |

### Reviews

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/reviews` | GET | Retrieve public reviews |
| `/api/v1/reviews` | POST | Submit review |
| `/api/v1/reviews/:id` | PATCH | Update review |
| `/api/v1/reviews/:id` | DELETE | Delete review |
| `/api/v1/admin/reviews` | GET | Administrative review management |

### Notifications

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/notifications` | GET | Retrieve notifications |
| `/api/v1/notifications/read-all` | PATCH | Mark all as read |
| `/api/v1/notifications/:id/read` | PATCH | Mark one as read |
| `/api/v1/notifications/:id` | DELETE | Delete notification |

### Analytics

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/analytics` | GET | Retrieve role-specific analytics |

### AI Shopping Assistant

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/ai-assistant/chat` | POST | Submit AI assistant message |

### Media

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/media/upload` | POST | Upload product image |

*Note: This is a documentation overview of the implemented API surface. Verify exact HTTP methods and route names against the current backend route definitions before treating it as an exhaustive API specification.*

---

## Payment Architecture

AbarBazar supports two checkout integrations.

### SSLCommerz

- Payment initiation.
- Hosted checkout redirection.
- Payment validation.
- Success and failure callbacks.
- Cancellation handling.
- IPN processing.

### Stripe

- Checkout Session creation.
- Hosted payment checkout.
- Webhook signature verification.
- Payment completion handling.
- Failed and expired session handling.
- Refund event handling for supported paid transactions.

### Payment Safety

The backend validates payment information and uses server-side order data rather than trusting client-submitted amounts.

Payment processing includes:

- Order ownership verification.
- Amount and currency validation.
- Gateway transaction verification.
- Idempotent fulfillment safeguards.
- Payment and order status synchronization.
- Protection against duplicate order fulfillment.

### Refund Workflow

The current application includes an internal/demo refund request workflow:

1. Buyer submits an eligible refund request.
2. Administrator reviews the request.
3. Administrator approves or rejects it.
4. The system records the decision and updates the applicable internal records.
5. Notifications communicate the decision.

This workflow does not execute a real Stripe or SSLCommerz refund transfer.

---

## Order Processing and Data Integrity

Marketplace order processing is designed to protect listing availability and payment consistency.

### Listing Reservation

When a buyer places an order:

1. The backend validates the listing.
2. The backend retrieves trusted product and seller information.
3. The listing is reserved through an atomic database operation.
4. The order is created using server-validated information.
5. The payment workflow is initiated separately.

### Concurrency Protection

Database-level safeguards help prevent multiple active orders from reserving the same listing.

The backend also uses conditional updates and unique indexes for critical marketplace operations.

### Order Lifecycle

```mermaid
flowchart TD
    A[Available Listing] --> B[Buyer Places Order]
    B --> C[Listing Reserved]
    C --> D[Payment Initiated]
    D --> E{Payment Result}
    E -->|Successful| F[Order Confirmed]
    E -->|Failed| G[Payment Failed]
    F --> H[Seller Ships Order]
    H --> I[Buyer Confirms Delivery]
    I --> J[Order Delivered]
    G --> K[Eligible Recovery or Cancellation]
```

---

## AI Shopping Assistant

The backend provides an authenticated endpoint for AbarBazar Assistant.

### Implementation

- Google Gemini API integration.
- Backend-only API credentials.
- Marketplace listing retrieval from MongoDB.
- Approved and active listing context.
- Limited conversation history.
- Request rate limiting.
- Controlled response generation.
- Safe error handling.

The AI assistant uses actual marketplace data when providing product recommendations and availability-related responses.

---

## Notifications and Analytics

### Notification System

The notification module supports:

- Paginated notification retrieval.
- Unread notification counts.
- Individual read-state updates.
- Read-all functionality.
- Notification deletion.
- Role-related notification delivery.

### Analytics System

The analytics module uses MongoDB aggregation pipelines to generate marketplace insights.

Supported reporting areas include:

- Marketplace overview.
- Revenue.
- Order statistics.
- Listing statistics.
- Category performance.
- Seller activity.
- Seller-specific performance.

---

## Installation and Setup

### Prerequisites

- **Node.js:** A compatible modern Node.js version.
- **Package Manager:** npm.
- **MongoDB:** Local MongoDB instance or MongoDB Atlas.
- **Git:** For repository cloning.
- **External Services:** Credentials for the integrations you intend to enable, such as Google OAuth, ImgBB, Gemini, Stripe, and SSLCommerz.

### 1. Clone the Repository

```bash
git clone https://github.com/asif213067/AbarBazar-Server.git

cd AbarBazar-Server
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the backend root directory.

Use the [Environment Variables](#environment-variables) section to configure the required values.

### 4. Start the Development Server

```bash
npm run dev
```

The backend is configured to run locally on:

**http://localhost:5000**

### 5. Verify the Server

Use the available health endpoint to check whether the backend is running:

```text
GET /health
```

---

## Environment Variables

The backend uses environment variables for application configuration, authentication, database connectivity, external integrations, and payment processing.

Create a `.env` file in the backend root directory.

```env
# Application
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:3000

# Better Auth
BETTER_AUTH_URL=http://localhost:5000
BETTER_AUTH_SECRET=

# MongoDB
MONGODB_CLIENT=
MONGODB_NAME=

# Google OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# ImageKit
IMAGEKIT_PUBLIC_KEY=
IMAGEKIT_PRIVATE_KEY=
IMAGEKIT_URL_ENDPOINT=

# ImgBB
IMGBB_API_KEY=

# Google Gemini
GEMINI_API_KEY=

# Stripe
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

# SSLCommerz
SSLCOMMERZ_STORE_ID=
SSLCOMMERZ_STORE_PASSWORD=
SSLCOMMERZ_IS_LIVE=false

# Demo Seed Configuration
DEMO_USER_PASSWORD=
ALLOW_DEMO_SEED=false
```

### Environment Variable Descriptions

| Variable | Purpose |
|---|---|
| `PORT` | Backend server port |
| `NODE_ENV` | Application environment |
| `CLIENT_URL` | Frontend origin |
| `BETTER_AUTH_URL` | Backend authentication URL |
| `BETTER_AUTH_SECRET` | Better Auth secret |
| `MONGODB_CLIENT` | MongoDB connection configuration |
| `MONGODB_NAME` | Database name |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `IMAGEKIT_PUBLIC_KEY` | ImageKit public key |
| `IMAGEKIT_PRIVATE_KEY` | ImageKit private key |
| `IMAGEKIT_URL_ENDPOINT` | ImageKit URL endpoint |
| `IMGBB_API_KEY` | ImgBB upload API key |
| `GEMINI_API_KEY` | Google Gemini API key |
| `STRIPE_SECRET_KEY` | Stripe secret key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `SSLCOMMERZ_STORE_ID` | SSLCommerz merchant Store ID |
| `SSLCOMMERZ_STORE_PASSWORD` | SSLCommerz merchant Store Password |
| `SSLCOMMERZ_IS_LIVE` | Selects SSLCommerz live or sandbox configuration |
| `DEMO_USER_PASSWORD` | Demo account seed configuration |
| `ALLOW_DEMO_SEED` | Controls demo seed availability |

### Security Notes

- Never commit `.env` files.
- Never expose backend credentials to the frontend.
- Do not share MongoDB connection credentials.
- Keep Better Auth secrets private.
- Protect payment gateway credentials.
- Keep Gemini and ImgBB API keys on the server.
- Use production-specific environment variables on Render.
- Disable demo seeding in production unless explicitly required.

---

## Available Scripts

The backend uses npm scripts defined in `package.json`.

Common development and production commands include:

| Command | Purpose |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run build` | Compiles the TypeScript backend |
| `npm run start` | Starts the compiled production server |
| `npx tsc --noEmit` | Runs TypeScript type checking |

Run commands from the backend repository directory.

---

## Error Handling and Security

The backend applies multiple security and data-integrity measures.

### Request Validation

- Zod-based request validation.
- Structured validation schemas.
- Rejection of invalid request payloads.
- Server-side validation of important marketplace operations.

### Authentication and Authorization

- Better Auth session verification.
- Role-based authorization middleware.
- Approved seller restrictions.
- Active account checks on protected operations.
- Ownership validation for buyer and seller resources.

### Payment Security

- Server-side amount and currency validation.
- Gateway callback validation.
- Stripe webhook signature verification.
- Idempotent payment processing safeguards.
- Database-backed order reservation.

### Application Security

- CORS configuration.
- Environment-based configuration.
- Centralized error handling.
- Request rate limiting on selected endpoints.
- Protected external-service credentials.
- Database validation and indexing.

---

## Deployment

AbarBazar Server is deployed on **Render**, with MongoDB Atlas providing the database infrastructure.

### Backend Deployment — Render

1. Push the backend repository to GitHub.
2. Open the [Render Dashboard](https://render.com/).
3. Create a new Web Service.
4. Connect the AbarBazar Server repository.
5. Configure the service root directory.
6. Set the build command:

```bash
npm install && npm run build
```

7. Set the start command:

```bash
npm run start
```

8. Add the required production environment variables.
9. Deploy the service.

**Production Backend:**

[https://abarbazar-server.onrender.com/](https://abarbazar-server.onrender.com/)

### MongoDB Atlas

The application uses MongoDB Atlas for hosted database storage.

Configure:

- MongoDB connection settings.
- Database name.
- Network access.
- Database credentials.
- Production database permissions.

### Production Configuration Checklist

- Set `NODE_ENV=production`.
- Configure the correct `PORT` handling.
- Configure `CLIENT_URL`.
- Configure `BETTER_AUTH_URL`.
- Set the production Better Auth secret.
- Verify MongoDB connectivity.
- Configure payment gateway credentials.
- Configure Stripe webhook destination.
- Configure SSLCommerz callbacks.
- Configure external API credentials.
- Verify CORS and authentication behavior.
- Confirm the health endpoint responds correctly.

---

## Troubleshooting

### 1. MongoDB Connection Failed

**Possible Cause:** Invalid connection configuration or database network restrictions.

**Solution:**

- Verify MongoDB connection settings.
- Confirm the database name.
- Check MongoDB Atlas network access.
- Inspect the backend startup logs.

### 2. Better Auth Authentication Errors

**Possible Cause:** Incorrect authentication URL, secret, or trusted-origin configuration.

**Solution:**

- Verify `BETTER_AUTH_URL`.
- Verify `BETTER_AUTH_SECRET`.
- Check `CLIENT_URL`.
- Confirm frontend and backend authentication configuration.

### 3. CORS Errors

**Possible Cause:** The frontend origin is not included in the backend CORS configuration.

**Solution:**

- Verify the frontend production URL.
- Check the backend CORS configuration.
- Confirm the configured origin uses the correct protocol and domain.

### 4. Image Upload Errors

**Possible Cause:** Invalid ImgBB credentials or unsupported file data.

**Solution:**

- Verify `IMGBB_API_KEY`.
- Check file format and size.
- Inspect media upload logs.

### 5. Payment Gateway Errors

**Possible Cause:** Invalid gateway credentials, incorrect environment configuration, or webhook validation failures.

**Solution:**

- Verify Stripe and SSLCommerz configuration.
- Check sandbox versus live mode.
- Verify the webhook signing secret.
- Inspect backend payment logs.

### 6. AI Assistant Errors

**Possible Cause:** Invalid Gemini API configuration, rate limits, or provider availability.

**Solution:**

- Verify `GEMINI_API_KEY`.
- Check the backend AI assistant logs.
- Confirm the provider service is available.
- Review rate-limit responses.

---

## Author

**Asif Hosen**  
Full-Stack Developer

- **Portfolio:** [asif-hosen.vercel.app](https://asif-hosen.vercel.app/)
- **GitHub:** [github.com/asif213067](https://github.com/asif213067)
- **LinkedIn:** [linkedin.com/in/asif-hosen](https://www.linkedin.com/in/asif-hosen/)

---

## License

This project was developed for educational and portfolio demonstration purposes as a full-stack marketplace application.

---

**AbarBazar — Give Good Things Another Life.**
