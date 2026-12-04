locals {
  # Used until the Jenkins CD pipeline deploys the real images. Jenkins then
  # sets the image on each app, and Terraform leaves it alone (see lifecycle).
  #
  # The real images are PUBLIC repositories on Docker Hub
  # (docker.io/<user>/food-delivery-backend|frontend), pushed by the CI
  # pipeline. Azure for Students only gets Container Apps "express"
  # environments, which cannot pull private images, so no registry login is
  # configured here.
  placeholder_image = "mcr.microsoft.com/k8se/quickstart:latest"

  tags = {
    project    = var.project
    managed_by = "terraform"
  }
}

# Signs login tokens. Generated once and kept in the Terraform state.
resource "random_password" "jwt_secret" {
  length  = 48
  special = false
}

resource "azurerm_resource_group" "main" {
  name     = "rg-${var.project}"
  location = var.location
  tags     = local.tags
}

# ------------------------------------------------------------- environment --

resource "azurerm_log_analytics_workspace" "main" {
  name                = "log-${var.project}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  sku                 = "PerGB2018"
  retention_in_days   = 30
  tags                = local.tags
}

resource "azurerm_container_app_environment" "main" {
  name                       = "cae-${var.project}"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = azurerm_resource_group.main.location
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id
  tags                       = local.tags

  # Azure now creates every environment with workload profiles. The
  # serverless "Consumption" profile is pay-per-use and can scale to zero.
  workload_profile {
    name                  = "Consumption"
    workload_profile_type = "Consumption"
  }
}

# ----------------------------------------------------------------- backend --

# Express environments (all Azure for Students gets) neither resolve app names
# nor route internal-only ingress, so the backend has its own HTTPS address.
# It serves only /api (the same endpoints the frontend already exposes);
# MongoDB and the JWT secret stay in Container App secrets.
resource "azurerm_container_app" "backend" {
  name                         = "ca-${var.project}-backend"
  resource_group_name          = azurerm_resource_group.main.name
  container_app_environment_id = azurerm_container_app_environment.main.id
  revision_mode                = "Single"
  workload_profile_name        = "Consumption"
  tags                         = local.tags

  secret {
    name  = "mongo-uri"
    value = var.mongo_uri
  }

  secret {
    name  = "jwt-secret"
    value = random_password.jwt_secret.result
  }

  ingress {
    external_enabled = true
    target_port      = 5000
    transport        = "http"

    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  template {
    # 0 = scales to zero when idle, which keeps the student credit safe.
    # The first request after a quiet period takes a few seconds.
    min_replicas = 0
    max_replicas = 1

    container {
      name   = "backend"
      image  = local.placeholder_image
      cpu    = 0.25
      memory = "0.5Gi"

      env {
        name  = "NODE_ENV"
        value = "production"
      }
      env {
        name  = "PORT"
        value = "5000"
      }
      env {
        name        = "MONGO_URI"
        secret_name = "mongo-uri"
      }
      env {
        name        = "JWT_SECRET"
        secret_name = "jwt-secret"
      }
    }
  }

  lifecycle {
    ignore_changes = [
      # Jenkins sets the image on every deployment; Terraform must not undo it.
      template[0].container[0].image,
      # Azure fills these in by itself; ignoring them keeps plans clean.
      ingress[0].traffic_weight,
      template[0].http_scale_rule,
      template[0].cooldown_period_in_seconds,
      template[0].polling_interval_in_seconds,
    ]
  }
}

# ---------------------------------------------------------------- frontend --

resource "azurerm_container_app" "frontend" {
  name                         = "ca-${var.project}-frontend"
  resource_group_name          = azurerm_resource_group.main.name
  container_app_environment_id = azurerm_container_app_environment.main.id
  revision_mode                = "Single"
  workload_profile_name        = "Consumption"
  tags                         = local.tags

  ingress {
    external_enabled = true
    target_port      = 8080
    transport        = "http"

    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  template {
    min_replicas = 0
    max_replicas = 1

    container {
      name   = "frontend"
      image  = local.placeholder_image
      cpu    = 0.25
      memory = "0.5Gi"

      # nginx forwards /api/ here over HTTPS (see FrontEnd/nginx.conf.template).
      env {
        name  = "BACKEND_URL"
        value = "https://${azurerm_container_app.backend.ingress[0].fqdn}"
      }
    }
  }

  lifecycle {
    ignore_changes = [
      # Jenkins sets the image on every deployment; Terraform must not undo it.
      template[0].container[0].image,
      # Azure fills these in by itself; ignoring them keeps plans clean.
      ingress[0].traffic_weight,
      template[0].http_scale_rule,
      template[0].cooldown_period_in_seconds,
      template[0].polling_interval_in_seconds,
    ]
  }
}
