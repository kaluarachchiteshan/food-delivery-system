# Crave Club: Food Delivery System

A food ordering web app with a React frontend, a Node/Express API and MongoDB, packaged with Docker. Customers pick a kitchen or search the whole menu, save addresses, place orders, follow them live, cancel or repeat them, and rate their food after delivery. Restaurant staff work from a live order board, change prices, mark dishes as sold out and read sales figures. Prices are in Sri Lankan rupees (LKR); no payment is collected.

## Run with Docker

```bash
cp .env.example .env    # then set JWT_SECRET and MONGO_URI
docker compose up -d --build
```

Open http://localhost:8081. To stop it, run `docker compose down`. Data is stored in MongoDB Atlas.

### Local database instead of Atlas

To work without Atlas (offline, or on a network that blocks it), set this in `.env`:

```
MONGO_URI=mongodb://database:27017/food-delivery
```

and start with the `local-db` profile, which adds a MongoDB container with its data in the `mongo_data` volume:

```bash
docker compose --profile local-db up -d --build
```

### MongoDB Atlas setup

1. Create a cluster and a database user with read and write access.
2. Under **Network Access**, add the IP address of the machine running Docker.
3. Copy the Node.js connection string into `MONGO_URI` in `.env`, with `/food-delivery` before the `?`.

## Architecture

| Service    | Image                                  | Exposed            | Role                                      |
| ---------- | -------------------------------------- | ------------------ | ----------------------------------------- |
| `frontend` | Nginx (unprivileged), multi-stage build | `8081` on the host | Serves the site, forwards `/api` to backend |
| `backend`  | Node 24 Alpine                         | Internal only      | REST API and live updates                  |
| `database` | MongoDB 8.3 (`local-db` profile only)  | Internal only      | Optional local database                   |

The frontend starts once the backend reports healthy, which requires a working database connection. The site has a home page and one page per restaurant (`/kitchen/<name>`), both built from the menu, so a new restaurant in the menu gets its page by itself. The first dish of each restaurant uses a photo from `FrontEnd/public/images`; the other photos load from Unsplash. On every start the backend loads the menu from `BackEnd/data/menu.js` into MongoDB, updating dishes that already exist.

### API

The browser calls the API on the same origin (`/api`); Nginx forwards it to the backend.

| Method and path | Sign-in | Purpose |
| --- | --- | --- |
| `GET /api/health` | | `200` when MongoDB is connected, `503` otherwise |
| `POST /api/auth/register` | | Create an account and sign in: `name`, `email`, `password` (8+ characters). Returns a JWT and the user |
| `POST /api/auth/login` | | Returns a JWT and the user. 10 tries per account every 15 minutes |
| `GET /api/auth/me` | yes | Checks a saved token is still valid |
| `PATCH /api/account` | yes | Changes the `name` |
| `POST /api/account/password` | yes | `currentPassword`, `newPassword`. Signs out other devices and returns a new token |
| `POST /api/account/addresses`, `DELETE /api/account/addresses/:id` | yes | Saved addresses (`label`, `address`, `phone`), up to 5 |
| `GET /api/menu` | | Dishes and the pricing rules (free delivery threshold, delivery fee, tax rate) |
| `GET /api/dishes/:slug/reviews` | | The latest 20 reviews of a dish |
| `GET /api/coupons/:code` | | Checks a promo code (`CRAVE10` gives 10% off) |
| `POST /api/orders` | yes | Places an order: `items` (`dishId`, `quantity`), optional `coupon`, `delivery` (`name`, `address`, `phone`, `note`). An optional `requestId` makes a retry safe: the same id never creates a second order |
| `GET /api/orders` | yes | The customer's orders, newest first, 10 at a time. Pass the `next` value as `?before=` for older ones |
| `POST /api/orders/:id/cancel` | yes | Cancels an order the kitchen has not started |
| `POST /api/orders/:id/reviews` | yes | Rates dishes of a delivered order, once: `reviews` (`dishId`, `rating` 1 to 5, optional `comment`) |
| `GET /api/events` | yes | A `text/event-stream` that says when orders or the menu changed; the browser then loads them again |
| `GET /api/staff/orders` | staff | Open orders, and the latest closed ones |
| `PATCH /api/staff/orders/:id` | staff | Moves an order to its next `status` |
| `GET /api/staff/dishes` | staff | The whole menu, including sold-out dishes |
| `PATCH /api/staff/dishes/:slug` | staff | Changes `available`, `name`, `description` or `price` |
| `GET /api/staff/shops` | staff | Registered shops, new ones first |
| `PATCH /api/staff/shops/:id` | staff | `status`: `approved`, or `rejected` with a `reason`. A rejected shop's dishes leave the menu |
| `GET /api/shop` | yes | The account's own shop, or `null` |
| `POST /api/shop` | yes | Registers a shop: `name`, `address`, `phone`. Sends it again after a rejection |
| `PATCH /api/shop` | yes | Changes `address` and `phone` |
| `GET`, `POST /api/shop/dishes` | approved shop | The shop's dishes; posts one: `name`, `description`, `price`, `category`, `time` |
| `PATCH`, `DELETE /api/shop/dishes/:slug` | approved shop | Changes or deletes one of its own dishes |
| `PUT /api/shop/dishes/:slug/photo` | approved shop | The photo itself as the body: JPEG, PNG or WebP, at most 600 KB |
| `GET /api/shop/orders` | approved shop | Orders with its dishes, without the customer's address or phone number |
| `PATCH /api/shop/orders/:id` | approved shop | Its part of an order: `preparing`, then `ready` |
| `GET /api/photos/:id` | no | A dish photo |
| `GET /api/staff/report?days=7` | staff | Sales per day, best sellers and delivery time for 7 or 30 days |

Send the token as `Authorization: Bearer <token>`. Order totals are always recalculated on the server from database prices. Requests are limited per address, and sign-in, sign-up and ordering more strictly.

The backend logs one JSON line per request. Each answer has an `X-Request-Id` header, and a server error also returns it as `requestId`, so the matching log line is easy to find.

An order goes `placed` → `preparing` → `on_the_way` → `delivered`. It can be `cancelled` by the customer while it is `placed`, and by staff until it is on the way.

### Shops

1. Anyone with an account opens **Your shop** in the account menu (or **Sell on Crave Club** at the bottom of the page) and registers a shop.
2. Staff approve or reject it in **Kitchen desk** → **Shops**.
3. The owner of an approved shop posts dishes with photos, and sees orders for them. Staff can suspend a shop at any time.

One order can hold dishes from several kitchens. Each shop sees only its own dishes and marks them `preparing` and `ready`; staff collect and deliver the whole order. The first shop to start also moves the order to `preparing`. Photos are made smaller in the browser and stored in MongoDB.

### Staff accounts

Staff see **Kitchen desk** in their account menu. Sign up on the site as usual, then give the account the staff role in one of two ways:

- In MongoDB Atlas: **Browse Collections** → `food-delivery` → `users`, and set the account's `role` to `staff`.
- From `BackEnd/`, with `MONGO_URI` set: `npm run set-role -- you@example.com staff` (use `customer` to undo it).

### Database

MongoDB database `food-delivery`:

| Collection | Holds |
| --- | --- |
| `users` | Name, email (stored lowercase, unique), bcrypt password hash, `role`, saved addresses, latest delivery details, `tokenVersion` (goes up with each password change) |
| `dishes` | The menu, seeded from `BackEnd/data/menu.js`. `available`, `overrides` (what staff changed) and the review totals survive restarts |
| `orders` | Items with the price charged, currency, totals, delivery details, status with its history, owner. Orders without a `currency` are older ones in US dollars; the API shows them in rupees |
| `reviews` | One rating per dish and order, with an optional comment and the customer's first name |

Useful commands:

```bash
docker compose ps
docker compose logs -f backend
```

## Run without Docker

Requires Node 22+. Set `MONGO_URI` in `BackEnd/.env` to your Atlas connection string, or to a MongoDB on `localhost:27017`. Run the backend tests with `cd BackEnd && npm test`. The API tests are skipped unless `TEST_MONGO_URI` names an empty test database (it is deleted).

```bash
cd BackEnd && cp .env.example .env && npm install && npm start
```

```bash
cd FrontEnd && npm install && npm run dev
```

The frontend runs on http://localhost:5173 and forwards `/api` to port 5000.

## CI/CD with Jenkins

There are two separate Jenkins pipelines:

| Pipeline | File | Runs | What it does |
| --- | --- | --- | --- |
| CI | `Jenkinsfile.ci` | every build | Frontend lint and build, backend install, syntax check and tests, `docker compose build`. On `main` only: pushes the images to Docker Hub, then starts CD |
| CD | `Jenkinsfile.cd` | after CI on `main`, or by hand | Checks the images are on Docker Hub, deploys them to an Azure VM, smoke-tests the site |

Terraform in [`infra/`](infra/) creates the Azure infrastructure, and an Ansible
playbook in [`ansible/`](ansible/) installs Terraform and the Azure CLI without sudo.
Setup on the university Ubuntu PC (rootless Docker, no sudo), step by step:
[infra/README.md](infra/README.md).

### Running your own Jenkins (optional)

On a PC without a Jenkins server and with regular (not rootless) Docker,
`docker-compose.jenkins.yml` starts one with Node.js, the Docker CLI and the
needed plugins:

```bash
docker compose -f docker-compose.jenkins.yml up -d --build
docker compose -f docker-compose.jenkins.yml exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

Open http://localhost:8080, choose **Select plugins to install → None**, create
the admin user, give the built-in node the label `rootless-user-agent` (the label
both Jenkinsfiles ask for), then create the jobs as in
[infra/README.md](infra/README.md). Jobs and settings stay in the `jenkins_home` volume.

## Contributing

Work happens on `feature/*` branches merged into `develop` through pull requests. `main` only receives releases from `develop`. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Current limits

Payment is not taken: an order is recorded and starts as "Order placed". Live updates and request limits are kept in memory, which suits the single backend container used here.
