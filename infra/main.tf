locals {
  # Container registry names must be globally unique, so add a random suffix.
  suffix = random_string.suffix.result

  # Used until the CD workflow pushes the real images. The CD workflow then
  # sets the image on each app, and Terraform leaves it alone (see lifecycle).
  placeholder_image = "mcr.microsoft.com/k8se/quickstart:latest"

  tags = {
    project    = var.project
    managed_by = "terraform"
  }
}

resource "random_string" "suffix" {
  length  = 5
  upper   = false
  special = false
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

# ---------------------------------------------------------------- registry --

resource "azurerm_container_registry" "main" {
  name                = "acr${var.project}${local.suffix}"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  sku                 = "Basic"
  admin_enabled       = false
  tags                = local.tags
}

# Identity the container apps use to pull images (no registry passwords).
resource "azurerm_user_assigned_identity" "pull" {
  name                = "id-${var.project}-acr-pull"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  tags                = local.tags
}

resource "azurerm_role_assignment" "pull" {
  scope                = azurerm_container_registry.main.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.pull.principal_id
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
}

# ----------------------------------------------------------------- backend --

# Internal only: reachable from the frontend at http://<app name>, not from the internet.
resource "azurerm_container_app" "backend" {
  name                         = "ca-${var.project}-backend"
  resource_group_name          = azurerm_resource_group.main.name
  container_app_environment_id = azurerm_container_app_environment.main.id
  revision_mode                = "Single"
  tags                         = local.tags

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.pull.id]
  }

  registry {
    server   = azurerm_container_registry.main.login_server
    identity = azurerm_user_assigned_identity.pull.id
  }

  secret {
    name  = "mongo-uri"
    value = var.mongo_uri
  }

  secret {
    name  = "jwt-secret"
    value = random_password.jwt_secret.result
  }

  ingress {
    external_enabled = false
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
    ignore_changes = [template[0].container[0].image]
  }

  depends_on = [azurerm_role_assignment.pull]
}

# ---------------------------------------------------------------- frontend --

resource "azurerm_container_app" "frontend" {
  name                         = "ca-${var.project}-frontend"
  resource_group_name          = azurerm_resource_group.main.name
  container_app_environment_id = azurerm_container_app_environment.main.id
  revision_mode                = "Single"
  tags                         = local.tags

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.pull.id]
  }

  registry {
    server   = azurerm_container_registry.main.login_server
    identity = azurerm_user_assigned_identity.pull.id
  }

  ingress {
    external_enabled = true
    target_port      = 8080
    transport        = "auto"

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

      # nginx forwards /api/ here (see FrontEnd/nginx.conf.template).
      env {
        name  = "BACKEND_URL"
        value = "http://${azurerm_container_app.backend.name}"
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].container[0].image]
  }

  depends_on = [azurerm_role_assignment.pull]
}
