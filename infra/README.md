# CI/CD: Jenkins, Docker Hub, Terraform, Ansible and Azure

Two separate Jenkins pipelines:

```
GitHub (main) ──> CI job  (Jenkinsfile.ci)                  CD job  (Jenkinsfile.cd)
                   Checkout                                  Check images on Docker Hub
                   Frontend CI     lint + build              Deploy to the VM  (az vm run-command)
                   Backend CI      install, syntax, tests    Smoke test        /healthz and /api/health
                   Docker Image Build
                   Push to Docker Hub   main only ──image──> docker.io/<user>/food-delivery-backend|frontend
                   Trigger CD           main only ──IMAGE_TAG──> CD job
```

| Tool | Used for | Where |
| --- | --- | --- |
| Jenkins | CI job and CD job | `Jenkinsfile.ci`, `Jenkinsfile.cd` |
| Docker (rootless) | Builds the images | `docker-compose.yml`, `*/Dockerfile` |
| Docker Hub | Stores the images CI pushes and CD deploys | public repositories |
| Ansible | Installs Terraform and the Azure CLI on the PC, without sudo | `ansible/setup-tools.yml` |
| Terraform | Creates the Azure infrastructure | `infra/*.tf` |
| Azure VM (Ubuntu 24.04) | Runs the site with Docker Compose | `docker-compose.prod.yml`, created by Terraform |

- **CI** checks GitHub for new commits every 5 minutes, or runs when you click **Build Now**. Only builds of `main` push images and start CD.
  Images are tagged with the 12-character commit and with `latest`.
- **CD** builds nothing: it deploys a tag CI already pushed. CI starts it with
  `IMAGE_TAG` set to the commit. You can also start it by hand
  (**Build with Parameters**) to deploy or roll back to any pushed tag.

## What Terraform creates

| Resource | Name | Purpose |
| --- | --- | --- |
| Resource group | `rg-fooddelivery` | Holds everything below |
| Virtual network, network security group | `vnet-fooddelivery`, `nsg-fooddelivery` | Only ports 80 and 443 are open |
| Public IP | `pip-fooddelivery` | Fixed address and DNS name of the site |
| Virtual machine | `vm-fooddelivery` | Ubuntu 24.04, 2 vCPU, 1 GiB + 2 GiB swap |
| Service principal `jenkins-deploy` | `sp-fooddelivery-jenkins-deploy` | The CD job signs in with it; it can change this resource group only |

On the first boot `cloud-init.yaml.tftpl` installs Docker on the VM and writes
`/opt/crave-club/.env` (Atlas connection string, JWT secret), readable by root only.
Three containers then run there:

```
internet ──443──> proxy (Caddy, HTTPS) ──> frontend (Nginx + React) ──/api──> backend (Node) ──> MongoDB Atlas
```

Only the proxy has a public port. Caddy gets and renews the HTTPS certificate by itself.

> **How does Jenkins deploy without SSH?** `scripts/deploy.sh` signs in with the
> service principal and asks Azure to run `scripts/vm-deploy.sh` on the VM. If the
> new version is not healthy, the script goes back to the previous one and CD fails.

> **Why public Docker Hub images?** The VM then needs no registry login. The source
> is public on GitHub anyway, and the images hold no secrets.

## One-time setup (university Ubuntu PC, no sudo)

1. **Get the code**

   ```bash
   git clone https://github.com/kaluarachchiteshan/food-delivery-system.git
   cd food-delivery-system
   ```

2. **Tools** (Ansible, then Terraform and the Azure CLI, all in `~/.local`):

   ```bash
   bash infra/scripts/install-tools.sh
   source ~/.bashrc
   ```

   The playbook also reports whether Docker (rootless), Docker Compose, Node.js
   and git work. Running it again changes nothing.

3. **Azure login and state storage**

   ```bash
   az login --use-device-code
   LOCATION=eastasia bash infra/scripts/bootstrap.sh
   ```

   `bootstrap.sh` writes `infra/backend.hcl` (where Terraform keeps its state).
   If you already ran it on another PC, copy that `backend.hcl` instead: see
   *Troubleshooting* to rebuild it.

4. **MongoDB Atlas**: under *Network Access*, allow the VM (`terraform output vm_public_ip`, after step 5). Until then the site answers 503.

5. **Infrastructure**

   ```bash
   cd infra
   cp terraform.tfvars.example terraform.tfvars   # subscription_id, mongo_uri, location
   terraform init -backend-config=backend.hcl
   terraform apply
   ```

6. **Jenkins credentials**: print the values with

   ```bash
   bash scripts/jenkins-credentials.sh
   ```

   and add them under **Manage Jenkins → Credentials → System → Global credentials → Add Credentials**
   (no access to *Manage Jenkins*? Add them in the job's folder, or ask the lecturer):

   | ID | Kind | Used by |
   | --- | --- | --- |
   | `dockerhub` | Username with password: Docker Hub user + access token (Read & Write) | CI and CD |
   | `azure-deploy-sp` | Username with password: printed by the script | CD |
   | `azure-tenant-id` | Secret text: printed by the script | CD |

   If your CI job already uses a Docker Hub credential with another ID, put
   that ID in `DOCKERHUB_CREDENTIALS` at the top of both Jenkinsfiles instead.

7. **Jenkins jobs** (**New Item → Pipeline**):

   | Job name | Definition | Branch | Script Path |
   | --- | --- | --- | --- |
   | your CI job | Pipeline script from SCM, Git, this repository | `*/main` | `Jenkinsfile.ci` |
   | `food-delivery-cd` | Pipeline script from SCM, Git, this repository | `*/main` | `Jenkinsfile.cd` |

   The CD job name must be `food-delivery-cd` (or change `CD_JOB` in `Jenkinsfile.ci`).
   Its first run, started by CI, deploys `latest` (the images CI just pushed);
   from then on Jenkins knows the `IMAGE_TAG` parameter and deploys the exact commit.

8. **Docker Hub**: after the first CI push, check that both repositories
   (`food-delivery-backend`, `food-delivery-frontend`) are **Public**
   (Docker Hub → repository → *Settings* → *Visibility*).

9. **Deploy**: push to `main` (merge `develop` into `main`), or click **Build Now**
   on the CI job. CI pushes the images and starts CD, which prints the site URL.

10. **On a shared lab PC**, sign out when you finish:

    ```bash
    az logout
    rm -f terraform.tfvars        # holds the Atlas password
    ```

## Day-to-day

| Task | How |
| --- | --- |
| Site URL | `terraform output website_url` (in `infra/`) |
| Roll back | CD job → **Build with Parameters** → `IMAGE_TAG` = an older commit tag from Docker Hub |
| Container status and logs | `az vm run-command invoke -g rg-fooddelivery -n vm-fooddelivery --command-id RunShellScript --scripts "docker ps; docker logs --tail 50 crave-club-backend-1" --query "value[0].message" -o tsv` |
| Stop paying for the VM's compute | `az vm deallocate -g rg-fooddelivery -n vm-fooddelivery` (disk and IP still cost a little) |
| Start it again | `az vm start -g rg-fooddelivery -n vm-fooddelivery`; the containers start by themselves |
| Change `mongo_uri` | edit `terraform.tfvars`, `terraform apply` (rebuilds the VM, same address), then run the CD job |
| SSH to the VM | set `ssh_allowed_cidr` in `terraform.tfvars` to your public IP with `/32`, `terraform apply`, then `terraform output -raw vm_ssh_private_key > ~/.ssh/crave-vm && chmod 600 ~/.ssh/crave-vm && ssh -i ~/.ssh/crave-vm azureuser@$(terraform output -raw vm_public_ip)` |
| Change infrastructure | edit the `.tf` files, then `terraform plan` and `terraform apply` |
| Rotate the Jenkins password | `terraform apply -replace=azuread_application_password.jenkins`, then update `azure-deploy-sp` in Jenkins |
| Delete everything (stops all cost) | `terraform destroy`, then `az group delete -n rg-tfstate` |

## Troubleshooting

| Error | Fix |
| --- | --- |
| CI: `ERROR: No credentials with id dockerhub` | Step 6, or set `DOCKERHUB_CREDENTIALS` to your existing credential ID. |
| CI: `Trigger CD` is yellow (unstable) | The `food-delivery-cd` job does not exist yet, or has another name (step 7). |
| CD: `... was not found (HTTP 404)` | That tag was never pushed (CI pushes only from `main`), or the Docker Hub repository is private (step 8). |
| CD: `ERROR: No credentials with id azure-deploy-sp` | Step 6: the credential IDs must match exactly. |
| CD: `AuthorizationFailed` right after `terraform apply` | Role assignments take a few minutes to apply. Rebuild. |
| CD: `az: command not found` on the agent | The CD script installs the tools for the agent's user on first run; if that fails, run `bash infra/scripts/install-tools.sh` as that user. |
| `terraform apply`: resource `... already exists` | The infrastructure was created before, from another state. Rebuild `backend.hcl`: `az storage account list -g rg-tfstate --query [].name -o tsv` gives the account name; put it in `backend.hcl` (see `bootstrap.sh` for the format) and run `terraform init -backend-config=backend.hcl -reconfigure`. |
| `RequestDisallowedByAzPolicy` | Region not allowed. Check `az policy assignment list`; this subscription allows `eastasia`, `koreacentral`, `southafricanorth`, `uaenorth`, `indonesiacentral`. |
| CD: `The deployment on the VM failed` | The lines above it show the container log. A new VM needs about 3 minutes before Docker is ready. |
| `MissingSubscriptionRegistration` | Run `bash scripts/bootstrap.sh` again; it registers the providers. |
| Site loads but login fails, `/api/health` returns 503 | The backend cannot reach Atlas: check `mongo_uri` and Atlas Network Access. |
| `terraform`, `az` or `ansible`: command not found | Run `source ~/.bashrc`, or open a new terminal. |
