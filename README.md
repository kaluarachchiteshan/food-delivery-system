# Crave Club: Food Delivery System

A food ordering web app with a React frontend, a Node/Express API and MongoDB, packaged with Docker. Customers browse a menu served from the database, sign up, sign in, place orders and see their order history.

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
| `backend`  | Node 24 Alpine                         | Internal only      | REST API: auth, menu, coupons, orders     |
| `database` | MongoDB 8.3 (`local-db` profile only)  | Internal only      | Optional local database                   |

The frontend starts once the backend reports healthy, which requires a working database connection. On every start the backend loads the menu from `BackEnd/data/menu.js` into MongoDB, updating dishes that already exist.

### API

The browser calls the API on the same origin (`/api`); Nginx forwards it to the backend.

| Method and path | Sign-in | Purpose |
| --- | --- | --- |
| `GET /api/health` | | `200` when MongoDB is connected, `503` otherwise |
| `POST /api/auth/register` | | Create an account: `name`, `email`, `password` (6+ characters) |
| `POST /api/auth/login` | | Returns a JWT and the user |
| `GET /api/auth/me` | yes | Checks a saved token is still valid |
| `GET /api/menu` | | Dishes and the pricing rules (free delivery threshold, delivery fee, tax rate) |
| `GET /api/coupons/:code` | | Checks a promo code (`CRAVE10` gives 10% off) |
| `POST /api/orders` | yes | Places an order: `items` (`dishId`, `quantity`), optional `coupon`, `delivery` (`name`, `address`, `phone`, `note`) |
| `GET /api/orders` | yes | The signed-in customer's latest 20 orders |

Send the token as `Authorization: Bearer <token>`. Order totals are always recalculated on the server from database prices.

### Database

MongoDB database `food-delivery`:

| Collection | Holds |
| --- | --- |
| `users` | Name, email (stored lowercase, unique) and bcrypt password hash |
| `dishes` | The menu, seeded from `BackEnd/data/menu.js` |
| `orders` | Items with the price charged, totals, delivery details, status, owner |

Useful commands:

```bash
docker compose ps
docker compose logs -f backend
```

## Run without Docker

Requires Node 22+. Set `MONGO_URI` in `BackEnd/.env` to your Atlas connection string, or to a MongoDB on `localhost:27017`. Run the backend tests with `cd BackEnd && npm test`.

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
| CI | `Jenkinsfile.ci` | every build | Frontend lint and build, backend install and syntax check, `docker compose build`. On `main` only: pushes the images to Docker Hub, then starts CD |
| CD | `Jenkinsfile.cd` | after CI on `main`, or by hand | Checks the images are on Docker Hub, deploys them to Azure Container Apps, smoke-tests the site |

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

Payment is not taken: an order is recorded and starts as "Order placed". There is no restaurant or admin screen yet to move orders to later statuses.
