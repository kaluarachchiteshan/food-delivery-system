# Crave Club: Food Delivery System

A food ordering web app with a React frontend, a Node/Express API and MongoDB Atlas, packaged with Docker.

## Run with Docker

```bash
cp .env.example .env    # then set JWT_SECRET and MONGO_URI
docker compose up -d --build
```

Open http://localhost:8081. To stop it, run `docker compose down`. Data is stored in MongoDB Atlas.

### MongoDB Atlas setup

1. Create a cluster and a database user with read and write access.
2. Under **Network Access**, add the IP address of the machine running Docker.
3. Copy the Node.js connection string into `MONGO_URI` in `.env`, with `/food-delivery` before the `?`.

## Architecture

| Service    | Image                                  | Exposed            | Role                                      |
| ---------- | -------------------------------------- | ------------------ | ----------------------------------------- |
| `frontend` | Nginx (unprivileged), multi-stage build | `8081` on the host | Serves the site, forwards `/api` to backend |
| `backend`  | Node 24 Alpine                         | Internal only      | Register and login API                    |

The frontend starts once the backend reports healthy, which requires a working connection to Atlas.

Useful commands:

```bash
docker compose ps
docker compose logs -f backend
```

## Run without Docker

Requires Node 22+. Set `MONGO_URI` in `BackEnd/.env` to your Atlas connection string.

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
the admin user, give the built-in node the label `rootless-docker` (the label
both Jenkinsfiles ask for), then create the jobs as in
[infra/README.md](infra/README.md). Jobs and settings stay in the `jenkins_home` volume.

## Contributing

Work happens on `feature/*` branches merged into `develop` through pull requests. `main` only receives releases from `develop`. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Current limits

Sign up and login are real and stored in MongoDB Atlas. The menu, bag and checkout run in the browser only, so orders are not saved yet....
